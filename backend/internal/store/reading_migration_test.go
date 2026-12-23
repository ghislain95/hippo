package store_test

import (
	"context"
	"path/filepath"
	"regexp"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// assertIndexExact fails unless the search index holds exactly one row per live item, under its
// fts_rowid, and passes the FTS5 integrity check (read-api design D2).
func assertIndexExact(t *testing.T, st *store.Store, path string) {
	t.Helper()
	if got, want := storetest.SearchRowids(t, path), store.LiveSearchRowidsForTest(t, st); !slices.Equal(got, want) {
		t.Errorf("search index rowids = %v, want the live items' %v", got, want)
	}
	if err := store.SearchIntegrityForTest(t, st); err != nil {
		t.Errorf("integrity-check of the search index: %v", err)
	}
}

// assertMatch fails unless the search expression match finds exactly the items want.
func assertMatch(t *testing.T, st *store.Store, match string, want ...string) {
	t.Helper()
	if want == nil {
		want = []string{}
	}
	slices.Sort(want)
	if got := store.MatchForTest(t, st, match); !slices.Equal(got, want) {
		t.Errorf("search %s = %v, want %v", match, got, want)
	}
}

func TestMigrationReading(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("Items captured before the search existed are found", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeSearch(t, path)
		if got := sequenceOf(t, upToDescriptions(t, path)); got != seed.Sequence {
			t.Errorf("sequence after the migration = %d, want %d unchanged", got, seed.Sequence)
		}
		st, err := store.Open(ctx, path)
		if err != nil {
			t.Fatalf("Open (migrate to the latest version): %v", err)
		}
		t.Cleanup(func() { _ = st.Close() })

		assertMatch(t, st, `"vieux"*`, seed.OldLink)
		assertMatch(t, st, `"ancien"*`, seed.Tagged)
		assertMatch(t, st, `"fiche"*`, seed.Tagged)
		assertIndexExact(t, st, path)
		if n := store.SearchMapSizeForTest(t, st); n != 3 {
			t.Errorf("rowid map = %d rows, want 3 (deleted items included)", n)
		}
	})

	t.Run("the index holds one row per live item after a series of writes", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID := newUser(t, st, "owner")
		otherID := newUser(t, st, "other")
		a, _ := capture(t, st, userID, link("https://example.com/a"), nil)
		b, _ := capture(t, st, userID, note("Une idée"), nil)
		c, _ := capture(t, st, otherID, link("https://example.com/c"), nil)
		d, _ := capture(t, st, userID, image(t, st, userID, nil), nil)
		capture(t, st, userID, link("https://example.com/a"), appendNote("pour le gratin", nil))
		tag := storetest.AddTag(t, path, userID, "levain")
		storetest.AttachTag(t, path, userID, a.ID, tag)
		storetest.AttachTag(t, path, userID, b.ID, tag)
		storetest.SetTitle(t, path, userID, a.ID, "Pain au levain")
		storetest.SetSearchText(t, path, userID, d.ID, "Une photo")
		storetest.SetAnnotations(t, path, otherID, c.ID, new("relu"))
		storetest.RenameTag(t, path, userID, tag, "levain-chef")
		storetest.DetachTag(t, path, userID, b.ID, tag)
		storetest.DeleteItem(t, path, userID, b.ID)
		if _, err := st.SetPrivate(ctx, userID, d.ID, true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}

		assertIndexExact(t, st, path)
		assertMatch(t, st, `"gratin"*`, a.ID)
		assertMatch(t, st, `"levain" + "chef"*`, a.ID)
		assertMatch(t, st, `"idee"*`)
	})

	t.Run("a VACUUM INTO copy is searched like the source", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID := newUser(t, st, "owner")
		var ids []string
		for _, title := range []string{"Tarte tatin", "Tarte aux pommes", "Soupe"} {
			item, _ := capture(t, st, userID, note(title), nil)
			ids = append(ids, item.ID)
		}
		storetest.DeleteItem(t, path, userID, ids[0])

		out := filepath.Join(t.TempDir(), "copy.db")
		if _, err := store.Snapshot(ctx, path, out); err != nil {
			t.Fatalf("Snapshot: %v", err)
		}
		copied, err := store.Open(ctx, out)
		if err != nil {
			t.Fatalf("Open the copy: %v", err)
		}
		t.Cleanup(func() { _ = copied.Close() })

		for _, match := range []string{`"tarte"*`, `"soupe"*`, `"pommes"*`} {
			if got, want := store.MatchForTest(t, copied, match), store.MatchForTest(t, st, match); !slices.Equal(got, want) {
				t.Errorf("copy: search %s = %v, want the source's %v", match, got, want)
			}
		}
		assertMatch(t, copied, `"tarte"*`, ids[1])
		assertIndexExact(t, copied, out)
	})

	epochForm := regexp.MustCompile(`^[0-9a-f]{32}$`)

	t.Run("database_epoch holds one value of 32 hex digits, the same after a reopen", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		st, err := store.Open(ctx, path)
		if err != nil {
			t.Fatalf("Open: %v", err)
		}
		epoch := storetest.DatabaseEpoch(t, path)
		if !epochForm.MatchString(epoch) {
			t.Errorf("epoch = %q, want 32 lower-case hex digits", epoch)
		}
		if err := st.Close(); err != nil {
			t.Fatalf("Close: %v", err)
		}
		st, err = store.Open(ctx, path)
		if err != nil {
			t.Fatalf("reopen: %v", err)
		}
		t.Cleanup(func() { _ = st.Close() })
		if again := storetest.DatabaseEpoch(t, path); again != epoch {
			t.Errorf("epoch after a reopen = %q, want %q", again, epoch)
		}
	})

	t.Run("two new databases get different epochs", func(t *testing.T) {
		// store.Open on two new files: the migration draws the epoch, not storetest's copy.
		first, second := filepath.Join(t.TempDir(), "first.db"), filepath.Join(t.TempDir(), "second.db")
		for _, path := range []string{first, second} {
			st, err := store.Open(ctx, path)
			if err != nil {
				t.Fatalf("Open: %v", err)
			}
			t.Cleanup(func() { _ = st.Close() })
		}
		if a, b := storetest.DatabaseEpoch(t, first), storetest.DatabaseEpoch(t, second); a == b {
			t.Errorf("two databases share the epoch %q", a)
		}
	})
}

// triggerEnv is a user with a link titled « Alpha », without capture note, whose tag `levain`
// is attached and tag `seigle` is not, for the tests of the index triggers.
type triggerEnv struct {
	st                   *store.Store
	path, userID, itemID string
	levain, seigle       int64
	sequence             int64
	changeSeqs           map[string]int64
}

func newTriggerEnv(t *testing.T) *triggerEnv {
	t.Helper()
	st, path := storetest.OpenWithPath(t)
	userID := newUser(t, st, "owner")
	item, _ := capture(t, st, userID, link("https://example.com/alpha"), nil)
	e := &triggerEnv{st: st, path: path, userID: userID, itemID: item.ID}
	storetest.SetTitle(t, path, userID, item.ID, "Alpha")
	e.levain = storetest.AddTag(t, path, userID, "levain")
	e.seigle = storetest.AddTag(t, path, userID, "seigle")
	storetest.AttachTag(t, path, userID, item.ID, e.levain)
	e.sequence, e.changeSeqs = store.SequenceForTest(t, st), store.ChangeSeqsForTest(t, st)
	return e
}

// write runs query without advancing the sequence, then checks that neither the sequence nor any
// change_seq moved and that the index is still exact.
func (e *triggerEnv) write(t *testing.T, query string, args ...any) {
	t.Helper()
	if n := storetest.ExecWithoutSequence(t, e.path, query, args...); n != 1 {
		t.Fatalf("%d rows written, want 1", n)
	}
	if got := store.SequenceForTest(t, e.st); got != e.sequence {
		t.Errorf("sync_sequence = %d after the write, want %d unchanged", got, e.sequence)
	}
	if got := store.ChangeSeqsForTest(t, e.st); !mapsEqual(got, e.changeSeqs) {
		t.Errorf("change_seq after the write = %v, want %v unchanged", got, e.changeSeqs)
	}
	assertIndexExact(t, e.st, e.path)
}

func mapsEqual(a, b map[string]int64) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if w, ok := b[k]; !ok || w != v {
			return false
		}
	}
	return true
}

func TestSearchIndexTriggers(t *testing.T) {
	t.Parallel()
	const date = "2026-11-30T10:00:00.000Z"

	t.Run("a new title is searched, the old one no longer", func(t *testing.T) {
		e := newTriggerEnv(t)
		before := store.SearchIndexDigestForTest(t, e.st)
		e.write(t, `UPDATE items SET title = 'Bouilloire' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"bouilloire"*`, e.itemID)
		assertMatch(t, e.st, `"alpha"*`)
		if store.SearchIndexDigestForTest(t, e.st) == before {
			t.Error("the index blocks did not change with the title")
		}
	})

	t.Run("a new search text is searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET search_text = 'Détartrer' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"detartrer"*`, e.itemID)
	})

	t.Run("a new capture note is searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET user_note = 'pour le gratin' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"gratin"*`, e.itemID)
	})

	t.Run("new annotations are searched, the old ones no longer", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET annotations = 'brouillon' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		e.write(t, `UPDATE items SET annotations = 'relu' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"relu"*`, e.itemID)
		assertMatch(t, e.st, `"brouillon"*`)
	})

	t.Run("a deleted item leaves the index", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET deleted_at = ? WHERE user_id = ? AND id = ?`, date, e.userID, e.itemID)
		if got := storetest.SearchRowids(t, e.path); len(got) != 0 {
			t.Errorf("search rowids = %v after the deletion, want none", got)
		}
	})

	t.Run("a restored item is searched again, with its tags", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE items SET deleted_at = ? WHERE user_id = ? AND id = ?`, date, e.userID, e.itemID)
		e.write(t, `UPDATE items SET deleted_at = NULL WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		assertMatch(t, e.st, `"alpha"*`, e.itemID)
		assertMatch(t, e.st, `"levain"*`, e.itemID)
	})

	t.Run("a purged item leaves the index and the rowid map", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `DELETE FROM item_tags WHERE user_id = ? AND item_id = ?`, e.userID, e.itemID)
		delete(e.changeSeqs, "items/"+e.itemID) // the purged row itself
		e.write(t, `DELETE FROM items WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		if n := store.SearchMapSizeForTest(t, e.st); n != 0 {
			t.Errorf("rowid map = %d rows after the purge, want 0", n)
		}
	})

	t.Run("an attached tag is searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, ?, ?)`, e.itemID, e.seigle, e.userID)
		assertMatch(t, e.st, `"seigle"*`, e.itemID)
		assertMatch(t, e.st, `"levain"*`, e.itemID)
	})

	t.Run("a detached tag is no longer searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `DELETE FROM item_tags WHERE user_id = ? AND item_id = ? AND tag_id = ?`, e.userID, e.itemID, e.levain)
		assertMatch(t, e.st, `"levain"*`)
	})

	t.Run("a renamed tag is searched by its new name", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE tags SET name = 'go-lang' WHERE user_id = ? AND id = ?`, e.userID, e.levain)
		assertMatch(t, e.st, `"levain"*`)
		assertMatch(t, e.st, `"go-lang"*`, e.itemID)
	})

	t.Run("a deleted tag is no longer searched", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE tags SET deleted_at = ? WHERE user_id = ? AND id = ?`, date, e.userID, e.levain)
		assertMatch(t, e.st, `"levain"*`)
	})

	t.Run("a tag moved to another tag is searched by the new name only", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE item_tags SET tag_id = ? WHERE user_id = ? AND item_id = ? AND tag_id = ?`,
			e.seigle, e.userID, e.itemID, e.levain)
		assertMatch(t, e.st, `"levain"*`)
		assertMatch(t, e.st, `"seigle"*`, e.itemID)
	})

	t.Run("a tag moved to another item is searched on the new item only", func(t *testing.T) {
		e := newTriggerEnv(t)
		other, _ := capture(t, e.st, e.userID, link("https://example.com/beta"), nil)
		e.sequence, e.changeSeqs = store.SequenceForTest(t, e.st), store.ChangeSeqsForTest(t, e.st)
		e.write(t, `UPDATE item_tags SET item_id = ? WHERE user_id = ? AND item_id = ? AND tag_id = ?`,
			other.ID, e.userID, e.itemID, e.levain)
		assertMatch(t, e.st, `"levain"*`, other.ID)
		assertMatch(t, e.st, `"alpha"*`, e.itemID)
	})

	t.Run("a restored tag is searched again", func(t *testing.T) {
		e := newTriggerEnv(t)
		e.write(t, `UPDATE tags SET deleted_at = ? WHERE user_id = ? AND id = ?`, date, e.userID, e.levain)
		e.write(t, `UPDATE tags SET deleted_at = NULL WHERE user_id = ? AND id = ?`, e.userID, e.levain)
		assertMatch(t, e.st, `"levain"*`, e.itemID)
		assertMatch(t, e.st, `"alpha"*`, e.itemID)
	})

	t.Run("a write of status, privacy or read progress leaves the index unchanged", func(t *testing.T) {
		e := newTriggerEnv(t)
		before := store.SearchIndexDigestForTest(t, e.st)
		e.write(t, `UPDATE items SET status = 'extracted' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		e.write(t, `UPDATE items SET is_private = 1 WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		e.write(t, `UPDATE items SET read_progress = 0.5, read_status = 'in_progress' WHERE user_id = ? AND id = ?`, e.userID, e.itemID)
		e.write(t, `UPDATE items SET title = 'Alpha', updated_at = ? WHERE user_id = ? AND id = ?`, date, e.userID, e.itemID)
		if after := store.SearchIndexDigestForTest(t, e.st); after != before {
			t.Error("the index blocks changed with writes of no searched field")
		}
	})
}
