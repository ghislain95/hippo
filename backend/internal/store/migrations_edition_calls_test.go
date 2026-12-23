package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editionCallsVersion is the number of *_edition_calls.sql: the one place of this file to change
// when the migration is renumbered (with latestVersion, for the whole package).
const editionCallsVersion = 19

// beforeEditionCalls is the version-16 seed migrated to the version just before the calls of the
// editions, with an edition of its user.
func beforeEditionCalls(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version16(t)
	storetest.CreateAtVersion(t, path, editionCallsVersion-1)
	if _, err := rawDB(t, path).ExecContext(t.Context(),
		`INSERT INTO editions (user_id, date, made_at, unread) VALUES (?, '2026-12-16', '2026-12-16T04:00:00.000Z', 0)`, seed.UserID); err != nil {
		t.Fatalf("seed edition: %v", err)
	}
	return seed, path
}

// TestMigrationEditionCalls checks the migration of the calls of the editions (news-writing
// design D4).
func TestMigrationEditionCalls(t *testing.T) {
	t.Parallel()
	t.Run("creates an empty edition_calls table and changes no existing row", func(t *testing.T) {
		_, path := beforeEditionCalls(t)
		db := rawDB(t, path)
		before, sequence := dumpRows(t, db), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, editionCallsVersion)

		db = rawDB(t, path)
		if !slices.Contains(tableNames(t, db), "edition_calls") || len(tableRows(t, db, "edition_calls")) != 0 {
			t.Error("want the empty table edition_calls")
		}
		if after := dumpRows(t, db); !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if !slices.ContainsFunc(before, func(line string) bool { return strings.HasPrefix(line, "editions:") }) {
			t.Errorf("the dump holds no edition: %v", before)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != editionCallsVersion {
			t.Errorf("version = %d, want %d", got, editionCallsVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses a call of nobody, of an unknown step or of a negative cost", func(t *testing.T) {
		seed, path := beforeEditionCalls(t)
		db := store.MigrateOnlyForTest(t, path)
		const insert = `INSERT INTO edition_calls (user_id, date, step, input_tokens, cost_usd, created_at)
			VALUES (?, '2026-12-16', ?, ?, ?, '2026-12-16T04:00:00.000Z')`
		for _, c := range []struct {
			what    string
			args    []any
			refusal string // "" when accepted
		}{
			{"a sorting of the general news", []any{seed.UserID, "sort_general", nil, 0.012}, ""},
			{"a sorting of the tech watch", []any{seed.UserID, "sort_tech", nil, 0.012}, ""},
			{"a writing of the general news", []any{seed.UserID, "write_general", nil, 0.013}, ""},
			{"a writing of the tech watch", []any{seed.UserID, "write_tech", 1200, 0.013}, ""},
			{"the same step again", []any{seed.UserID, "sort_general", nil, 0}, ""},
			{"a call of nobody", []any{"nobody", "sort_general", nil, 0.012}, "FOREIGN KEY constraint failed"},
			{"an unknown step", []any{seed.UserID, "sort_sport", nil, 0.012}, "CHECK constraint failed"},
			{"a negative cost", []any{seed.UserID, "sort_general", nil, -0.001}, "CHECK constraint failed"},
			{"a call without cost", []any{seed.UserID, "sort_general", nil, nil}, "NOT NULL constraint failed"},
			{"a text in input_tokens", []any{seed.UserID, "sort_general", "many", 0.012}, "cannot store TEXT value in INTEGER column"},
		} {
			_, err := db.ExecContext(t.Context(), insert, c.args...)
			wantRefusal(t, c.what, err, c.refusal)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, editionCallsVersion)
		applied, err := store.MigrateFirstForTest(t, path, editionCallsVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
