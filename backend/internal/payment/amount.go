package payment

import (
	"encoding/json"
	"errors"
	"strings"
)

type Amount struct{ value string }

func ParseAmount(n json.Number) (Amount, error) {
	raw := string(n)
	if raw == "" || strings.ContainsAny(raw, "eE+") {
		return Amount{}, errors.New("amount must be a plain decimal number")
	}
	if strings.HasPrefix(raw, "-") {
		return Amount{}, errors.New("amount must be positive")
	}
	parts := strings.Split(raw, ".")
	if len(parts) > 2 || parts[0] == "" {
		return Amount{}, errors.New("invalid amount")
	}
	if len(parts[0]) > 15 {
		return Amount{}, errors.New("amount exceeds NUMERIC(19,4)")
	}
	for _, r := range parts[0] {
		if r < '0' || r > '9' {
			return Amount{}, errors.New("invalid amount")
		}
	}
	fraction := ""
	if len(parts) == 2 {
		fraction = parts[1]
		if fraction == "" || len(fraction) > 4 {
			return Amount{}, errors.New("amount supports at most four decimal places")
		}
		for _, r := range fraction {
			if r < '0' || r > '9' {
				return Amount{}, errors.New("invalid amount")
			}
		}
	}
	whole := strings.TrimLeft(parts[0], "0")
	if whole == "" {
		whole = "0"
	}
	fraction = strings.TrimRight(fraction, "0")
	canonical := whole
	if fraction != "" {
		canonical += "." + fraction
	}
	if canonical == "0" {
		return Amount{}, errors.New("amount must be greater than zero")
	}
	return Amount{value: canonical}, nil
}

func (a Amount) String() string { return a.value }
