package store_test

import (
	"maps"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestMigrationCategoryPosition follows the requirement « A category has a position among its
// siblings » of openspec/changes/category-order/specs/category-management/spec.md on a database
// migrated from version 17 to 00018_category_position.sql.
func TestMigrationCategoryPosition(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	t.Run("An existing database gives no position", func(t *testing.T) {
		v := newVersion15(t)
		v.add(t, 910, v.next, "Cuisine", 0, "active", otherSeededAt)
		v.bury(t, v.ids["Lille"], 0)
		storetest.CreateAtVersion(t, v.path, 17)
		before, rows := columnsByID(t, v.db), dumpRows(t, v.db)
		sequence, purged := sequenceRow(t, v.db)
		epoch := storetest.DatabaseEpoch(t, v.path)

		db := upToDescriptions(t, v.path)
		if value, horizon := sequenceRow(t, db); value != sequence || horizon != purged {
			t.Errorf("sync_sequence = %d, purged_through %d; want %d, %d unchanged", value, horizon, sequence, purged)
		}
		if got := storetest.DatabaseEpoch(t, v.path); got != epoch {
			t.Errorf("epoch = %q, want %q unchanged: the tokens would be refused", got, epoch)
		}
		after, afterRows := columnsByID(t, db), dumpRows(t, db)
		// The sync gives what *_analysis_subjects.sql described, run too, and nothing of the positions.
		described := map[string]int{v.owner: 15 - 1, v.next: 0}
		st := startService(t, v.path)
		for userID, want := range map[string]int{v.owner: 24 - 1 + 3, v.next: 2} {
			listed := listedByID(t, st, userID)
			if len(listed) != want {
				t.Errorf("%d categories listed, want %d", len(listed), want)
			}
			for id, c := range listed {
				if c.Position != nil {
					t.Errorf("category %d has the position %d, want none", id, *c.Position)
				}
			}
			page, err := st.ReadSync(ctx, userID, store.SyncWindow{From: sequence, Limit: 500})
			if err != nil {
				t.Fatalf("ReadSync: %v", err)
			}
			if n := len(page.Items) + len(page.Tags) + len(page.Tombstones); n != 0 || page.More ||
				len(page.Categories) != described[userID] || len(page.ContentTypes) != 7 {
				t.Errorf("a sync from before the migration answers %d categories, %d types, %d other rows, more %t; want %d, 7 and none",
					len(page.Categories), len(page.ContentTypes), n, page.More, described[userID])
			}
		}
		if len(after) != len(before) {
			t.Errorf("%d categories, want %d", len(after), len(before))
		}
		for id := range before {
			before[id]["position"] = "<nil>"
			if !maps.Equal(before[id], after[id]) {
				t.Errorf("category %d:\nwant %v\ngot  %v", id, before[id], after[id])
			}
		}
		others := func(lines []string) []string {
			return slices.DeleteFunc(lines, func(line string) bool { return strings.HasPrefix(line, "categories: ") })
		}
		if want, got := others(rows), others(withoutNewColumns(afterRows)); !slices.Equal(want, got) {
			t.Errorf("rows of other tables changed:\nbefore %v\nafter  %v", want, got)
		}
		if got := storetest.MigrationVersion(t, v.path); got != latestVersion {
			t.Errorf("version = %d, want %d", got, latestVersion)
		}
	})

	t.Run("the base refuses a position below 1", func(t *testing.T) {
		v := newVersion15(t)
		startService(t, v.path)
		db := rawDB(t, v.path)
		for _, position := range []int{0, -1} {
			if _, err := db.ExecContext(ctx, `UPDATE categories SET position = ? WHERE id = ?`, position, v.ids["Dev"]); err == nil {
				t.Errorf("the position %d is accepted", position)
			}
		}
	})

	t.Run("an older binary opens a version 18 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 18)
		applied, err := store.MigrateFirstForTest(t, path, 17)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 17 migrations on a version-18 base = %v, %v; want nothing applied", applied, err)
		}
	})
}
