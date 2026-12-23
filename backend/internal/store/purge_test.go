package store_test

import (
	"context"
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// day is a day of the retention of tombstones (ADR-0035).
const day = 24 * time.Hour

// purge runs PurgeTombstones with the cutoff before and fails the test on an error.
func (e *editEnv) purge(t *testing.T, before time.Time) store.PurgeCounts {
	t.Helper()
	counts, err := e.st.PurgeTombstones(context.Background(), before)
	if err != nil {
		t.Fatalf("PurgeTombstones: %v", err)
	}
	return counts
}

// purgedThrough is the purge horizon of the database.
func (e *editEnv) purgedThrough(t *testing.T) int64 {
	t.Helper()
	page, err := e.st.ReadSync(context.Background(), e.owner, store.SyncWindow{Full: true, Limit: 1})
	if err != nil {
		t.Fatal(err)
	}
	return page.PurgedThrough
}

// afterEveryTombstone is a cutoff after every tombstone the storetest helpers wrote: they date
// a deletion with the time of the machine, so the purge runs as if more than 30 days had passed.
func afterEveryTombstone() time.Time {
	return time.Now().Add(time.Hour)
}

// TestPurgeTombstones follows design D8 of edit-and-delete and the requirement « Tombstones are
// purged after 30 days » of specs/item-deletion: the tombstones older than the cutoff go for
// good, unless a row still references them; the purge horizon rises with them.
func TestPurgeTombstones(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the subjects left on a tombstone go with it", func(t *testing.T) {
		e := newEditEnv(t)
		gone, kept := e.aboutSomething(t, "Rome"), e.aboutSomething(t, "Ostie")
		storetest.DeleteItem(t, e.path, e.owner, gone) // by SQL: its rows stay
		if got := storetest.Subjects(t, e.path, e.owner, gone); len(got) != 1 {
			t.Fatalf("set-up: subjects %q left on the tombstone, want one", got)
		}
		if counts := e.purge(t, afterEveryTombstone()); counts.Items != 1 {
			t.Errorf("purged %d items, want 1", counts.Items)
		}
		if left := len(storetest.Subjects(t, e.path, e.owner, gone)); left != 0 || len(storetest.Subjects(t, e.path, e.owner, kept)) != 1 {
			t.Errorf("%d subjects of the purged item, want none, and that of the other kept", left)
		}
	})

	t.Run("A tombstone of 31 days is purged", func(t *testing.T) {
		e := newEditEnv(t)
		old, young := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"), e.link(t, e.owner)
		if _, err := e.remove(t, e.owner, old.ID); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(2 * day)
		if _, err := e.remove(t, e.owner, young.ID); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(29 * day) // old deleted 31 days ago, young 29 days ago
		counts := e.purge(t, e.clock.Now().Add(-30*day))
		if counts.Items != 1 {
			t.Errorf("purged %d items, want 1", counts.Items)
		}
		for table, value := range map[string]any{"items": old.ID, "items_fts_rowids": old.ID} {
			if store.RowExistsForTest(t, e.st, table, value) {
				t.Errorf("%s still holds the item deleted 31 days ago", table)
			}
		}
		if !store.RowExistsForTest(t, e.st, "items", young.ID) || store.TombstoneColumnsForTest(t, e.st, e.owner, young.ID)["deleted_at"] == nil {
			t.Error("the item deleted 29 days ago is no longer a tombstone")
		}
		if _, err := e.st.DeleteItem(ctx, e.owner, old.ID); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("DeleteItem of the purged item: %v, want ErrNotFound", err)
		}
		if storetest.IntegrityCheck(t, e.path) != "ok" {
			t.Error("the database fails its integrity check")
		}
	})

	t.Run("A referenced category tombstone is kept", func(t *testing.T) {
		e := newEditEnv(t)
		root := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Racine fictive", Status: "active"})
		sub := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Sous fictive", ParentID: &root, Status: "active"})
		storetest.DeleteCategory(t, e.path, e.owner, root)
		before := categoryByID(t, e, sub)
		if counts := e.purge(t, afterEveryTombstone()); counts.Categories != 0 {
			t.Errorf("purged %d categories, want 0", counts.Categories)
		}
		if !store.RowExistsForTest(t, e.st, "categories", root) {
			t.Error("the parent's tombstone was purged")
		}
		after := categoryByID(t, e, sub)
		if after.ChangeSeq != before.ChangeSeq || after.ParentID == nil || *after.ParentID != root || after.Name != before.Name {
			t.Errorf("subcategory %+v, want unchanged %+v under %d", after, before, root)
		}
	})

	t.Run("tombstones of every table older than the cutoff go, younger ones stay", func(t *testing.T) {
		e := newEditEnv(t)
		cat := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Seule fictive", Status: "active"})
		tag := storetest.AddTag(t, e.path, e.owner, "orpheline")
		types, err := e.st.ContentTypes(ctx)
		if err != nil {
			t.Fatal(err)
		}
		key := types[0].Key
		storetest.DeleteCategory(t, e.path, e.owner, cat)
		storetest.DeleteTag(t, e.path, e.owner, tag)
		storetest.DeleteContentType(t, e.path, key)

		// A cutoff before the deletions keeps them.
		if counts := e.purge(t, time.Now().Add(-time.Hour)); counts != (store.PurgeCounts{}) {
			t.Errorf("purge before the deletions = %+v, want nothing", counts)
		}
		counts := e.purge(t, afterEveryTombstone())
		if counts.Categories != 1 || counts.Tags != 1 || counts.ContentTypes != 1 || counts.Items != 0 {
			t.Errorf("purged %+v, want a category, a tag and a content type", counts)
		}
		for table, value := range map[string]any{"categories": cat, "tags": tag, "content_types": key} {
			if store.RowExistsForTest(t, e.st, table, value) {
				t.Errorf("%s still holds its tombstone", table)
			}
		}
	})

	t.Run("a tag, a type or a category still referenced is kept", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		tag := storetest.AddTag(t, e.path, e.owner, "portee")
		storetest.AttachTag(t, e.path, e.owner, item.ID, tag)
		types, err := e.st.ContentTypes(ctx)
		if err != nil {
			t.Fatal(err)
		}
		key := types[1].Key
		storetest.SetItemType(t, e.path, e.owner, item.ID, key)
		cat := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Portee fictive", Status: "active"})
		storetest.SetItemCategory(t, e.path, e.owner, item.ID, &cat)
		storetest.DeleteTag(t, e.path, e.owner, tag)
		storetest.DeleteContentType(t, e.path, key)
		storetest.DeleteCategory(t, e.path, e.owner, cat)

		if counts := e.purge(t, afterEveryTombstone()); counts != (store.PurgeCounts{}) {
			t.Errorf("purged %+v, want nothing", counts)
		}
		for table, value := range map[string]any{"categories": cat, "tags": tag, "content_types": key} {
			if !store.RowExistsForTest(t, e.st, table, value) {
				t.Errorf("%s lost a referenced tombstone", table)
			}
		}
	})

	t.Run("a category tombstone that is another category of an item is kept", func(t *testing.T) {
		// The store never leaves such a row: a merge replaces the category, a deletion is refused.
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		ids := e.newCategories(t, "Principale fictive", "Autre fictive")
		storetest.SetItemCategory(t, e.path, e.owner, item.ID, &ids[0])
		storetest.SetSecondaryCategories(t, e.path, e.owner, item.ID, ids[1])
		storetest.DeleteCategory(t, e.path, e.owner, ids[1])
		if counts := e.purge(t, afterEveryTombstone()); counts.Categories != 0 || !store.RowExistsForTest(t, e.st, "categories", ids[1]) {
			t.Errorf("purged %+v, want the category's tombstone kept", counts)
		}
		// It goes with the item, whose tombstone written by SQL keeps its rows.
		storetest.DeleteItem(t, e.path, e.owner, item.ID)
		if counts := e.purge(t, afterEveryTombstone()); counts.Items != 1 || counts.Categories != 1 {
			t.Errorf("purged %+v, want the item and its other category", counts)
		}
		if store.RowExistsForTest(t, e.st, "categories", ids[1]) || storetest.IntegrityCheck(t, e.path) != "ok" {
			t.Error("the category's tombstone is left, or the database fails its integrity check")
		}
	})

	t.Run("a deleted parent and its deleted subcategory go in one purge", func(t *testing.T) {
		e := newEditEnv(t)
		root := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Racine fictive", Status: "active"})
		sub := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Sous fictive", ParentID: &root, Status: "active"})
		storetest.DeleteCategory(t, e.path, e.owner, sub)
		storetest.DeleteCategory(t, e.path, e.owner, root)
		if counts := e.purge(t, afterEveryTombstone()); counts.Categories != 2 {
			t.Errorf("purged %d categories, want 2", counts.Categories)
		}
	})

	// The three scenarios added by manage-categories (design D2).
	t.Run("Merged categories are purged in their order", func(t *testing.T) {
		e := newEditEnv(t)
		now := e.clock.Now()
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive")
		first, second, third := ids[0], ids[1], ids[2]
		item := e.link(t, e.owner)
		e.clock.Advance(-33 * day)
		e.mustMerge(t, first, second)
		e.clock.Advance(day)
		e.mustMerge(t, second, third)
		e.clock.Advance(day)
		e.mustDelete(t, third)
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		counts := e.purge(t, now.Add(-store.TombstoneRetention))
		if counts.Categories != 3 || counts.Items != 1 {
			t.Errorf("purged %+v, want 3 categories and 1 item", counts)
		}
		for _, id := range ids {
			if store.RowExistsForTest(t, e.st, "categories", id) {
				t.Errorf("the tombstone of category %d is left", id)
			}
		}
		if store.RowExistsForTest(t, e.st, "items", item.ID) {
			t.Error("the item's tombstone is left")
		}
	})

	t.Run("The target of a merge stays as long as the category merged into it", func(t *testing.T) {
		e := newEditEnv(t)
		now := e.clock.Now()
		ids := e.newCategories(t, "Source fictive", "Cible fictive")
		source, target := ids[0], ids[1]
		item := e.link(t, e.owner)
		e.clock.Advance(-29 * day)
		e.mustMerge(t, source, target)
		e.clock.Advance(-2 * day) // the server's clock goes back
		e.mustDelete(t, target)
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		counts := e.purge(t, now.Add(-store.TombstoneRetention))
		if counts.Items != 1 || counts.Categories != 0 || store.RowExistsForTest(t, e.st, "items", item.ID) {
			t.Errorf("purged %+v, want the item only", counts)
		}
		for _, id := range ids {
			if !store.RowExistsForTest(t, e.st, "categories", id) {
				t.Errorf("the tombstone of category %d was purged", id)
			}
		}
	})

	t.Run("A subcategory reunited by a merge is purged with its category", func(t *testing.T) {
		e := newEditEnv(t)
		now := e.clock.Now()
		ids := e.newCategories(t, "Racine source", "Racine cible")
		root, target := ids[0], ids[1]
		sub := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Outils fictifs", ParentID: &root, Status: "active"})
		twin := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Outils fictifs", ParentID: &target, Status: "active"})
		e.clock.Advance(-31 * day)
		if merged := e.mustMerge(t, root, target); merged.MergedSubcategories != 1 {
			t.Fatalf("merged = %+v, want a subcategory reunited", merged)
		}
		targetBefore, twinBefore := categoryByID(t, e, target), categoryByID(t, e, twin)
		if counts := e.purge(t, now.Add(-store.TombstoneRetention)); counts.Categories != 2 {
			t.Errorf("purged %d categories, want 2", counts.Categories)
		}
		for _, id := range []int64{root, sub} {
			if store.RowExistsForTest(t, e.st, "categories", id) {
				t.Errorf("the tombstone of category %d is left", id)
			}
		}
		if after := categoryByID(t, e, target); !reflect.DeepEqual(after, targetBefore) {
			t.Errorf("target = %+v, want %+v unchanged", after, targetBefore)
		}
		if after := categoryByID(t, e, twin); !reflect.DeepEqual(after, twinBefore) {
			t.Errorf("its subcategory = %+v, want %+v unchanged", after, twinBefore)
		}
	})

	t.Run("a tombstone that kept its rows goes with them, and a tag only it carried too", func(t *testing.T) {
		// A tombstone written by SQL keeps its tags, assets, attempt and client id, as no
		// deletion of the store does: the purge removes them first.
		e := newEditEnv(t)
		clientID := "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F"
		img, _ := capture(t, e.st, e.owner, image(t, e.st, e.owner, &clientID), nil)
		if err := e.st.StartExtractionAttempt(ctx, e.owner, img.ID); err != nil {
			t.Fatal(err)
		}
		tag := storetest.AddTag(t, e.path, e.owner, "seule")
		storetest.AttachTag(t, e.path, e.owner, img.ID, tag)
		storetest.DeleteItem(t, e.path, e.owner, img.ID)
		storetest.DeleteTag(t, e.path, e.owner, tag)
		counts := e.purge(t, afterEveryTombstone())
		if counts.Items != 1 || counts.Tags != 1 {
			t.Errorf("purged %+v, want the item and its tag", counts)
		}
		if store.AssetCountForTest(t, e.st, e.owner) != 0 || store.AttemptCountForTest(t, e.st, e.owner) != 0 ||
			store.ItemTagRowsForTest(t, e.st, e.owner) != 0 || store.CaptureIDCountForTest(t, e.st, e.owner, img.ID) != 0 {
			t.Error("a row of the purged item is left")
		}
		if storetest.IntegrityCheck(t, e.path) != "ok" {
			t.Error("the database fails its integrity check")
		}
	})

	t.Run("every user's tombstones are purged", func(t *testing.T) {
		e := newEditEnv(t)
		mine, theirs := e.link(t, e.owner), e.link(t, e.other)
		for user, id := range map[string]string{e.owner: mine.ID, e.other: theirs.ID} {
			if _, err := e.remove(t, user, id); err != nil {
				t.Fatal(err)
			}
		}
		if counts := e.purge(t, e.clock.Now().Add(time.Second)); counts.Items != 2 {
			t.Errorf("purged %d items, want both users' 2", counts.Items)
		}
	})

	t.Run("the purge horizon rises to the highest sequence purged, never down", func(t *testing.T) {
		e := newEditEnv(t)
		a, b := e.link(t, e.owner), e.link(t, e.owner)
		if _, err := e.remove(t, e.owner, a.ID); err != nil {
			t.Fatal(err)
		}
		if _, err := e.remove(t, e.owner, b.ID); err != nil {
			t.Fatal(err)
		}
		seqA := store.TombstoneColumnsForTest(t, e.st, e.owner, a.ID)["change_seq"].(int64)
		seqB := store.TombstoneColumnsForTest(t, e.st, e.owner, b.ID)["change_seq"].(int64)
		young := e.link(t, e.owner)
		if _, err := e.remove(t, e.owner, young.ID); err != nil {
			t.Fatal(err)
		}
		cutoff := store.TombstoneColumnsForTest(t, e.st, e.owner, young.ID)["deleted_at"].(string)
		before, err := time.Parse(store.TimeLayout, cutoff)
		if err != nil {
			t.Fatal(err)
		}
		sequence := store.SequenceForTest(t, e.st)
		counts := e.purge(t, before) // a and b, not young deleted at the cutoff
		if counts.Items != 2 || counts.PurgedThrough != max(seqA, seqB) || e.purgedThrough(t) != max(seqA, seqB) {
			t.Errorf("purge = %+v, horizon %d; want 2 items and the horizon at %d", counts, e.purgedThrough(t), max(seqA, seqB))
		}
		if store.SequenceForTest(t, e.st) != sequence {
			t.Error("the purge advanced the sequence")
		}

		// young goes next; then a tombstone of a lower sequence, referenced until now, keeps the
		// horizon where young put it.
		seqYoung := store.TombstoneColumnsForTest(t, e.st, e.owner, young.ID)["change_seq"].(int64)
		if counts := e.purge(t, e.clock.Now().Add(time.Second)); counts.Items != 1 || counts.PurgedThrough != seqYoung {
			t.Fatalf("purge = %+v, want young purged and the horizon at %d", counts, seqYoung)
		}
		cat := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Tardive", Status: "active"})
		storetest.DeleteCategory(t, e.path, e.owner, cat)
		storetest.ExecWithoutSequence(t, e.path, `UPDATE categories SET change_seq = 1 WHERE id = ?`, cat)
		if counts := e.purge(t, afterEveryTombstone()); counts.Categories != 1 || counts.PurgedThrough != seqYoung {
			t.Errorf("purge = %+v, want the category purged and the horizon kept at %d", counts, seqYoung)
		}
	})

	t.Run("nothing to purge writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		if _, err := e.remove(t, e.owner, item.ID); err != nil {
			t.Fatal(err)
		}
		segments := store.SearchSegmentsForTest(t, e.st)
		if counts := e.purge(t, e.clock.Now().Add(-day)); counts != (store.PurgeCounts{}) || e.purgedThrough(t) != 0 {
			t.Errorf("purge = %+v, horizon %d; want nothing", counts, e.purgedThrough(t))
		}
		if store.SearchSegmentsForTest(t, e.st) != segments {
			t.Error("the search index was rewritten without any item purged")
		}
	})

	t.Run("the search index is optimised when items are purged", func(t *testing.T) {
		e := newEditEnv(t)
		for range 3 {
			e.link(t, e.owner)
		}
		gone := e.fullItem(t, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E")
		if _, err := e.remove(t, e.owner, gone.ID); err != nil {
			t.Fatal(err)
		}
		if n := store.SearchSegmentsForTest(t, e.st); n < 2 {
			t.Fatalf("%d segments before the purge, want several", n)
		}
		e.purge(t, e.clock.Now().Add(time.Second))
		if n := store.SearchSegmentsForTest(t, e.st); n != 1 {
			t.Errorf("%d segments after the purge, want 1 (optimize)", n)
		}
		found, err := e.st.ListItems(ctx, e.owner, store.ListQuery{Words: []string{"example"}, Limit: 10})
		if err != nil || len(found) != 3 {
			t.Errorf("search after the purge = %d items, %v; want the 3 live links", len(found), err)
		}
	})
}

// newCategories adds active roots of the owner named names and returns their ids.
func (e *editEnv) newCategories(t *testing.T, names ...string) []int64 {
	t.Helper()
	ids := make([]int64, 0, len(names))
	for _, name := range names {
		ids = append(ids, storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: name, Status: "active"}))
	}
	return ids
}

// categoryByID is the live category id of the owner.
func categoryByID(t *testing.T, e *editEnv, id int64) store.Category {
	t.Helper()
	categories, err := e.st.Categories(context.Background(), e.owner)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		if c.ID == id {
			return c
		}
	}
	t.Fatalf("no live category %d", id)
	return store.Category{}
}

// TestAssetPaths follows design D9 of edit-and-delete: the paths of every user's assets, for
// the start-up removal of orphan files.
func TestAssetPaths(t *testing.T) {
	t.Parallel()
	t.Run("every user's asset paths, and none of a deleted item", func(t *testing.T) {
		e := newEditEnv(t)
		mine, theirs, gone := image(t, e.st, e.owner, nil), image(t, e.st, e.other, nil), image(t, e.st, e.owner, nil)
		for user, in := range map[string]store.NewItem{e.owner: mine, e.other: theirs} {
			capture(t, e.st, user, in, nil)
		}
		deleted, _ := capture(t, e.st, e.owner, gone, nil)
		if _, err := e.remove(t, e.owner, deleted.ID); err != nil {
			t.Fatal(err)
		}
		paths, err := e.st.AssetPaths(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		want := map[string]bool{mine.Asset.Path: true, theirs.Asset.Path: true}
		if len(paths) != len(want) || !paths[mine.Asset.Path] || !paths[theirs.Asset.Path] {
			t.Errorf("AssetPaths = %v, want %v", paths, want)
		}
	})

	t.Run("a database without assets answers an empty set", func(t *testing.T) {
		e := newEditEnv(t)
		paths, err := e.st.AssetPaths(context.Background())
		if err != nil || paths == nil || len(paths) != 0 {
			t.Errorf("AssetPaths = %v, %v; want an empty set", paths, err)
		}
	})
}
