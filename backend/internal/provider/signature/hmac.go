// Package signature verifies provider callback signatures before an event can
// enter the trusted payment lifecycle boundary. It does not expose an HTTP route.
package signature

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"
)

var ErrInvalidSignature = errors.New("provider callback signature is invalid")
var ErrStaleTimestamp = errors.New("provider callback timestamp is outside the allowed window")

func Sign(secret []byte, unixTimestamp int64, body []byte) string {
	mac := hmac.New(sha256.New, secret)
	_, _ = fmt.Fprintf(mac, "%d.", unixTimestamp)
	_, _ = mac.Write(body)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

func Verify(secret []byte, timestampHeader, signatureHeader string, body []byte, now time.Time, maxSkew time.Duration) error {
	if len(secret) < 32 || maxSkew <= 0 {
		return ErrInvalidSignature
	}
	timestamp, err := strconv.ParseInt(strings.TrimSpace(timestampHeader), 10, 64)
	if err != nil {
		return ErrInvalidSignature
	}
	when := time.Unix(timestamp, 0)
	delta := now.Sub(when)
	if delta < -maxSkew || delta > maxSkew {
		return ErrStaleTimestamp
	}
	expected := Sign(secret, timestamp, body)
	provided := strings.TrimSpace(signatureHeader)
	if !hmac.Equal([]byte(expected), []byte(provided)) {
		return ErrInvalidSignature
	}
	return nil
}

// Event is the normalized provider event accepted by the trusted ingestion
// boundary. Provider-specific adapters must map their native callback to it.
type Event struct {
	EventID   string `json:"event_id"`
	PaymentID string `json:"payment_id"`
	Status    string `json:"status"`
}

func ParseEvent(body []byte) (Event, error) {
	var event Event
	if len(body) == 0 || len(body) > 64*1024 {
		return event, errors.New("provider event body size is invalid")
	}
	decoder := json.NewDecoder(bytes.NewReader(body))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&event); err != nil {
		return Event{}, errors.New("provider event body is invalid")
	}
	if err := decoder.Decode(&struct{}{}); err != io.EOF {
		return Event{}, errors.New("provider event body must contain one JSON object")
	}
	if strings.TrimSpace(event.EventID) == "" || len(event.EventID) > 128 || strings.TrimSpace(event.PaymentID) == "" || len(event.PaymentID) > 128 || !validStatus(event.Status) {
		return Event{}, errors.New("provider event is missing a valid identity or status")
	}
	return event, nil
}

func validStatus(status string) bool {
	return status == "SUCCEEDED" || status == "FAILED" || status == "CANCELLED" || status == "UNKNOWN" || status == "PENDING"
}
