package store_test

import (
	"context"
	"database/sql"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version11 seeds a version-11 base: the version-10 seed migrated to 00011, with a live root and
// its live subcategory (ids 901, 902), a proposed root (903), a deleted one that kept its content
// (904, as test fixtures wrote them) and a category of the other user (905).
func version11(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version10(t)
	storetest.CreateAtVersion(t, path, 11)
	db := rawDB(t, path)
	for _, c := range []struct {
		id              int64
		userID, name    string
		parentID        any
		status, deleted any
	}{
		{901, seed.UserID, "Racine fictive", nil, "active", nil},
		{902, seed.UserID, "Sous fictive", int64(901), "active", nil},
		{903, seed.UserID, "Proposée fictive", nil, "proposed", nil},
		{904, seed.UserID, "Supprimée fictive", nil, "active", "2026-11-20T10:00:00.000Z"},
		{905, seed.OtherUserID, "Racine fictive", nil, "active", nil},
	} {
		if _, err := db.ExecContext(t.Context(),
			`INSERT INTO categories (id, user_id, name, name_key, parent_id, status, created_at, updated_at, change_seq, deleted_at)
			 VALUES (?, ?, ?, ?, ?, ?, '2026-11-20T10:00:00.000Z', '2026-11-20T10:00:00.000Z', ?, ?)`,
			c.id, c.userID, c.name, strings.ToLower(c.name), c.parentID, c.status, 200+c.id, c.deleted); err != nil {
			t.Fatalf("seed category %d: %v", c.id, err)
		}
	}
	return seed, path
}

// sequenceOf is the modification sequence of the database behind db.
func sequenceOf(t *testing.T, db *sql.DB) int64 {
	t.Helper()
	var value int64
	if err := db.QueryRowContext(t.Context(), `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&value); err != nil {
		t.Fatalf("read sequence: %v", err)
	}
	return value
}

func TestMigrationCategories(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("adds a null column, changes no row and leaves the sequence", func(t *testing.T) {
		seed, path := version11(t)
		db := rawDB(t, path)
		before, sequence := dumpRows(t, db), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, 12)
		db = rawDB(t, path)
		after := dumpRows(t, db)
		categories := 0
		for i, line := range after {
			if !strings.HasPrefix(line, "categories: ") {
				continue
			}
			categories++
			trimmed, found := strings.CutSuffix(line, ", merged_into_id=<nil>")
			if !found {
				t.Errorf("a category without a null merged_into_id: %s", line)
			}
			after[i] = trimmed
		}
		slices.Sort(after)
		if !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if categories < 5 || !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.OtherUserID) }) {
			t.Errorf("the dump holds %d categories, want the 5 seeded at least", categories)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != 12 {
			t.Errorf("version = %d, want 12", got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses a redirection on a live row, to itself and to an unknown id", func(t *testing.T) {
		_, path := version11(t)
		db := store.MigrateOnlyForTest(t, path)
		for _, c := range []struct {
			what    string
			id, to  int64
			refusal string // "" when accepted
		}{
			{"a live row", 903, 901, "CHECK constraint failed"},
			{"to itself", 904, 904, "CHECK constraint failed"},
			{"to an unknown id", 904, 99999, "FOREIGN KEY constraint failed"},
			{"a deleted row to a live one", 904, 903, ""},
		} {
			_, err := db.ExecContext(ctx, `UPDATE categories SET merged_into_id = ? WHERE id = ?`, c.to, c.id)
			switch {
			case c.refusal == "" && err != nil:
				t.Errorf("%s: %v, want accepted", c.what, err)
			case c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)):
				t.Errorf("%s: err = %v, want %q", c.what, err, c.refusal)
			}
		}
		// The target of a redirection cannot go while it is referenced.
		if _, err := db.ExecContext(ctx, `DELETE FROM categories WHERE id = 903`); err == nil ||
			!strings.Contains(err.Error(), "FOREIGN KEY constraint failed") {
			t.Errorf("delete a referenced target: err = %v, want a foreign key refusal", err)
		}
	})

	t.Run("an older binary opens a version 12 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 12)
		applied, err := store.MigrateFirstForTest(t, path, 11)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 11 migrations on a version-12 base = %v, %v; want nothing applied", applied, err)
		}
	})
}
