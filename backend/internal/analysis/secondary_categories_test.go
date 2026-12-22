package analysis_test

import (
	"bytes"
	"context"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// alsoIn gives the item id of userID the main category main and others as other categories, by hand.
func (e *env) alsoIn(t *testing.T, userID, id string, main int64, others ...int64) {
	t.Helper()
	if _, err := e.st.EditItem(context.Background(), userID, id, store.ItemEdit{
		CategoryID: store.Change[int64]{Set: true, Value: &main}, SecondaryCategoryIDs: &others,
	}); err != nil {
		t.Fatalf("EditItem: %v", err)
	}
}

// TestSecondaryCategoriesAndAI follows the requirement « The other categories of an item are not given
// to the AI » of openspec/changes/secondary-categories/specs/classification/spec.md (RG-12, RG-50,
// RG-61): one subtest per scenario, named after it.
func TestSecondaryCategoriesAndAI(t *testing.T) {
	t.Parallel()

	t.Run("Other categories change nothing that is sent", func(t *testing.T) {
		e := newResultsEnv(t)
		ia, maison := e.categoryID(t, e.userID, "IA"), e.categoryID(t, e.userID, "Maison & quotidien")
		infra, plantes := e.categoryID(t, e.userID, "Infra & DevOps"), e.categoryID(t, e.userID, "Plantes")
		public := e.analysed(t)
		e.alsoIn(t, e.userID, public, ia)
		e.requeue(t, public)
		text := "zanzibar"
		private := e.capture(t, e.userID, store.NewItem{
			Kind: "note", Source: "manual", Status: "queued", Title: "zanzibar", UserNote: &text, IsPrivate: true,
		}, store.Extraction{Mode: "none"})
		e.alsoIn(t, e.userID, private, maison)
		before, _ := e.build(t, e.userID)

		e.alsoIn(t, e.userID, public, ia, infra)
		e.alsoIn(t, e.userID, private, maison, plantes)
		e.run(t, e.passConfig(t))
		bodies := e.ai.Bodies()
		if len(bodies) != 1 || !slices.Equal(bodies[0].IDs(), []string{public}) {
			t.Fatalf("sent %v in %d batches, want the public item %s alone", e.sentIDs(), len(bodies), public)
		}
		if !bytes.Equal(bodies[0].Raw, before) {
			t.Errorf("the request changed:\n%s\nwas\n%s", bodies[0].Raw, before)
		}
		for _, secret := range []string{text, private} {
			if bytes.Contains(bodies[0].Raw, []byte(secret)) {
				t.Errorf("the request holds %q of the private item", secret)
			}
		}
	})

	t.Run("A reanalysis keeps the categories given by hand", func(t *testing.T) {
		e := newResultsEnv(t)
		ia, infra, dev := e.categoryID(t, e.userID, "IA"), e.categoryID(t, e.userID, "Infra & DevOps"), e.categoryID(t, e.userID, "Dev")
		id := e.analysed(t)
		e.alsoIn(t, e.userID, id, ia, infra)
		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.apply(t, b, valid(t, id, tipInput(dev).with("fiche", otherTipFiche)))
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) {
			t.Errorf("item %s with fiche %s, want analyzed with its new fiche", it.Status, it.FicheJSON)
		}
		if it.CategoryID == nil || *it.CategoryID != ia || !slices.Equal(it.SecondaryCategoryIDs, []int64{infra}) {
			t.Errorf("item in %v and %v, want in %d and %d", it.CategoryID, it.SecondaryCategoryIDs, ia, infra)
		}
	})
}
