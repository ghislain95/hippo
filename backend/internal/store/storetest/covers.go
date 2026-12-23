package storetest

import (
	"context"
	"database/sql"
	"errors"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// CoverRow is the row of item_covers of an item: how the looks for its cover ended (RG-147).
type CoverRow struct {
	Outcome string
	Tries   int
	Path    string // "" without cover
}

// Cover reads, read-only, the row of the cover of the item itemID of userID, nil when it was never
// looked for: the store answers the covers kept only.
func Cover(t testing.TB, path, userID, itemID string) *CoverRow {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var row CoverRow
	err := db.QueryRowContext(context.Background(),
		`SELECT outcome, tries, COALESCE(path, '') FROM item_covers WHERE user_id = ? AND item_id = ?`, userID, itemID).
		Scan(&row.Outcome, &row.Tries, &row.Path)
	if errors.Is(err, sql.ErrNoRows) {
		return nil
	}
	if err != nil {
		t.Fatalf("read the cover of an item: %v", err)
	}
	return &row
}

// ForgetCovers deletes, by SQL, every row of item_covers: the items are then as before the update that
// brought the covers, never looked at. The files of the covers kept are left to the caller.
func ForgetCovers(t testing.TB, path string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(), `DELETE FROM item_covers`); err != nil {
		t.Fatalf("forget the covers: %v", err)
	}
}

// GiveCover gives, through the store, a cover of 800 × 533 to the extracted link itemID of userID, and
// returns it: its file, at Path under the assets directory, is written by the caller that needs it.
func GiveCover(t testing.TB, st *store.Store, userID, itemID string) store.NewCover {
	t.Helper()
	id, err := st.NewID()
	if err != nil {
		t.Fatalf("NewID: %v", err)
	}
	cover := store.NewCover{ID: id, Path: userID + "/" + id + ".jpg", Width: 800, Height: 533, SizeBytes: 60_000}
	if kept, err := st.KeepCover(context.Background(), userID, itemID, cover); err != nil || !kept {
		t.Fatalf("KeepCover = %t, %v", kept, err)
	}
	return cover
}
