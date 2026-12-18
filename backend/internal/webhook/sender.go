// Package webhook signs and delivers at-least-once merchant webhook events.
package webhook

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strconv"
	"strings"
	"time"
)

type Delivery struct {
	ID         string
	EventID    string
	EndpointID string
	URL        string
	Secret     []byte
	Payload    []byte
	Attempts   int
}

type HTTPStatusError struct{ StatusCode int }

func (e HTTPStatusError) Error() string {
	return fmt.Sprintf("webhook destination returned HTTP %d", e.StatusCode)
}
func (e HTTPStatusError) HTTPStatusCode() int { return e.StatusCode }

type Sender struct {
	client            *http.Client
	allowHTTPForLocal bool
}

func NewSender(timeout time.Duration) *Sender {
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	transport := &http.Transport{
		Proxy:                 nil, // Never route merchant-controlled destinations through env proxies.
		DialContext:           safeDialContext,
		ForceAttemptHTTP2:     true,
		MaxIdleConns:          20,
		IdleConnTimeout:       30 * time.Second,
		TLSHandshakeTimeout:   5 * time.Second,
		ResponseHeaderTimeout: 5 * time.Second,
	}
	return &Sender{client: &http.Client{Transport: transport, Timeout: timeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}

// NewSenderForTesting permits loopback HTTP only. Production code must use
// NewSender, which requires HTTPS and rejects private/reserved destination IPs.
func NewSenderForTesting(client *http.Client) *Sender {
	if client == nil {
		client = &http.Client{Timeout: 3 * time.Second}
	}
	client.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	return &Sender{client: client, allowHTTPForLocal: true}
}

func Signature(secret []byte, unixTimestamp int64, payload []byte) string {
	mac := hmac.New(sha256.New, secret)
	_, _ = fmt.Fprintf(mac, "%d.", unixTimestamp)
	_, _ = mac.Write(payload)
	return "sha256=" + hex.EncodeToString(mac.Sum(nil))
}

func (s *Sender) Deliver(ctx context.Context, d Delivery) (int, error) {
	if len(d.Secret) < 32 || d.EventID == "" || d.ID == "" || len(d.Payload) == 0 {
		return 0, errors.New("webhook delivery is missing required data")
	}
	if err := ValidateDestination(ctx, d.URL, s.allowHTTPForLocal); err != nil {
		return 0, err
	}
	timestamp := time.Now().UTC().Unix()
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, d.URL, strings.NewReader(string(d.Payload)))
	if err != nil {
		return 0, errors.New("webhook request could not be created")
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("User-Agent", "FlowPay-Webhooks/1.0")
	req.Header.Set("X-FlowPay-Event-ID", d.EventID)
	req.Header.Set("X-FlowPay-Delivery-ID", d.ID)
	req.Header.Set("X-FlowPay-Timestamp", strconv.FormatInt(timestamp, 10))
	req.Header.Set("X-FlowPay-Signature", Signature(d.Secret, timestamp, d.Payload))
	resp, err := s.client.Do(req)
	if err != nil {
		return 0, errors.New("webhook destination request failed")
	}
	defer resp.Body.Close()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 4096))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return resp.StatusCode, HTTPStatusError{StatusCode: resp.StatusCode}
	}
	return resp.StatusCode, nil
}

func ValidateDestination(ctx context.Context, raw string, allowHTTPForLocal bool) error {
	u, err := url.ParseRequestURI(raw)
	if err != nil || u.Hostname() == "" || u.User != nil || u.Fragment != "" {
		return errors.New("webhook URL is invalid")
	}
	if u.Scheme != "https" {
		if !(allowHTTPForLocal && u.Scheme == "http" && isLoopbackHost(u.Hostname())) {
			return errors.New("webhook URL must use HTTPS")
		}
	}
	host := u.Hostname()
	if ip := net.ParseIP(host); ip != nil {
		if !allowHTTPForLocal || !ip.IsLoopback() {
			if !isPublicIP(ip) {
				return errors.New("webhook destination resolves to a non-public address")
			}
		}
		return nil
	}
	ips, err := net.DefaultResolver.LookupIPAddr(ctx, host)
	if err != nil || len(ips) == 0 {
		return errors.New("webhook destination DNS lookup failed")
	}
	for _, item := range ips {
		if allowHTTPForLocal && item.IP.IsLoopback() {
			continue
		}
		if !isPublicIP(item.IP) {
			return errors.New("webhook destination resolves to a non-public address")
		}
	}
	return nil
}

func safeDialContext(ctx context.Context, network, address string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(address)
	if err != nil {
		return nil, err
	}
	var ips []net.IP
	if parsed := net.ParseIP(host); parsed != nil {
		ips = []net.IP{parsed}
	} else {
		resolved, resolveErr := net.DefaultResolver.LookupIPAddr(ctx, host)
		if resolveErr != nil {
			return nil, errors.New("webhook destination DNS lookup failed")
		}
		for _, item := range resolved {
			ips = append(ips, item.IP)
		}
	}
	if len(ips) == 0 {
		return nil, errors.New("webhook destination has no IP addresses")
	}
	for _, ip := range ips {
		if !isPublicIP(ip) {
			return nil, errors.New("webhook destination resolves to a non-public address")
		}
	}
	dialer := &net.Dialer{Timeout: 5 * time.Second, KeepAlive: 30 * time.Second}
	var lastErr error
	for _, ip := range ips {
		conn, dialErr := dialer.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if dialErr == nil {
			return conn, nil
		}
		lastErr = dialErr
	}
	return nil, lastErr
}

func isPublicIP(ip net.IP) bool {
	if ip == nil {
		return false
	}
	addr, err := netip.ParseAddr(ip.String())
	if err != nil {
		return false
	}
	addr = addr.Unmap()
	if !addr.IsGlobalUnicast() || addr.IsPrivate() || addr.IsLoopback() || addr.IsLinkLocalUnicast() || addr.IsMulticast() || addr.IsUnspecified() {
		return false
	}
	blocked := []netip.Prefix{
		netip.MustParsePrefix("0.0.0.0/8"), netip.MustParsePrefix("100.64.0.0/10"),
		netip.MustParsePrefix("192.0.0.0/24"), netip.MustParsePrefix("192.0.2.0/24"),
		netip.MustParsePrefix("192.88.99.0/24"), netip.MustParsePrefix("198.18.0.0/15"),
		netip.MustParsePrefix("198.51.100.0/24"), netip.MustParsePrefix("203.0.113.0/24"),
		netip.MustParsePrefix("240.0.0.0/4"), netip.MustParsePrefix("2001:db8::/32"),
		netip.MustParsePrefix("2001::/23"), netip.MustParsePrefix("2002::/16"),
		netip.MustParsePrefix("64:ff9b:1::/48"),
	}
	for _, prefix := range blocked {
		if prefix.Contains(addr) {
			return false
		}
	}
	return true
}
func isLoopbackHost(host string) bool {
	if strings.EqualFold(host, "localhost") {
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}
