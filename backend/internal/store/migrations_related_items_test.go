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

// relatedItemsVersion is the number of *_related_items.sql: the one place of this file to change when
// the migration is renumbered (with latestVersion, for the whole package).
const relatedItemsVersion = 36

// TestMigrationRelatedItems checks the migration of the links between items (related-items design D3),
// on the pinned driver.
func TestMigrationRelatedItems(t *testing.T) {
	// before is a database just before the migration, and two items of its first user, the older first.
	before := func(t *testing.T) (seed store.Version6ForTest, path, older, newer string) {
		t.Helper()
		seed, path = version12(t)
		storetest.CreateAtVersion(t, path, relatedItemsVersion-1)
		return seed, path, min(seed.ItemIDs[0], seed.ItemIDs[1]), max(seed.ItemIDs[0], seed.ItemIDs[1])
	}

	t.Run("The update of the links brings no item again", func(t *testing.T) {
		seed, path, _, _ := before(t)
		db := rawDB(t, path)
		want, sequence := dumpRows(t, db), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, relatedItemsVersion)
		db = rawDB(t, path)
		got := dumpRows(t, db)
		for i, line := range got {
			if strings.HasPrefix(line, "items: ") {
				got[i] = strings.TrimSuffix(line, ", related_analyzed_at=<nil>")
			}
		}
		if !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if tables := tableNames(t, db); !slices.Contains(tables, "related_items") || !slices.Contains(tables, "comparison_calls") {
			t.Errorf("tables %v, want related_items and comparison_calls", tables)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
		page, err := storetest.OpenAt(t, path, time.Now).ReadSync(t.Context(), seed.UserID, store.SyncWindow{From: sequence, Limit: 100})
		if err != nil || len(page.Items) != 0 || page.Bound != sequence {
			t.Errorf("a sync from %d brings %d items up to %d (%v), want none", sequence, len(page.Items), page.Bound, err)
		}
	})

	t.Run("a pair is refused out of its order, across two users, or with half a link", func(t *testing.T) {
		seed, path, older, newer := before(t)
		storetest.CreateAtVersion(t, path, relatedItemsVersion)
		db := rawDB(t, path)
		const theirs = "01JB8Z6Q4M1X2Y3Z4A5B6C7Z99"
		if _, err := db.ExecContext(t.Context(),
			`INSERT INTO items (id, user_id, kind, source, status, title, created_at, updated_at, change_seq)
			 VALUES (?, ?, 'link', 'share', 'queued', 'Une page fictive', '2026-12-22T09:00:00.000Z', '2026-12-22T09:00:00.000Z', 9000)`,
			theirs, seed.OtherUserID); err != nil {
			t.Fatalf("add an item of the other user: %v", err)
		}
		const insert = `INSERT INTO related_items (user_id, older_id, newer_id, state, adds, prompt_version, model, decided_at)
			VALUES (?, ?, ?, ?, ?, 1, 'claude-test', '2026-12-22T10:00:00.000Z')`
		for _, c := range []struct {
			name, userID, older, newer, state string
			adds                              any
			refusal                           string // "" when accepted
		}{
			{"the newer item first", seed.UserID, newer, older, "none", nil, "CHECK constraint failed"},
			{"an item with itself", seed.UserID, older, older, "none", nil, "CHECK constraint failed"},
			{"a link without sentence", seed.UserID, older, newer, "linked", nil, "CHECK constraint failed"},
			{"a sentence without link", seed.UserID, older, newer, "none", "Donne la commande.", "CHECK constraint failed"},
			{"a sentence kept after a removal", seed.UserID, older, newer, "removed", "Donne la commande.", "CHECK constraint failed"},
			{"an unknown state", seed.UserID, older, newer, "maybe", nil, "CHECK constraint failed"},
			{"the item of another user, as the user's", seed.UserID, min(older, theirs), max(older, theirs), "none", nil, "FOREIGN KEY constraint failed"},
			{"the item of another user, as theirs", seed.OtherUserID, min(older, theirs), max(older, theirs), "none", nil, "FOREIGN KEY constraint failed"},
			{"a link of the user", seed.UserID, older, newer, "linked", "Donne la commande.", ""},
			{"the same pair twice", seed.UserID, older, newer, "none", nil, "UNIQUE constraint failed"},
		} {
			_, err := db.ExecContext(t.Context(), insert, c.userID, c.older, c.newer, c.state, c.adds)
			if c.refusal == "" && err != nil || c.refusal != "" && (err == nil || !strings.Contains(err.Error(), c.refusal)) {
				t.Errorf("%s: %v, want %q", c.name, err, c.refusal)
			}
		}
	})

	t.Run("an older binary opens a newer base without applying anything", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, path, relatedItemsVersion)
		applied, err := store.MigrateFirstForTest(t, path, relatedItemsVersion-1)
		if err != nil || len(applied) != 0 {
			t.Errorf("Up without the last migration = %v, %v; want nothing applied", applied, err)
		}
	})
}
