package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// readingGesturesVersion is the number of *_reading_gestures.sql: the one place of this file to
// change when the migration is renumbered (with latestVersion, for the whole package).
const readingGesturesVersion = 29

// TestMigrationReadingGestures checks the migration of the swipe setting of « À lire »
// (reading-gestures design D2), on the pinned driver.
func TestMigrationReadingGestures(t *testing.T) {
	t.Parallel()
	const checkRefused = "CHECK constraint failed"

	// before is a database just before the migration: the editions of beforeEditionText, and a swipe
	// setting of the editions of the user.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, readingGesturesVersion-1)
		if _, err := rawDB(t, path).ExecContext(t.Context(),
			`INSERT INTO edition_gestures (user_id, right_action, left_action) VALUES (?, 'keep', 'follow')`, seed.UserID); err != nil {
			t.Fatalf("seed a swipe setting of the editions: %v", err)
		}
		return seed, path
	}

	t.Run("adds the table and changes nothing else, the sequence included", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, readingGesturesVersion)
		db = rawDB(t, path)
		if got := dumpRows(t, db); !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		var rows int
		if err := db.QueryRowContext(t.Context(), `SELECT count(*) FROM item_gestures`).Scan(&rows); err != nil || rows != 0 {
			t.Errorf("item_gestures holds %d rows, %v; want it empty: every user keeps the defaults", rows, err)
		}
		if got := storetest.MigrationVersion(t, path); got != readingGesturesVersion {
			t.Errorf("version = %d, want %d", got, readingGesturesVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("an unknown action is refused on each side", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, readingGesturesVersion)
		db := rawDB(t, path)
		const gestures = `INSERT INTO item_gestures (user_id, right_action, left_action) VALUES (?, ?, ?)`
		// keep and dismiss are actions of the editions, not of « À lire ».
		for _, pair := range [][2]string{{"keep", "none"}, {"read", "keep"}, {"dismiss", "pin"}, {"Read", "pin"}, {"", "none"}} {
			if _, err := db.ExecContext(t.Context(), gestures, seed.UserID, pair[0], pair[1]); err == nil || !strings.Contains(err.Error(), checkRefused) {
				t.Errorf("actions %v: %v, want them refused", pair, err)
			}
		}
		for _, action := range []string{"read", "pin", "annotate", "correct", "none"} {
			if _, err := db.ExecContext(t.Context(), gestures+` ON CONFLICT (user_id) DO UPDATE SET right_action = excluded.right_action, left_action = excluded.left_action`,
				seed.UserID, action, action); err != nil {
				t.Errorf("the action %s: %v", action, err)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, readingGesturesVersion)
		applied, err := store.MigrateFirstForTest(t, path, readingGesturesVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
