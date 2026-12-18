package migrations

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
)

const advisoryLockKey int64 = 842746192

// Apply runs embedded migrations in lexical order. Each migration and its
// checksum record commit atomically while a PostgreSQL advisory lock prevents
// concurrent migration runners from racing.
func Apply(ctx context.Context, db *sql.DB, source fs.FS) error {
	conn, err := db.Conn(ctx)
	if err != nil {
		return fmt.Errorf("acquire migration connection: %w", err)
	}
	defer conn.Close()
	if _, err = conn.ExecContext(ctx, `SELECT pg_advisory_lock($1)`, advisoryLockKey); err != nil {
		return fmt.Errorf("acquire migration lock: %w", err)
	}
	defer func() {
		_, _ = conn.ExecContext(context.Background(), `SELECT pg_advisory_unlock($1)`, advisoryLockKey)
	}()

	if _, err = conn.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS flowpay_schema_migrations (
		version TEXT PRIMARY KEY,
		checksum CHAR(64) NOT NULL,
		applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
	)`); err != nil {
		return fmt.Errorf("create schema migration registry: %w", err)
	}
	files, err := fs.Glob(source, "*.sql")
	if err != nil {
		return fmt.Errorf("list embedded migrations: %w", err)
	}
	sort.Strings(files)
	for _, name := range files {
		contents, readErr := fs.ReadFile(source, name)
		if readErr != nil {
			return fmt.Errorf("read migration %s: %w", name, readErr)
		}
		digest := sha256.Sum256(contents)
		checksum := hex.EncodeToString(digest[:])
		var recorded string
		lookupErr := conn.QueryRowContext(ctx, `SELECT checksum FROM flowpay_schema_migrations WHERE version=$1`, name).Scan(&recorded)
		if lookupErr == nil {
			if strings.TrimSpace(recorded) != checksum {
				return fmt.Errorf("migration %s checksum differs from the already-applied file", name)
			}
			continue
		}
		if !errors.Is(lookupErr, sql.ErrNoRows) {
			return fmt.Errorf("check migration %s: %w", name, lookupErr)
		}
		statements, parseErr := SplitStatements(string(contents))
		if parseErr != nil {
			return fmt.Errorf("parse migration %s: %w", name, parseErr)
		}
		tx, beginErr := conn.BeginTx(ctx, nil)
		if beginErr != nil {
			return fmt.Errorf("begin migration %s: %w", name, beginErr)
		}
		for _, statement := range statements {
			upper := strings.ToUpper(strings.TrimSpace(statement))
			if upper == "BEGIN" || upper == "COMMIT" || upper == "BEGIN TRANSACTION" || upper == "COMMIT TRANSACTION" {
				continue // migrations are wrapped in this runner's transaction
			}
			if _, execErr := tx.ExecContext(ctx, statement); execErr != nil {
				_ = tx.Rollback()
				return fmt.Errorf("execute migration %s: %w", name, execErr)
			}
		}
		if _, err = tx.ExecContext(ctx, `INSERT INTO flowpay_schema_migrations(version,checksum) VALUES($1,$2)`, name, checksum); err != nil {
			_ = tx.Rollback()
			return fmt.Errorf("record migration %s: %w", name, err)
		}
		if err = tx.Commit(); err != nil {
			return fmt.Errorf("commit migration %s: %w", name, err)
		}
	}
	return nil
}

// SplitStatements separates PostgreSQL statements without splitting quoted
// strings, comments, or dollar-quoted PL/pgSQL function bodies.
func SplitStatements(source string) ([]string, error) {
	var statements []string
	var current strings.Builder
	inSingle, inDouble, inLineComment := false, false, false
	blockDepth := 0
	dollarTag := ""
	for i := 0; i < len(source); {
		if inLineComment {
			if source[i] == '\n' {
				inLineComment = false
				current.WriteByte(source[i])
			}
			i++
			continue
		}
		if blockDepth > 0 {
			if strings.HasPrefix(source[i:], "/*") {
				blockDepth++
				i += 2
				continue
			}
			if strings.HasPrefix(source[i:], "*/") {
				blockDepth--
				i += 2
				continue
			}
			i++
			continue
		}
		if dollarTag != "" {
			if strings.HasPrefix(source[i:], dollarTag) {
				current.WriteString(dollarTag)
				i += len(dollarTag)
				dollarTag = ""
				continue
			}
			current.WriteByte(source[i])
			i++
			continue
		}
		if inSingle {
			current.WriteByte(source[i])
			if source[i] == '\'' {
				if i+1 < len(source) && source[i+1] == '\'' {
					current.WriteByte(source[i+1])
					i += 2
					continue
				}
				inSingle = false
			}
			i++
			continue
		}
		if inDouble {
			current.WriteByte(source[i])
			if source[i] == '"' {
				if i+1 < len(source) && source[i+1] == '"' {
					current.WriteByte(source[i+1])
					i += 2
					continue
				}
				inDouble = false
			}
			i++
			continue
		}
		if strings.HasPrefix(source[i:], "--") {
			inLineComment = true
			i += 2
			continue
		}
		if strings.HasPrefix(source[i:], "/*") {
			blockDepth = 1
			current.WriteByte(' ')
			i += 2
			continue
		}
		switch source[i] {
		case '\'':
			inSingle = true
			current.WriteByte(source[i])
			i++
			continue
		case '"':
			inDouble = true
			current.WriteByte(source[i])
			i++
			continue
		case '$':
			if tag, ok := readDollarTag(source[i:]); ok {
				dollarTag = tag
				current.WriteString(tag)
				i += len(tag)
				continue
			}
		case ';':
			statement := strings.TrimSpace(current.String())
			if statement != "" {
				statements = append(statements, statement)
			}
			current.Reset()
			i++
			continue
		}
		current.WriteByte(source[i])
		i++
	}
	if inSingle || inDouble || blockDepth > 0 || dollarTag != "" {
		return nil, errors.New("unterminated SQL quote, comment, or dollar-quoted body")
	}
	if tail := strings.TrimSpace(current.String()); tail != "" {
		statements = append(statements, tail)
	}
	return statements, nil
}

func readDollarTag(source string) (string, bool) {
	if len(source) < 2 || source[0] != '$' {
		return "", false
	}
	for i := 1; i < len(source); i++ {
		c := source[i]
		if c == '$' {
			return source[:i+1], true
		}
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_') {
			return "", false
		}
	}
	return "", false
}
