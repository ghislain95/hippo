package httpapi_test

import (
	"testing"
	"time"
)

// arranged gives the owner's categories ids, siblings, the positions 1, 2, 3 and so on.
func (f fixture) arranged(t *testing.T, ids ...int64) {
	t.Helper()
	parent, _ := f.listed(t, ids[0])["parent_id"].(float64)
	f.arrange(t, nil, []members{order(int64(parent), ids...)})
}

// wantPositions checks the position of each category of the owner in the list, 0 for none.
func (f fixture) wantPositions(t *testing.T, want map[int64]int) {
	t.Helper()
	listed := f.categories(t)
	for id, position := range want {
		var value any
		if position != 0 {
			value = float64(position)
		}
		c := row(t, listed, idKey(id))
		if c["position"] != value {
			t.Errorf("position of %v (%d) = %v, want %v", c["name"], id, c["position"], value)
		}
	}
}

// untouched runs do an hour later and checks that the categories ids of the owner keep their
// updated_at.
func (f fixture) untouched(t *testing.T, do func(), ids ...int64) {
	t.Helper()
	before := f.categories(t)
	f.clock.Advance(time.Hour)
	do()
	after := f.categories(t)
	for _, id := range ids {
		assertMembers(t, row(t, after, idKey(id)), map[string]any{"updated_at": row(t, before, idKey(id))["updated_at"]})
	}
}

// TestCategoryPositions follows the requirement « A category has a position among its siblings » of
// openspec/changes/category-order/specs/category-management/spec.md: one subtest per scenario, named
// after it. « An existing database gives no position » is a test of the store
// (migrations_position_test.go).
func TestCategoryPositions(t *testing.T) {
	t.Parallel()
	t.Run("A category that arrives has no position", func(t *testing.T) {
		f := newFixture(t)
		maison, menage, bricolage := f.categoryID(t, "Maison & quotidien"), f.categoryID(t, "Ménage"), f.categoryID(t, "Bricolage")
		plantes := f.categoryID(t, "Plantes")
		f.arranged(t, menage, bricolage)
		f.arranged(t, f.categoryID(t, "Cuisine"), plantes)
		f.untouched(t, func() {
			jardin := f.created(t, members{"name": "Jardin", "parent_id": maison})
			assertMembers(t, jardin, map[string]any{"position": nil, "parent_id": float64(maison)})
			assertMembers(t, f.edited(t, plantes, members{"parent_id": maison}), map[string]any{"position": nil, "parent_id": float64(maison)})
			f.wantPositions(t, map[int64]int{idOf(t, jardin): 0, plantes: 0, menage: 1, bricolage: 2})
		}, menage, bricolage)
	})

	t.Run("An edit that keeps the parent keeps the position", func(t *testing.T) {
		f := newFixture(t)
		cuisine := f.categoryID(t, "Cuisine")
		f.arranged(t, f.categoryID(t, "Dev"), cuisine)
		assertMembers(t, f.edited(t, cuisine, members{"name": "Recettes"}), map[string]any{"position": float64(2), "name": "Recettes"})
		f.writesNothing(t, func() {
			assertMembers(t, f.edited(t, cuisine, members{"parent_id": nil}), map[string]any{"position": float64(2), "parent_id": nil})
		})
		// The other answers that hold a category give the same.
		f.wantPositions(t, map[int64]int{cuisine: 2})
		pages, _ := f.fullSync(t)
		assertMembers(t, row(t, all(pages).Categories, idKey(cuisine)), map[string]any{"position": float64(2)})
	})

	t.Run("A merge keeps the positions of the target only", func(t *testing.T) {
		f := newFixture(t)
		photo, dev := f.under(t, 0, "Photo"), f.categoryID(t, "Dev")
		tools, film, touchUp := f.under(t, photo, "Outils"), f.under(t, photo, "Argentique"), f.under(t, photo, "Retouche")
		rust, devTools := f.under(t, dev, "Rust"), f.under(t, dev, "Outils")
		f.arranged(t, tools, film, touchUp)
		f.arranged(t, rust, devTools)
		f.arranged(t, dev)
		assertMembers(t, f.merged(t, photo, dev), map[string]any{"position": float64(1)})
		f.wantPositions(t, map[int64]int{dev: 1, rust: 1, devTools: 2, film: 0, touchUp: 0})
		for _, id := range []int64{film, touchUp} {
			assertMembers(t, f.listed(t, id), map[string]any{"parent_id": float64(dev)})
		}
	})

	t.Run("A deleted category leaves the others as they are", func(t *testing.T) {
		f := newFixture(t)
		first, second, third := f.categoryID(t, "Dev"), f.categoryID(t, "Plantes"), f.categoryID(t, "IA")
		f.arranged(t, first, second, third)
		f.untouched(t, func() { f.deletedCategory(t, second) }, first, third)
		f.wantPositions(t, map[int64]int{first: 1, third: 3})
	})

	t.Run("a proposed category is answered by the review with its position", func(t *testing.T) {
		f := newFixture(t)
		photo := f.proposedCategory(t, "Photo", nil)
		f.arranged(t, f.categoryID(t, "Dev"), photo)
		r := f.review(t, testToken)
		assertMembers(t, row(t, r.ProposedCategories, idKey(photo)), map[string]any{"position": float64(2)})
	})
}
