package store_test

import (
	"cmp"
	"context"
	"maps"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

func (e *editEnv) mustArrange(t *testing.T, a store.CategoryArrangement) store.CategoryArranged {
	t.Helper()
	arranged, err := e.st.ArrangeCategories(context.Background(), e.owner, a)
	if err != nil {
		t.Fatalf("ArrangeCategories: %v", err)
	}
	return arranged
}

// arrangedPaths arranges the categories of e and returns the paths of the rows written, in the
// order of the sync, each checked to have a change_seq of its own.
func (e *editEnv) arrangedPaths(t *testing.T, paths map[int64]string, a store.CategoryArrangement) []string {
	t.Helper()
	before := store.SequenceForTest(t, e.st)
	e.clock.Advance(time.Minute)
	arranged := e.mustArrange(t, a)
	var written []store.CategoryRowForTest
	for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
		if row.ChangeSeq > before {
			written = append(written, row)
		}
	}
	slices.SortFunc(written, func(a, b store.CategoryRowForTest) int { return cmp.Compare(a.ChangeSeq, b.ChangeSeq) })
	names := []string{}
	for i, row := range written {
		if row.ChangeSeq != before+int64(i)+1 || row.UpdatedAt != e.clock.Now().UTC().Format(store.TimeLayout) {
			t.Errorf("%s: change_seq %d at %s, want %d, now", paths[row.ID], row.ChangeSeq, row.UpdatedAt, before+int64(i)+1)
		}
		names = append(names, paths[row.ID])
	}
	if after := store.SequenceForTest(t, e.st); after != before+int64(len(written)) || arranged.Written != len(written) {
		t.Errorf("sequence %d → %d, %d said written, %d rows changed", before, after, arranged.Written, len(written))
	}
	e.wantKeys(t)
	return names
}

// TestArrangeWrites checks the order of the writes of an arrangement and their number
// (category-order design D4). Its behaviour is tested through the API
// (internal/httpapi/categories_arrange_test.go).
func TestArrangeWrites(t *testing.T) {
	t.Parallel()
	move := func(id int64, parent *int64) store.CategoryMove { return store.CategoryMove{ID: id, ParentID: parent} }

	t.Run("each category is written once, after the one above it, whatever the ids", func(t *testing.T) {
		e := newEditEnv(t)
		ids, paths := e.paths(t, "Un", "Un/Deux", "Un/Deux/Trois", "Autre")
		un, deux, trois, autre := ids["Un"], ids["Un/Deux"], ids["Un/Deux/Trois"], ids["Autre"]
		// Trois a root, Un under it; Deux follows Un, then Autre under Deux.
		got := e.arrangedPaths(t, paths, store.CategoryArrangement{
			Moves:  []store.CategoryMove{move(autre, &deux), move(un, &trois), move(trois, nil)},
			Orders: []store.CategoryOrder{{ParentID: &deux, IDs: []int64{autre}}, {ParentID: &trois, IDs: []int64{un}}},
		})
		if want := []string{"Un/Deux/Trois", "Un", "Autre"}; !slices.Equal(got, want) {
			t.Errorf("written %q, want %q", got, want)
		}
	})

	t.Run("a colour and an icon that change below come once, with nothing else of theirs", func(t *testing.T) {
		e := newEditEnv(t)
		ids, paths := e.paths(t, "Un", "Un/Deux", "Un/Deux/Trois", "Autre")
		autre := ids["Autre"]
		e.mustUpdate(t, autre, store.CategoryEdit{Color: set("#3A7D44"), Icon: set("book")})
		e.mustUpdate(t, ids["Un/Deux"], store.CategoryEdit{Color: set("#AA0000")})
		before := e.categoryRow(t, ids["Un/Deux/Trois"])
		got := e.arrangedPaths(t, paths, store.CategoryArrangement{Moves: []store.CategoryMove{move(ids["Un"], &autre)}})
		if want := []string{"Un", "Un/Deux", "Un/Deux/Trois"}; !slices.Equal(got, want) {
			t.Errorf("written %q, want %q: the icon changes on every level", got, want)
		}
		after := e.categoryRow(t, ids["Un/Deux/Trois"])
		before.ChangeSeq, before.UpdatedAt = after.ChangeSeq, after.UpdatedAt
		if !reflect.DeepEqual(before, after) {
			t.Errorf("the lowest category = %+v, want %+v", after, before)
		}
	})

	t.Run("a category moved under a stored loop comes before what it receives", func(t *testing.T) {
		e := newEditEnv(t)
		ids, paths := e.paths(t, "Haut", "Haut/Bas", "Boucle", "Boucle/Suite")
		haut, bas, boucle, suite := ids["Haut"], ids["Haut/Bas"], ids["Boucle"], ids["Boucle/Suite"]
		storetest.SetCategoryParent(t, e.path, e.owner, boucle, &suite)
		copied := map[int64]int64{} // the parent of each category in a copy, 0 for a root
		for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
			if row.ParentID != nil {
				copied[row.ID] = *row.ParentID
			}
		}
		looped := func(id int64) bool {
			at := copied[id]
			for range len(copied) {
				if at == id {
					return true
				}
				at = copied[at]
			}
			return false
		}
		got := e.arrangedPaths(t, paths, store.CategoryArrangement{Moves: []store.CategoryMove{move(bas, &boucle), move(haut, &bas)}})
		// By their ids, Haut would come first: a copy cut there would hold Haut and Bas under each
		// other, a loop the arrangement did not find.
		if want := []string{"Haut/Bas", "Haut"}; !slices.Equal(got, want) {
			t.Errorf("written %q, want %q", got, want)
		}
		final := map[int64]int64{bas: boucle, haut: bas}
		for _, path := range got {
			copied[ids[path]] = final[ids[path]]
			if looped(haut) || looped(bas) {
				t.Errorf("a copy cut after %s holds a new loop", path)
			}
		}
	})

	t.Run("a category under a deleted one is ordered and written", func(t *testing.T) {
		e := newEditEnv(t)
		ids, paths := e.paths(t, "Haut", "Haut/Bas", "Haut/Bas/Fond")
		storetest.DeleteCategory(t, e.path, e.owner, ids["Haut"])
		bas := ids["Haut/Bas"]
		got := e.arrangedPaths(t, paths, store.CategoryArrangement{Orders: []store.CategoryOrder{{ParentID: &bas, IDs: []int64{ids["Haut/Bas/Fond"]}}}})
		if want := []string{"Haut/Bas/Fond"}; !slices.Equal(got, want) {
			t.Errorf("written %q, want %q", got, want)
		}
	})

	t.Run("the counts tell what was moved, placed and written", func(t *testing.T) {
		e := newEditEnv(t)
		ids, _ := e.paths(t, "Un", "Deux", "Trois")
		un := ids["Un"]
		a := store.CategoryArrangement{
			Moves:  []store.CategoryMove{move(ids["Deux"], &un), move(un, nil)},
			Orders: []store.CategoryOrder{{IDs: []int64{ids["Trois"], ids["Deux"], un}}},
		}
		if got, want := e.mustArrange(t, a), (store.CategoryArranged{Moved: 1, Ordered: 2, Written: 3}); got != want {
			t.Errorf("arranged = %+v, want %+v", got, want)
		}
		sequence := store.SequenceForTest(t, e.st)
		if got, want := e.mustArrange(t, a), (store.CategoryArranged{Ordered: 2}); got != want {
			t.Errorf("sent again = %+v, want %+v", got, want)
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("sequence %d → %d, want unchanged", sequence, got)
		}
		positions := map[int64]int{}
		for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
			if row.Position != nil {
				positions[row.ID] = *row.Position
			}
		}
		if want := map[int64]int{ids["Trois"]: 1, un: 2}; !maps.Equal(positions, want) {
			t.Errorf("positions = %v, want %v", positions, want)
		}
	})
}
