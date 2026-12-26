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

// captureNoteVersion is the number of *_capture_note.sql: the one place of this file to change when the
// migration is renumbered (with latestVersion, for the whole package).
const captureNoteVersion = 38

// noteColumns ends the row of an item that was there before the migration.
const noteColumns = ", note_left_out=<nil>, note_added=<nil>"

// TestMigrationCaptureNote checks the migration of what a capture note leaves out, adds and asks for
// (capture-note design D8, D15), on the pinned driver.
func TestMigrationCaptureNote(t *testing.T) {
	t.Parallel()

	t.Run("The update of the capture notes brings no item again", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, captureNoteVersion-1)
		db := rawDB(t, path)
		for _, id := range seed.ItemIDs { // analysed, each with its capture note
			if _, err := db.ExecContext(t.Context(),
				`UPDATE items SET status = 'analyzed', batch_id = NULL, user_note = 'sans le bootcamp', analyzed_at = updated_at,
				   fiche_json = '{"template":"tip"}', search_text = 'Un sourdough fictif' WHERE user_id = ? AND id = ?`,
				seed.UserID, id); err != nil {
				t.Fatalf("give the item a fiche: %v", err)
			}
		}
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		triggers := indexTriggers(t, db)

		storetest.CreateAtVersion(t, path, captureNoteVersion)

		db = rawDB(t, path)
		got, items := dumpRows(t, db), 0
		for i, line := range got {
			if strings.HasPrefix(line, "items: ") {
				items++
				got[i] = strings.TrimSuffix(line, noteColumns)
				if got[i] == line {
					t.Errorf("an item without the two empty columns: %s", line)
				}
			}
		}
		if !slices.Equal(got, want) || items != len(seed.ItemIDs) { // change_seq and updated_at included
			t.Errorf("rows changed by the migration, %d items:\nbefore %v\nafter  %v", items, want, got)
		}
		for name, text := range indexTriggers(t, db) {
			if triggers[name] != text {
				t.Errorf("trigger %s changed: the search would read the two texts", name)
			}
		}
		if got := storetest.MigrationVersion(t, path); got != captureNoteVersion {
			t.Errorf("version = %d, want %d", got, captureNoteVersion)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}

		st := storetest.OpenAt(t, path, time.Now) // the backend starts with the update
		page, err := st.ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
		assertMatch(t, st, `"sourdough"* AND "bootcamp"*`, seed.ItemIDs...)
		assertIndexExact(t, st, path)
	})

	t.Run("The update of the requests brings no item again", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, captureNoteVersion-1)
		db := rawDB(t, path)
		for _, id := range seed.ItemIDs { // analysed, each with its note, what the web gave it, a search and a comparison
			for _, write := range []string{
				`UPDATE items SET status = 'analyzed', batch_id = NULL, user_note = 'cherche le prix', analyzed_at = updated_at,
				   fiche_json = '{"template":"tip"}', web_supplement = '{"sentences":[]}', web_text = 'Un quokka fictif' WHERE user_id = ?1 AND id = ?2`,
				`INSERT INTO web_calls (user_id, item_id, analyzed_at, model, cost_usd, created_at)
				 VALUES (?1, ?2, '2026-12-22T10:00:00.000Z', 'claude-test', 0.02, '2026-12-22T10:00:00.000Z')`,
				`INSERT INTO comparison_calls (user_id, item_id, analyzed_at, other_id, model, cost_usd, created_at)
				 VALUES (?1, ?2, '2026-12-22T10:00:00.000Z', 'x', 'claude-test', 0.001, '2026-12-22T10:00:00.000Z')`,
			} {
				if _, err := db.ExecContext(t.Context(), write, seed.UserID, id); err != nil {
					t.Fatalf("give the item what it has: %v", err)
				}
			}
		}
		want, sequence := dumpRows(t, db), sequenceOf(t, db)

		storetest.CreateAtVersion(t, path, captureNoteVersion)

		db = rawDB(t, path)
		got, added := dumpRows(t, db), map[string]int{}
		for i, line := range got {
			// A call of before the update was asked by no note.
			for table, columns := range map[string]string{"items": noteColumns, "web_calls": ", asked=0", "comparison_calls": ", asked=0"} {
				if strings.HasPrefix(line, table+": ") && strings.HasSuffix(line, columns) {
					got[i], added[table] = strings.TrimSuffix(line, columns), added[table]+1
				}
			}
		}
		if !slices.Equal(got, want) { // change_seq and updated_at included, and no row in the two new tables
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		for _, table := range []string{"items", "web_calls", "comparison_calls"} {
			if added[table] != len(seed.ItemIDs) {
				t.Errorf("%d rows of %s with the new columns, want %d", added[table], table, len(seed.ItemIDs))
			}
		}
		if tables := tableNames(t, db); !slices.Contains(tables, "item_requests") || !slices.Contains(tables, "compared_fiches") {
			t.Errorf("tables %v, want item_requests and compared_fiches", tables)
		}
		st := storetest.OpenAt(t, path, time.Now) // the backend starts with the update
		page, err := st.ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
		assertMatch(t, st, `"quokka"*`, seed.ItemIDs...)
		assertIndexExact(t, st, path)
	})

	t.Run("a request is refused out of its kinds and its states, twice, or across two users", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, captureNoteVersion)
		db := rawDB(t, path)
		const theirs = "01JB8Z6Q4M1X2Y3Z4A5B6C7Z99"
		if _, err := db.ExecContext(t.Context(),
			`INSERT INTO items (id, user_id, kind, source, status, title, created_at, updated_at, change_seq)
			 VALUES (?, ?, 'link', 'share', 'queued', 'Une page fictive', '2026-12-22T09:00:00.000Z', '2026-12-22T09:00:00.000Z', 9000)`,
			theirs, seed.OtherUserID); err != nil {
			t.Fatalf("add an item of the other user: %v", err)
		}
		mine, second := seed.ItemIDs[0], seed.ItemIDs[1]
		const (
			request  = `INSERT INTO item_requests (user_id, item_id, kind, state, state_at, sentences) VALUES (?, ?, ?, ?, '2026-12-26T10:00:00.000Z', ?)`
			compared = `INSERT INTO compared_fiches (user_id, item_id, other_id, position, aspects) VALUES (?, ?, ?, 1, ?)`
			check    = "CHECK constraint failed"
			foreign  = "FOREIGN KEY constraint failed"
			unique   = "UNIQUE constraint failed"
		)
		for _, c := range []struct {
			name, query string
			args        []any
			refusal     string // "" when accepted
		}{
			{"an unknown kind", request, []any{seed.UserID, mine, "mail", "waiting", nil}, check},
			{"an unknown state", request, []any{seed.UserID, mine, "web", "maybe", nil}, check},
			{"sentences that are no JSON", request, []any{seed.UserID, mine, "web", "answered", "Fictor"}, check},
			{"a request of another user's item", request, []any{seed.UserID, theirs, "web", "waiting", nil}, foreign},
			{"a request", request, []any{seed.UserID, mine, "web", "waiting", nil}, ""},
			{"the same kind twice", request, []any{seed.UserID, mine, "web", "removed", nil}, unique},
			{"the other kind", request, []any{seed.UserID, mine, "compare", "no_fiche", nil}, ""},
			{"an item compared with itself", compared, []any{seed.UserID, mine, mine, "[]"}, check},
			{"aspects that are no JSON", compared, []any{seed.UserID, mine, second, "Prix"}, check},
			{"a fiche of another user", compared, []any{seed.UserID, mine, theirs, "[]"}, foreign},
			{"another user's item, as theirs", compared, []any{seed.OtherUserID, theirs, mine, "[]"}, foreign},
			{"a fiche compared", compared, []any{seed.UserID, mine, second, "[]"}, ""},
			{"the same fiche twice", compared, []any{seed.UserID, mine, second, "[]"}, unique},
		} {
			_, err := db.ExecContext(t.Context(), c.query, c.args...)
			if c.refusal == "" && err != nil || c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)) {
				t.Errorf("%s: %v, want %q", c.name, err, c.refusal)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, captureNoteVersion)
		applied, err := store.MigrateFirstForTest(t, path, captureNoteVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
