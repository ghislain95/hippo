package store_test

import (
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// migrationNamed is the number of the migration *_<name>.sql, read from its file: the migration may
// be renumbered before it is merged.
func migrationNamed(t *testing.T, name string) int64 {
	t.Helper()
	files, err := filepath.Glob(filepath.Join("migrations", "*_"+name+".sql"))
	if err != nil || len(files) != 1 {
		t.Fatalf("migration %s: files %v, %v; want one", name, files, err)
	}
	number, _, _ := strings.Cut(filepath.Base(files[0]), "_")
	version, err := strconv.ParseInt(number, 10, 64)
	if err != nil {
		t.Fatalf("migration %s: %v", name, err)
	}
	return version
}

// TestMigrationShoppingList checks the migration of the shopping list (shopping-list design D1).
func TestMigrationShoppingList(t *testing.T) {
	t.Parallel()
	version := migrationNamed(t, "shopping_list")

	t.Run("adds two empty tables and changes no row", func(t *testing.T) {
		_, path := beforeEditionText(t)
		storetest.CreateAtVersion(t, path, version-1)
		db := rawDB(t, path)
		before, tables := dumpRows(t, db), tableNames(t, db)

		storetest.CreateAtVersion(t, path, version)

		db = rawDB(t, path)
		if after := dumpRows(t, db); len(before) == 0 || !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		added := slices.DeleteFunc(tableNames(t, db), func(name string) bool { return slices.Contains(tables, name) })
		if !slices.Equal(added, []string{"shopping_change_ids", "shopping_lines"}) {
			t.Errorf("tables added %v, want the two of the list", added)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("the base refuses a line that is half of a recipe, a factor of 0 and another user", func(t *testing.T) {
		seed, path := beforeEditionText(t)
		storetest.CreateAtVersion(t, path, version)
		db := rawDB(t, path)
		// The columns are item_id, recipe_title, portions, factor, quantity and ticked.
		insert := func(userID, id, values string) error {
			_, err := db.ExecContext(t.Context(), `INSERT INTO shopping_lines (user_id, id, name, item_id, recipe_title, portions, factor, quantity, ticked)
				VALUES (?, ?, 'épinards', `+values+`)`, userID, id) // values written below
			return err
		}
		for i, values := range []string{"'r', 'Palak', 6, 1.5, '300 g', 0", "'r', 'Palak', NULL, 2, NULL, 1", "NULL, NULL, NULL, NULL, NULL, 0"} {
			if err := insert(seed.UserID, "accepted"+strconv.Itoa(i), values); err != nil {
				t.Errorf("%s: %v", values, err)
			}
		}
		if err := insert(seed.OtherUserID, "accepted0", "NULL, NULL, NULL, NULL, NULL, 0"); err != nil {
			t.Errorf("the same id for another user: %v", err)
		}
		const checkRefused = "CHECK constraint failed"
		for _, c := range []struct{ userID, id, values, want string }{
			{seed.UserID, "accepted0", "NULL, NULL, NULL, NULL, NULL, 0", "UNIQUE constraint failed"},
			{"nobody", "a", "NULL, NULL, NULL, NULL, NULL, 0", "FOREIGN KEY constraint failed"},
			{seed.UserID, "a", "NULL, 'Palak', NULL, NULL, NULL, 0", checkRefused},
			{seed.UserID, "a", "'r', NULL, NULL, 1, NULL, 0", checkRefused},
			{seed.UserID, "a", "'r', 'Palak', 6, NULL, NULL, 0", checkRefused},
			{seed.UserID, "a", "NULL, NULL, 6, NULL, NULL, 0", checkRefused},
			{seed.UserID, "a", "NULL, NULL, NULL, NULL, '300 g', 0", checkRefused},
			{seed.UserID, "a", "'r', 'Palak', 6, 0, NULL, 0", checkRefused},
			{seed.UserID, "a", "'r', 'Palak', 0, 1, NULL, 0", checkRefused},
			{seed.UserID, "a", "'r', 'Palak', 6, 1, NULL, 2", checkRefused},
		} {
			if err := insert(c.userID, c.id, c.values); err == nil || !strings.Contains(err.Error(), c.want) {
				t.Errorf("%s: %v, want %s", c.values, err, c.want)
			}
		}
	})
}
