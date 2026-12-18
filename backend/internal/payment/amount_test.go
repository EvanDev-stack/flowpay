package payment

import (
	"encoding/json"
	"testing"
)

func TestParseAmountPreservesDecimalPrecision(t *testing.T) {
	var n json.Number = "150000.1234"
	amount, err := ParseAmount(n)
	if err != nil {
		t.Fatalf("ParseAmount() error = %v", err)
	}
	if got, want := amount.String(), "150000.1234"; got != want {
		t.Fatalf("amount = %s, want %s", got, want)
	}
}

func TestParseAmountRejectsFloatPrecisionAndInvalidValues(t *testing.T) {
	for _, value := range []json.Number{"0", "-1", "1.12345", "1e4", "not-money"} {
		if _, err := ParseAmount(value); err == nil {
			t.Errorf("ParseAmount(%q) expected error", value)
		}
	}
}
