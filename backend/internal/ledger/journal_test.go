package ledger

import "testing"

func TestPaymentSuccessJournalIsBalancedAndDeterministic(t *testing.T) {
	first, err := NewPaymentSuccessJournal("txn_123", "merchant-123", "IDR", "150000.25")
	if err != nil {
		t.Fatal(err)
	}
	second, err := NewPaymentSuccessJournal("txn_123", "merchant-123", "IDR", "150000.25")
	if err != nil {
		t.Fatal(err)
	}
	if first.ID != second.ID || first.ReferenceID != second.ReferenceID {
		t.Fatal("journal identity must be deterministic for payment success")
	}
	if err := Validate(first); err != nil {
		t.Fatalf("balanced journal rejected: %v", err)
	}
	if len(first.Entries) != 2 || first.Entries[0].Direction != Debit || first.Entries[1].Direction != Credit {
		t.Fatalf("unexpected payment journal entries: %+v", first.Entries)
	}
}

func TestValidateRejectsUnbalancedJournal(t *testing.T) {
	journal := Journal{Currency: "IDR", Entries: []Entry{
		{AccountID: "cash", Direction: Debit, Amount: "100.00", Currency: "IDR"},
		{AccountID: "payable", Direction: Credit, Amount: "99.99", Currency: "IDR"},
	}}
	if err := Validate(journal); err == nil {
		t.Fatal("unbalanced journal must be rejected")
	}
}

func TestPaymentSuccessJournalRejectsInvalidAmountsAndIdentifiers(t *testing.T) {
	for _, amount := range []string{"0", "-1", "1.00001", "1e3", "abc", "1000000000000000"} {
		if _, err := NewPaymentSuccessJournal("txn_123", "merchant-123", "IDR", amount); err == nil {
			t.Errorf("amount %q should be rejected", amount)
		}
	}
	if _, err := NewPaymentSuccessJournal("", "merchant-123", "IDR", "1"); err == nil {
		t.Fatal("empty payment ID should be rejected")
	}
}
