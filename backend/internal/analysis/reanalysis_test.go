package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file play a nightly reanalysis through the real pass, the fake AI service
// and a real database (analyze-and-retry, task 3.5): an analysed item queued again with
// « Relancer » (store.RetryItem, which the route of group 6 calls), then sent and applied.

// otherTipFiche is a valid tip fiche other than tipFiche: the fiche of a reanalysis.
var otherTipFiche = json.RawMessage(`{"template":"tip","tip":"Une autre astuce fictive.","steps":["Faire cela."],"materials":[],"warnings":[]}`)

// analysed sends a new item of the user in a batch whose valid response analyses it with
// tipFiche, and returns its id.
func (e *resultsEnv) analysed(t *testing.T) string {
	t.Helper()
	b, ids := e.submitted(t, 1)
	e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev"))))
	if it := e.item(t, e.userID, ids[0]); it.Status != "analyzed" || string(it.FicheJSON) != string(tipFiche) {
		t.Fatalf("set-up: item %s with fiche %s, want analyzed with tipFiche", it.Status, it.FicheJSON)
	}
	return ids[0]
}

// requeue queues the item id of the user again, as « Relancer » does.
func (e *resultsEnv) requeue(t *testing.T, id string) {
	t.Helper()
	if _, err := e.st.RetryItem(context.Background(), e.userID, id); err != nil {
		t.Fatalf("RetryItem: %v", err)
	}
}

func TestReanalysis(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A reanalysis resets the reading position", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t)
		storetest.SetReading(t, e.path, e.userID, id, "in_progress", 0.6)
		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)

		e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", otherTipFiche)))
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) || it.ReadProgress != 0 || it.ReadStatus != "in_progress" {
			t.Errorf("item %s, fiche %s, read %s at %v; want analyzed with the new fiche, in_progress at 0",
				it.Status, it.FicheJSON, it.ReadStatus, it.ReadProgress)
		}
	})

	t.Run("A first analysis leaves the reading position alone", func(t *testing.T) {
		e := newResultsEnv(t)
		ids := e.items(t, e.userID, 1)
		storetest.SetReading(t, e.path, e.userID, ids[0], "in_progress", 0.3)
		b := e.sent(t, e.userID, e.newBatch(), ids...)

		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev"))))
		if it := e.item(t, e.userID, ids[0]); it.Status != "analyzed" || it.ReadProgress != 0.3 {
			t.Errorf("item %s at %v, want analyzed at 0.3", it.Status, it.ReadProgress)
		}
	})

	t.Run("A nightly reanalysis keeps the user's fields", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t)
		storetest.AttachTag(t, e.path, e.userID, id, storetest.AddTag(t, e.path, e.userID, "perso"))
		storetest.SetUserEdited(t, e.path, e.userID, id, "tags")
		storetest.SetPinned(t, e.path, e.userID, id, true)
		storetest.SetReading(t, e.path, e.userID, id, "read", 1)
		before := e.item(t, e.userID, id)
		tags := e.tagNames(t, before)
		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)

		e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", otherTipFiche).
			with("tags", []any{"alpha", "beta"})))
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || string(it.FicheJSON) != string(otherTipFiche) || !it.IsPinned || it.ReadStatus != "read" ||
			it.ReadProgress != 0 {
			t.Errorf("item %s, fiche %s, pinned %v, read %s at %v; want analyzed with the new fiche, pinned, read at 0",
				it.Status, it.FicheJSON, it.IsPinned, it.ReadStatus, it.ReadProgress)
		}
		if got := e.tagNames(t, it); !slices.Equal(got, tags) {
			t.Errorf("tags %v, want the corrected ones %v", got, tags)
		}
	})

	t.Run("A reanalysis left out of the send goes back to its fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t)
		e.requeue(t, id)
		other := e.items(t, e.userID, 1)[0]
		cfg := e.passConfig(t)
		analysis.WithAfterSubmit(&cfg, func(ctx context.Context, user, _ string) {
			if it := e.item(t, user, id); it.Status != "submitted" {
				t.Errorf("the item is %s at the hook, want submitted", it.Status)
			}
			if _, err := e.st.SetPrivate(ctx, user, id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		e.run(t, cfg)

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || fmt.Sprint(bodies[0].IDs()) != fmt.Sprint([]string{other}) || bytes.Contains(bodies[0].Raw, []byte(id)) {
			t.Fatalf("sent %v in %d bodies, want one batch with only %s", e.sentIDs(), len(bodies), other)
		}
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || !it.IsPrivate || it.BatchID != nil || string(it.FicheJSON) != string(tipFiche) {
			t.Errorf("item %s, private %v, batch %v, fiche %s; want analyzed, private, no batch, its fiche",
				it.Status, it.IsPrivate, it.BatchID, it.FicheJSON)
		}
	})

	t.Run("A rejected reanalysis of an item made private goes back to its fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t)
		analysedAt := e.item(t, e.userID, id).AnalyzedAt
		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)
		if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}

		e.apply(t, b, succeeded(id)) // no tool call: rejected
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || !it.IsPrivate || string(it.FicheJSON) != string(tipFiche) || it.Attempts != 0 ||
			it.LastError != nil || !it.AnalyzedAt.Equal(*analysedAt) {
			t.Errorf("item %s, private %v, fiche %s, attempts %d, last_error %v, analyzed_at %v; want analyzed, private, "+
				"its fiche, no attempt nor error, analyzed_at %v", it.Status, it.IsPrivate, it.FicheJSON, it.Attempts, it.LastError,
				it.AnalyzedAt, analysedAt)
		}
		if queue, err := e.st.AnalysisQueue(ctx, e.userID, 200); err != nil || len(queue) != 0 {
			t.Errorf("queue = %v, %v; want empty", queue, err)
		}
	})
}
