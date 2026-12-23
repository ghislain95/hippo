package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// itemCoversVersion is the number of *_item_covers.sql: the one place of this file to change when the
// migration is renumbered (with latestVersion, for the whole package).
const itemCoversVersion = 33

// TestMigrationItemCovers checks the migration of the covers (RG-147, item-covers design D1), on the
// pinned driver.
func TestMigrationItemCovers(t *testing.T) {
	t.Parallel()
	// before is a database just before the migration, with items of two users.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, itemCoversVersion-1)
		return seed, path
	}

	// The scenario runs from the capture to the sync in TestReadSyncCovers; here, no row and no
	// revision moves, so that no copy of the library has anything to load.
	t.Run("The update of the covers brings no item again", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, itemCoversVersion)
		db = rawDB(t, path)
		if got := dumpRows(t, db); !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		var rows int
		if err := db.QueryRowContext(t.Context(), `SELECT count(*) FROM item_covers`).Scan(&rows); err != nil || rows != 0 {
			t.Errorf("item_covers holds %d rows, %v; want it empty: every link is still to be looked at", rows, err)
		}
		if got := storetest.MigrationVersion(t, path); got != itemCoversVersion {
			t.Errorf("version = %d, want %d", got, itemCoversVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("a row that says two things is refused", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, itemCoversVersion)
		db := rawDB(t, path)
		var itemID string
		if err := db.QueryRowContext(t.Context(), `SELECT id FROM items WHERE user_id = ? LIMIT 1`, seed.UserID).Scan(&itemID); err != nil {
			t.Fatal(err)
		}
		const insert = `INSERT INTO item_covers (item_id, user_id, outcome, tries, looked_at, id, path, width, height, size_bytes)
			VALUES (?, ?, ?, ?, '2026-12-22T10:00:00.000Z', ?, ?, ?, ?, ?)`
		const id, file = "01JB8Z6Q4M1X2Y3Z4A5B6C7C01", "u/01JB8Z6Q4M1X2Y3Z4A5B6C7C01.jpg"
		const checkRefused, keyRefused = "CHECK constraint failed", "FOREIGN KEY constraint failed"
		for _, c := range []struct {
			name string
			args []any
			want string // "" when the row is accepted; every accepted row is removed after
		}{
			{"a cover", []any{itemID, seed.UserID, "kept", 1, id, file, 800, 533, 90_000}, ""},
			{"none", []any{itemID, seed.UserID, "none", 3, nil, nil, nil, nil, nil}, ""},
			{"later", []any{itemID, seed.UserID, "later", 2, nil, nil, nil, nil, nil}, ""},
			{"an unknown outcome", []any{itemID, seed.UserID, "lost", 1, nil, nil, nil, nil, nil}, checkRefused},
			{"a cover without file", []any{itemID, seed.UserID, "kept", 1, id, nil, 800, 533, 90_000}, checkRefused},
			{"a cover without id", []any{itemID, seed.UserID, "kept", 1, nil, file, 800, 533, 90_000}, checkRefused},
			{"a cover without size", []any{itemID, seed.UserID, "kept", 1, id, file, 800, 533, nil}, checkRefused},
			{"a cover of no pixel", []any{itemID, seed.UserID, "kept", 1, id, file, 0, 533, 90_000}, checkRefused},
			{"no cover, with a file", []any{itemID, seed.UserID, "none", 1, nil, file, nil, nil, nil}, checkRefused},
			{"no try", []any{itemID, seed.UserID, "none", 0, nil, nil, nil, nil, nil}, checkRefused},
			{"a fourth try", []any{itemID, seed.UserID, "none", 4, nil, nil, nil, nil, nil}, checkRefused},
			{"later after the third try", []any{itemID, seed.UserID, "later", 3, nil, nil, nil, nil, nil}, checkRefused},
			{"the cover of another user's item", []any{itemID, seed.OtherUserID, "none", 1, nil, nil, nil, nil, nil}, keyRefused},
		} {
			_, err := db.ExecContext(t.Context(), insert, c.args...)
			if c.want == "" && err != nil || c.want != "" && (err == nil || !strings.Contains(err.Error(), c.want)) {
				t.Errorf("%s: %v, want %q", c.name, err, c.want)
			}
			if _, err := db.ExecContext(t.Context(), `DELETE FROM item_covers`); err != nil {
				t.Fatal(err)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, itemCoversVersion)
		applied, err := store.MigrateFirstForTest(t, path, itemCoversVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
