package store_test

import (
	"path/filepath"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// celebratedHundredVersion is the number of *_celebrated_hundred.sql: the one place of this file to
// change when the migration is renumbered (with latestVersion, and beforeHundreds of storetest).
const celebratedHundredVersion = 39

// without returns the lines that are not among those of other, both sorted.
func without(lines, other []string) []string {
	return slices.DeleteFunc(slices.Clone(lines), func(line string) bool {
		_, found := slices.BinarySearch(other, line)
		return found
	})
}

// TestMigrationCelebratedHundred checks the migration of the hundreds already reached (hundredth-item
// design D4), on the pinned driver.
func TestMigrationCelebratedHundred(t *testing.T) {
	t.Parallel()

	// migrated seeds a database of the version before with users of filed items each, applies the
	// migration, and checks that it adds the settings of want and changes nothing else.
	migrated := func(t *testing.T, filed []int, want map[int]string) (string, storetest.BeforeHundreds) {
		t.Helper()
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeHundreds(t, path, filed...)
		db := rawDB(t, path)
		rows := dumpRows(t, db)
		for i, value := range want {
			rows = append(rows, "settings: user_id="+seed.UserIDs[i]+", key=celebrated_hundred, value="+value)
		}
		slices.Sort(rows)

		storetest.CreateAtVersion(t, path, celebratedHundredVersion)

		db = rawDB(t, path)
		if got := dumpRows(t, db); !slices.Equal(got, rows) { // change_seq and updated_at included
			t.Errorf("the migration wrote %q, and lost or changed %q", without(got, rows), without(rows, got))
		}
		if got := sequenceOf(t, db); got != seed.Sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, seed.Sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != celebratedHundredVersion {
			t.Errorf("version = %d, want %d", got, celebratedHundredVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
		return path, seed
	}

	// The answers of the scenario are in internal/httpapi, TestHundredthItem.
	t.Run("The first review after the update is silent", func(t *testing.T) {
		path, seed := migrated(t, []int{104, 42}, map[int]string{0: "100"})
		st := startService(t, path)
		for _, userID := range seed.UserIDs {
			page, err := st.ReadSync(t.Context(), userID, store.SyncWindow{From: seed.Sequence, Limit: 100})
			if err != nil || len(page.Items) != 0 || page.Bound != seed.Sequence {
				t.Errorf("a sync from %d brings %d items up to %d (%v), want none", seed.Sequence, len(page.Items), page.Bound, err)
			}
		}
	})

	t.Run("each user has the hundred their own live filed items reached", func(t *testing.T) {
		migrated(t, []int{0, 99, 100, 199, 1250}, map[int]string{2: "100", 3: "100", 4: "1200"})
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, celebratedHundredVersion)
		applied, err := store.MigrateFirstForTest(t, path, celebratedHundredVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
