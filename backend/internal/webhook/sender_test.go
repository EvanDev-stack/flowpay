package webhook

import (
	"context"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"
)

func TestValidateDestinationRejectsPrivateAndNonHTTPS(t *testing.T) {
	if err := ValidateDestination(context.Background(), "http://example.com/hook", false); err == nil {
		t.Fatal("plain HTTP accepted")
	}
	if err := ValidateDestination(context.Background(), "https://127.0.0.1/hook", false); err == nil {
		t.Fatal("loopback accepted")
	}
	if err := ValidateDestination(context.Background(), "https://user:pass@example.com/hook", false); err == nil {
		t.Fatal("userinfo accepted")
	}
}

func TestDeliverSignsPayloadAndRequires2xx(t *testing.T) {
	secret := []byte("01234567890123456789012345678901")
	payload := []byte(`{"id":"evt_123"}`)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-FlowPay-Event-ID") != "evt_123" {
			t.Errorf("missing event ID")
		}
		if !strings.HasPrefix(r.Header.Get("X-FlowPay-Signature"), "sha256=") {
			t.Errorf("missing signature")
		}
		body := make([]byte, r.ContentLength)
		_, _ = r.Body.Read(body)
		if got, want := r.Header.Get("X-FlowPay-Signature"), Signature(secret, mustParseTimestamp(r.Header.Get("X-FlowPay-Timestamp")), body); got != want {
			t.Errorf("signature mismatch: got=%s want=%s", got, want)
		}
		w.WriteHeader(http.StatusNoContent)
	}))
	defer server.Close()
	sender := NewSenderForTesting(server.Client())
	if code, err := sender.Deliver(context.Background(), Delivery{ID: "del_1", EventID: "evt_123", URL: server.URL, Secret: secret, Payload: payload}); err != nil || code != http.StatusNoContent {
		t.Fatalf("code=%d err=%v", code, err)
	}

	bad := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusBadGateway) }))
	defer bad.Close()
	if code, err := NewSenderForTesting(bad.Client()).Deliver(context.Background(), Delivery{ID: "del_2", EventID: "evt_123", URL: bad.URL, Secret: secret, Payload: payload}); err == nil || code != http.StatusBadGateway {
		t.Fatalf("non-2xx response accepted: code=%d err=%v", code, err)
	}
}

func mustParseTimestamp(value string) int64 { v, _ := strconv.ParseInt(value, 10, 64); return v }

func TestPublicIPFilterRejectsSharedAndDocumentationRanges(t *testing.T) {
	for _, value := range []string{"100.64.0.1", "192.0.2.1", "198.18.0.1", "203.0.113.2", "2001:db8::1", "2002::1"} {
		if isPublicIP(net.ParseIP(value)) {
			t.Errorf("reserved IP %s was accepted", value)
		}
	}
}
