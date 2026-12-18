package main

import (
	"context"
	"database/sql"
	"encoding/base64"
	"log/slog"
	"os"
	"strings"
	"time"

	"flowpay/backend/internal/platform/postgres"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	dsn := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	merchant := strings.TrimSpace(os.Getenv("MERCHANT_ID"))
	target := strings.TrimSpace(os.Getenv("WEBHOOK_URL"))
	secret, err := base64.StdEncoding.DecodeString(strings.TrimSpace(os.Getenv("WEBHOOK_SECRET")))
	if dsn == "" || merchant == "" || target == "" || err != nil || len(secret) < 32 {
		logger.Error("DATABASE_URL, MERCHANT_ID, WEBHOOK_URL and base64 WEBHOOK_SECRET (at least 32 bytes) are required")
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
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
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
	id, err := repo.CreateWebhookEndpoint(ctx, merchant, target, secret)
	if err != nil {
		logger.Error("create webhook endpoint", "error", err)
		os.Exit(1)
	}
	logger.Info("webhook endpoint created", "endpoint_id", id, "merchant_id", merchant)
}
