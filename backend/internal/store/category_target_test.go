package store_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestFinalTarget follows design D8 of manage-categories: the live category a category id of a
// user is or ends at, every hop filtered by the user (RG-74, RG-90).
func TestFinalTarget(t *testing.T) {
	t.Parallel()
	// chain writes four roots a, b, c, d of the owner, and merges the first hops of them in turn.
	chain := func(t *testing.T, hops int) (*editEnv, []int64) {
		t.Helper()
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive", "Quatre fictive")
		for i := range hops {
			e.mustMerge(t, ids[i], ids[i+1])
		}
		return e, ids
	}
	want := func(t *testing.T, e *editEnv, userID string, id, target int64) {
		t.Helper()
		got, found := store.FinalTargetForTest(t, e.st, userID, id)
		if got != target || found != (target != 0) {
			t.Errorf("final target of %d = %d, %v; want %d", id, got, found, target)
		}
	}

	t.Run("a live category is its own target", func(t *testing.T) {
		e, ids := chain(t, 0)
		want(t, e, e.owner, ids[0], ids[0])
	})
	t.Run("a proposed category is its own target", func(t *testing.T) {
		e := newEditEnv(t)
		id := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Photo", Status: "proposed"})
		want(t, e, e.owner, id, id)
	})
	t.Run("one merge is followed", func(t *testing.T) {
		e, ids := chain(t, 1)
		want(t, e, e.owner, ids[0], ids[1])
	})
	t.Run("three merges are followed, from each place", func(t *testing.T) {
		e, ids := chain(t, 3)
		for _, id := range ids {
			want(t, e, e.owner, id, ids[3])
		}
	})
	t.Run("a category deleted by hand has no target, wherever it is in the chain", func(t *testing.T) {
		for hops := range 4 {
			e, ids := chain(t, hops)
			e.mustDelete(t, ids[hops])
			for _, id := range ids[:hops+1] {
				want(t, e, e.owner, id, 0)
			}
		}
	})
	t.Run("an unknown id has no target", func(t *testing.T) {
		e, _ := chain(t, 1)
		want(t, e, e.owner, 999999, 0)
	})
	t.Run("another user's category has no target", func(t *testing.T) {
		e, ids := chain(t, 1)
		want(t, e, e.other, ids[0], 0)
		want(t, e, e.other, ids[1], 0)
	})
	t.Run("a hop of another user is not followed, wherever it is in the chain", func(t *testing.T) {
		for hops := range 3 {
			e, ids := chain(t, hops)
			theirs := storetest.AddCategory(t, e.path, e.other, storetest.NewCategory{Name: "Autre fictive", Status: "active"})
			storetest.MergeCategory(t, e.path, e.owner, ids[hops], theirs, e.clock.Now())
			for _, id := range ids[:hops+1] {
				want(t, e, e.owner, id, 0)
			}
			// Not even when the other user's category leads back to one of the owner's.
			storetest.MergeCategory(t, e.path, e.other, theirs, ids[3], e.clock.Now())
			for _, id := range ids[:hops+1] {
				want(t, e, e.owner, id, 0)
			}
		}
	})
	t.Run("a forged cycle ends without a target", func(t *testing.T) {
		e, ids := chain(t, 1)
		storetest.MergeCategory(t, e.path, e.owner, ids[1], ids[0], e.clock.Now())
		want(t, e, e.owner, ids[0], 0)
		want(t, e, e.owner, ids[1], 0)
	})
}
