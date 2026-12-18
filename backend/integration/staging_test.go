//go:build integration

package integration

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strings"
	"testing"
	"time"
)

func TestGoStagingPaymentIdempotency(t *testing.T) {
	base := strings.TrimRight(os.Getenv("FLOWPAY_STAGING_URL"), "/")
	apiKey := os.Getenv("FLOWPAY_STAGING_API_KEY")
	if base == "" || apiKey == "" {
		t.Skip("set FLOWPAY_STAGING_URL and FLOWPAY_STAGING_API_KEY to run against a dedicated staging backend")
	}
	parsed, err := url.Parse(base)
	if err != nil {
		t.Fatal(err)
	}
	host := strings.ToLower(parsed.Hostname())
	if !strings.Contains(host, "staging") && host != "localhost" && host != "127.0.0.1" {
		t.Fatalf("refusing non-staging host %q", host)
	}
	client := &http.Client{Timeout: 20 * time.Second}
	key := fmt.Sprintf("%08x-%04x-4000-8000-%012x", time.Now().UnixNano()&0xffffffff, time.Now().UnixNano()>>32&0xffff, time.Now().UnixNano()&0xffffffffffff)
	payload := map[string]any{"amount": 1500, "currency": "IDR", "payment_method": "QRIS", "customer": map[string]string{"id": "staging-customer", "email": "staging@example.test"}, "metadata": map[string]any{"test": "integration"}}
	firstStatus, firstBody, firstReplay := request(t, client, base, apiKey, key, payload)
	if firstStatus != http.StatusCreated {
		t.Fatalf("first request status=%d body=%s", firstStatus, firstBody)
	}
	secondStatus, secondBody, secondReplay := request(t, client, base, apiKey, key, payload)
	if secondStatus != http.StatusCreated || secondReplay != "true" {
		t.Fatalf("replay status=%d replay=%q body=%s", secondStatus, secondReplay, secondBody)
	}
	if !bytes.Equal(canonicalJSON(t, firstBody), canonicalJSON(t, secondBody)) {
		t.Fatalf("replay body differs: first=%s second=%s", firstBody, secondBody)
	}
	payload["amount"] = 1501
	mismatchStatus, mismatchBody, _ := request(t, client, base, apiKey, key, payload)
	if mismatchStatus != http.StatusUnprocessableEntity {
		t.Fatalf("payload mismatch status=%d body=%s", mismatchStatus, mismatchBody)
	}
	_ = firstReplay
}

func request(t *testing.T, client *http.Client, base, apiKey, key string, payload map[string]any) (int, []byte, string) {
	t.Helper()
	body, err := json.Marshal(payload)
	if err != nil {
		t.Fatal(err)
	}
	req, err := http.NewRequest(http.MethodPost, base+"/v1/payments", bytes.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+apiKey)
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Idempotency-Key", key)
	resp, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, data, resp.Header.Get("Idempotent-Replay")
}
func canonicalJSON(t *testing.T, raw []byte) []byte {
	t.Helper()
	var value any
	if err := json.Unmarshal(raw, &value); err != nil {
		t.Fatal(err)
	}
	data, err := json.Marshal(value)
	if err != nil {
		t.Fatal(err)
	}
	return data
}
