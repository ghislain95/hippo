package storetest

import (
	"context"
	"testing"
)

// Subjects returns the subjects kept of the item itemID of userID, in their order: no route gives them
// (RG-34).
func Subjects(t testing.TB, path, userID, itemID string) []string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT name FROM item_subjects WHERE user_id = ? AND item_id = ? ORDER BY position`, userID, itemID)
	if err != nil {
		t.Fatalf("read subjects: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var names []string
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			t.Fatalf("read subjects: %v", err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read subjects: %v", err)
	}
	return names
}

// WebQuestion returns the question to search kept of the item itemID of userID, nil for none: no route
// gives it (RG-34).
func WebQuestion(t testing.TB, path, userID, itemID string) *string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var question *string
	if err := db.QueryRowContext(context.Background(),
		`SELECT web_question FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&question); err != nil {
		t.Fatalf("read web question: %v", err)
	}
	return question
}
