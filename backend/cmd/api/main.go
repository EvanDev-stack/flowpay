package main

import (
	"context"
	"database/sql"
	"encoding/base64"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"flowpay/backend/internal/httpapi"
	"flowpay/backend/internal/payment"
	"flowpay/backend/internal/platform/postgres"
	"flowpay/backend/internal/provider/sandbox"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	dsn := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dsn == "" {
		logger.Error("DATABASE_URL is required; in-memory production storage is not supported")
		os.Exit(1)
	}
	providerMode := strings.TrimSpace(envOr("PAYMENT_PROVIDER_MODE", "disabled"))
	appEnv := strings.TrimSpace(envOr("APP_ENV", "production"))
	if providerMode != "disabled" && providerMode != "sandbox" {
		logger.Error("provider adapter is not configured; refusing unknown provider mode", "mode", providerMode)
		os.Exit(1)
	}
	if providerMode == "sandbox" && appEnv != "development" && appEnv != "test" {
		logger.Error("sandbox provider is restricted to APP_ENV=development or test")
		os.Exit(1)
	}
	db, err := sql.Open("pgx", dsn)
	if err != nil {
		logger.Error("open database", "error", err)
		os.Exit(1)
	}
	defer db.Close()
	db.SetMaxOpenConns(20)
	db.SetMaxIdleConns(5)
	db.SetConnMaxLifetime(30 * time.Minute)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err = db.PingContext(ctx); err != nil {
		logger.Error("database connection failed", "error", err)
		os.Exit(1)
	}
	encryptionKeyRaw := strings.TrimSpace(os.Getenv("PII_ENCRYPTION_KEY"))
	if encryptionKeyRaw == "" {
		logger.Error("PII_ENCRYPTION_KEY is required (base64-encoded 32-byte key)")
		os.Exit(1)
	}
	encryptionKey, decodeErr := base64.StdEncoding.DecodeString(encryptionKeyRaw)
	if decodeErr != nil || len(encryptionKey) != 32 {
		logger.Error("PII_ENCRYPTION_KEY must be base64 for exactly 32 random bytes")
		os.Exit(1)
	}
	repo, err := postgres.NewRepository(db, encryptionKey)
	if err != nil {
		logger.Error("initialize repository encryption", "error", err)
		os.Exit(1)
	}
	var provider payment.Provider = payment.DisabledProvider{}
	if providerMode == "sandbox" {
		provider = sandbox.New(true)
	}
	service := payment.NewService(repo, provider)
	origins := splitCSV(os.Getenv("ALLOWED_ORIGINS"))
	server := &http.Server{Addr: envOr("HTTP_ADDR", ":8080"), Handler: httpapi.New(service, repo, origins), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second}
	go func() {
		logger.Info("FlowPay Go API listening", "addr", server.Addr, "provider_mode", providerMode, "app_env", appEnv)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http server stopped", "error", err)
			os.Exit(1)
		}
	}()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		logger.Error("graceful shutdown failed", "error", err)
	}
}
func envOr(key, fallback string) string {
	if value := strings.TrimSpace(os.Getenv(key)); value != "" {
		return value
	}
	return fallback
}
func splitCSV(value string) []string {
	if strings.TrimSpace(value) == "" {
		return nil
	}
	parts := strings.Split(value, ",")
	result := make([]string, 0, len(parts))
	for _, part := range parts {
		if value := strings.TrimSpace(part); value != "" {
			result = append(result, value)
		}
	}
	return result
}
