package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version9 seeds a version-9 base: the version-8 seed (items, a tag), migrated to 00009, with
// the sequence moved off its start so that an unchanged value proves something.
func version9(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version8(t)
	storetest.CreateAtVersion(t, path, 9)
	if _, err := rawDB(t, path).ExecContext(t.Context(), `UPDATE sync_sequence SET value = 4242 WHERE id = 1`); err != nil {
		t.Fatalf("move the sequence: %v", err)
	}
	return seed, path
}

func TestMigrationEditAndDelete(t *testing.T) {
	t.Parallel()
	t.Run("adds a zero purge horizon and keeps the sequence", func(t *testing.T) {
		_, path := version9(t)
		// Up to 00010 only: 00014 advances the sequence for the categories whose displayed colour
		// it changes (category-palette).
		storetest.CreateAtVersion(t, path, 10)
		db := rawDB(t, path)
		var value, purged int64
		if err := db.QueryRowContext(t.Context(), `SELECT value, purged_through FROM sync_sequence WHERE id = 1`).Scan(&value, &purged); err != nil {
			t.Fatalf("read sync_sequence: %v", err)
		}
		if value != 4242 || purged != 0 {
			t.Errorf("sync_sequence = value %d, purged_through %d; want 4242, 0", value, purged)
		}
	})

	t.Run("adds a null reading date to the existing items and changes no other row", func(t *testing.T) {
		seed, path := version9(t)
		before := dumpRows(t, rawDB(t, path))
		// Up to 00010 only: later migrations add columns of their own (00012).
		storetest.CreateAtVersion(t, path, 10)
		db := rawDB(t, path)
		var withDate int
		if err := db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM items WHERE read_progress_at IS NOT NULL`).Scan(&withDate); err != nil {
			t.Fatalf("read items: %v", err)
		}
		if withDate != 0 {
			t.Errorf("%d items have a read_progress_at, want none", withDate)
		}
		// The new columns aside, every row is as it was.
		after := dumpRows(t, db)
		strip := func(lines []string) []string {
			out := make([]string, 0, len(lines))
			for _, line := range lines {
				line = strings.ReplaceAll(line, ", read_progress_at=<nil>", "")
				line = strings.ReplaceAll(line, ", purged_through=0", "")
				out = append(out, line)
			}
			slices.Sort(out)
			return out
		}
		if !slices.Equal(before, strip(after)) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.ItemIDs[0]) }) {
			t.Errorf("the dump holds no seeded item: %v", before)
		}
	})

	t.Run("the purge horizon is never null", func(t *testing.T) {
		_, path := version9(t)
		db := store.MigrateOnlyForTest(t, path)
		if _, err := db.ExecContext(t.Context(), `UPDATE sync_sequence SET purged_through = NULL WHERE id = 1`); err == nil {
			t.Error("a NULL purged_through was accepted, want a NOT NULL refusal")
		}
	})

	t.Run("the version is 10", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 10)
		if got := storetest.MigrationVersion(t, path); got != 10 {
			t.Errorf("version = %d, want 10", got)
		}
	})
}
