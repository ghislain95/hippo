package analysis_test

import (
	"bytes"
	"context"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// arrange applies a to the categories of userID, and fails the test when it writes nothing: it
// would prove nothing.
func (e *env) arrange(t *testing.T, userID string, a store.CategoryArrangement) {
	t.Helper()
	arranged, err := e.st.ArrangeCategories(context.Background(), userID, a)
	if err != nil || arranged.Written == 0 {
		t.Fatalf("ArrangeCategories = %+v, %v; want categories written", arranged, err)
	}
}

// siblings are the categories of userID directly under parent, nil for the roots, by id.
func (e *env) siblings(t *testing.T, userID string, parent *int64) []store.SyncCategory {
	t.Helper()
	listed, err := e.st.ListCategories(context.Background(), userID)
	if err != nil {
		t.Fatalf("ListCategories: %v", err)
	}
	return slices.DeleteFunc(listed, func(c store.SyncCategory) bool {
		return (c.ParentID == nil) != (parent == nil) || (parent != nil && *c.ParentID != *parent)
	})
}

// backwards is the order of siblings against their ids.
func backwards(parent *int64, siblings []store.SyncCategory) store.CategoryOrder {
	order := store.CategoryOrder{ParentID: parent}
	for _, c := range slices.Backward(siblings) {
		order.IDs = append(order.IDs, c.ID)
	}
	return order
}

// TestCategoryOrderAndAI follows the requirement « The order of the user is not given to the AI » of
// openspec/changes/category-order/specs/classification/spec.md (RG-132): one subtest per scenario,
// named after it.
func TestCategoryOrderAndAI(t *testing.T) {
	t.Parallel()
	t.Run("An arrangement without a move changes nothing the AI receives", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		e.note(t, userID, "Une idée")
		before, _ := e.build(t, userID)
		dev := e.categoryID(t, userID, "Dev")
		e.arrange(t, userID, store.CategoryArrangement{Orders: []store.CategoryOrder{
			backwards(nil, e.siblings(t, userID, nil)), backwards(&dev, e.siblings(t, userID, &dev)),
		}})
		e.run(t, e.passConfig(t))
		bodies := e.ai.Bodies()
		if len(bodies) != 1 {
			t.Fatalf("%d batches sent, want one", len(bodies))
		}
		if !bytes.Equal(bodies[0].Raw, before) {
			t.Errorf("the request changed:\n%s\nwas\n%s", bodies[0].Raw, before)
		}
	})

	t.Run("A proposal comes last among arranged siblings", func(t *testing.T) {
		e := newResultsEnv(t)
		maison := e.categoryID(t, e.userID, "Maison & quotidien")
		e.arrange(t, e.userID, store.CategoryArrangement{Orders: []store.CategoryOrder{backwards(&maison, e.siblings(t, e.userID, &maison))}})
		before := e.siblings(t, e.userID, &maison)
		b, ids := e.submitted(t, 1)
		e.clock.Advance(time.Hour)
		e.apply(t, b, valid(t, ids[0], tipInput(0).with("category", map[string]any{"proposed": map[string]any{
			"name": "Jardin", "parent_id": maison, "description": "Potager et extérieur.", "reason": "Aucune ne convient.",
		}})))
		after := e.siblings(t, e.userID, &maison)
		if len(before) != 3 || len(after) != 4 {
			t.Fatalf("%d then %d categories under the root, want 3 then 4", len(before), len(after))
		}
		if jardin := after[3]; jardin.Name != "Jardin" || jardin.Status != "proposed" || jardin.Position != nil {
			t.Errorf("the proposal = %+v, want Jardin, proposed, without a position", jardin)
		}
		for i, was := range before {
			got := after[i]
			if got.ID != was.ID || got.Position == nil || *got.Position != len(before)-i || !got.UpdatedAt.Equal(was.UpdatedAt) {
				t.Errorf("%s: position %v at %s, want %d at %s", was.Name, got.Position, got.UpdatedAt, len(before)-i, was.UpdatedAt)
			}
		}
	})
}
