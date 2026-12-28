package storetest

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"testing"
)

// beforeHundreds is the version of a database that celebrated no hundred yet (hundredth-item): the
// number of *_celebrated_hundred.sql, less one.
const beforeHundreds = 38

// filedAt is the date of the users of SeedBeforeHundreds and of the items of AddFiledItems.
const filedAt = "2026-12-20T10:00:00.000Z"

// BeforeHundreds is what SeedBeforeHundreds wrote: its users, in order, and the value of the
// modification sequence.
type BeforeHundreds struct {
	UserIDs  []string
	Sequence int64
}

// SeedBeforeHundreds creates the database at path as a service before the hundreds left it, and stores
// by SQL a user for each number of filed, with that many filed items and two that do not count: one
// without a category, and a deleted one that kept its own.
func SeedBeforeHundreds(t testing.TB, path string, filed ...int) BeforeHundreds {
	t.Helper()
	CreateAtVersion(t, path, beforeHundreds)
	var seed BeforeHundreds
	for i, n := range filed {
		userID := fmt.Sprintf("01JB8Z6Q4M1X2Y3Z4A5B6C7H%02d", i)
		seed.UserIDs = append(seed.UserIDs, userID)
		ExecWithoutSequence(t, path, `INSERT INTO users (id, name, api_token_hash, created_at, categories_seeded_at)
			VALUES (?1, 'user ' || ?1, 'hash ' || ?1, ?2, ?2)`, userID, filedAt)
		AddCategory(t, path, userID, NewCategory{Name: "Cuisine", Status: "active"})
		ids := AddFiledItems(t, path, userID, n+2)
		SetItemCategory(t, path, userID, ids[n], nil)
		DeleteItem(t, path, userID, ids[n+1])
	}
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	if err := db.QueryRowContext(context.Background(), `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&seed.Sequence); err != nil {
		t.Fatalf("read sequence: %v", err)
	}
	return seed
}

// AddFiledItems stores n analysed notes of userID, all filed under their first live category, by one
// SQL statement, and returns their ids: the store would capture and analyse hundreds of them one after
// the other. Each has its own value of the modification sequence, which its id ends with.
func AddFiledItems(t testing.TB, path, userID string, n int) []string {
	t.Helper()
	ctx := context.Background()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the transaction below is committed or rolled back
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("add filed items: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	var last int
	if err := tx.QueryRowContext(ctx, `UPDATE sync_sequence SET value = value + ? WHERE id = 1 RETURNING value`, n).Scan(&last); err != nil {
		t.Fatalf("add filed items: advance sequence: %v", err)
	}
	const idFormat = "01JB8Z6Q4M1X2Y3Z4A5%07d"
	if _, err := tx.ExecContext(ctx,
		`WITH RECURSIVE seq(value) AS (SELECT ?1 WHERE ?1 <= ?2 UNION ALL SELECT value + 1 FROM seq WHERE value < ?2)
		 INSERT INTO items (id, user_id, kind, source, status, title, category_id, created_at, updated_at, change_seq)
		 SELECT printf(?3, value), ?4, 'note', 'share', 'analyzed', 'Une note fictive',
		        (SELECT MIN(id) FROM categories WHERE user_id = ?4 AND deleted_at IS NULL), ?5, ?5, value
		   FROM seq`, last-n+1, last, idFormat, userID, filedAt); err != nil {
		t.Fatalf("add filed items: %v", err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatalf("add filed items: %v", err)
	}
	ids := make([]string, n)
	for i := range ids {
		ids[i] = fmt.Sprintf(idFormat, last-n+1+i)
	}
	return ids
}

// CelebratedHundred reads what userID's settings remember of the hundreds celebrated, as stored, "" for
// nothing: the API answers a hundred once, never what is remembered (RG-153).
func CelebratedHundred(t testing.TB, path, userID string) string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var value string
	err := db.QueryRowContext(context.Background(),
		`SELECT value FROM settings WHERE user_id = ? AND key = 'celebrated_hundred'`, userID).Scan(&value)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		t.Fatalf("read the hundred celebrated: %v", err)
	}
	return value
}

// SetCelebratedHundred writes value there as it is: a record no function of the store writes, one
// edited by hand.
func SetCelebratedHundred(t testing.TB, path, userID, value string) {
	t.Helper()
	ExecWithoutSequence(t, path, `INSERT INTO settings (user_id, key, value) VALUES (?, 'celebrated_hundred', ?)
		ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`, userID, value)
}
