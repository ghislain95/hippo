package analysis_test

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file ask a rejected answer again at once, in an immediate analysis then after
// the read of a batch (RG-35, haiku-5-5 design D11).

// broken is an answer out of the schema, for a call that costs 0.002 $.
func (e *resultsEnv) broken(t *testing.T) analysis.Result {
	t.Helper()
	r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("title", "DISTINCTIVE-REJECTED").without("language"))
	r.Usage = analysis.Usage{Input: 1000, Output: 200}
	return r
}

// good is a valid answer whose fiche holds every fact of throughputs.
func (e *resultsEnv) good(t *testing.T) analysis.Result {
	t.Helper()
	return e.tipAnswer(t, tipOf(throughputsSecond))
}

// wantWaiting checks that it waits for the nightly batch with attempts attempts, after calls direct
// calls.
func (e *secondPassEnv) wantWaiting(t *testing.T, it store.Item, attempts int64, calls int) {
	t.Helper()
	if it.Status != "extracted" || it.Attempts != attempts || it.LastError == nil || *it.LastError != store.LastErrorInvalidResponse {
		t.Errorf("item %s, %d attempts, last_error %v; want extracted, %d, invalid_response", it.Status, it.Attempts, it.LastError, attempts)
	}
	if got := e.ai.Messages(); got != calls {
		t.Errorf("%d direct calls, want %d", got, calls)
	}
}

// beforeRetry gives the env a pass that runs act between the request building of the second call
// and its last checks.
func (e *secondPassEnv) beforeRetry(t *testing.T, act func(ctx context.Context)) {
	t.Helper()
	cfg, n := e.cfg, 0
	analysis.WithBeforeSend(&cfg, func(ctx context.Context, _, _ string) {
		if n++; n == 2 {
			act(ctx)
		}
	})
	e.pass = e.newPass(t, cfg)
}

// « A rejected answer is asked again at once », in an immediate analysis.
func TestRejectedAnswerAskedAgain(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A rejected answer followed by a valid one", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if it.Status != "analyzed" || it.Attempts != 0 || it.LastError != nil {
			t.Errorf("item %s, %d attempts, last_error %v; want analyzed, 0, null", it.Status, it.Attempts, it.LastError)
		}
		if calls := e.calls(t); len(calls) != 2 || calls[0].CostUSD != 0.002 || calls[1].CostUSD != 0.002 {
			t.Errorf("costs recorded %+v, want both calls", calls)
		}
		if bodies := e.ai.MessageBodies(); len(bodies) != 2 || string(bodies[0]) != string(bodies[1]) {
			t.Error("the second request is not the first one")
		}
		e.wantLog(t, map[string]string{"msg": "immediate analysis", "outcome": "invalid", "reason": "schema"})
		e.wantLog(t, map[string]string{"msg": "analysis retry", "item_id": e.id, "outcome": "analyzed"})
		if strings.Contains(e.logs.String(), "DISTINCTIVE") {
			t.Error("the logs carry the rejected answer")
		}
	})

	t.Run("Two rejected answers count two attempts", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t)) // the same again to every call
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 2, 2)
	})

	t.Run("An answer of text only is asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(textOnly(analysis.Usage{Input: 1000, Output: 200}), e.good(t))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
		}
		if calls := e.calls(t); len(calls) != 2 {
			t.Errorf("%d costs recorded, want both calls", len(calls))
		}
		e.wantLog(t, map[string]string{"msg": "immediate analysis", "outcome": "invalid", "reason": "stop_reason"})
	})

	t.Run("An item failed by a rejected answer is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		storetest.SetAnalysisState(t, e.path, e.userID, e.id, "extracted", nil, 2)
		e.answer(e.broken(t), e.good(t))
		if it := e.mustAnalyze(t, e.id); it.Status != "failed" || e.ai.Messages() != 1 {
			t.Errorf("item %s after %d calls, want failed after one", it.Status, e.ai.Messages())
		}
	})

	t.Run("An answer whose template is not its type is asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		tutorial := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", exampleFiche(t, "tutorial")))
		e.answer(tutorial, e.good(t))
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, tipOf(throughputsSecond), 2)
		if it.Status != "analyzed" {
			t.Errorf("item %s, want analyzed", it.Status)
		}
	})

	t.Run("an answer with an unknown category is asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(valid(t, "", tipInput(999)), e.good(t))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
	})

	t.Run("A refusal is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(analysis.Result{StopReason: "refusal", Usage: analysis.Usage{Input: 100}}, e.good(t))
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
	})

	t.Run("a cut answer is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(cutAnswer(analysis.Usage{Input: 100}), e.good(t))
		if it := e.mustAnalyze(t, e.id); it.Status != "extracted" || it.Attempts != 0 || e.ai.Messages() != 1 {
			t.Errorf("item %s, %d attempts after %d calls; want extracted, 0, one call", it.Status, it.Attempts, e.ai.Messages())
		}
	})

	t.Run("a valid answer the store cannot write is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.good(t))
		storetest.RefuseItemWrites(t, e.path, e.userID, e.id, "analyzed")
		if it := e.mustAnalyze(t, e.id); it.Attempts != 1 || *it.LastError != store.LastErrorStorageFailed || e.ai.Messages() != 1 {
			t.Errorf("%d attempts, last_error %v after %d calls; want 1, storage_failed, one call", it.Attempts, it.LastError, e.ai.Messages())
		}
	})

	t.Run("A retried answer is checked against its source", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.tipAnswer(t, tipOf(throughputsFirst)), e.good(t))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 3)
		if calls := e.calls(t); len(calls) != 3 {
			t.Errorf("%d costs recorded, want 3", len(calls))
		}
	})

	t.Run("An item made private is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		e.beforeRetry(t, func(ctx context.Context) {
			if _, err := e.st.SetPrivate(ctx, e.userID, e.id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		it := e.mustAnalyze(t, e.id)
		e.wantWaiting(t, it, 1, 1)
		if !it.IsPrivate {
			t.Error("the item is not private")
		}
		e.wantLog(t, map[string]string{"msg": "analysis retry", "outcome": "private_item"})
	})

	t.Run("an item made private during the rejected call is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			if _, err := e.st.SetPrivate(ctx, e.userID, e.id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
	})

	t.Run("a tag that became private is not sent by the second call", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		carrier := e.items(t, e.userID, 1)[0]
		storetest.AddTagsCarriedBy(t, e.path, e.userID, []string{"secret-tag"}, carrier)
		e.ai.OnMessage(func(ctx context.Context, n int) {
			if n == 0 {
				if _, err := e.st.SetPrivate(ctx, e.userID, carrier, true); err != nil {
					t.Errorf("SetPrivate: %v", err)
				}
			}
		})
		e.mustAnalyze(t, e.id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 || !strings.Contains(string(bodies[0]), "secret-tag") || strings.Contains(string(bodies[1]), "secret-tag") {
			t.Errorf("%d calls; want the tag in the first one only", len(bodies))
		}
	})

	t.Run("an item deleted before the second call is not asked again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		e.beforeRetry(t, func(ctx context.Context) {
			if _, err := e.st.DeleteItem(ctx, e.userID, e.id); err != nil {
				t.Errorf("DeleteItem: %v", err)
			}
		})
		if _, err := e.analyze(e.id); err == nil || e.ai.Messages() != 1 {
			t.Errorf("Analyze = %v after %d calls, want not found after one", err, e.ai.Messages())
		}
	})

	t.Run("The budget reached stops the retry", func(t *testing.T) {
		e := newSecondPassEnv(t)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.999) // the first call costs 0.002
		e.answer(e.broken(t), e.good(t))
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
		e.wantLog(t, map[string]string{"msg": "analysis retry", "outcome": "budget_reached"})
	})

	t.Run("a first cost that cannot be recorded stops the retry", func(t *testing.T) {
		e := newSecondPassEnv(t)
		storetest.RefuseAnalysisCalls(t, e.path, e.userID)
		e.answer(e.broken(t), e.good(t))
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
	})

	t.Run("a retry whose cost cannot be recorded makes no second pass", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.tipAnswer(t, tipOf(throughputsFirst)), e.good(t))
		e.beforeRetry(t, func(context.Context) { storetest.RefuseAnalysisCalls(t, e.path, e.userID) })
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
	})

	t.Run("too little time left stops the retry", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(analysis.DirectAnalysisTimeout - time.Minute) })
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
		e.wantLog(t, map[string]string{"msg": "analysis retry", "outcome": "no_time"})
	})

	t.Run("a second call without answer leaves the item as the first one did", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.ai.ScriptMessages(analysistest.Answered(e.broken(t)), analysistest.ServerFailure(529, "overloaded_error"))
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 2)
		e.wantLog(t, map[string]string{"msg": "analysis retry", "outcome": "server_error"})
	})

	t.Run("a stop before the second call sends nothing", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.answer(e.broken(t), e.good(t))
		e.beforeRetry(t, func(context.Context) { e.pass.Abort() })
		e.wantWaiting(t, e.mustAnalyze(t, e.id), 1, 1)
	})

	t.Run("an image is asked again with its copy", func(t *testing.T) {
		e := newSecondPassEnv(t)
		id, _ := e.image(t, e.userID, imagetest.QuadrantJPEG(64, 48), "image/jpeg", nil)
		e.answer(e.broken(t), e.good(t))
		if it, err := e.pass.Analyze(ctx, e.userID, id); err != nil || it.Status != "analyzed" {
			t.Fatalf("Analyze = %s, %v", it.Status, err)
		}
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 || len(directRequest(t, bodies[1]).images(t)) != 1 {
			t.Errorf("%d calls; want a second one with the image", len(bodies))
		}
	})
}

// « A rejected answer is asked again at once », after the read of a batch.
func TestNightRejectedAnswers(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	// rejecting ends the batch with a rejected answer for each item, then scripts the direct calls.
	rejecting := func(t *testing.T, n int, answers ...func(e *nightEnv) analysistest.Answer) *nightEnv {
		t.Helper()
		e := newNightEnv(t, n)
		lines := make([]analysis.Result, n)
		for i, id := range e.ids {
			lines[i] = e.broken(t)
			lines[i].CustomID = id
		}
		e.ended(e.batch, lines...)
		for _, answer := range answers {
			e.ai.ScriptMessages(answer(e))
		}
		return e
	}
	good := func(t *testing.T) func(*nightEnv) analysistest.Answer {
		return func(e *nightEnv) analysistest.Answer { return analysistest.Answered(e.good(t)) }
	}
	wantCounts := func(t *testing.T, e *nightEnv, retried, notReached int) {
		t.Helper()
		for _, line := range e.logLines(t) {
			if line["msg"] == "second passes" {
				if line["retried"] != float64(retried) || line["not_reached"] != float64(notReached) {
					t.Errorf("line %v, want %d retried, %d not reached", line, retried, notReached)
				}
				return
			}
		}
		t.Errorf("no line of second passes in:\n%s", e.logs)
	}
	wantAttempts := func(t *testing.T, e *nightEnv, id string, attempts int64) {
		t.Helper()
		if it := e.item(t, e.userID, id); it.Status != "extracted" || it.Attempts != attempts {
			t.Errorf("item %s with %d attempts, want extracted with %d", it.Status, it.Attempts, attempts)
		}
	}

	t.Run("An answer of text only in a batch is asked again the same night", func(t *testing.T) {
		e := newNightEnv(t, 1)
		line := textOnly(analysis.Usage{Input: 1000, Output: 200})
		line.CustomID = e.ids[0]
		e.ended(e.batch, line)
		e.ai.ScriptMessages(analysistest.Answered(e.good(t)))
		e.follow(t)
		e.wantFiches(t, 1, true)
		wantCounts(t, e, 1, 0)
	})

	t.Run("A rejected answer of a batch is asked again the same night", func(t *testing.T) {
		e := rejecting(t, 1, good(t))
		e.follow(t)
		e.wantFiches(t, 1, true)
		if calls := storetest.AnalysisCalls(t, e.path, e.userID); len(calls) != 1 || calls[0].ItemID != e.ids[0] || calls[0].CostUSD != 0.002 {
			t.Errorf("costs %+v, want the direct call at the standard price", calls)
		}
		wantCounts(t, e, 1, 0)
	})

	t.Run("an answer rejected inside the write transaction is asked again", func(t *testing.T) {
		e := newNightEnv(t, 1)
		e.ended(e.batch, valid(t, e.ids[0], tipInput(999)))
		e.ai.ScriptMessages(analysistest.Answered(e.good(t)))
		e.follow(t)
		e.wantFiches(t, 1, true)
	})

	t.Run("a retried answer of the night gets its second pass", func(t *testing.T) {
		e := rejecting(t, 1, func(e *nightEnv) analysistest.Answer {
			return analysistest.Answered(e.tipAnswer(t, tipOf(throughputsFirst)))
		}, good(t))
		e.follow(t)
		e.wantFiches(t, 2, true)
		e.wantCounts(t, 1, 0, 0)
	})

	t.Run("a second rejected answer of the night counts its attempt and ends there", func(t *testing.T) {
		e := rejecting(t, 1, func(e *nightEnv) analysistest.Answer { return analysistest.Answered(e.broken(t)) })
		e.follow(t)
		wantAttempts(t, e, e.ids[0], 2)
		e.follow(t) // nothing left to follow
		if e.ai.Messages() != 1 {
			t.Errorf("%d direct calls, want 1", e.ai.Messages())
		}
	})

	t.Run("a cut read still asks again the answers it rejected", func(t *testing.T) {
		e := newNightEnv(t, 2)
		rejected := e.broken(t)
		rejected.CustomID = e.ids[0]
		lines := analysistest.Lines(rejected, e.line(t, e.ids[1], throughputsSecond))
		e.ai.ScriptStates(*e.batch.AnthropicBatchID, analysistest.Ended(e.clock.Now()))
		e.ai.ScriptResults(*e.batch.AnthropicBatchID, analysistest.Download{Lines: lines, Cut: true, CutAfter: 1}, analysistest.Download{Lines: lines})
		e.ai.ScriptMessages(analysistest.Answered(e.good(t)))
		e.follow(t)
		e.wantStatus(t, e.userID, e.ids[0], "analyzed")
		e.follow(t)
		e.wantFiches(t, 1, true, true)
	})

	t.Run("A batch item made private is not asked again", func(t *testing.T) {
		e := rejecting(t, 1, good(t))
		if _, err := e.st.SetPrivate(ctx, e.userID, e.ids[0], true); err != nil {
			t.Fatal(err)
		}
		e.follow(t)
		wantAttempts(t, e, e.ids[0], 1)
		if e.ai.Messages() != 0 {
			t.Errorf("%d direct calls, want none", e.ai.Messages())
		}
	})

	t.Run("a batch item made private just before the direct call is not asked again", func(t *testing.T) {
		e := rejecting(t, 2, good(t))
		cfg := e.cfg
		analysis.WithBeforeSend(&cfg, func(ctx context.Context, userID, itemID string) {
			if itemID == e.ids[0] {
				if _, err := e.st.SetPrivate(ctx, userID, itemID, true); err != nil {
					t.Errorf("SetPrivate: %v", err)
				}
			}
		})
		e.pass = newFollowPass(t, cfg)
		e.follow(t)
		wantAttempts(t, e, e.ids[0], 1)
		e.wantStatus(t, e.userID, e.ids[1], "analyzed")
		if e.ai.Messages() != 1 {
			t.Errorf("%d direct calls, want only that of the public item", e.ai.Messages())
		}
	})

	t.Run("An item already sent again is left alone", func(t *testing.T) {
		e := rejecting(t, 1, good(t))
		if err := e.pass.Run(ctx); err != nil {
			t.Fatal(err)
		}
		if got := e.sentIDs(); !slices.Equal(got, e.ids) || e.ai.Messages() != 0 {
			t.Errorf("the batch carries %v after %d direct calls; want the item and no call", got, e.ai.Messages())
		}
		e.wantStatus(t, e.userID, e.ids[0], "submitted")
	})

	t.Run("an item that no longer waits is left alone", func(t *testing.T) {
		e := rejecting(t, 2, good(t))
		e.ai.OnMessage(func(context.Context, int) {
			storetest.SetAnalysisState(t, e.path, e.userID, e.ids[1], "analyzed", nil, 0)
		})
		e.follow(t)
		if e.ai.Messages() != 1 {
			t.Errorf("%d direct calls, want only that of the waiting item", e.ai.Messages())
		}
		e.wantLog(t, map[string]string{"msg": "analysis retry", "item_id": e.ids[1], "outcome": "changed", "level": "INFO"})
	})

	t.Run("the budget stops the retries of the night", func(t *testing.T) {
		e := rejecting(t, 2, good(t))
		// The batch costs 0.002 $ (two lines at half price), the first retry 0.002 $.
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.997)
		e.follow(t)
		e.wantStatus(t, e.userID, e.ids[0], "analyzed")
		wantAttempts(t, e, e.ids[1], 1)
		wantCounts(t, e, 1, 1)
	})

	t.Run("an unavailable service ends the retries of the night", func(t *testing.T) {
		e := rejecting(t, 2, func(*nightEnv) analysistest.Answer { return analysistest.ServerFailure(529, "overloaded_error") })
		e.follow(t)
		if e.ai.Messages() != 1 {
			t.Errorf("%d direct calls, want 1", e.ai.Messages())
		}
		wantCounts(t, e, 1, 1)
	})

	t.Run("a cost that cannot be recorded ends the retries of the night", func(t *testing.T) {
		e := rejecting(t, 2, good(t))
		storetest.RefuseAnalysisCalls(t, e.path, e.userID)
		e.follow(t)
		e.wantStatus(t, e.userID, e.ids[0], "analyzed")
		wantAttempts(t, e, e.ids[1], 1)
		wantCounts(t, e, 1, 1)
	})

	t.Run("a second pass does not start after the bound of the night", func(t *testing.T) {
		e := rejecting(t, 1, func(e *nightEnv) analysistest.Answer {
			return analysistest.Answered(e.tipAnswer(t, tipOf(throughputsFirst)))
		}, good(t))
		e.ai.OnMessage(func(context.Context, int) { e.clock.Advance(31 * time.Minute) })
		e.follow(t)
		e.wantFiches(t, 1, false)
		wantCounts(t, e, 1, 1)
	})

	t.Run("a retry reads and writes only its user's items", func(t *testing.T) {
		e := rejecting(t, 1, good(t))
		second := e.user(t, "second")
		theirs := e.link(t, second, "https://example.com/theirs", nil, source("Contenu de l'autre."))
		e.follow(t)
		e.wantFiches(t, 1, true)
		if bodies := e.ai.MessageBodies(); len(bodies) != 1 || strings.Contains(string(bodies[0]), "Contenu de l'autre") {
			t.Error("the call carries another user's item")
		}
		e.wantStatus(t, second, theirs, "extracted")
		if calls := storetest.AnalysisCalls(t, e.path, second); len(calls) != 0 {
			t.Errorf("costs of the other user: %+v, want none", calls)
		}
	})
}
