package store_test

import (
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// version12 seeds a version-12 base: the version-11 seed migrated to 00012, with a proposed
// content type (801) and a deleted one (802), and tags: a live one of the user (701) carried by
// the user's first item, a deleted one (702), and a live one of the other user (703).
func version12(t *testing.T) (store.Version6ForTest, string) {
	t.Helper()
	seed, path := version11(t)
	storetest.CreateAtVersion(t, path, 12)
	db := rawDB(t, path)
	statements := []struct {
		query string
		args  []any
	}{
		{`INSERT INTO content_types (id, key, name, status, has_template, proposal_reason, updated_at, change_seq)
		  VALUES (801, 'podcast', 'Podcast fictif', 'proposed', 0, 'Raison fictive', '2026-11-20T10:00:00.000Z', 601)`, nil},
		{`INSERT INTO content_types (id, key, name, status, has_template, updated_at, change_seq, deleted_at)
		  VALUES (802, 'audio', 'Audio fictif', 'proposed', 0, '2026-11-20T10:00:00.000Z', 602, '2026-11-21T10:00:00.000Z')`, nil},
		{
			`INSERT INTO tags (id, user_id, name, updated_at, change_seq) VALUES (701, ?, 'golang', '2026-11-20T10:00:00.000Z', 603)`,
			[]any{seed.UserID},
		},
		{`INSERT INTO tags (id, user_id, name, updated_at, change_seq, deleted_at)
		  VALUES (702, ?, 'vieux', '2026-11-20T10:00:00.000Z', 604, '2026-11-21T10:00:00.000Z')`, []any{seed.UserID}},
		{
			`INSERT INTO tags (id, user_id, name, updated_at, change_seq) VALUES (703, ?, 'jardin', '2026-11-20T10:00:00.000Z', 605)`,
			[]any{seed.OtherUserID},
		},
		{`INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, 701, ?)`, []any{seed.ItemIDs[0], seed.UserID}},
		{`UPDATE sync_sequence SET value = 605 WHERE id = 1`, nil},
	}
	for _, s := range statements {
		if _, err := db.ExecContext(t.Context(), s.query, s.args...); err != nil {
			t.Fatalf("seed version 12: %v", err)
		}
	}
	return seed, path
}

func TestMigrationTypesAndTags(t *testing.T) {
	t.Parallel()
	ctx := t.Context()

	t.Run("adds null columns and an empty table, changes no row and leaves the sequence", func(t *testing.T) {
		seed, path := version12(t)
		db := rawDB(t, path)
		before, sequence := dumpRows(t, db), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, 13)
		db = rawDB(t, path)
		after := dumpRows(t, db)
		redirected := 0
		for i, line := range after {
			if !strings.HasPrefix(line, "content_types: ") && !strings.HasPrefix(line, "tags: ") {
				continue
			}
			trimmed, found := strings.CutSuffix(line, ", merged_into_id=<nil>")
			if !found {
				t.Errorf("a row without a null merged_into_id: %s", line)
			}
			redirected++
			after[i] = trimmed
		}
		slices.Sort(after)
		if !slices.Equal(before, after) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", before, after)
		}
		if redirected < 7+2+3 || !slices.ContainsFunc(before, func(line string) bool { return strings.Contains(line, seed.OtherUserID) }) {
			t.Errorf("the dump holds %d types and tags, want the 12 seeded at least", redirected)
		}
		var formerNames int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM tag_former_names`).Scan(&formerNames); err != nil || formerNames != 0 {
			t.Errorf("tag_former_names holds %d rows (%v), want an empty table", formerNames, err)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if got := storetest.MigrationVersion(t, path); got != 13 {
			t.Errorf("version = %d, want 13", got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})

	t.Run("refuses a redirection on a live row, to itself and to an unknown id", func(t *testing.T) {
		_, path := version12(t)
		db := store.MigrateOnlyForTest(t, path)
		for _, c := range []struct {
			what, table string
			id, to      int64
			refusal     string // "" when accepted
		}{
			{"a live type", "content_types", 801, 1, "CHECK constraint failed"},
			{"a type to itself", "content_types", 802, 802, "CHECK constraint failed"},
			{"a type to an unknown id", "content_types", 802, 99999, "FOREIGN KEY constraint failed"},
			{"a merged type to a live one", "content_types", 802, 801, ""},
			{"a live tag", "tags", 701, 702, "CHECK constraint failed"},
			{"a tag to itself", "tags", 702, 702, "CHECK constraint failed"},
			{"a tag to an unknown id", "tags", 702, 99999, "FOREIGN KEY constraint failed"},
			{"a merged tag to a live one", "tags", 702, 701, ""},
		} {
			_, err := db.ExecContext(ctx, `UPDATE `+c.table+` SET merged_into_id = ? WHERE id = ?`, c.to, c.id)
			switch {
			case c.refusal == "" && err != nil:
				t.Errorf("%s: %v, want accepted", c.what, err)
			case c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)):
				t.Errorf("%s: err = %v, want %q", c.what, err, c.refusal)
			}
		}
		// The target of a redirection cannot go while it is referenced.
		for _, statement := range []string{`DELETE FROM content_types WHERE id = 801`, `DELETE FROM tags WHERE id = 701`} {
			if _, err := db.ExecContext(ctx, statement); err == nil || !strings.Contains(err.Error(), "FOREIGN KEY constraint failed") {
				t.Errorf("%s: err = %v, want a foreign key refusal", statement, err)
			}
		}
	})

	t.Run("a former name refers to a tag of the same user only", func(t *testing.T) {
		seed, path := version12(t)
		db := store.MigrateOnlyForTest(t, path)
		for _, c := range []struct {
			what    string
			userID  string
			name    string
			tagID   int64
			refusal string
		}{
			{"the user's tag", seed.UserID, "go", 701, ""},
			{"another user's tag", seed.UserID, "jardin-secret", 703, "FOREIGN KEY constraint failed"},
			{"an unknown tag", seed.UserID, "inconnu", 99999, "FOREIGN KEY constraint failed"},
			{"an empty name", seed.UserID, "", 701, "CHECK constraint failed"},
			{"the same name again", seed.UserID, "go", 701, "UNIQUE constraint failed"},
		} {
			_, err := db.ExecContext(ctx, `INSERT INTO tag_former_names (user_id, name, tag_id, recorded_at)
				VALUES (?, ?, ?, '2026-12-04T10:00:00.000Z')`, c.userID, c.name, c.tagID)
			switch {
			case c.refusal == "" && err != nil:
				t.Errorf("%s: %v, want accepted", c.what, err)
			case c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)):
				t.Errorf("%s: err = %v, want %q", c.what, err, c.refusal)
			}
		}
	})

	t.Run("an older binary opens a version 13 base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, 13)
		applied, err := store.MigrateFirstForTest(t, path, 12)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up with the first 12 migrations on a version-13 base = %v, %v; want nothing applied", applied, err)
		}
	})
}
