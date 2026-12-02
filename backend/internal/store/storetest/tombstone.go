package storetest

import (
	"context"
	"database/sql"
	"testing"
)

// Tombstone is the processing state a deleted item keeps (design D6 of edit-and-delete).
type Tombstone struct {
	Status    string
	BatchID   *string
	ChangeSeq int64
	DeletedAt string // as stored
}

// TombstoneOf reads, read-only, the processing state of the deleted item itemID of userID,
// which store.Item never answers: the tests of the nightly pass check that a deleted item is
// neither sent nor put back in the queue (design D7). It fails the test unless the item is a
// tombstone.
func TombstoneOf(t testing.TB, path, userID, itemID string) Tombstone {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var (
		ts      Tombstone
		batchID sql.Null[string]
	)
	if err := db.QueryRowContext(context.Background(),
		`SELECT status, batch_id, change_seq, deleted_at FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NOT NULL`,
		userID, itemID).Scan(&ts.Status, &batchID, &ts.ChangeSeq, &ts.DeletedAt); err != nil {
		t.Fatalf("read tombstone: %v", err)
	}
	if batchID.Valid {
		ts.BatchID = &batchID.V
	}
	return ts
}

// HasItem tells, read-only, whether the database at path holds a row of the item itemID of
// userID, live or tombstone: a purged item has none (tests of the purge, edit-and-delete design
// D8), and so has a backup copy written after it.
func HasItem(t testing.TB, path, userID, itemID string) bool {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var count int
	if err := db.QueryRowContext(context.Background(),
		`SELECT COUNT(*) FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&count); err != nil {
		t.Fatalf("look for an item: %v", err)
	}
	return count > 0
}

// RefuseItemPurge makes every later deletion of an item row fail, by a trigger of the database
// at path: the purge of an item tombstone then fails on a real database error, which no store
// function can be made to do otherwise (tests of a failed purge, edit-and-delete design D8).
func RefuseItemPurge(t testing.TB, path string) {
	t.Helper()
	refuseOn(t, path, "DELETE", "items", "storetest_refuse_item_purge", "1")
}
