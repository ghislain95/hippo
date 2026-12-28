package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// itemTitleVersion is the number of *_item_title.sql: the one place of this file to change when the
// migration is renumbered (with latestVersion, for the whole package).
const itemTitleVersion = 40

// titleColumn ends the row of an item that was there before the migration.
const titleColumn = ", given_title=<nil>"

// TestMigrationItemTitle checks the migration of the title that Hippo gave to an item whose user wrote
// their own (item-title design D1), on the pinned driver.
func TestMigrationItemTitle(t *testing.T) {
	t.Parallel()

	t.Run("The update of the titles brings no item again", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, itemTitleVersion-1)
		db := rawDB(t, path)
		want, sequence, triggers := dumpRows(t, db), sequenceOf(t, db), indexTriggers(t, db)

		storetest.CreateAtVersion(t, path, itemTitleVersion)

		db = rawDB(t, path)
		got, items := dumpRows(t, db), 0
		for i, line := range got {
			if strings.HasPrefix(line, "items: ") {
				items++
				got[i] = strings.TrimSuffix(line, titleColumn)
				if got[i] == line {
					t.Errorf("an item without the empty column: %s", line)
				}
			}
		}
		if !slices.Equal(got, want) || items != len(seed.ItemIDs) { // change_seq and updated_at included
			t.Errorf("rows changed by the migration, %d items:\nbefore %v\nafter  %v", items, want, got)
		}
		for name, text := range indexTriggers(t, db) {
			if triggers[name] != text {
				t.Errorf("trigger %s changed: the search would read the title of Hippo", name)
			}
		}
		if got := storetest.MigrationVersion(t, path); got != itemTitleVersion {
			t.Errorf("version = %d, want %d", got, itemTitleVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}

		st := storetest.OpenAt(t, path, time.Now) // the backend starts with the update
		page, err := st.ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
		assertIndexExact(t, st, path)
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, itemTitleVersion)
		applied, err := store.MigrateFirstForTest(t, path, itemTitleVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
