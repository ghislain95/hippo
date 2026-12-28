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

// fichePassagesVersion is the number of *_fiche_passages.sql: the one place of this file to change when the
// migration is renumbered (with latestVersion, for the whole package).
const fichePassagesVersion = 41

// passagesColumns ends the row of an item that was there before the migration.
const passagesColumns = ", passages=<nil>, shown_text=<nil>"

// TestMigrationFichePassages checks the migration of what a user does to the passages of a fiche
// (fiche-passages design D1, D5), on the pinned driver.
func TestMigrationFichePassages(t *testing.T) {
	t.Parallel()

	t.Run("A library made before the passages is searched as before", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, fichePassagesVersion-1)
		db, id := rawDB(t, path), seed.ItemIDs[0]
		if _, err := db.ExecContext(t.Context(), `UPDATE items SET search_text = 'Un sourdough fictif' WHERE user_id = ? AND id = ?`,
			seed.UserID, id); err != nil {
			t.Fatalf("give the item a fiche: %v", err)
		}
		want, sequence, triggers := dumpRows(t, db), sequenceOf(t, db), indexTriggers(t, db)

		storetest.CreateAtVersion(t, path, fichePassagesVersion)

		db = rawDB(t, path)
		got, items := dumpRows(t, db), 0
		for i, line := range got {
			if strings.HasPrefix(line, "items: ") {
				items++
				got[i] = strings.TrimSuffix(line, passagesColumns)
				if got[i] == line {
					t.Errorf("an item without the empty columns: %s", line)
				}
			}
		}
		if !slices.Equal(got, want) || items != len(seed.ItemIDs) { // change_seq and updated_at included
			t.Errorf("rows changed by the migration, %d items:\nbefore %v\nafter  %v", items, want, got)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}

		// The triggers are those of before, but for the text they index.
		after := indexTriggers(t, db)
		if len(triggers) != 7 || len(after) != len(triggers) {
			t.Fatalf("%d triggers, %d before the migration; want 7", len(after), len(triggers))
		}
		for name, text := range triggers {
			if name == "items_fts_au" {
				text = strings.Replace(text, "OF title, search_text, web_text,", "OF title, search_text, shown_text, web_text,", 1)
				text = strings.Replace(text, "OR OLD.search_text IS NOT NEW.search_text",
					"OR OLD.search_text IS NOT NEW.search_text OR OLD.shown_text IS NOT NEW.shown_text", 1)
			}
			for _, row := range []string{"NEW", "i"} {
				text = strings.ReplaceAll(text, row+".title, "+row+".search_text || ", row+".title, COALESCE("+row+".shown_text, "+row+".search_text) || ")
			}
			if after[name] != text {
				t.Errorf("trigger %s:\n%s\nwant\n%s", name, after[name], text)
			}
			if name != "items_fts_ad" && !strings.Contains(after[name], "shown_text") {
				t.Errorf("trigger %s does not index the version of the user", name)
			}
		}

		st := storetest.OpenAt(t, path, time.Now) // the backend starts with the update
		assertMatch(t, st, `"sourdough"*`, id)
		found, err := st.ListItems(t.Context(), seed.UserID, store.ListQuery{Words: []string{"sourdough"}, Limit: 10})
		if err != nil || len(found) != 1 || found[0].ID != id {
			t.Errorf("search = %+v, %v; want the item", found, err)
		}
		page, err := st.ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
		assertIndexExact(t, st, path)
	})

	t.Run("passages that are no JSON are refused", func(t *testing.T) {
		seed, path := version12(t)
		storetest.CreateAtVersion(t, path, fichePassagesVersion)
		if _, err := rawDB(t, path).ExecContext(t.Context(), `UPDATE items SET passages = 'Orane' WHERE user_id = ? AND id = ?`,
			seed.UserID, seed.ItemIDs[0]); err == nil || !strings.Contains(err.Error(), "CHECK constraint failed") {
			t.Errorf("%v, want a refusal", err)
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, fichePassagesVersion)
		applied, err := store.MigrateFirstForTest(t, path, fichePassagesVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

// TestVersionOfTheUserInTheIndex writes the column by SQL: the index follows every write of shown_text,
// whoever makes it (fiche-passages design D5).
func TestVersionOfTheUserInTheIndex(t *testing.T) {
	t.Parallel()
	e := newTriggerEnv(t)
	froment := storetest.AddTag(t, e.path, e.userID, "froment")
	e.sequence, e.changeSeqs = store.SequenceForTest(t, e.st), store.ChangeSeqsForTest(t, e.st)
	wantOnly := func(t *testing.T, more string) {
		t.Helper()
		assertMatch(t, e.st, `"zanzibar"*`+more, e.itemID)
		assertMatch(t, e.st, `"samarcande"*`)
	}
	e.write(t, `UPDATE items SET search_text = 'Orane vient de Samarcande.', web_text = 'Orane est libre.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
	assertMatch(t, e.st, `"samarcande"*`, e.itemID)
	e.write(t, `UPDATE items SET shown_text = 'Orane vient de Zanzibar.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
	wantOnly(t, ` AND "libre"*`)
	e.write(t, `INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, ?, ?)`, e.itemID, e.seigle, e.userID)
	wantOnly(t, ` AND "seigle"*`)
	e.write(t, `UPDATE tags SET name = 'epeautre' WHERE user_id = ? AND id = ?`, e.userID, e.seigle)
	wantOnly(t, ` AND "epeautre"*`)
	e.write(t, `UPDATE item_tags SET tag_id = ? WHERE user_id = ? AND item_id = ? AND tag_id = ?`, froment, e.userID, e.itemID, e.levain)
	wantOnly(t, ` AND "froment"*`)
	e.write(t, `DELETE FROM item_tags WHERE user_id = ? AND item_id = ? AND tag_id = ?`, e.userID, e.itemID, e.seigle)
	wantOnly(t, "")
	e.write(t, `UPDATE items SET title = 'Bouilloire' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
	wantOnly(t, ` AND "bouilloire"*`)
	// Everything removed: an empty text is still the one of the user.
	e.write(t, `UPDATE items SET shown_text = '' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
	assertMatch(t, e.st, `"samarcande"*`)
	e.write(t, `UPDATE items SET shown_text = NULL WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
	assertMatch(t, e.st, `"samarcande"*`, e.itemID)
}
