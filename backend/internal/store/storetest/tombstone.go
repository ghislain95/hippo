package storetest

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"testing"
)

// Tombstone is the processing state a deleted item keeps (design D6 of edit-and-delete).
type Tombstone struct {
	Status    string
	BatchID   *string
	ChangeSeq int64
	DeletedAt string // as stored
	// CostMicroUSD is the cost of the item, which the deletion clears (RG-105).
	CostMicroUSD *int64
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
		cost    sql.Null[int64]
	)
	if err := db.QueryRowContext(context.Background(),
		`SELECT status, batch_id, change_seq, deleted_at, analysis_cost_micro_usd FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NOT NULL`,
		userID, itemID).Scan(&ts.Status, &batchID, &ts.ChangeSeq, &ts.DeletedAt, &cost); err != nil {
		t.Fatalf("read tombstone: %v", err)
	}
	if batchID.Valid {
		ts.BatchID = &batchID.V
	}
	if cost.Valid {
		ts.CostMicroUSD = &cost.V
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

// CategoryRows returns every row of categories of the database at path, every user's, deleted ones
// included, every column of it, as one text line each, by id, read only: no store function answers
// a deleted category (tests of its tombstone, manage-categories design D7).
func CategoryRows(t testing.TB, path string) []string {
	t.Helper()
	ctx := context.Background()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(ctx, `SELECT * FROM categories ORDER BY id`)
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	columns, err := rows.Columns()
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	var lines []string
	for rows.Next() {
		values, pointers := make([]any, len(columns)), make([]any, len(columns))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			t.Fatalf("read categories: %v", err)
		}
		cells := make([]string, len(columns))
		for i, column := range columns {
			cells[i] = fmt.Sprintf("%s=%#v", column, values[i])
		}
		lines = append(lines, strings.Join(cells, ", "))
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read categories: %v", err)
	}
	return lines
}

// RivalCategory makes every later write of a category of userID named name first insert a rival
// of the same normalised name under the same parent, by triggers of the database at path: the
// write then meets the unique index categories_user_parent_name, which the checks of the store,
// made in the same transaction, leave no other way to reach (manage-categories design D4).
func RivalCategory(t testing.TB, path, userID, name string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statements below are committed when Exec returns
	for _, event := range []string{"INSERT", "UPDATE"} {
		if _, err := db.ExecContext(context.Background(),
			`CREATE TRIGGER storetest_rival_`+event+` BEFORE `+event+` ON categories
			 WHEN NEW.user_id = `+quoted(t, userID)+` AND NEW.name = `+quoted(t, name)+`
			 BEGIN
			   INSERT INTO categories (user_id, name, name_key, parent_id, status, created_at, updated_at, change_seq)
			   VALUES (NEW.user_id, 'rival', NEW.name_key, NEW.parent_id, 'active', NEW.updated_at, NEW.updated_at, NEW.change_seq);
			 END`); err != nil {
			t.Fatalf("rival category: %v", err)
		}
	}
}
