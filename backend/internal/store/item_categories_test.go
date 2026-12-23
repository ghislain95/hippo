package store_test

import (
	"context"
	"errors"
	"fmt"
	"maps"
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what the API does not show of the other categories of an item
// (secondary-categories design D2 to D4), and every number and list against a naive model. The
// scenarios are in internal/httpapi.

// filedAlso is a link of the owner in main, and in others as other categories, given by hand.
func (e *editEnv) filedAlso(t *testing.T, main int64, others ...int64) store.Item {
	t.Helper()
	return e.mustEdit(t, e.link(t, e.owner).ID, store.ItemEdit{CategoryID: set(main), SecondaryCategoryIDs: &others})
}

func TestEditSecondaryCategories(t *testing.T) {
	t.Parallel()
	t.Run("both sides in one write: one correction, one step of the sequence", func(t *testing.T) {
		e := newEditEnv(t)
		dev, ia, cuisine := e.categoryID(t, "Dev"), e.categoryID(t, "IA"), e.categoryID(t, "Cuisine")
		item := e.link(t, e.owner)
		sequence := store.SequenceForTest(t, e.st)
		got := e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(ia), SecondaryCategoryIDs: &[]int64{dev, cuisine, dev, ia}})
		want := slices.Sorted(slices.Values([]int64{dev, cuisine}))
		if got.CategoryID == nil || *got.CategoryID != ia || !slices.Equal(got.SecondaryCategoryIDs, want) {
			t.Errorf("filed in %v and %v, want %d and %v", got.CategoryID, got.SecondaryCategoryIDs, ia, want)
		}
		if !slices.Equal(got.UserEdited, []string{"category"}) || got.ChangeSeq != sequence+1 || store.SequenceForTest(t, e.st) != sequence+1 {
			t.Errorf("user_edited %v, change_seq %d; want [category] and %d", got.UserEdited, got.ChangeSeq, sequence+1)
		}
		same := e.mustEdit(t, item.ID, store.ItemEdit{SecondaryCategoryIDs: &want})
		sameWrite(t, got, same)
	})

	t.Run("a refusal applies nothing, whichever member it comes from", func(t *testing.T) {
		e := newEditEnv(t)
		ia, dev := e.categoryID(t, "IA"), e.categoryID(t, "Dev")
		item := e.filedAlso(t, ia, dev)
		for what, c := range map[string]struct {
			edit store.ItemEdit
			want error
		}{
			"an unknown one among the others":     {store.ItemEdit{IsPinned: ptr(true), SecondaryCategoryIDs: &[]int64{dev, 999999}}, store.ErrUnknownCategory},
			"an unknown one for À trier":          {store.ItemEdit{CategoryID: cleared[int64](), SecondaryCategoryIDs: &[]int64{999999}}, store.ErrUnknownCategory},
			"others for À trier":                  {store.ItemEdit{IsPinned: ptr(true), CategoryID: cleared[int64](), SecondaryCategoryIDs: &[]int64{dev}}, store.ErrNoMainCategory},
			"others with an unknown content type": {store.ItemEdit{ContentType: ptr("podcast"), SecondaryCategoryIDs: &[]int64{}}, store.ErrUnknownContentType},
		} {
			if _, err := e.edit(t, item.ID, c.edit); !errors.Is(err, c.want) {
				t.Errorf("%s: err = %v, want %v", what, err, c.want)
			}
		}
		got := e.item(t, e.owner, item.ID)
		sameWrite(t, item, got)
		if got.IsPinned || !slices.Equal(got.SecondaryCategoryIDs, []int64{dev}) {
			t.Errorf("pinned %v, others %v; want nothing applied", got.IsPinned, got.SecondaryCategoryIDs)
		}
	})
}

// listed are the ids of the items userID reads with q, sorted.
func (e *editEnv) listed(t *testing.T, userID string, q store.ListQuery) []string {
	t.Helper()
	q.Limit = 100
	items, err := e.st.ListItems(context.Background(), userID, q)
	if err != nil {
		t.Fatalf("ListItems: %v", err)
	}
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ID)
	}
	slices.Sort(ids)
	return ids
}

// RG-90: the list of a category names the user in the condition of the category only (filedUnder). An
// item of another user stays out of it even when its row points at the category, which the database
// lets items.category_id do, and the category of another user lists nothing.
func TestCategoryListIsOfOneUser(t *testing.T) {
	t.Parallel()
	e := newEditEnv(t)
	ia := e.categoryID(t, "IA")
	mine := []string{e.filed(t, ia), e.filedAlso(t, e.categoryID(t, "Dev"), ia).ID}
	slices.Sort(mine)
	theirs := e.link(t, e.other).ID
	storetest.SetItemCategory(t, e.path, e.other, theirs, &ia)
	for name, words := range map[string][]string{"without a search": nil, "with a search": {"example"}} {
		t.Run(name, func(t *testing.T) {
			if got := e.listed(t, e.owner, store.ListQuery{CategoryID: &ia, Words: words}); !slices.Equal(got, mine) {
				t.Errorf("the owner reads %v in the category, want %v", got, mine)
			}
			if got := e.listed(t, e.other, store.ListQuery{CategoryID: &ia, Words: words}); len(got) != 0 {
				t.Errorf("the other user reads %v in the owner's category, want nothing", got)
			}
			if got := e.listed(t, e.other, store.ListQuery{Words: words}); !slices.Equal(got, []string{theirs}) {
				t.Errorf("the other user reads %v without a category, want %s", got, theirs)
			}
		})
	}
}

// A merge reads the other categories of the items it moves by chunks of 100 (bulkChunk): an item of
// the second chunk moves like those of the first.
func TestMergeBeyondOneChunk(t *testing.T) {
	t.Parallel()
	const n = 101
	e := newEditEnv(t)
	main, source, target := e.categoryID(t, "Dev"), e.newCategories(t, "Source fictive")[0], e.newCategories(t, "Cible fictive")[0]
	for range n {
		e.filedAlso(t, main, source)
	}
	merged := e.mustMerge(t, source, target)
	if merged.MovedItems != n || merged.Target.ItemCount != n {
		t.Errorf("%d items moved, %d counted in the target; want %d", merged.MovedItems, merged.Target.ItemCount, n)
	}
	items, err := e.st.ListItems(context.Background(), e.owner, store.ListQuery{CategoryID: &target, Limit: n + 1})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range items {
		if item.CategoryID == nil || *item.CategoryID != main || !slices.Equal(item.SecondaryCategoryIDs, []int64{target}) {
			t.Fatalf("item %s is in %v and %v, want %d and [%d]", item.ID, item.CategoryID, item.SecondaryCategoryIDs, main, target)
		}
	}
	if len(items) != n {
		t.Errorf("%d items listed in the target, want %d", len(items), n)
	}
}

// filed is what the model knows of an item: its main category, 0 in À trier, and the others.
type filed struct {
	main   int64
	others map[int64]bool
}

// in tells whether the item is itself in the category id, as its main one or another.
func (f filed) in(id int64) bool { return f.main == id || f.others[id] }

// libraryModel is a naive model of a tree and its items, written from the rules of docs/metier.md
// (RG-50, RG-51, RG-74, ADR-0052) and not from the store's code: maps, walks and no index.
type libraryModel struct {
	parent map[int64]int64 // of each live category, 0 for a root
	name   map[int64]string
	items  map[string]filed
}

// below tells whether the category id is ancestor or below it, at any level.
func (m libraryModel) below(id, ancestor int64) bool {
	for ; id != 0; id = m.parent[id] {
		if id == ancestor {
			return true
		}
	}
	return false
}

// under lists the items in the category id or below it, each once.
func (m libraryModel) under(id int64) []string {
	found := []string{}
	for itemID, item := range m.items {
		for category := range m.parent {
			if m.below(category, id) && item.in(category) {
				found = append(found, itemID)
				break
			}
		}
	}
	slices.Sort(found)
	return found
}

// children lists the live categories directly under id.
func (m libraryModel) children(id int64) []int64 {
	var ids []int64
	for child, parent := range m.parent {
		if parent == id {
			ids = append(ids, child)
		}
	}
	slices.Sort(ids)
	return ids
}

// merge merges from into into, source being the category the user merges: the categories under from
// join the one of the same name under into, or move there; then into takes the place of from in every
// item. touched collects the items written.
func (m libraryModel) merge(from, into, source int64, touched map[string]bool) {
	for _, child := range m.children(from) {
		twin := int64(0)
		for _, c := range m.children(into) {
			if c != source && m.name[c] == m.name[child] {
				twin = c
			}
		}
		if twin != 0 {
			m.merge(child, twin, source, touched)
		} else {
			m.parent[child] = into
		}
	}
	for itemID, item := range m.items {
		if !item.in(from) {
			continue
		}
		touched[itemID] = true
		if item.others[from] {
			delete(item.others, from)
			item.others[into] = true
		}
		if item.main == from {
			item.main = into
		}
		delete(item.others, item.main)
		m.items[itemID] = item
	}
	delete(m.parent, from)
}

// wantLibrary checks the store against the model: the categories of each item, the number of each
// category and the list of its items, over pages of three.
func (e *editEnv) wantLibrary(t *testing.T, m libraryModel, step string) {
	t.Helper()
	ctx := context.Background()
	for itemID, want := range m.items {
		item := e.item(t, e.owner, itemID)
		main := int64(0)
		if item.CategoryID != nil {
			main = *item.CategoryID
		}
		if main != want.main || !slices.Equal(item.SecondaryCategoryIDs, slices.Sorted(maps.Keys(want.others))) {
			t.Errorf("%s: item %s is in %d and %v, want %d and %v", step, itemID, main, item.SecondaryCategoryIDs, want.main, want.others)
		}
	}
	categories, err := e.st.ListCategories(ctx, e.owner)
	if err != nil {
		t.Fatal(err)
	}
	live := map[int64]bool{}
	for _, c := range categories {
		live[c.ID] = true
		want := m.under(c.ID)
		if c.ItemCount != len(want) {
			t.Errorf("%s: category %d counts %d items, want %d", step, c.ID, c.ItemCount, len(want))
		}
		got := []string{}
		query := store.ListQuery{CategoryID: &c.ID, Limit: 3}
		for {
			page, err := e.st.ListItems(ctx, e.owner, query)
			if err != nil {
				t.Fatal(err)
			}
			for _, item := range page {
				got = append(got, item.ID)
			}
			if len(page) < query.Limit {
				break
			}
			after := store.PositionOf(page[len(page)-1])
			query.After = &after
		}
		slices.Sort(got)
		if !slices.Equal(got, want) {
			t.Errorf("%s: category %d lists %v, want %v", step, c.ID, got, want)
		}
	}
	for id := range m.parent {
		if !live[id] {
			t.Errorf("%s: category %d is not listed", step, id)
		}
	}
}

// TestSecondaryCategoriesAgainstModel gives random categories to items in random trees, merges some
// of the categories, then deletes those left empty, and compares each step with the naive model: an
// item counts and comes once in each of its categories and in each one above.
func TestSecondaryCategoriesAgainstModel(t *testing.T) {
	t.Parallel()
	const trees, categories, items, merges = 8, 14, 10, 5
	for seed := range uint64(trees) {
		t.Run(fmt.Sprintf("tree %d", seed), func(t *testing.T) {
			t.Parallel()
			random := rand.New(rand.NewPCG(seed, 52)) //nolint:gosec // G404: the trees of a test
			e := newEditEnv(t)
			m := libraryModel{parent: map[int64]int64{}, name: map[int64]string{}, items: map[string]filed{}}
			ids := []int64{0}
			for len(ids) <= categories {
				// Four names under any parent, so that the merges reunite some of them.
				parent, name := ids[random.IntN(len(ids))], fmt.Sprintf("Fictive %d", random.IntN(4))
				if slices.ContainsFunc(m.children(parent), func(id int64) bool { return m.name[id] == name }) {
					if random.IntN(8) != 0 {
						continue
					}
					name = fmt.Sprintf("Seule %d", len(ids))
				}
				category := storetest.NewCategory{Name: name, Status: "active"}
				if parent != 0 {
					category.ParentID = &parent
				}
				id := storetest.AddCategory(t, e.path, e.owner, category)
				m.parent[id], m.name[id] = parent, name
				ids = append(ids, id)
			}
			pick := func() int64 { return ids[1+random.IntN(categories)] }

			for i := range items {
				item := e.link(t, e.owner)
				m.items[item.ID] = filed{others: map[int64]bool{}}
				if i == 0 {
					continue // one stays in À trier
				}
				// Two edits: the second one changes a side alone, or both.
				for _, both := range []bool{true, random.IntN(2) == 0} {
					want := m.items[item.ID]
					edit := store.ItemEdit{}
					if both || random.IntN(2) == 0 {
						want.main = pick()
						edit.CategoryID = set(want.main)
					}
					if both || !edit.CategoryID.Set {
						others := make([]int64, random.IntN(5))
						want.others = map[int64]bool{}
						for j := range others {
							others[j] = pick()
							want.others[others[j]] = true
						}
						edit.SecondaryCategoryIDs = &others
					}
					delete(want.others, want.main)
					e.mustEdit(t, item.ID, edit)
					m.items[item.ID] = want
				}
			}
			e.wantLibrary(t, m, "filed")

			for range merges {
				live := slices.Sorted(maps.Keys(m.parent))
				source, target := live[random.IntN(len(live))], live[random.IntN(len(live))]
				if m.below(target, source) {
					continue
				}
				step := fmt.Sprintf("%d merged into %d", source, target)
				before := map[string]store.Item{}
				for itemID := range m.items {
					before[itemID] = e.item(t, e.owner, itemID)
				}
				touched := map[string]bool{}
				m.merge(source, target, source, touched)
				if merged := e.mustMerge(t, source, target); merged.MovedItems != len(touched) {
					t.Errorf("%s: %d items moved, want %d", step, merged.MovedItems, len(touched))
				}
				for itemID, was := range before {
					item := e.item(t, e.owner, itemID)
					if written := item.ChangeSeq != was.ChangeSeq; written != touched[itemID] || !slices.Equal(item.UserEdited, was.UserEdited) {
						t.Errorf("%s: item %s written %v, user_edited %v; want %v and %v", step, itemID, written, item.UserEdited, touched[itemID], was.UserEdited)
					}
				}
				e.wantLibrary(t, m, step)
			}

			for _, id := range slices.Sorted(maps.Keys(m.parent)) {
				kept := len(m.children(id)) > 0
				for _, item := range m.items {
					kept = kept || item.in(id)
				}
				deleted, err := e.st.DeleteCategory(t.Context(), e.owner, id)
				if kept != errors.Is(err, store.ErrCategoryNotEmpty) || deleted == kept {
					t.Errorf("DeleteCategory(%d) = %v, %v; want kept %v", id, deleted, err, kept)
				}
				if !kept {
					delete(m.parent, id)
				}
			}
			e.wantLibrary(t, m, "emptied")
		})
	}
}
