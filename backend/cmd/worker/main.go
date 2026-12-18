package main

import (
	"context"
	"database/sql"
	"encoding/base64"
	"log/slog"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"flowpay/backend/internal/outbox"
	"flowpay/backend/internal/payment"
	"flowpay/backend/internal/platform/postgres"
	"flowpay/backend/internal/provider/sandbox"
	"flowpay/backend/internal/reconciliation"
	"flowpay/backend/internal/webhook"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	dsn := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dsn == "" {
		logger.Error("DATABASE_URL is required")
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
	db.SetMaxOpenConns(10)
	db.SetMaxIdleConns(3)
	db.SetConnMaxLifetime(30 * time.Minute)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	if err = db.PingContext(ctx); err != nil {
		cancel()
		logger.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	cancel()
	repo, err := postgres.NewRepository(db, key)
	if err != nil {
		logger.Error("initialize repository", "error", err)
		os.Exit(1)
	}
	mode := strings.TrimSpace(envOr("PAYMENT_PROVIDER_MODE", "disabled"))
	appEnv := strings.TrimSpace(envOr("APP_ENV", "production"))
	providers := map[string]payment.ProviderStatusReader{}
	if mode == "sandbox" && (appEnv == "development" || appEnv == "test") {
		providers["sandbox"] = sandbox.New(true)
	} else if mode != "disabled" {
		logger.Error("unsupported provider mode or sandbox outside development/test", "mode", mode, "app_env", appEnv)
		os.Exit(1)
	}
	outboxWorker, err := outbox.New(repo, webhook.NewSender(10*time.Second))
	if err != nil {
		logger.Error("initialize outbox worker", "error", err)
		os.Exit(1)
	}
	reconcileWorker, err := reconciliation.New(repo, repo, providers)
	if err != nil {
		logger.Error("initialize reconciliation worker", "error", err)
		os.Exit(1)
	}
	rootCtx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	ticker := time.NewTicker(3 * time.Second)
	defer ticker.Stop()
	logger.Info("FlowPay worker started", "provider_mode", mode, "app_env", appEnv)
	for {
		if _, err = outboxWorker.RunOnce(rootCtx); err != nil {
			logger.Error("outbox worker iteration failed", "error", err)
		}
		if _, err = reconcileWorker.RunOnce(rootCtx); err != nil {
			logger.Error("reconciliation iteration failed", "error", err)
		}
		select {
		case <-rootCtx.Done():
			logger.Info("FlowPay worker stopped")
			return
		case <-ticker.C:
		}
	}
}
func envOr(name, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(name)); v != "" {
		return v
	}
	return fallback
}
