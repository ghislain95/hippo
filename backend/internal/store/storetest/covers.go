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

// GiveCover gives, through the store, a cover of 800 × 533 to the extracted item itemID of userID, and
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

// RefuseCovers makes the database at path refuse, by a trigger, the rows of item_covers of the item itemID
// whose outcome is outcome, until allow is called; "" stands for every item, or every outcome.
func RefuseCovers(t testing.TB, path, itemID, outcome string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_covers"
	when := "1"
	if itemID != "" {
		when += " AND NEW.item_id = " + quoted(t, itemID)
	}
	if outcome != "" {
		when += " AND NEW.outcome = " + quoted(t, outcome)
	}
	refuseOn(t, path, "INSERT", "item_covers", name, when) // before the conflict of an upsert too
	return func() {
		t.Helper()
		ExecWithoutSequence(t, path, `DROP TRIGGER `+name)
	}
}

// AddAsset adds, by SQL, the image id at path to the item itemID of userID: a capture makes one image, the
// tables admit several.
func AddAsset(t testing.TB, dbPath, userID, itemID, id, path string) {
	t.Helper()
	db := openForWrite(t, dbPath)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO assets (id, item_id, user_id, path, mime_type, size_bytes, created_at) VALUES (?, ?, ?, ?, 'image/png', 1, '2026-12-24T10:00:00.000Z')`,
		id, itemID, userID, path); err != nil {
		t.Fatalf("add an image: %v", err)
	}
}
