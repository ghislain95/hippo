package store_test

import (
	"context"
	"slices"
	"strconv"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The store side of GET /api/sync (read-api design D11, D12): the sync state, then pages of the
// union of the four synced tables in modification order, under a bound. Deleted rows are
// written by storetest (design D20).

// readSync reads a page of userID through w, failing the test on an error.
func (e *listEnv) readSync(t *testing.T, userID string, w store.SyncWindow) store.SyncPage {
	t.Helper()
	page, err := e.st.ReadSync(context.Background(), userID, w)
	if err != nil {
		t.Fatalf("ReadSync: %v", err)
	}
	return page
}

func (e *listEnv) syncState(t *testing.T) store.SyncState {
	t.Helper()
	state, err := e.st.SyncState(context.Background())
	if err != nil {
		t.Fatalf("SyncState: %v", err)
	}
	return state
}

// entry is one entry of a sync page, in the order of the page across tables.
type entry struct {
	rank    store.SyncRank
	id      string
	deleted bool
}

// entries are the entries of page, live rows then tombstones of each table, by table rank: the
// order of a page of one entry is the order of the union.
func entries(page store.SyncPage) []entry {
	var all []entry
	for _, ct := range page.ContentTypes {
		all = append(all, entry{store.RankContentType, ct.Key, false})
	}
	for _, c := range page.Categories {
		all = append(all, entry{store.RankCategory, strconv.FormatInt(c.ID, 10), false})
	}
	for _, tag := range page.Tags {
		all = append(all, entry{store.RankTag, strconv.FormatInt(tag.ID, 10), false})
	}
	for _, item := range page.Items {
		all = append(all, entry{store.RankItem, item.ID, false})
	}
	for _, tomb := range page.Tombstones {
		all = append(all, entry{tomb.Rank, tomb.ID, true})
	}
	return all
}

// follow reads every page of a sync of userID from w, one entry per page, and returns the
// entries in the order they came.
func (e *listEnv) follow(t *testing.T, userID string, w store.SyncWindow) []entry {
	t.Helper()
	var all []entry
	for range 200 {
		page := e.readSync(t, userID, w)
		got := entries(page)
		if len(got) > w.Limit {
			t.Fatalf("page of %d entries, limit %d", len(got), w.Limit)
		}
		all = append(all, got...)
		if !page.More {
			return all
		}
		w.Bound, w.After = page.Bound, page.Last
	}
	t.Fatal("more than 200 pages")
	return nil
}

func idOf(id int64) string { return strconv.FormatInt(id, 10) }

func TestDisplayColor(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		name             string
		color, inherited *string
		want             string
	}{
		{"its own colour", ptr("#3A7D44"), nil, "#3A7D44"},
		{"its own colour before the one it inherits", ptr("#3A7D44"), ptr("#B5485D"), "#3A7D44"},
		{"the colour it inherits without its own", nil, ptr("#B5485D"), "#B5485D"},
		{"the default without either", nil, nil, "#3F71D3"},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := (store.SyncCategory{Color: c.color, InheritedColor: c.inherited}).DisplayColor(); got != c.want {
				t.Errorf("DisplayColor = %q, want %q", got, c.want)
			}
		})
	}
	if store.DefaultCategoryColor != "#3F71D3" {
		t.Errorf("DefaultCategoryColor = %q, want #3F71D3, the Dev blue of the category palette", store.DefaultCategoryColor)
	}
}

func TestDisplayIcon(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		name            string
		icon, inherited *string
		want            string
	}{
		{"its own icon", ptr("book"), nil, "book"},
		{"its own icon before the one it inherits", ptr("book"), ptr("film"), "book"},
		{"the icon it inherits without its own", nil, ptr("film"), "film"},
		{"the folder without either", nil, nil, "folder"},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := (store.SyncCategory{Icon: c.icon, InheritedIcon: c.inherited}).DisplayIcon(); got != c.want {
				t.Errorf("DisplayIcon = %q, want %q", got, c.want)
			}
		})
	}
}

func TestSyncState(t *testing.T) {
	t.Parallel()
	t.Run("answers the epoch and the current value of the sequence", func(t *testing.T) {
		e := newListEnv(t)
		e.item(t, e.owner, "")
		state := e.syncState(t)
		if want := storetest.DatabaseEpoch(t, e.path); state.Epoch != want {
			t.Errorf("Epoch = %q, want %q", state.Epoch, want)
		}
		if want := store.SequenceForTest(t, e.st); state.Sequence != want || want == 0 {
			t.Errorf("Sequence = %d, want %d", state.Sequence, want)
		}
	})
}

func TestReadSyncLastReview(t *testing.T) {
	t.Parallel()
	t.Run("the page carries the review date of its user, which is no entry", func(t *testing.T) {
		e := newListEnv(t)
		e.item(t, e.owner, "")
		w := store.SyncWindow{Full: true, Limit: 100}
		before := e.readSync(t, e.owner, w)
		if before.LastReviewAt != nil {
			t.Errorf("LastReviewAt = %v before any review, want none", before.LastReviewAt)
		}
		updateReview(t, e.st, e.other, always(dec3(18, 0, 0, 0)))
		if page := e.readSync(t, e.owner, w); page.LastReviewAt != nil {
			t.Errorf("LastReviewAt = %v, another user's date", page.LastReviewAt)
		}
		updateReview(t, e.st, e.owner, always(dec3(9, 0, 0, 7)))
		after := e.readSync(t, e.owner, w)
		if after.LastReviewAt == nil || !after.LastReviewAt.Equal(dec3(9, 0, 0, 7)) {
			t.Errorf("LastReviewAt = %v, want 09:00:00.007", after.LastReviewAt)
		}
		if after.Bound != before.Bound || !slices.Equal(entries(after), entries(before)) {
			t.Errorf("bound %d → %d, %d entries → %d; want both unchanged", before.Bound, after.Bound, len(entries(before)), len(entries(after)))
		}
		if page := e.readSync(t, e.owner, store.SyncWindow{From: before.Bound, Limit: 100}); len(entries(page)) != 0 || page.LastReviewAt == nil {
			t.Errorf("the incremental page has %v, date %v; want no entry and the date", entries(page), page.LastReviewAt)
		}
	})

	t.Run("the date comes from the page's snapshot", func(t *testing.T) {
		e := newListEnv(t)
		updateReview(t, e.st, e.owner, always(dec3(9, 0, 0, 0)))
		read, done := store.HoldSyncForTest(t, e.st, e.owner, store.SyncWindow{Full: true, Limit: 100})
		defer done()
		read()
		updateReview(t, e.st, e.owner, always(dec3(10, 0, 0, 0)))
		if page := read(); page.LastReviewAt == nil || !page.LastReviewAt.Equal(dec3(9, 0, 0, 0)) {
			t.Errorf("LastReviewAt of the held read = %v, want 09:00", page.LastReviewAt)
		}
	})
}

func TestReadSync(t *testing.T) {
	t.Parallel()
	t.Run("a full sync answers the user's live rows and every live content type, without tombstone", func(t *testing.T) {
		e := newListEnv(t)
		live, gone := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.DeleteItem(t, e.path, e.owner, gone)
		cat := e.category(t, e.owner, "Supprimée", nil)
		storetest.DeleteCategory(t, e.path, e.owner, cat)
		tag := storetest.AddTag(t, e.path, e.owner, "vivant")
		deadTag := storetest.AddTag(t, e.path, e.owner, "mort")
		storetest.DeleteTag(t, e.path, e.owner, deadTag)
		storetest.DeleteContentType(t, e.path, "resource")

		page := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		if page.More || len(page.Tombstones) != 0 {
			t.Errorf("More = %v, tombstones %v; want the last page without tombstone", page.More, page.Tombstones)
		}
		assertIDs(t, "items", itemIDs(page.Items), live)
		if len(page.Categories) != 24 {
			t.Errorf("%d categories, want the 24 starting ones", len(page.Categories))
		}
		for _, c := range page.Categories {
			if c.ID == cat {
				t.Error("the deleted category is answered")
			}
		}
		if len(page.Tags) != 1 || page.Tags[0].ID != tag {
			t.Errorf("tags = %+v, want the live tag %d", page.Tags, tag)
		}
		keys := []string{}
		for _, ct := range page.ContentTypes {
			keys = append(keys, ct.Key)
		}
		assertSameSet(t, "content types", keys, "tech_article", "tutorial", "tip", "recipe", "place", "note")
		if page.Bound != store.SequenceForTest(t, e.st) {
			t.Errorf("Bound = %d, want the sequence %d", page.Bound, store.SequenceForTest(t, e.st))
		}
	})

	t.Run("an incremental sync answers what changed after from, tombstones with their id or key and date", func(t *testing.T) {
		e := newListEnv(t)
		kept, gone := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		cat := e.category(t, e.owner, "Vouée", nil)
		tag := storetest.AddTag(t, e.path, e.owner, "voue")
		from := store.SequenceForTest(t, e.st)
		storetest.SetPinned(t, e.path, e.owner, kept, true)
		storetest.DeleteItem(t, e.path, e.owner, gone)
		storetest.DeleteCategory(t, e.path, e.owner, cat)
		storetest.DeleteTag(t, e.path, e.owner, tag)
		storetest.DeleteContentType(t, e.path, "resource")

		page := e.readSync(t, e.owner, store.SyncWindow{From: from, Limit: 100})
		assertIDs(t, "items", itemIDs(page.Items), kept)
		if len(page.Categories)+len(page.Tags)+len(page.ContentTypes) != 0 {
			t.Errorf("live rows %+v %+v %+v, want none", page.Categories, page.Tags, page.ContentTypes)
		}
		want := []entry{{store.RankItem, gone, true}, {store.RankCategory, idOf(cat), true}, {store.RankTag, idOf(tag), true}, {store.RankContentType, "resource", true}}
		got := []entry{}
		for _, tomb := range page.Tombstones {
			got = append(got, entry{tomb.Rank, tomb.ID, true})
			if tomb.DeletedAt.IsZero() {
				t.Errorf("tombstone %+v without its deletion date", tomb)
			}
		}
		if !slices.Equal(got, want) {
			t.Errorf("tombstones = %v, want %v in modification order", got, want)
		}
	})

	t.Run("rows sharing a sequence value come by table rank, then by id", func(t *testing.T) {
		e := newListEnv(t)
		first := e.item(t, e.owner, "")
		from := store.SequenceForTest(t, e.st)
		// One write gives the proposed type and the item one change_seq.
		storetest.AddProposedType(t, e.path, e.owner, first, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "Fictive"})
		tag := storetest.AddTag(t, e.path, e.owner, "apres")

		got := e.follow(t, e.owner, store.SyncWindow{From: from, Limit: 1})
		want := []entry{{store.RankContentType, "wine", false}, {store.RankItem, first, false}, {store.RankTag, idOf(tag), false}}
		if !slices.Equal(got, want) {
			t.Errorf("entries = %v, want %v", got, want)
		}
	})

	t.Run("the next pages keep the bound of the first page", func(t *testing.T) {
		e := newListEnv(t)
		a, b := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		from := store.SequenceForTest(t, e.st) - 2
		page := e.readSync(t, e.owner, store.SyncWindow{From: from, Limit: 1})
		assertIDs(t, "first page", itemIDs(page.Items), a)
		late := e.item(t, e.owner, "")
		storetest.SetPinned(t, e.path, e.owner, b, true)

		next := e.readSync(t, e.owner, store.SyncWindow{From: from, Bound: page.Bound, After: page.Last, Limit: 100})
		if len(next.Items) != 0 || next.More || next.Bound != page.Bound {
			t.Errorf("next page %v (more %v, bound %d), want nothing under the bound %d: b and %s rose above it",
				itemIDs(next.Items), next.More, next.Bound, page.Bound, late)
		}
		after := e.readSync(t, e.owner, store.SyncWindow{From: page.Bound, Limit: 100})
		assertSameSet(t, "next sync", itemIDs(after.Items), b, late)
	})

	t.Run("reads one entry more than the limit to tell whether a page follows", func(t *testing.T) {
		e := newListEnv(t)
		from := store.SequenceForTest(t, e.st)
		a, b, c := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		page := e.readSync(t, e.owner, store.SyncWindow{From: from, Limit: 2})
		assertIDs(t, "page of 2", itemIDs(page.Items), a, b)
		if !page.More || page.Last == nil || page.Last.ID != b || page.Last.Rank != store.RankItem {
			t.Errorf("More = %v, Last = %+v; want a next page after %s", page.More, page.Last, b)
		}
		whole := e.readSync(t, e.owner, store.SyncWindow{From: from, Limit: 3})
		assertIDs(t, "page of 3", itemIDs(whole.Items), a, b, c)
		if whole.More {
			t.Error("More = true on a page that holds every entry")
		}
	})

	t.Run("counts the user's live items of each content type, category with its subcategories, and tag", func(t *testing.T) {
		e := newListEnv(t)
		root := e.category(t, e.owner, "Racine", nil)
		sub := e.category(t, e.owner, "Sous", &root)
		inRoot := e.item(t, e.owner, "")
		inSub1, inSub2, inSubGone := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		private := e.item(t, e.owner, "")
		theirs := e.item(t, e.other, "")
		for _, id := range []string{inRoot} {
			storetest.SetItemCategory(t, e.path, e.owner, id, &root)
		}
		for _, id := range []string{inSub1, inSub2, inSubGone} {
			storetest.SetItemCategory(t, e.path, e.owner, id, &sub)
		}
		for _, id := range []string{inRoot, inSub1, inSubGone, private} {
			storetest.SetItemType(t, e.path, e.owner, id, "recipe")
		}
		storetest.SetItemType(t, e.path, e.other, theirs, "recipe")
		if _, err := e.st.SetPrivate(context.Background(), e.owner, private, true); err != nil {
			t.Fatal(err)
		}
		tag := storetest.AddTag(t, e.path, e.owner, "compte")
		for _, id := range []string{inRoot, inSub2, inSubGone} {
			storetest.AttachTag(t, e.path, e.owner, id, tag)
		}
		storetest.DeleteItem(t, e.path, e.owner, inSubGone)

		page := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		counts := map[string]int{}
		for _, c := range page.Categories {
			counts["category "+idOf(c.ID)] = c.ItemCount
		}
		for _, ct := range page.ContentTypes {
			counts["type "+ct.Key] = ct.ItemCount
		}
		for _, tg := range page.Tags {
			counts["tag "+idOf(tg.ID)] = tg.ItemCount
		}
		for what, want := range map[string]int{
			"category " + idOf(root): 3, "category " + idOf(sub): 2, "type recipe": 3, "type tip": 0, "tag " + idOf(tag): 2,
		} {
			if counts[what] != want {
				t.Errorf("%s counts %d, want %d", what, counts[what], want)
			}
		}
	})

	t.Run("answers a category's colour and its root's colour", func(t *testing.T) {
		e := newListEnv(t)
		root := e.category(t, e.owner, "Colorée", nil)
		plain := e.category(t, e.owner, "Sans couleur", &root)
		own := e.category(t, e.owner, "Rouge", &root)
		storetest.SetCategoryColor(t, e.path, e.owner, root, ptr("#3A7D44"))
		storetest.SetCategoryColor(t, e.path, e.owner, own, ptr("#AA0000"))

		page := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		byID := map[int64]store.SyncCategory{}
		for _, c := range page.Categories {
			byID[c.ID] = c
		}
		for _, c := range []struct {
			id          int64
			color, root *string
		}{{root, ptr("#3A7D44"), nil}, {plain, nil, ptr("#3A7D44")}, {own, ptr("#AA0000"), ptr("#3A7D44")}} {
			got := byID[c.id]
			if !equalPtr(got.Color, c.color) || !equalPtr(got.InheritedColor, c.root) {
				t.Errorf("category %d: Color %v, InheritedColor %v; want %v, %v", c.id, deref(got.Color), deref(got.InheritedColor), deref(c.color), deref(c.root))
			}
		}
	})

	t.Run("never reads another user's rows", func(t *testing.T) {
		e := newListEnv(t)
		from := store.SequenceForTest(t, e.st)
		mine := e.item(t, e.owner, "")
		theirs, theirsGone := e.item(t, e.other, ""), e.item(t, e.other, "")
		theirTag := storetest.AddTag(t, e.path, e.other, "autre")
		theirCat := e.category(t, e.other, "Autre", nil)
		storetest.DeleteItem(t, e.path, e.other, theirsGone)
		storetest.DeleteCategory(t, e.path, e.other, theirCat)

		for _, w := range []store.SyncWindow{{Full: true, Limit: 100}, {From: from, Limit: 100}} {
			page := e.readSync(t, e.owner, w)
			for _, got := range entries(page) {
				if got.id == theirs || got.id == theirsGone || (got.rank == store.RankTag && got.id == idOf(theirTag)) ||
					(got.rank == store.RankCategory && got.id == idOf(theirCat)) {
					t.Errorf("window %+v answers the other user's %v", w, got)
				}
			}
			if !slices.Contains(itemIDs(page.Items), mine) {
				t.Errorf("window %+v misses the user's item", w)
			}
		}
		full := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		if len(full.Categories) != 24 {
			t.Errorf("%d categories, want the user's 24 only", len(full.Categories))
		}
	})

	t.Run("never selects the extracted content", func(t *testing.T) {
		e := newListEnv(t)
		id := e.item(t, e.owner, "")
		// Without the column, a query that names it fails: a real SQLite proves the reads never
		// select it. Renamed rather than dropped: the CHECK of link_only names it.
		storetest.ExecWithoutSequence(t, e.path, `ALTER TABLE items RENAME COLUMN content_text TO content_elsewhere`)
		page := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		assertIDs(t, "items", itemIDs(page.Items), id)
	})

	t.Run("refuses a window it cannot read", func(t *testing.T) {
		e := newListEnv(t)
		for _, w := range []store.SyncWindow{
			{Limit: 0},
			{Full: true, From: 3, Limit: 10},
			{After: &store.SyncPosition{Seq: 1, Rank: store.RankItem, ID: "x"}, Limit: 10},
			{From: 5, Bound: 4, After: &store.SyncPosition{Seq: 5, Rank: store.RankItem, ID: "x"}, Limit: 10},
		} {
			if _, err := e.st.ReadSync(context.Background(), e.owner, w); err == nil {
				t.Errorf("ReadSync(%+v): want an error", w)
			}
		}
	})
}

func itemIDs(items []store.Item) []string {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ID)
	}
	return ids
}

func deref(s *string) string {
	if s == nil {
		return "<nil>"
	}
	return *s
}
