package store_test

import (
	"fmt"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version10 seeds a version-10 base: the version-9 seed (an extracted and a submitted link, a
// tag) migrated to 00010, with the extracted link analysed by SQL.
func version10(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version9(t)
	storetest.CreateAtVersion(t, path, 10)
	if _, err := rawDB(t, path).ExecContext(t.Context(),
		`UPDATE items SET status = 'analyzed', analyzed_at = '2026-12-01T02:00:00.000Z', title = 'An analysed page'
		 WHERE user_id = ? AND id = ?`, seed.UserID, seed.ItemIDs[0]); err != nil {
		t.Fatalf("seed analysed item: %v", err)
	}
	return seed, path
}

func TestMigrationReview(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	t.Run("creates an empty settings table and changes no existing row", func(t *testing.T) {
		seed, path := version10(t)
		before := dumpRows(t, rawDB(t, path))

		storetest.CreateAtVersion(t, path, 11)
		db := rawDB(t, path)
		var count int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM settings`).Scan(&count); err != nil {
			t.Fatalf("count settings: %v", err)
		}
		if count != 0 {
			t.Errorf("settings holds %d rows, want 0", count)
		}
		if after := dumpRows(t, db); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if !slices.ContainsFunc(before, func(line string) bool {
			return strings.Contains(line, seed.ItemIDs[0]) && strings.Contains(line, "2026-12-01T02:00:00.000Z")
		}) {
			t.Errorf("the dump holds no analysed item: %v", before)
		}
		if got := storetest.MigrationVersion(t, path); got != 11 {
			t.Errorf("version = %d, want 11", got)
		}
	})

	t.Run("settings is strict, keyed by user and key, and belongs to a user", func(t *testing.T) {
		seed, path := version10(t)
		db := store.MigrateOnlyForTest(t, path)
		insert := func(userID, key string, value any) error {
			_, err := db.ExecContext(ctx, `INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)`, userID, key, value)
			return err
		}
		for _, c := range []struct {
			what, userID, key string
			value             any
			refusal           string // "" when accepted
		}{
			{"a blob value", seed.UserID, "blob", []byte{1}, "cannot store BLOB value in TEXT column"},
			{"a null value", seed.UserID, "none", nil, "NOT NULL constraint failed"},
			{"an unknown user", "01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ", "a", "1", "FOREIGN KEY constraint failed"},
			{"a first value", seed.UserID, "a", "1", ""},
			{"the same key of the same user", seed.UserID, "a", "2", "UNIQUE constraint failed"},
			{"the same key of the other user", seed.OtherUserID, "a", "3", ""},
		} {
			err := insert(c.userID, c.key, c.value)
			switch {
			case c.refusal == "" && err != nil:
				t.Errorf("%s: %v, want accepted", c.what, err)
			case c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)):
				t.Errorf("%s: err = %v, want %q", c.what, err, c.refusal)
			}
		}
	})

	t.Run("creates the partial index on user, analysis date and id", func(t *testing.T) {
		_, path := version10(t)
		db := store.MigrateOnlyForTest(t, path)
		var sql string
		if err := db.QueryRowContext(ctx, `SELECT sql FROM sqlite_master WHERE type = 'index' AND name = 'items_user_analyzed'`).Scan(&sql); err != nil {
			t.Fatalf("read the index: %v", err)
		}
		if !strings.Contains(sql, "(user_id, analyzed_at, id) WHERE analyzed_at IS NOT NULL") {
			t.Errorf("items_user_analyzed is %q", sql)
		}
	})

	t.Run("the migrations are numbered without a gap", func(t *testing.T) {
		names, err := filepath.Glob(filepath.Join("migrations", "*.sql"))
		if err != nil || len(names) < 11 {
			t.Fatalf("migrations = %v, %v; want 11 at least", names, err)
		}
		slices.Sort(names)
		for i, name := range names {
			if want := fmt.Sprintf("%05d_", i+1); !strings.HasPrefix(filepath.Base(name), want) {
				t.Errorf("migration %d is %s, want %s…", i+1, filepath.Base(name), want)
			}
		}
	})

	t.Run("an older binary opens a version 11 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 11)
		applied, err := store.MigrateFirstForTest(t, path, 10)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 10 migrations on a version-11 base = %v, %v; want nothing applied", applied, err)
		}
	})
}
