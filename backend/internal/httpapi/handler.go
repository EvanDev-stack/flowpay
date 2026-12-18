package httpapi

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"mime"
	"net/http"
	"regexp"
	"strings"

	"flowpay/backend/internal/payment"
)

type Authenticator interface {
	Authenticate(context.Context, []byte) (payment.Principal, error)
}
type Handler struct {
	payments *payment.Service
	auth     Authenticator
	origins  map[string]struct{}
}
type contextKey string

const requestIDKey contextKey = "request_id"

var requestIDPattern = regexp.MustCompile(`^[A-Za-z0-9._:-]{1,128}$`)

type ErrorEnvelope struct {
	Code      string `json:"code"`
	Message   string `json:"message"`
	RequestID string `json:"request_id"`
}

func New(payments *payment.Service, auth Authenticator, allowedOrigins []string) http.Handler {
	origins := make(map[string]struct{}, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		if strings.TrimSpace(origin) != "" {
			origins[origin] = struct{}{}
		}
	}
	h := &Handler{payments: payments, auth: auth, origins: origins}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /v1/payments", h.createPayment)
	return h.requestID(h.cors(mux))
}

func (h *Handler) requestID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := r.Header.Get("X-Request-ID")
		if !requestIDPattern.MatchString(id) {
			id = randomID("req_")
		}
		w.Header().Set("X-Request-ID", id)
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), requestIDKey, id)))
	})
}
func (h *Handler) cors(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin != "" {
			if _, ok := h.origins[origin]; !ok {
				writeError(w, r, http.StatusForbidden, "ORIGIN_NOT_ALLOWED", "Origin is not allowed")
				return
			}
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Add("Vary", "Origin")
			w.Header().Set("Access-Control-Expose-Headers", "X-Request-ID, Idempotent-Replay")
		}
		if r.Method == http.MethodOptions {
			if origin == "" || r.Header.Get("Access-Control-Request-Method") != http.MethodPost {
				writeError(w, r, http.StatusForbidden, "CORS_PREFLIGHT_REJECTED", "CORS preflight is not allowed")
				return
			}
			requested := strings.ToLower(r.Header.Get("Access-Control-Request-Headers"))
			allowed := map[string]bool{"authorization": true, "content-type": true, "idempotency-key": true, "x-request-id": true}
			for _, header := range strings.Split(requested, ",") {
				name := strings.TrimSpace(header)
				if name != "" && !allowed[name] {
					writeError(w, r, http.StatusForbidden, "CORS_HEADER_NOT_ALLOWED", "Requested CORS header is not allowed")
					return
				}
			}
			w.Header().Set("Access-Control-Allow-Methods", "POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-Request-ID")
			w.Header().Set("Access-Control-Max-Age", "600")
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
func (h *Handler) createPayment(w http.ResponseWriter, r *http.Request) {
	if h.auth == nil {
		writeError(w, r, http.StatusServiceUnavailable, "AUTH_UNAVAILABLE", "Merchant authentication is not configured")
		return
	}
	authParts := strings.Fields(r.Header.Get("Authorization"))
	if len(authParts) != 2 || !strings.EqualFold(authParts[0], "Bearer") {
		writeError(w, r, http.StatusUnauthorized, "UNAUTHENTICATED", "A valid merchant bearer key is required")
		return
	}
	key := authParts[1]
	keyHash := sha256Bytes([]byte(key))
	principal, err := h.auth.Authenticate(r.Context(), keyHash)
	if err != nil {
		if errors.Is(err, payment.ErrUnauthenticated) {
			writeError(w, r, http.StatusUnauthorized, "UNAUTHENTICATED", "A valid merchant bearer key is required")
		} else {
			writeError(w, r, http.StatusInternalServerError, "INTERNAL_ERROR", "The request could not be completed")
		}
		return
	}
	idem := r.Header.Get("Idempotency-Key")
	if idem == "" {
		writeError(w, r, http.StatusBadRequest, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required")
		return
	}
	mediaType, _, mediaErr := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if mediaErr != nil || mediaType != "application/json" {
		writeError(w, r, http.StatusUnsupportedMediaType, "UNSUPPORTED_MEDIA_TYPE", "Content-Type must be application/json")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	defer r.Body.Close()
	decoder := json.NewDecoder(r.Body)
	decoder.UseNumber()
	decoder.DisallowUnknownFields()
	var req payment.PaymentRequest
	if err = decoder.Decode(&req); err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			writeError(w, r, http.StatusRequestEntityTooLarge, "REQUEST_TOO_LARGE", "Request body exceeds the 1 MiB limit")
			return
		}
		writeError(w, r, http.StatusBadRequest, "INVALID_REQUEST", "Request body is invalid")
		return
	}
	if err = decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		writeError(w, r, http.StatusBadRequest, "INVALID_REQUEST", "Request body must contain one JSON object")
		return
	}
	result, err := h.payments.Create(r.Context(), principal, idem, req)
	if err != nil {
		h.writePaymentError(w, r, err)
		return
	}
	if result.Replay {
		w.Header().Set("Idempotent-Replay", "true")
	}
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(payment.PaymentResponse{ID: result.Payment.ID, Status: result.Payment.Status, Amount: json.Number(result.Payment.Amount), ProviderAction: result.Payment.ProviderAction})
}

func (h *Handler) writePaymentError(w http.ResponseWriter, r *http.Request, err error) {
	switch {
	case errors.Is(err, payment.ErrIdempotencyKeyInvalid):
		writeError(w, r, http.StatusBadRequest, "IDEMPOTENCY_KEY_INVALID", "Idempotency-Key must be a UUID")
	case errors.Is(err, payment.ErrValidation):
		writeError(w, r, http.StatusBadRequest, "VALIDATION_ERROR", "Request validation failed")
	case errors.Is(err, payment.ErrPayloadMismatch):
		writeError(w, r, http.StatusUnprocessableEntity, "IDEMPOTENCY_KEY_BODY_MISMATCH", "Idempotency key was used with a different request")
	case errors.Is(err, payment.ErrIdempotencyUnknown):
		writeError(w, r, http.StatusConflict, "IDEMPOTENCY_RESULT_UNKNOWN", "Payment result requires reconciliation")
	case errors.Is(err, payment.ErrIdempotencyExpired):
		writeError(w, r, http.StatusConflict, "IDEMPOTENCY_KEY_EXPIRED", "Idempotency key has expired and cannot be reused")
	case errors.Is(err, payment.ErrIdempotencyInProgress):
		writeError(w, r, http.StatusConflict, "IDEMPOTENCY_IN_PROGRESS", "An identical request is still processing")
	case errors.Is(err, payment.ErrProviderUnavailable):
		writeError(w, r, http.StatusServiceUnavailable, "PROVIDER_UNAVAILABLE", "Payment provider is not available")
	default:
		writeError(w, r, http.StatusInternalServerError, "INTERNAL_ERROR", "The request could not be completed")
	}
}

func writeError(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	id, _ := r.Context().Value(requestIDKey).(string)
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(ErrorEnvelope{Code: code, Message: message, RequestID: id})
}
func randomID(prefix string) string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return prefix + "fallback"
	}
	return prefix + hex.EncodeToString(b)
}
func sha256Bytes(value []byte) []byte { sum := sha256.Sum256(value); return sum[:] }
