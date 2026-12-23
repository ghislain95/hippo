package store_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of the direct write path (analyze-and-retry design D3, D5), of « Relancer » (D8)
// and of the cancel of a queued reanalysis of a private item (D6).

// callProvenance is the configuration a direct call was built with: other versions than the
// batches of these tests (testBatch), so that a test tells where the versions came from.
var callProvenance = store.Provenance{Model: "claude-haiku-direct", PromptVersion: 4, EnvelopeVersion: 2}

// analysed plays a batch that analyses a new extracted link of userID with a valid tip, and
// returns its id. The clock moves on after it.
func (e *resultsEnv) analysed(t *testing.T, userID string) string {
	t.Helper()
	batchID, ids := e.submitted(t, userID, 1)
	e.mustAnalyse(t, userID, batchID, ids[0], validTip(e.categoryID(t, userID, "Dev")))
	e.clock.Advance(time.Minute)
	return ids[0]
}

// extractedLink captures a new link of userID and writes its extraction.
func (e *resultsEnv) extractedLink(t *testing.T, userID string) string {
	t.Helper()
	e.n++
	e.clock.Advance(time.Second)
	full := store.Extraction{Mode: "full", ContentText: ptr("Body")}
	return extracted(t, e.st, userID, link(fmt.Sprintf("https://example.com/d/%d", e.n)), full).ID
}

// atStatus returns a new item of userID in status, reached through the store's functions
// where one writes it: queued (captured), extracted, submitted (in a batch in progress),
// analyzed (by a batch), failed (three attempts, invalid_response, its batch kept).
func (e *resultsEnv) atStatus(t *testing.T, userID, status string) string {
	t.Helper()
	switch status {
	case "queued":
		e.n++
		item, _ := capture(t, e.st, userID, link(fmt.Sprintf("https://example.com/q/%d", e.n)), keepNote)
		return item.ID
	case "extracted":
		return e.extractedLink(t, userID)
	case "submitted":
		_, ids := e.submitted(t, userID, 1)
		return ids[0]
	case "analyzed":
		return e.analysed(t, userID)
	case "failed":
		_, ids := e.submitted(t, userID, 1)
		storetest.SetAnalysisState(t, e.path, userID, ids[0], "failed", nil, store.MaxAttempts)
		storetest.SetLastError(t, e.path, userID, ids[0], store.LastErrorInvalidResponse)
		e.clock.Advance(time.Minute)
		return ids[0]
	}
	t.Fatalf("no item at status %s", status)
	return ""
}

func (e *resultsEnv) writeCall(t *testing.T, userID, itemID string, a store.Analysis) store.AnalysisWrite {
	t.Helper()
	written, err := e.st.WriteCallAnalysis(context.Background(), userID, itemID, callProvenance, a)
	if err != nil {
		t.Fatalf("WriteCallAnalysis: %v", err)
	}
	return written
}

func (e *resultsEnv) settleCall(t *testing.T, userID, itemID string, outcome store.Outcome) store.Settlement {
	t.Helper()
	settled, err := e.st.SettleCall(context.Background(), userID, itemID, outcome)
	if err != nil {
		t.Fatalf("SettleCall(%s): %v", outcome, err)
	}
	return settled
}

// retried reads the cut-retry mark of an item.
func (e *resultsEnv) retried(t *testing.T, userID, itemID string) bool {
	t.Helper()
	_, retried := store.AnalysisColumnsForTest(t, e.st, userID, itemID)
	return retried
}

func TestItemForAnalysis(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("returns the item at every status, with its status and what its request needs", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, status := range []string{"queued", "extracted", "submitted", "analyzed", "failed"} {
			id := e.atStatus(t, e.users[0], status)
			got, err := e.st.ItemForAnalysis(ctx, e.users[0], id)
			if err != nil || got.ID != id || got.Status != status || got.Kind != "link" || got.URL == nil || got.IsPrivate ||
				got.Assets == nil {
				t.Errorf("%s: ItemForAnalysis = %+v, %v; want the public link at status %s with its assets", status, got, err, status)
			}
		}
	})

	t.Run("returns a private item, flagged, and its cut-retry mark", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
		if _, err := e.st.SetPrivate(ctx, e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		got, err := e.st.ItemForAnalysis(ctx, e.users[0], id)
		if err != nil || !got.IsPrivate || !got.IncompleteRetried || got.Status != "extracted" {
			t.Errorf("ItemForAnalysis = %+v, %v; want private, retried, extracted", got, err)
		}
	})

	t.Run("a deleted, unknown or another user's item is not found", func(t *testing.T) {
		e := newResultsEnv(t)
		deleted := e.extractedLink(t, e.users[0])
		storetest.DeleteItem(t, e.path, e.users[0], deleted)
		theirs := e.extractedLink(t, e.users[1])
		for _, id := range []string{deleted, "01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ", theirs} {
			if got, err := e.st.ItemForAnalysis(ctx, e.users[0], id); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("item %s: ItemForAnalysis = %+v, %v; want ErrNotFound", id, got, err)
			}
		}
	})
}

func TestWriteCallAnalysis(t *testing.T) {
	t.Parallel()
	for _, status := range []string{"extracted", "analyzed", "failed"} {
		t.Run("writes a valid response over an item "+status, func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.atStatus(t, e.users[0], status)
			storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
			before := e.item(t, e.users[0], id)
			a := validTip(e.categoryID(t, e.users[0], "Dev"))
			a.FicheJSON = newTipFiche

			if got := e.writeCall(t, e.users[0], id, a); got.Settlement != store.SettledAnalyzed || got.Reason != "" {
				t.Fatalf("WriteCallAnalysis = %+v, want analyzed", got)
			}
			after := e.item(t, e.users[0], id)
			if after.Status != "analyzed" || string(after.FicheJSON) != string(newTipFiche) || after.Attempts != 0 ||
				after.LastError != nil || after.BatchID != nil || after.AnalyzedAt == nil || !after.AnalyzedAt.Equal(e.clock.Now()) {
				t.Errorf("item = %s, fiche %s, attempts %d, last_error %v, batch %v, analyzed_at %v; want analyzed with the new "+
					"fiche, counters reset, no batch, analysed now", after.Status, after.FicheJSON, after.Attempts, after.LastError,
					after.BatchID, after.AnalyzedAt)
			}
			if *after.Model != callProvenance.Model || *after.PromptVersion != 4 || *after.EnvelopeVersion != 2 {
				t.Errorf("model %s, prompt %d, envelope %d; want the call's %s, 4, 2",
					*after.Model, *after.PromptVersion, *after.EnvelopeVersion, callProvenance.Model)
			}
			if e.retried(t, e.users[0], id) {
				t.Error("the cut-retry mark is kept, want it reset")
			}
			e.assertWritten(t, before, after)
		})
	}

	t.Run("an item queued or submitted is not written", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, status := range []string{"queued", "submitted"} {
			id := e.atStatus(t, e.users[0], status)
			before := e.item(t, e.users[0], id)
			seq := store.SequenceForTest(t, e.st)
			if got := e.writeCall(t, e.users[0], id, validTip(e.categoryID(t, e.users[0], "Dev"))); got.Settlement != store.SettledNotSubmitted {
				t.Errorf("%s: WriteCallAnalysis = %+v, want not_submitted", status, got)
			}
			assertUnchanged(t, before, e.item(t, e.users[0], id))
			if got := store.SequenceForTest(t, e.st); got != seq {
				t.Errorf("%s: sequence %d → %d, want nothing written", status, seq, got)
			}
		}
	})

	t.Run("a deleted item is not written and creates no proposal", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		storetest.DeleteItem(t, e.path, e.users[0], id)
		seq := store.SequenceForTest(t, e.st)
		a := withProposedCategory(validTip(0, "alpha"), "Kubernetes", nil)

		if got := e.writeCall(t, e.users[0], id, a); got.Settlement != store.SettledDeleted {
			t.Errorf("WriteCallAnalysis = %+v, want deleted", got)
		}
		if got := store.SequenceForTest(t, e.st); got != seq {
			t.Errorf("sequence %d → %d, want nothing written", seq, got)
		}
		if found := categoryNamed(t, e.st, e.users[0], "Kubernetes"); len(found) != 0 {
			t.Errorf("Kubernetes created for a deleted item: %+v", found)
		}
	})

	t.Run("another user's item is not written", func(t *testing.T) {
		e := newResultsEnv(t)
		theirs := e.extractedLink(t, e.users[1])
		before := e.item(t, e.users[1], theirs)
		if got := e.writeCall(t, e.users[0], theirs, validTip(e.categoryID(t, e.users[0], "Dev"))); got.Settlement != store.SettledNotSubmitted {
			t.Errorf("WriteCallAnalysis = %+v, want not_submitted", got)
		}
		assertUnchanged(t, before, e.item(t, e.users[1], theirs))
	})

	t.Run("a field corrected by hand is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		storetest.SetUserEdited(t, e.path, e.users[0], id, "category")
		dev := e.categoryID(t, e.users[0], "Dev")

		e.writeCall(t, e.users[0], id, validTip(e.categoryID(t, e.users[0], "Plantes")))
		if got := e.item(t, e.users[0], id); got.Status != "analyzed" || got.CategoryID == nil || *got.CategoryID != dev {
			t.Errorf("item = %s in category %v, want analyzed and still in Dev (%d)", got.Status, got.CategoryID, dev)
		}
	})

	t.Run("a response rejected by the database counts an attempt from zero for a failed item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.atStatus(t, e.users[0], "failed")
		before := e.item(t, e.users[0], id)

		got := e.writeCall(t, e.users[0], id, validTip(99999))
		after := e.item(t, e.users[0], id)
		if got.Settlement != store.SettledExtracted || got.Reason != store.RejectUnknownCategory || after.Status != "extracted" ||
			after.Attempts != 1 || after.BatchID != nil {
			t.Errorf("WriteCallAnalysis = %+v, item %s attempts %d batch %v; want extracted, 1 attempt, no batch",
				got, after.Status, after.Attempts, after.BatchID)
		}
		e.assertWritten(t, before, after)
	})
}

// newTipFiche is a tip fiche other than tipFiche, so that a test sees the fiche replaced.
var newTipFiche = json.RawMessage(`{"template":"tip","summary":"Nouveau résumé","steps":["Do it again"]}`)

func TestSettleCall(t *testing.T) {
	t.Parallel()
	// setup builds the starting item; want is the expected item after the outcome.
	type want struct {
		status    string
		attempts  int64
		lastError *string
		retried   bool
		fiche     bool
	}
	cases := []struct {
		name    string
		setup   func(t *testing.T, e *resultsEnv) string
		outcome store.Outcome
		settled store.Settlement
		want    want
	}{
		{"a failed item counts its attempts from zero", func(t *testing.T, e *resultsEnv) string {
			return e.atStatus(t, e.users[0], "failed")
		}, store.OutcomeInvalid, store.SettledExtracted, want{"extracted", 1, ptr(store.LastErrorInvalidResponse), false, false}},
		{"a request errored over a failed item counts one attempt", func(t *testing.T, e *resultsEnv) string {
			return e.atStatus(t, e.users[0], "failed")
		}, store.OutcomeErrored, store.SettledExtracted, want{"extracted", 1, ptr(store.LastErrorRequestErrored), false, false}},
		{"an invalid response over an analysed item keeps its fiche and goes back to the queue", func(t *testing.T, e *resultsEnv) string {
			return e.analysed(t, e.users[0])
		}, store.OutcomeInvalid, store.SettledExtracted, want{"extracted", 1, ptr(store.LastErrorInvalidResponse), false, true}},
		{"the third invalid response fails the item", func(t *testing.T, e *resultsEnv) string {
			id := e.extractedLink(t, e.users[0])
			storetest.SetAnalysisState(t, e.path, e.users[0], id, "extracted", nil, 2)
			return id
		}, store.OutcomeInvalid, store.SettledFailed, want{"failed", 3, ptr(store.LastErrorInvalidResponse), false, false}},
		{"a first cut response is marked retried without attempt", func(t *testing.T, e *resultsEnv) string {
			id := e.extractedLink(t, e.users[0])
			storetest.SetAnalysisState(t, e.path, e.users[0], id, "extracted", nil, 1)
			return id
		}, store.OutcomeCut, store.SettledExtracted, want{"extracted", 1, nil, true, false}},
		{"a cut response over an analysed item keeps its fiche", func(t *testing.T, e *resultsEnv) string {
			return e.analysed(t, e.users[0])
		}, store.OutcomeCut, store.SettledExtracted, want{"extracted", 0, nil, true, true}},
		{"a cut response over a failed item counts from zero", func(t *testing.T, e *resultsEnv) string {
			return e.atStatus(t, e.users[0], "failed")
		}, store.OutcomeCut, store.SettledExtracted, want{"extracted", 0, nil, true, false}},
		{"a second cut response fails the item as too long", func(t *testing.T, e *resultsEnv) string {
			id := e.extractedLink(t, e.users[0])
			storetest.SetAnalysisState(t, e.path, e.users[0], id, "extracted", nil, 1)
			storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
			return id
		}, store.OutcomeCut, store.SettledFailed, want{"failed", 1, ptr(store.LastErrorTooLong), true, false}},
		{"a second cut response over a failed item fails it as too long without its batch", func(t *testing.T, e *resultsEnv) string {
			id := e.atStatus(t, e.users[0], "failed")
			storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
			return id
		}, store.OutcomeCut, store.SettledFailed, want{"failed", 0, ptr(store.LastErrorTooLong), true, false}},
		{"a storage failure counts one attempt", func(t *testing.T, e *resultsEnv) string {
			return e.extractedLink(t, e.users[0])
		}, store.OutcomeStorageFailed, store.SettledExtracted, want{"extracted", 1, ptr(store.LastErrorStorageFailed), false, false}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id := tc.setup(t, e)
			before := e.item(t, e.users[0], id)
			e.clock.Advance(time.Minute)

			if got := e.settleCall(t, e.users[0], id, tc.outcome); got != tc.settled {
				t.Errorf("settlement = %s, want %s", got, tc.settled)
			}
			after := e.item(t, e.users[0], id)
			lastError := func(p *string) string {
				if p == nil {
					return "null"
				}
				return *p
			}
			if after.Status != tc.want.status || after.Attempts != tc.want.attempts ||
				lastError(after.LastError) != lastError(tc.want.lastError) || after.BatchID != nil {
				t.Errorf("item = %s, attempts %d, last_error %s, batch %v; want %s, %d, %s, no batch", after.Status,
					after.Attempts, lastError(after.LastError), after.BatchID, tc.want.status, tc.want.attempts, lastError(tc.want.lastError))
			}
			if got := e.retried(t, e.users[0], id); got != tc.want.retried {
				t.Errorf("cut-retry mark = %v, want %v", got, tc.want.retried)
			}
			if hasFiche := after.FicheJSON != nil; hasFiche != tc.want.fiche || string(after.FicheJSON) != string(before.FicheJSON) {
				t.Errorf("fiche %s → %s, want it kept (present: %v)", before.FicheJSON, after.FicheJSON, tc.want.fiche)
			}
			e.assertWritten(t, before, after)
		})
	}

	t.Run("an item queued or submitted is not written, a deleted one neither", func(t *testing.T) {
		e := newResultsEnv(t)
		queued, submitted := e.atStatus(t, e.users[0], "queued"), e.atStatus(t, e.users[0], "submitted")
		deleted := e.extractedLink(t, e.users[0])
		storetest.DeleteItem(t, e.path, e.users[0], deleted)
		seq := store.SequenceForTest(t, e.st)
		for _, tc := range []struct {
			id   string
			want store.Settlement
		}{{queued, store.SettledNotSubmitted}, {submitted, store.SettledNotSubmitted}, {deleted, store.SettledDeleted}} {
			if got := e.settleCall(t, e.users[0], tc.id, store.OutcomeInvalid); got != tc.want {
				t.Errorf("item %s: settlement = %s, want %s", tc.id, got, tc.want)
			}
		}
		if got := store.SequenceForTest(t, e.st); got != seq {
			t.Errorf("sequence %d → %d, want nothing written", seq, got)
		}
	})

	t.Run("a requeue is not an outcome of a call", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		if _, err := e.st.SettleCall(context.Background(), e.users[0], id, store.OutcomeRequeue); err == nil {
			t.Error("SettleCall(requeue) = nil error, want a refusal")
		}
	})
}

func TestReadingPositionOnReanalysis(t *testing.T) {
	t.Parallel()
	// reanalyse writes a valid response over the item, by its batch or by a direct call.
	paths := []struct {
		name      string
		reanalyse func(t *testing.T, e *resultsEnv, id string)
	}{
		{"batch", func(t *testing.T, e *resultsEnv, id string) {
			if _, err := e.st.RetryItem(context.Background(), e.users[0], id); err != nil {
				t.Fatalf("RetryItem: %v", err)
			}
			batchID := e.submitIDs(t, e.users[0], id)
			e.mustAnalyse(t, e.users[0], batchID, id, validTip(e.categoryID(t, e.users[0], "Dev")))
		}},
		{"call", func(t *testing.T, e *resultsEnv, id string) {
			if got := e.writeCall(t, e.users[0], id, validTip(e.categoryID(t, e.users[0], "Dev"))); got.Settlement != store.SettledAnalyzed {
				t.Fatalf("WriteCallAnalysis = %+v, want analyzed", got)
			}
		}},
	}
	for _, p := range paths {
		t.Run("a reanalysis by "+p.name+" resets the reading position and keeps the user's fields", func(t *testing.T) {
			e := newResultsEnv(t)
			withNote := link("https://example.com/noted")
			withNote.UserNote = ptr("Capture note")
			full := store.Extraction{Mode: "full", ContentText: ptr("Body")}
			id := extracted(t, e.st, e.users[0], withNote, full).ID
			batchID := e.submitIDs(t, e.users[0], id)
			e.mustAnalyse(t, e.users[0], batchID, id, validTip(e.categoryID(t, e.users[0], "Dev")))
			storetest.SetReading(t, e.path, e.users[0], id, "in_progress", 0.6)
			storetest.SetPinned(t, e.path, e.users[0], id, true)
			storetest.SetAnnotations(t, e.path, e.users[0], id, new("An annotation"))
			e.clock.Advance(time.Minute)

			p.reanalyse(t, e, id)
			got := e.item(t, e.users[0], id)
			if got.Status != "analyzed" || got.ReadProgress != 0 || got.ReadStatus != "in_progress" || !got.IsPinned ||
				got.Annotations == nil || *got.Annotations != "An annotation" || got.UserNote == nil || *got.UserNote != "Capture note" {
				t.Errorf("item = %s, read %s at %v, pinned %v, annotations %v, note %v; want analyzed at 0, in_progress, "+
					"pinned, annotation and note kept", got.Status, got.ReadStatus, got.ReadProgress, got.IsPinned, got.Annotations, got.UserNote)
			}
		})

		t.Run("a first analysis by "+p.name+" leaves the reading position alone", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.extractedLink(t, e.users[0])
			storetest.SetReading(t, e.path, e.users[0], id, "in_progress", 0.3)
			if p.name == "batch" {
				batchID := e.submitIDs(t, e.users[0], id)
				e.mustAnalyse(t, e.users[0], batchID, id, validTip(e.categoryID(t, e.users[0], "Dev")))
			} else {
				p.reanalyse(t, e, id)
			}
			if got := e.item(t, e.users[0], id); got.Status != "analyzed" || got.ReadProgress != 0.3 {
				t.Errorf("item = %s at %v, want analyzed at 0.3", got.Status, got.ReadProgress)
			}
		})
	}
}

// submitIDs submits the extracted items ids of userID with a new batch accepted by Anthropic,
// and returns the batch id.
func (e *resultsEnv) submitIDs(t *testing.T, userID string, ids ...string) string {
	t.Helper()
	batchID := e.submitPending(t, userID, ids...)
	if err := e.st.MarkBatchSent(context.Background(), userID, batchID, "msgbatch_"+batchID); err != nil {
		t.Fatalf("MarkBatchSent: %v", err)
	}
	return batchID
}

// submitPending submits the extracted items ids of userID with a new pending batch.
func (e *resultsEnv) submitPending(t *testing.T, userID string, ids ...string) string {
	t.Helper()
	batchID, moved, err := e.st.SubmitBatch(context.Background(), userID, testBatch, ids)
	if err != nil || len(moved) != len(ids) {
		t.Fatalf("SubmitBatch = %v, %v; want %d moved", moved, err, len(ids))
	}
	e.clock.Advance(time.Minute)
	return batchID
}

func TestRetryItem(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("a failed item goes back to the queue with its counters reset and its cut-retry mark kept", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		analyzed := e.item(t, e.users[0], id)
		storetest.SetAnalysisState(t, e.path, e.users[0], id, "failed", analyzed.AnalyzedAt, store.MaxAttempts)
		storetest.SetLastError(t, e.path, e.users[0], id, store.LastErrorTooLong)
		storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
		before := e.item(t, e.users[0], id)

		got, err := e.st.RetryItem(ctx, e.users[0], id)
		if err != nil {
			t.Fatalf("RetryItem: %v", err)
		}
		if got.Status != "extracted" || got.BatchID != nil || got.Attempts != 0 || got.LastError != nil ||
			string(got.FicheJSON) != string(before.FicheJSON) || !got.AnalyzedAt.Equal(*before.AnalyzedAt) {
			t.Errorf("item = %s, batch %v, attempts %d, last_error %v, fiche %s, analyzed_at %v; want extracted, no batch, "+
				"counters reset, fiche and analyzed_at kept", got.Status, got.BatchID, got.Attempts, got.LastError, got.FicheJSON, got.AnalyzedAt)
		}
		if !e.retried(t, e.users[0], id) {
			t.Error("the cut-retry mark is reset, want it kept")
		}
		e.assertWritten(t, before, got)
		if stored := e.item(t, e.users[0], id); stored.ChangeSeq != got.ChangeSeq || stored.Status != got.Status {
			t.Errorf("returned item %+v differs from the stored one %+v", got, stored)
		}
	})

	t.Run("an analysed item is queued for a reanalysis with its fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		before := e.item(t, e.users[0], id)

		got, err := e.st.RetryItem(ctx, e.users[0], id)
		if err != nil {
			t.Fatalf("RetryItem: %v", err)
		}
		if got.Status != "extracted" || got.BatchID != nil || string(got.FicheJSON) != string(before.FicheJSON) ||
			!got.AnalyzedAt.Equal(*before.AnalyzedAt) || got.TypeKey == nil || *got.TypeKey != "tip" {
			t.Errorf("item = %s, batch %v, fiche %s, analyzed_at %v; want extracted, no batch, fiche, type and analyzed_at kept",
				got.Status, got.BatchID, got.FicheJSON, got.AnalyzedAt)
		}
		e.assertWritten(t, before, got)
		if queue := queueIDs(t, e.st, e.users[0], 200); fmt.Sprint(queue) != fmt.Sprint([]string{id}) {
			t.Errorf("queue = %v, want the item", queue)
		}
	})

	t.Run("refuses a private item, an item not failed nor analysed, and finds no item of another user", func(t *testing.T) {
		e := newResultsEnv(t)
		privateFailed, privateAnalysed := e.atStatus(t, e.users[0], "failed"), e.analysed(t, e.users[0])
		for _, id := range []string{privateFailed, privateAnalysed} {
			if _, err := e.st.SetPrivate(ctx, e.users[0], id, true); err != nil {
				t.Fatal(err)
			}
		}
		deleted := e.atStatus(t, e.users[0], "failed")
		storetest.DeleteItem(t, e.path, e.users[0], deleted)
		cases := []struct {
			name, id string
			want     error
		}{
			{"private failed", privateFailed, store.ErrPrivate},
			{"private analysed", privateAnalysed, store.ErrPrivate},
			{"queued", e.atStatus(t, e.users[0], "queued"), store.ErrNotRetryable},
			{"extracted", e.atStatus(t, e.users[0], "extracted"), store.ErrNotRetryable},
			{"submitted", e.atStatus(t, e.users[0], "submitted"), store.ErrNotRetryable},
			{"unknown", "01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ", store.ErrNotFound},
			{"deleted", deleted, store.ErrNotFound},
			{"another user's", e.atStatus(t, e.users[1], "failed"), store.ErrNotFound},
		}
		seq := store.SequenceForTest(t, e.st)
		for _, tc := range cases {
			if got, err := e.st.RetryItem(ctx, e.users[0], tc.id); !errors.Is(err, tc.want) {
				t.Errorf("%s: RetryItem = %+v, %v; want %v", tc.name, got, err, tc.want)
			}
		}
		if got := store.SequenceForTest(t, e.st); got != seq {
			t.Errorf("sequence %d → %d, want nothing written", seq, got)
		}
	})
}

func TestCancelQueuedReanalysis(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	// A starting item: a private one queued for a reanalysis (with a fiche), a public one queued
	// for a reanalysis, or a private one without fiche.
	type start struct {
		name     string
		private  bool
		fiche    bool
		analyzed bool // the expected status after the caller: analyzed, or extracted
	}
	starts := []start{
		{"a private item with a fiche goes back to analyzed", true, true, true},
		{"a public item with a fiche stays in the queue", false, true, false},
		{"a private item without fiche stays extracted", true, false, false},
	}
	// queued returns a new extracted item of the user, with a fiche (an analysed item queued
	// again by RetryItem, which counted no attempt yet) or without; an attempt and a cut-retry
	// mark are set so that the reset shows.
	queued := func(t *testing.T, e *resultsEnv, fiche bool) string {
		t.Helper()
		var id string
		if fiche {
			id = e.analysed(t, e.users[0])
			if _, err := e.st.RetryItem(ctx, e.users[0], id); err != nil {
				t.Fatalf("RetryItem: %v", err)
			}
		} else {
			id = e.extractedLink(t, e.users[0])
		}
		storetest.SetAnalysisState(t, e.path, e.users[0], id, "extracted", e.item(t, e.users[0], id).AnalyzedAt, 1)
		storetest.SetLastError(t, e.path, e.users[0], id, store.LastErrorInvalidResponse)
		storetest.SetIncompleteRetried(t, e.path, e.users[0], id)
		return id
	}
	makePrivate := func(t *testing.T, e *resultsEnv, id string, private bool) {
		t.Helper()
		if !private {
			return
		}
		if _, err := e.st.SetPrivate(ctx, e.users[0], id, true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
	}
	// Each caller puts the item back to extracted in its own way; the privacy is set where the
	// caller's flow lets it change (before the put-back).
	// privateOnly: the caller puts back private items only (SetPrivate(true) always makes the
	// item private; DropPrivateFromBatch leaves out the private items only).
	callers := []struct {
		name        string
		privateOnly bool
		run         func(t *testing.T, e *resultsEnv, id string, private bool)
	}{
		{"SetPrivate", true, func(t *testing.T, e *resultsEnv, id string, _ bool) {
			makePrivate(t, e, id, true)
		}},
		{"SettleItem", false, func(t *testing.T, e *resultsEnv, id string, private bool) {
			batchID := e.submitIDs(t, e.users[0], id)
			makePrivate(t, e, id, private)
			e.settle(t, e.users[0], batchID, id, store.OutcomeRequeue)
		}},
		{"SettleCall", false, func(t *testing.T, e *resultsEnv, id string, private bool) {
			makePrivate(t, e, id, private)
			e.settleCall(t, e.users[0], id, store.OutcomeInvalid)
		}},
		{"DropPrivateFromBatch", true, func(t *testing.T, e *resultsEnv, id string, _ bool) {
			batchID := e.submitPending(t, e.users[0], id)
			makePrivate(t, e, id, true)
			if _, _, err := e.st.DropPrivateFromBatch(ctx, e.users[0], batchID); err != nil {
				t.Fatalf("DropPrivateFromBatch: %v", err)
			}
		}},
		{"FailBatch", false, func(t *testing.T, e *resultsEnv, id string, private bool) {
			batchID := e.submitPending(t, e.users[0], id)
			makePrivate(t, e, id, private)
			if _, err := e.st.FailBatch(ctx, e.users[0], batchID); err != nil {
				t.Fatalf("FailBatch: %v", err)
			}
		}},
		{"CloseBatch", false, func(t *testing.T, e *resultsEnv, id string, private bool) {
			batchID := e.submitIDs(t, e.users[0], id)
			makePrivate(t, e, id, private)
			if _, err := e.st.CloseBatch(ctx, e.users[0], batchID, store.BatchTokens{}, 0, time.Time{}); err != nil {
				t.Fatalf("CloseBatch: %v", err)
			}
		}},
	}
	for _, caller := range callers {
		for _, s := range starts {
			if caller.privateOnly && !s.private {
				continue
			}
			t.Run(caller.name+": "+s.name, func(t *testing.T) {
				e := newResultsEnv(t)
				id := queued(t, e, s.fiche)
				before := e.item(t, e.users[0], id)
				e.clock.Advance(time.Minute)

				caller.run(t, e, id, s.private)
				after := e.item(t, e.users[0], id)
				if after.ChangeSeq <= before.ChangeSeq || after.ChangeSeq != store.SequenceForTest(t, e.st) {
					t.Errorf("change_seq %d → %d, sequence %d; want the caller's value, the last drawn",
						before.ChangeSeq, after.ChangeSeq, store.SequenceForTest(t, e.st))
				}
				if !s.analyzed {
					if after.Status != "extracted" {
						t.Errorf("item = %s, want extracted", after.Status)
					}
					return
				}
				if after.Status != "analyzed" || !after.IsPrivate || after.BatchID != nil || after.Attempts != 0 ||
					after.LastError != nil || string(after.FicheJSON) != string(before.FicheJSON) ||
					!after.AnalyzedAt.Equal(*before.AnalyzedAt) {
					t.Errorf("item = %s, private %v, batch %v, attempts %d, last_error %v, fiche %s, analyzed_at %v; want "+
						"analyzed, private, no batch, counters reset, fiche and analyzed_at kept", after.Status, after.IsPrivate,
						after.BatchID, after.Attempts, after.LastError, after.FicheJSON, after.AnalyzedAt)
				}
				if e.retried(t, e.users[0], id) {
					t.Error("the cut-retry mark is kept, want it reset")
				}
			})
		}
	}

	t.Run("a cancelled reanalysis made public again queues nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		id := queued(t, e, true)
		makePrivate(t, e, id, true)
		if _, err := e.st.SetPrivate(ctx, e.users[0], id, false); err != nil {
			t.Fatal(err)
		}
		if got := e.item(t, e.users[0], id); got.Status != "analyzed" || got.IsPrivate {
			t.Errorf("item = %s, private %v; want analyzed and public", got.Status, got.IsPrivate)
		}
		if queue := queueIDs(t, e.st, e.users[0], 200); len(queue) != 0 {
			t.Errorf("queue = %v, want empty", queue)
		}
	})
}

func TestDuplicateCaptureCancelsQueuedReanalysis(t *testing.T) {
	t.Parallel()
	t.Run("A duplicate capture checked Privé cancels a queued reanalysis", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t, e.users[0])
		if _, err := e.st.RetryItem(context.Background(), e.users[0], id); err != nil {
			t.Fatalf("RetryItem: %v", err)
		}
		before := e.item(t, e.users[0], id)
		if before.Status != "extracted" || before.FicheJSON == nil || before.URL == nil {
			t.Fatalf("set-up: item %s, fiche %s; want a queued reanalysis", before.Status, before.FicheJSON)
		}
		e.clock.Advance(time.Minute)

		duplicate := link(*before.URL)
		duplicate.IsPrivate = true
		got, created := capture(t, e.st, e.users[0], duplicate, keepNote)
		if created || got.ID != id {
			t.Fatalf("capture = %s, created %v; want the existing item", got.ID, created)
		}
		after := e.item(t, e.users[0], id)
		if after.Status != "analyzed" || !after.IsPrivate || string(after.FicheJSON) != string(before.FicheJSON) ||
			!after.AnalyzedAt.Equal(*before.AnalyzedAt) || after.Attempts != 0 || after.LastError != nil {
			t.Errorf("item %s, private %v, fiche %s, analyzed_at %v; want analyzed, private, its fiche and date",
				after.Status, after.IsPrivate, after.FicheJSON, after.AnalyzedAt)
		}
		if got.Status != "analyzed" {
			t.Errorf("the capture answered the item %s, want analyzed", got.Status)
		}
		if after.ChangeSeq <= before.ChangeSeq || after.ChangeSeq != store.SequenceForTest(t, e.st) {
			t.Errorf("change_seq %d → %d; want the capture's, the last drawn", before.ChangeSeq, after.ChangeSeq)
		}
		if queue := queueIDs(t, e.st, e.users[0], 200); len(queue) != 0 {
			t.Errorf("queue = %v, want empty", queue)
		}
	})
}
