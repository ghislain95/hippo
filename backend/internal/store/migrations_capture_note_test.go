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

// TestMigrationCaptureNote checks the migration of what a capture note leaves out and adds (capture-note
// design D8), on the pinned driver.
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

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, captureNoteVersion)
		applied, err := store.MigrateFirstForTest(t, path, captureNoteVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
