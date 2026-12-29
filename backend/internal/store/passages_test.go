package store_test

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the writes of the store do to the passages of a user (RG-164, RG-165, fiche-passages design D5), one
// subtest per scenario of openspec/changes/fiche-passages/specs, named after it. Every text is invented.

// passageID is the identifier of the n-th record of a test.
func passageID(n int) string { return fmt.Sprintf("01KDPASSAGE0000000000%05d", n) }

// did is the record n of what the user does to the passage path of item, on which Hippo wrote hippo.
func did(item store.Item, n int, change, path, hippo, text string) fiche.Passage {
	p := fiche.Passage{ID: passageID(n), Change: change, AnalyzedAt: *item.AnalyzedAt, Path: path, HippoText: hippo}
	if change != fiche.Removed {
		p.Text = &text
	}
	return p
}

// passaged writes passages on the item id of userID, one after the other, and returns it.
func (e *resultsEnv) passaged(t *testing.T, userID, id string, passages ...fiche.Passage) store.Item {
	t.Helper()
	for _, p := range passages {
		e.clock.Advance(time.Minute)
		if _, err := e.st.EditItem(t.Context(), userID, id, store.ItemEdit{Passage: &p}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
	}
	return e.item(t, userID, id)
}

// wantPassages checks the passages of it, word for word, in their order.
func wantPassages(t *testing.T, it store.Item, want ...fiche.Passage) {
	t.Helper()
	if !slices.EqualFunc(it.Passages, want, fiche.Passage.Same) {
		t.Errorf("passages = %+v\nwant %+v", it.Passages, want)
	}
}

// wantShown checks the text of the fiche as its user reads it.
func (e *resultsEnv) wantShown(t *testing.T, userID, id, want string) {
	t.Helper()
	if got := storetest.ItemAnalysisColumns(t, e.path, userID, id).ShownText; got == nil || *got != want {
		t.Errorf("shown_text = %v, want %q", got, want)
	}
}

// longTip is a tip of several passages, with its flat text.
func longTip(categoryID int64) store.Analysis {
	a := validTip(categoryID)
	a.FicheJSON = json.RawMessage(`{"template":"tip","tip":"A tip","steps":["One","Two","Three"],"materials":[],"warnings":[]}`)
	a.SearchText = "A tip\nOne\nTwo\nThree"
	return a
}

// fourPassages is an analysed item of the first user with a passage changed, one added, one annotated and
// one removed.
func (e *resultsEnv) fourPassages(t *testing.T) (id string, passages []fiche.Passage) {
	t.Helper()
	user := e.users[0]
	batchID, ids := e.submitted(t, user, 1)
	it := e.mustAnalyse(t, user, batchID, ids[0], longTip(e.categoryID(t, user, "Dev")))
	passages = []fiche.Passage{
		did(it, 1, fiche.Changed, "steps/0", "One", "Un zanzibar"), did(it, 2, fiche.Added, "steps/1", "Two", "Un pangolin"),
		did(it, 3, fiche.Annotated, "tip", "A tip", "Un wombat"), did(it, 4, fiche.Removed, "steps/2", "Three", ""),
	}
	wantPassages(t, e.passaged(t, user, ids[0], passages...), passages...)
	e.wantShown(t, user, ids[0], "A tip\nUn zanzibar\nTwo\nUn pangolin\nUn wombat")
	return ids[0], passages
}

// Requirement « An analysis keeps the words of the user and brings back what was removed ».
func TestPassagesOfAnAnalysis(t *testing.T) {
	t.Parallel()

	t.Run("A reanalysis keeps the words", func(t *testing.T) {
		e := newResultsEnv(t)
		id, passages := e.fourPassages(t)
		user, dev := e.users[0], e.categoryID(t, e.users[0], "Dev")
		const gone = "A tip\nDo it\nUn zanzibar\nUn pangolin\nUn wombat" // the new fiche, then what has no place

		e.clock.Advance(time.Minute)
		if got := e.writeCall(t, user, id, validTip(dev)); got.Settlement != store.SettledAnalyzed { // at once
			t.Fatalf("WriteCallAnalysis = %+v", got)
		}
		wantPassages(t, e.item(t, user, id), passages[:3]...)
		e.wantShown(t, user, id, gone)

		e.clock.Advance(time.Minute)
		if _, err := e.st.RetryItem(t.Context(), user, id); err != nil {
			t.Fatal(err)
		}
		wantPassages(t, e.item(t, user, id), passages[:3]...)
		batchID, moved, err := e.st.SubmitBatch(t.Context(), user, testBatch, []string{id}) // by the night batch
		if err != nil || len(moved) != 1 {
			t.Fatalf("SubmitBatch = %v, %v", moved, err)
		}
		it := e.mustAnalyse(t, user, batchID, id, validTip(dev))
		wantPassages(t, it, passages[:3]...)
		e.wantShown(t, user, id, gone)
		if string(it.FicheJSON) != string(tipFiche) {
			t.Errorf("fiche %s, want the new one of Hippo", it.FicheJSON)
		}
	})

	t.Run("A failed analysis changes nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		id, passages := e.fourPassages(t)
		user := e.users[0]
		if got := e.settleCall(t, user, id, store.OutcomeInvalid); got == store.SettledAnalyzed {
			t.Fatalf("settlement %s", got)
		}
		wantPassages(t, e.item(t, user, id), passages...)
		batchID, _, err := e.st.SubmitBatch(t.Context(), user, testBatch, []string{id})
		if err != nil {
			t.Fatal(err)
		}
		if got := e.settle(t, user, batchID, id, store.OutcomeInvalid); got == store.SettledAnalyzed {
			t.Fatalf("settlement %s", got)
		}
		wantPassages(t, e.item(t, user, id), passages...)
	})

	t.Run("an item with a removal alone has no passage left", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		id := e.analysed(t, user)
		e.passaged(t, user, id, did(e.item(t, user, id), 1, fiche.Removed, "steps/0", "Do it", ""))
		e.writeCall(t, user, id, validTip(e.categoryID(t, user, "Dev")))
		if got := storetest.ItemAnalysisColumns(t, e.path, user, id); got.Passages != nil || got.ShownText != nil {
			t.Errorf("passages %v, shown_text %v, want NULL", got.Passages, got.ShownText)
		}
	})

	t.Run("A second pass keeps the passages in their place", func(t *testing.T) {
		e := newResultsEnv(t)
		id, passages := e.fourPassages(t)
		user := e.users[0]
		written, err := e.st.CompleteFiche(t.Context(), user, id, *e.item(t, user, id).AnalyzedAt, callProvenance, store.Completion{
			FicheJSON:  json.RawMessage(`{"template":"tip","tip":"A tip","steps":["Zero","One","Two","Three"],"materials":[],"warnings":[]}`),
			SearchText: "A tip\nZero\nOne\nTwo\nThree", SchemaVersion: 2,
		})
		if err != nil || !written {
			t.Fatalf("CompleteFiche = %v, %v", written, err)
		}
		wantPassages(t, e.item(t, user, id), passages...)
		e.wantShown(t, user, id, "A tip\nZero\nUn zanzibar\nTwo\nUn pangolin\nUn wombat")
	})
}

// Requirement « Deleting an item removes it for good ».
func TestPassagesOfADeletedItem(t *testing.T) {
	t.Parallel()
	t.Run("No word is left", func(t *testing.T) {
		e := newResultsEnv(t)
		id, _ := e.fourPassages(t)
		if _, err := e.st.DeleteItem(context.Background(), e.users[0], id); err != nil {
			t.Fatal(err)
		}
		for _, line := range dumpRows(t, rawDB(t, e.path)) {
			for _, word := range []string{"zanzibar", "pangolin", "wombat"} {
				if strings.Contains(line, word) {
					t.Errorf("the database still holds %s", line)
				}
			}
		}
		assertIndexExact(t, e.st, e.path)
	})
}
