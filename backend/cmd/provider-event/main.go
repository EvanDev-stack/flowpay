package main

import (
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/base64"
	"encoding/hex"
	"io"
	"log/slog"
	"os"
	"strings"
	"time"

	"flowpay/backend/internal/payment"
	"flowpay/backend/internal/platform/postgres"
	"flowpay/backend/internal/provider/signature"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	body, err := io.ReadAll(io.LimitReader(os.Stdin, 64*1024+1))
	if err != nil || len(body) > 64*1024 {
		logger.Error("provider event input is invalid")
		os.Exit(1)
	}
	secret, err := base64.StdEncoding.DecodeString(strings.TrimSpace(os.Getenv("PROVIDER_CALLBACK_SECRET")))
	if err != nil {
		logger.Error("PROVIDER_CALLBACK_SECRET must be base64 encoded")
		os.Exit(1)
	}
	timestamp := strings.TrimSpace(os.Getenv("PROVIDER_CALLBACK_TIMESTAMP"))
	sig := strings.TrimSpace(os.Getenv("PROVIDER_CALLBACK_SIGNATURE"))
	if err = signature.Verify(secret, timestamp, sig, body, time.Now().UTC(), 5*time.Minute); err != nil {
		logger.Error("provider callback signature rejected", "reason", err)
		os.Exit(1)
	}
	event, err := signature.ParseEvent(body)
	if err != nil {
		logger.Error("provider event rejected", "reason", err)
		os.Exit(1)
	}
	providerName := strings.TrimSpace(os.Getenv("PROVIDER_NAME"))
	dsn := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if providerName == "" || dsn == "" {
		logger.Error("PROVIDER_NAME and DATABASE_URL are required")
		os.Exit(1)
	}
	key, err := base64.StdEncoding.DecodeString(strings.TrimSpace(os.Getenv("PII_ENCRYPTION_KEY")))
	if err != nil || len(key) != 32 {
		logger.Error("PII_ENCRYPTION_KEY must be base64 for exactly 32 random bytes")
		os.Exit(1)
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		logger.Error("open database", "error", err)
		os.Exit(1)
	}
	defer db.Close()
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	if err = db.PingContext(ctx); err != nil {
		logger.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	repo, err := postgres.NewRepository(db, key)
	if err != nil {
		logger.Error("initialize repository", "error", err)
		os.Exit(1)
	}
	hash := sha256.Sum256(body)
	status := payment.PaymentStatus(event.Status)
	transition, duplicate, err := repo.ApplyProviderEvent(ctx, providerName, event.EventID, event.PaymentID, hex.EncodeToString(hash[:]), status, "provider-event-cli")
	if err != nil {
		logger.Error("provider event processing failed", "reason", err)
		os.Exit(1)
	}
	logger.Info("provider event accepted", "provider", providerName, "event_id", event.EventID, "duplicate", duplicate, "payment_status", transition.To)
}
