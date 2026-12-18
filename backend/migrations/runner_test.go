package migrations

import (
	"strings"
	"testing"
)

func TestSplitStatementsPreservesDollarQuotedFunctionBodies(t *testing.T) {
	source := `-- migration comment
CREATE TABLE example(id TEXT);
CREATE FUNCTION test_fn() RETURNS void AS $body$
BEGIN
  PERFORM 'semicolon; inside';
  PERFORM 1;
END;
$body$ LANGUAGE plpgsql;
INSERT INTO example(id) VALUES ('it''s; valid');
`
	statements, err := SplitStatements(source)
	if err != nil {
		t.Fatal(err)
	}
	if len(statements) != 3 {
		t.Fatalf("got %d statements: %#v", len(statements), statements)
	}
	if !strings.Contains(statements[1], "PERFORM 'semicolon; inside';") {
		t.Fatalf("function body was split: %q", statements[1])
	}
}

func TestSplitStatementsRejectsUnterminatedQuote(t *testing.T) {
	if _, err := SplitStatements("SELECT 'unfinished"); err == nil {
		t.Fatal("unterminated quote should fail")
	}
}

func TestAllEmbeddedMigrationsAreParsable(t *testing.T) {
	entries, err := FS.ReadDir(".")
	if err != nil {
		t.Fatal(err)
	}
	for _, entry := range entries {
		if entry.IsDir() || !strings.HasSuffix(entry.Name(), ".sql") {
			continue
		}
		contents, readErr := FS.ReadFile(entry.Name())
		if readErr != nil {
			t.Fatal(readErr)
		}
		statements, parseErr := SplitStatements(string(contents))
		if parseErr != nil {
			t.Fatalf("%s: %v", entry.Name(), parseErr)
		}
		if len(statements) == 0 {
			t.Fatalf("%s contains no SQL statements", entry.Name())
		}
	}
}
