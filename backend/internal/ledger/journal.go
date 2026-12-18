// Package ledger contains the exact-decimal rules and deterministic journal
// construction used by the payment accounting boundary.
package ledger

import (
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strings"
)

type Direction string

const (
	Debit  Direction = "DEBIT"
	Credit Direction = "CREDIT"
)

type Entry struct {
	AccountID string
	Direction Direction
	Amount    string
	Currency  string
}

type Journal struct {
	ID            string
	ReferenceType string
	ReferenceID   string
	Currency      string
	Entries       []Entry
}

var decimalAmount = regexp.MustCompile(`^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,4})?$`)

func validLedgerAmount(value string) bool {
	if !decimalAmount.MatchString(value) {
		return false
	}
	whole := strings.SplitN(value, ".", 2)[0]
	return len(whole) <= 15 // PostgreSQL NUMERIC(19,4): 15 integer + 4 fractional digits.
}

// NewPaymentSuccessJournal recognizes funds received by the provider as an
// asset and the corresponding amount owed to the merchant as a liability.
// Fees are deliberately excluded until an approved fee contract exists.
func NewPaymentSuccessJournal(paymentID, merchantID, currency, amount string) (Journal, error) {
	paymentID = strings.TrimSpace(paymentID)
	merchantID = strings.TrimSpace(merchantID)
	if paymentID == "" || merchantID == "" {
		return Journal{}, errors.New("payment and merchant identifiers are required")
	}
	if currency != "IDR" {
		return Journal{}, errors.New("the approved payment contract currently supports IDR only")
	}
	if !validLedgerAmount(amount) {
		return Journal{}, errors.New("amount must be a positive decimal with at most four fractional digits")
	}
	rational, ok := new(big.Rat).SetString(amount)
	if !ok || rational.Sign() <= 0 {
		return Journal{}, errors.New("amount must be greater than zero")
	}
	merchantAccountID := "acct_merchant_payable_" + strings.ReplaceAll(merchantID, "-", "") + "_" + currency
	return Journal{
		ID:            "jrn_payment_" + paymentID,
		ReferenceType: "PAYMENT_SUCCEEDED",
		ReferenceID:   paymentID,
		Currency:      currency,
		Entries: []Entry{
			{AccountID: "acct_provider_clearing_" + currency, Direction: Debit, Amount: amount, Currency: currency},
			{AccountID: merchantAccountID, Direction: Credit, Amount: amount, Currency: currency},
		},
	}, nil
}

// Validate uses rational arithmetic so ledger balance never depends on
// binary floating-point rounding.
func Validate(journal Journal) error {
	if strings.TrimSpace(journal.ID) == "" || strings.TrimSpace(journal.ReferenceType) == "" || strings.TrimSpace(journal.ReferenceID) == "" {
		return errors.New("journal identity is required")
	}
	if len(journal.Currency) != 3 || journal.Currency != strings.ToUpper(journal.Currency) {
		return errors.New("journal currency is invalid")
	}
	if len(journal.Entries) < 2 {
		return errors.New("a posted journal requires at least two entries")
	}
	debits, credits := new(big.Rat), new(big.Rat)
	debitCount, creditCount := 0, 0
	accounts := make(map[string]struct{}, len(journal.Entries))
	for i, entry := range journal.Entries {
		if strings.TrimSpace(entry.AccountID) == "" {
			return fmt.Errorf("entry %d has no account", i)
		}
		accounts[entry.AccountID] = struct{}{}
		if entry.Currency != journal.Currency {
			return fmt.Errorf("entry %d currency differs from journal currency", i)
		}
		if !validLedgerAmount(entry.Amount) {
			return fmt.Errorf("entry %d amount is not a valid decimal", i)
		}
		amount, ok := new(big.Rat).SetString(entry.Amount)
		if !ok || amount.Sign() <= 0 {
			return fmt.Errorf("entry %d amount must be positive", i)
		}
		switch entry.Direction {
		case Debit:
			debits.Add(debits, amount)
			debitCount++
		case Credit:
			credits.Add(credits, amount)
			creditCount++
		default:
			return fmt.Errorf("entry %d has an invalid direction", i)
		}
	}
	if len(accounts) < 2 {
		return errors.New("a double-entry journal must affect at least two distinct accounts")
	}
	if debitCount == 0 || creditCount == 0 || debits.Cmp(credits) != 0 {
		return errors.New("journal debits and credits must be equal and non-zero")
	}
	return nil
}
