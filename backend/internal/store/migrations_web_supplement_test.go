package store_test

import (
	"database/sql"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// webSupplementVersion is the number of *_web_supplement.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, for the whole package).
const webSupplementVersion = 37

// webColumns ends the row of an item that was there before the migration.
const webColumns = ", web_supplement=<nil>, web_text=, web_searched_at=<nil>, web_model=<nil>, web_prompt_version=<nil>, " +
	"web_analyzed_at=<nil>, web_removed=0"

// indexTriggers reads the triggers of db by name, their white space reduced and their comments left out.
func indexTriggers(t *testing.T, db *sql.DB) map[string]string {
	t.Helper()
	rows, err := db.QueryContext(t.Context(), `SELECT name, sql FROM sqlite_master WHERE type = 'trigger'`)
	if err != nil {
		t.Fatalf("list triggers: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	triggers := map[string]string{}
	for rows.Next() {
		var name, text string
		if err := rows.Scan(&name, &text); err != nil {
			t.Fatalf("list triggers: %v", err)
		}
		triggers[name] = strings.Join(strings.Fields(text), " ")
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("list triggers: %v", err)
	}
	return triggers
}

// TestMigrationWebSupplement checks the migration of what is found on the web (web-supplement design D10,
// D11), on the pinned driver.
func TestMigrationWebSupplement(t *testing.T) {
	t.Parallel()
	// before is a database just before the migration: a copy of one that is migrated once.
	seed, model := version12(t)
	storetest.CreateAtVersion(t, model, webSupplementVersion-1)
	if _, err := rawDB(t, model).ExecContext(t.Context(), `PRAGMA wal_checkpoint(TRUNCATE)`); err != nil {
		t.Fatalf("empty the journal: %v", err)
	}
	before := func(t *testing.T) (store.Version6ForTest, string) {
		t.Helper()
		content, err := os.ReadFile(model)
		if err != nil {
			t.Fatal(err)
		}
		path := filepath.Join(t.TempDir(), "hippo.db")
		if err := os.WriteFile(path, content, 0o600); err != nil {
			t.Fatal(err)
		}
		return seed, path
	}

	t.Run("The update of the supplements brings no item again", func(t *testing.T) {
		seed, path := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, webSupplementVersion)
		db = rawDB(t, path)
		got := dumpRows(t, db)
		for i, line := range got {
			if strings.HasPrefix(line, "items: ") {
				got[i] = strings.TrimSuffix(line, webColumns)
			}
		}
		if !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if tables := tableNames(t, db); !slices.Contains(tables, "web_calls") {
			t.Errorf("tables %v, want web_calls", tables)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
		page, err := storetest.OpenAt(t, path, time.Now).ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
	})

	t.Run("The items of before the update are still found", func(t *testing.T) {
		seed, path := before(t)
		id := seed.ItemIDs[0]
		if _, err := rawDB(t, path).ExecContext(t.Context(), `UPDATE items SET search_text = 'Un sourdough fictif' WHERE user_id = ? AND id = ?`,
			seed.UserID, id); err != nil {
			t.Fatalf("give the item a fiche: %v", err)
		}
		st := storetest.OpenAt(t, path, time.Now)
		assertMatch(t, st, `"sourdough"*`, id)
		found, err := st.ListItems(t.Context(), seed.UserID, store.ListQuery{Words: []string{"sourdough"}, Limit: 10})
		if err != nil || len(found) != 1 || found[0].ID != id {
			t.Errorf("search = %+v, %v; want the item", found, err)
		}
		assertIndexExact(t, st, path)
	})

	// A later migration may have written the triggers of 00008 again: they are compared with those of the
	// base the service had, whatever file they come from.
	t.Run("the triggers of the index only gain the sentences found on the web", func(t *testing.T) {
		_, path := before(t)
		want := indexTriggers(t, rawDB(t, path))
		storetest.CreateAtVersion(t, path, webSupplementVersion)
		got := indexTriggers(t, rawDB(t, path))
		if len(want) != 7 {
			t.Fatalf("%d triggers before the migration, want 7", len(want))
		}
		for name, text := range want {
			if name == "items_fts_au" {
				text = strings.Replace(text, "OF title, search_text,", "OF title, search_text, web_text,", 1)
				text = strings.Replace(text, "OR OLD.search_text IS NOT NEW.search_text",
					"OR OLD.search_text IS NOT NEW.search_text OR OLD.web_text IS NOT NEW.web_text", 1)
			}
			for _, row := range []string{"NEW", "i"} {
				text = strings.ReplaceAll(text, row+".title, "+row+".search_text, ", row+".title, "+row+".search_text || ' ' || "+row+".web_text, ")
			}
			if got[name] != text {
				t.Errorf("trigger %s:\n%s\nwant\n%s", name, got[name], text)
			}
			if name != "items_fts_ad" && !strings.Contains(got[name], "web_text") {
				t.Errorf("trigger %s does not index the sentences found on the web", name)
			}
		}
		if len(got) != len(want) {
			t.Errorf("%d triggers, want %d", len(got), len(want))
		}
	})

	t.Run("a supplement that is no JSON and a negative cost are refused", func(t *testing.T) {
		seed, path := before(t)
		storetest.CreateAtVersion(t, path, webSupplementVersion)
		db := rawDB(t, path)
		for _, c := range []struct {
			query string
			args  []any
		}{
			{`UPDATE items SET web_supplement = 'Orane' WHERE user_id = ? AND id = ?`, []any{seed.UserID, seed.ItemIDs[0]}},
			{`UPDATE items SET web_removed = 2 WHERE user_id = ? AND id = ?`, []any{seed.UserID, seed.ItemIDs[0]}},
			{`INSERT INTO web_calls (user_id, item_id, analyzed_at, model, cost_usd, created_at)
			  VALUES (?, ?, '2026-12-22T10:00:00.000Z', 'claude-test', -0.01, '2026-12-22T10:00:00.000Z')`, []any{seed.UserID, seed.ItemIDs[0]}},
		} {
			if _, err := db.ExecContext(t.Context(), c.query, c.args...); err == nil || !strings.Contains(err.Error(), "CHECK constraint failed") {
				t.Errorf("%s: %v, want a refusal", c.query, err)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, webSupplementVersion)
		applied, err := store.MigrateFirstForTest(t, path, webSupplementVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}

// TestSupplementInTheIndex writes the columns by SQL: the index follows every write of web_text, whoever
// makes it (web-supplement design D11).
func TestSupplementInTheIndex(t *testing.T) {
	t.Parallel()
	t.Run("A change of tag keeps the supplement searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		froment := storetest.AddTag(t, e.path, e.userID, "froment")
		e.sequence, e.changeSeqs = store.SequenceForTest(t, e.st), store.ChangeSeqsForTest(t, e.st)
		e.write(t, `UPDATE items SET web_text = 'Orane vient de Zanzibar.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"zanzibar"*`, e.itemID)
		e.write(t, `INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, ?, ?)`, e.itemID, e.seigle, e.userID)
		assertMatch(t, e.st, `"zanzibar"* AND "seigle"*`, e.itemID)
		e.write(t, `UPDATE tags SET name = 'epeautre' WHERE user_id = ? AND id = ?`, e.userID, e.seigle)
		assertMatch(t, e.st, `"zanzibar"* AND "epeautre"*`, e.itemID)
		e.write(t, `UPDATE item_tags SET tag_id = ? WHERE user_id = ? AND item_id = ? AND tag_id = ?`,
			froment, e.userID, e.itemID, e.levain)
		assertMatch(t, e.st, `"zanzibar"* AND "froment"*`, e.itemID)
		e.write(t, `DELETE FROM item_tags WHERE user_id = ? AND item_id = ? AND tag_id = ?`, e.userID, e.itemID, e.seigle)
		assertMatch(t, e.st, `"zanzibar"*`, e.itemID)
		e.write(t, `UPDATE items SET title = 'Bouilloire' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"zanzibar"* AND "bouilloire"*`, e.itemID)
	})

	t.Run("sentences erased or replaced are no longer searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET web_text = 'Orane vient de Zanzibar.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		e.write(t, `UPDATE items SET web_text = 'Orane vient de Samarcande.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"zanzibar"*`)
		assertMatch(t, e.st, `"samarcande"*`, e.itemID)
		e.write(t, `UPDATE items SET web_text = '' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"samarcande"*`)
	})

	t.Run("the end of the fiche and the first sentence stay two words", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET search_text = 'sauvegarder un nas', web_text = 'Orane est libre.' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"nas"*`, e.itemID)
		assertMatch(t, e.st, `"orane"*`, e.itemID)
	})
}
