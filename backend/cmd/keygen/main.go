package main

import (
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
)

// Generates a high-entropy merchant API key and prints a SQL insert statement.
// The raw secret is shown once; only its SHA-256 hash is persisted.
func main() {
	secret := make([]byte, 32)
	if _, err := rand.Read(secret); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	raw := "sk_test_" + hex.EncodeToString(secret)
	hash := sha256.Sum256([]byte(raw))
	idBytes := make([]byte, 8)
	if _, err := rand.Read(idBytes); err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	id := "key_" + hex.EncodeToString(idBytes)
	fmt.Println("Copy the raw key now. It will not be stored in the database:")
	fmt.Println(raw)
	fmt.Println("Run this SQL after creating the merchant row:")
	fmt.Printf("INSERT INTO merchant_api_keys (id, merchant_id, key_hash, key_prefix, status) VALUES ('%s', '<MERCHANT_ID>', decode('%s','hex'), '%s', 'ACTIVE');\n", id, hex.EncodeToString(hash[:]), raw[:16])
}
