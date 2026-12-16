package httpapi_test

import (
	"context"
	"fmt"
	"net/http"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// underDeadline runs do, which must end: an endless walk of the tree fails the run after a minute,
// naming what, instead of hanging it. It stops the process and not the test alone: neither a loop in
// Go nor the server that waits for it at the end of the test could be stopped.
func underDeadline(what string, do func()) {
	watchdog := time.AfterFunc(time.Minute, func() { panic(what + ": no answer after a minute, an endless walk of the categories") })
	defer watchdog.Stop()
	do()
}

// loopedCategories are two categories of the owner, each under the other, written by fixtures: no
// operation of the API makes a loop.
func (f fixture) loopedCategories(t *testing.T) (one, two int64) {
	t.Helper()
	one = f.category(t, f.userID, "Boucle une", nil)
	two = f.category(t, f.userID, "Boucle deux", &one)
	storetest.SetCategoryParent(t, f.dbPath, f.userID, one, &two)
	return one, two
}

// TestCategoryLoop follows the requirement « A loop in the stored tree stops no answer » of
// openspec/changes/category-levels/specs/category-management/spec.md.
func TestCategoryLoop(t *testing.T) {
	t.Parallel()
	t.Run("A loop written in the database stops no answer", func(t *testing.T) {
		f := newAnalysisFixture(t)
		one, two := f.loopedCategories(t)
		inOne, inTwo := f.extracted(t, "a"), f.extracted(t, "b")
		f.answered(t, inOne, store.CategoryChoice{ID: one})
		f.answered(t, inTwo, store.CategoryChoice{ID: two})
		waiting := f.extracted(t, "c")

		underDeadline("the list", func() {
			for _, id := range []int64{one, two} {
				assertMembers(t, f.listed(t, id), map[string]any{"item_count": float64(2), "display_color": devBlue})
			}
		})
		underDeadline("the items of a category", func() {
			wantSameIDs(t, "items of the loop", f.list(t, fmt.Sprintf("category=%d", one)).IDs, inOne, inTwo)
			wantSameIDs(t, "items of the loop searched", f.list(t, fmt.Sprintf("category=%d&q=fictif", one)).IDs, inOne, inTwo)
		})
		underDeadline("a full sync", func() {
			pages, _ := f.fullSync(t)
			for _, id := range []int64{one, two} {
				assertMembers(t, row(t, all(pages).Categories, idKey(id)), map[string]any{"item_count": float64(2)})
			}
		})
		underDeadline("the export", func() {
			a := f.export(t)
			for _, id := range []string{inOne, inTwo, waiting} {
				if !a.hasItem(t, id) {
					t.Errorf("the item %s is not in the archive", id)
				}
			}
		})
		underDeadline("a creation", func() {
			assertMembers(t, f.created(t, members{"name": "Nouvelle", "parent_id": one}), map[string]any{"parent_id": float64(one)})
		})
		underDeadline("the pass", func() {
			if err := f.pass.Run(context.Background()); err != nil {
				t.Errorf("Run: %v", err)
			}
		})
		if bodies := f.ai.Bodies(); len(bodies) != 1 || f.storedItem(t, f.userID, waiting).Status != "submitted" {
			t.Errorf("%d batches sent, the item is %s; want one, submitted", len(bodies), f.storedItem(t, f.userID, waiting).Status)
		}
	})

	t.Run("Moving a category of a loop to the root repairs it", func(t *testing.T) {
		f := newFixture(t)
		one, two := f.loopedCategories(t)
		underDeadline("the move", func() {
			assertMembers(t, f.edited(t, one, members{"parent_id": nil}), map[string]any{"parent_id": nil})
		})
		assertMembers(t, f.listed(t, two), map[string]any{"parent_id": float64(one)})
	})

	t.Run("the other writes end on a loop", func(t *testing.T) {
		f := newFixture(t)
		one, two := f.loopedCategories(t)
		underDeadline("a recolouring", func() {
			assertMembers(t, f.edited(t, one, members{"color": "#3A7D44"}), map[string]any{"display_color": "#3A7D44"})
			assertMembers(t, f.listed(t, two), map[string]any{"display_color": "#3A7D44"})
		})
		underDeadline("a move into the loop", func() {
			f.edited(t, f.categoryID(t, "Cuisine"), members{"parent_id": two})
		})
		underDeadline("a move inside the loop", func() {
			f.refusedEdit(t, one, members{"parent_id": f.categoryID(t, "Cuisine")}, http.StatusBadRequest, problemCategoryLoop)
		})
		underDeadline("a merge inside the loop", func() {
			f.refusedMerge(t, one, two, http.StatusBadRequest, problemInvalidMergeTarget)
		})
		underDeadline("a merge out of the loop", func() {
			f.merged(t, one, f.categoryID(t, "Plantes"))
			assertMembers(t, f.listed(t, two), map[string]any{"parent_id": float64(f.categoryID(t, "Plantes"))})
			f.wantNotListed(t, one)
		})
	})
}
