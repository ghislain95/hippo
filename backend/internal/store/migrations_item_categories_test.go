package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// itemCategoriesVersion is the number of *_item_categories.sql: the one place of this file to
// change when the migration is renumbered (with latestVersion, for the whole package).
const itemCategoriesVersion = 34

// TestMigrationItemCategories checks the migration of the other categories of an item
// (secondary-categories design D1), on the pinned driver.
func TestMigrationItemCategories(t *testing.T) {
	t.Parallel()
	// before is a database just before the migration: the rows of version12, with an item of each
	// user filed in a category, the first of the user's under « Racine fictive » (901).
	before := func(t *testing.T) (store.Version6ForTest, string) {
		t.Helper()
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, itemCategoriesVersion-1)
		if _, err := rawDB(t, path).ExecContext(t.Context(),
			`UPDATE items SET category_id = 901 WHERE user_id = ? AND id = ?`, seed.UserID, seed.ItemIDs[0]); err != nil {
			t.Fatalf("file an item: %v", err)
		}
		return seed, path
	}

	t.Run("every row stays, change_seq included, and the table is empty", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		if !slices.ContainsFunc(want, func(line string) bool {
			return strings.HasPrefix(line, "items: ") && strings.Contains(line, "category_id=901")
		}) {
			t.Fatal("no item filed in the seed")
		}
		storetest.CreateAtVersion(t, path, itemCategoriesVersion)
		db = rawDB(t, path)
		if got := dumpRows(t, db); !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := tableNames(t, db); !slices.Contains(got, "item_categories") {
			t.Errorf("tables %v, want item_categories", got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: nothing is synced again", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != itemCategoriesVersion {
			t.Errorf("version = %d, want %d", got, itemCategoriesVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("a row that names a category or an item of another user is refused", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, itemCategoriesVersion)
		db := rawDB(t, path)
		const insert = `INSERT INTO item_categories (item_id, category_id, user_id) VALUES (?, ?, ?)`
		for _, c := range []struct {
			name       string
			categoryID int64
			userID     string
		}{
			{"the category of another user, as the user's", 905, seed.UserID},
			{"the category of another user, as theirs", 905, seed.OtherUserID},
			{"the user's own rows, as another user's", 902, seed.OtherUserID},
		} {
			if _, err := db.ExecContext(t.Context(), insert, seed.ItemIDs[0], c.categoryID, c.userID); err == nil ||
				!strings.Contains(err.Error(), "FOREIGN KEY constraint failed") {
				t.Errorf("%s: %v, want the foreign key to refuse it", c.name, err)
			}
		}
		if _, err := db.ExecContext(t.Context(), insert, seed.ItemIDs[0], 902, seed.UserID); err != nil {
			t.Errorf("a category of the user: %v", err)
		}
		if _, err := db.ExecContext(t.Context(), insert, seed.ItemIDs[0], 902, seed.UserID); err == nil {
			t.Error("the same category twice was accepted")
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, itemCategoriesVersion)
		applied, err := store.MigrateFirstForTest(t, path, itemCategoriesVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
