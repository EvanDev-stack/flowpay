package postgres

import (
	"bytes"
	"testing"
)

func TestRepositoryEncryptsAndAuthenticatesSensitiveValues(t *testing.T) {
	key := bytes.Repeat([]byte{0x42}, 32)
	repo, err := NewRepository(nil, key)
	if err != nil {
		t.Fatal(err)
	}
	plain := []byte("customer@example.com")
	sealed, err := repo.seal(plain)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(sealed, plain) {
		t.Fatal("ciphertext contains plaintext")
	}
	opened, err := repo.open(sealed)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(opened, plain) {
		t.Fatalf("decrypted=%q want=%q", opened, plain)
	}
	sealed[len(sealed)-1] ^= 0xff
	if _, err = repo.open(sealed); err == nil {
		t.Fatal("tampered ciphertext must fail authentication")
	}
}
