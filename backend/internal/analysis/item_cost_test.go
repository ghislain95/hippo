package analysis_test

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file count what each item has cost (RG-105, change analysis-cost), through the
// real pass, the fake AI service and a real database: one subtest per scenario of the delta of
// item-analysis, named after it. Those read by a client are in internal/httpapi.

// usual is the usage of an answer that costs 0.001 $ in a batch and 0.002 $ by a direct call.
var usual = analysis.Usage{Input: 1000, Output: 200}

// wantCost checks the cost of the item id of the user, in millionths of a dollar; 0 is none.
func (e *resultsEnv) wantCost(t *testing.T, id string, want int64) {
	t.Helper()
	e.wantCostOf(t, e.userID, id, want)
}

func (e *resultsEnv) wantCostOf(t *testing.T, userID, id string, want int64) {
	t.Helper()
	switch got := e.item(t, userID, id).AnalysisCostMicroUSD; {
	case got == nil && want != 0:
		t.Errorf("item %s has no cost, want %d millionths", id, want)
	case got != nil && *got != want:
		t.Errorf("item %s has a cost of %d millionths, want %d", id, *got, want)
	}
}

// tipLine is a valid line of the batch for the item id, with usage.
func (e *resultsEnv) tipLine(t *testing.T, id string, usage analysis.Usage) analysis.Result {
	t.Helper()
	line := valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")))
	line.Usage = usage
	return line
}

// cutAfterFirst scripts b as ended, its results cut after their first line, then in the states next.
func (e *resultsEnv) cutAfterFirst(b store.Batch, next analysistest.State, lines ...analysis.Result) {
	e.ai.ScriptStates(*b.AnthropicBatchID, analysistest.Ended(e.clock.Now()), next)
	e.ai.ScriptResults(*b.AnthropicBatchID,
		analysistest.Download{Lines: analysistest.Lines(lines...), Cut: true, CutAfter: 1},
		analysistest.Download{Lines: analysistest.Lines(lines...)})
}

// newEnvBeforeItemCost is an immediate env of the service started on a database of before the update.
func newEnvBeforeItemCost(t *testing.T) (*immediateEnv, storetest.BeforeItemCost) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "hippo.db")
	seed := storetest.SeedBeforeItemCost(t, path)
	clock := &fakeClock{now: passStart}
	base := &passEnv{env: newEnvOn(t, storetest.OpenAt(t, path, clock.Now), path), clock: clock, ai: analysistest.New(clock.Now)}
	cfg := base.passConfig(t)
	e := &immediateEnv{resultsEnv: &resultsEnv{passEnv: base, userID: seed.UserID, cfg: cfg, prompt: cfg.Prompt}}
	e.pass = e.newPass(t, cfg)
	storetest.AddCategory(t, path, seed.UserID, storetest.NewCategory{Name: "Dev", Status: "active"})
	return e, seed
}

// « Each billed answer raises the cost of its item ».
func TestItemCost(t *testing.T) {
	t.Parallel()
	t.Run("Each line of a night adds its own cost", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.apply(t, b, e.tipLine(t, ids[0], analysis.Usage{Input: 10000, Output: 2000}),
			e.tipLine(t, ids[1], analysis.Usage{CacheWrite5m: 4000, CacheRead: 36000}))
		e.wantCost(t, ids[0], 10_000)
		e.wantCost(t, ids[1], 4_300)
		if c := storetest.BatchClosingOf(t, e.path, e.userID, b.ID); c.CostUSD == nil || !sameCost(*c.CostUSD, 0.0143) {
			t.Errorf("batch %+v, want a cost of 0.0143", c)
		}
	})

	t.Run("Everything spent on an item adds up", func(t *testing.T) {
		e := newNightEnv(t, 1)
		rejected := textOnly(usual)
		rejected.CustomID = e.ids[0]
		e.ended(e.batch, rejected)
		complete := e.tipAnswer(t, tipOf(throughputsSecond))
		second := complete
		second.Usage = analysis.Usage{Input: 1000, Output: 400}
		e.ai.ScriptMessages(analysistest.Answered(e.tipAnswer(t, tipOf(throughputsFirst))), analysistest.Answered(second),
			analysistest.Answered(complete))

		e.follow(t)
		e.wantFiches(t, 2, true)
		e.wantCost(t, e.ids[0], 6_000)

		if _, err := e.pass.Analyze(context.Background(), e.userID, e.ids[0]); err != nil {
			t.Fatalf("Analyze: %v", err)
		}
		e.wantFiches(t, 3, true)
		e.wantCost(t, e.ids[0], 8_000)
	})

	t.Run("A cut answer adds its cost", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.items(t, e.userID, 1)[0]
		e.answer(cutAnswer(analysis.Usage{Input: 1000, Output: 4000}))
		if it := e.mustAnalyze(t, id); it.Status != "extracted" {
			t.Errorf("item %s, want extracted", it.Status)
		}
		e.wantCost(t, id, 21_000)
	})

	t.Run("A request that is not billed adds nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.apply(t, b, analysis.Result{CustomID: ids[0], Kind: analysis.ResultErrored, ErrorType: "api_error"},
			analysis.Result{CustomID: ids[1], Kind: analysis.ResultExpired})
		e.wantCost(t, ids[0], 0)
		e.wantCost(t, ids[1], 0)
	})
}

// « A cost counts once, for its item only ».
func TestItemCostOnce(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A line applied before a cut read counts once", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.cutAfterFirst(b, analysistest.Ended(e.clock.Now()), e.tipLine(t, ids[0], usual), e.tipLine(t, ids[1], usual))
		if report := e.follow(t, e.cfg, e.userID, b); report.Outcome != "read_failed" {
			t.Fatalf("first follow-up %s, want read_failed", report.Outcome)
		}
		e.wantCost(t, ids[0], 1_000)
		e.wantCost(t, ids[1], 0)
		if report := e.follow(t, e.cfg, e.userID, b); report.Outcome != "ended" {
			t.Fatalf("second follow-up %s, want ended", report.Outcome)
		}
		e.wantCost(t, ids[0], 1_000)
		e.wantCost(t, ids[1], 1_000)
	})

	t.Run("An answer the store refuses counts once", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		storetest.RefuseItemWrites(t, e.path, e.userID, ids[0], "analyzed")
		e.apply(t, b, e.tipLine(t, ids[0], usual))
		if it := e.item(t, e.userID, ids[0]); it.LastError == nil || *it.LastError != store.LastErrorStorageFailed {
			t.Errorf("last_error %v, want storage_failed", it.LastError)
		}
		e.wantCost(t, ids[0], 1_000)
	})

	t.Run("Lost results add nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 2)
		e.cutAfterFirst(b, analysistest.NotFound(), e.tipLine(t, ids[0], usual), e.tipLine(t, ids[1], usual))
		e.follow(t, e.cfg, e.userID, b)
		if report := e.follow(t, e.cfg, e.userID, b); report.Outcome != "results_unavailable" {
			t.Fatalf("second follow-up %s, want results_unavailable", report.Outcome)
		}
		e.wantCost(t, ids[0], 1_000)
		e.wantStatus(t, e.userID, ids[1], "extracted")
		e.wantCost(t, ids[1], 0)
	})

	t.Run("An item made private after its batch left counts its line", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		if _, err := e.st.SetPrivate(ctx, e.userID, ids[0], true); err != nil {
			t.Fatal(err)
		}
		e.apply(t, b, e.tipLine(t, ids[0], usual))
		if it := e.item(t, e.userID, ids[0]); !it.IsPrivate || it.Status != "analyzed" {
			t.Errorf("item %s, private %t; want analyzed and private", it.Status, it.IsPrivate)
		}
		e.wantCost(t, ids[0], 1_000)
	})

	t.Run("Another user's item gets no cost", func(t *testing.T) {
		e := newImmediateEnv(t)
		other := e.user(t, "other")
		theirs := e.items(t, other, 1)
		e.sent(t, other, e.newBatch(), theirs...)
		b, ids := e.submitted(t, 1)
		// The results of the first user name the item of the second one too.
		e.apply(t, b, e.tipLine(t, ids[0], usual), e.tipLine(t, theirs[0], usual))
		e.wantCostOf(t, other, theirs[0], 0)
		e.answer(e.validTip(t, usual))
		e.mustAnalyze(t, ids[0])
		e.wantCost(t, ids[0], 3_000)
		e.wantCostOf(t, other, theirs[0], 0)
	})
}

// « The cost of an item starts with the update that brings it ».
func TestItemCostSinceTheUpdate(t *testing.T) {
	t.Parallel()
	t.Run("An older item counts from its next analysis", func(t *testing.T) {
		e, seed := newEnvBeforeItemCost(t)
		e.wantCost(t, seed.Analysed, 0)
		e.answer(e.validTip(t, usual))
		e.mustAnalyze(t, seed.Analysed)
		e.wantCost(t, seed.Analysed, 2_000)
	})

	t.Run("A batch sent before the update counts when it is read", func(t *testing.T) {
		e, seed := newEnvBeforeItemCost(t)
		storetest.SetBatchEnvelopeVersion(t, e.path, e.userID, seed.BatchID, e.prompt.EnvelopeVersion)
		e.apply(t, e.batch(t, e.userID, seed.BatchID), e.tipLine(t, seed.Submitted, usual))
		e.wantStatus(t, e.userID, seed.Submitted, "analyzed")
		e.wantCost(t, seed.Submitted, 1_000)
	})
}

// « The cost of an item never changes the month's spend ».
func TestItemCostRefused(t *testing.T) {
	t.Parallel()
	t.Run("A cost the item refuses still counts in the month", func(t *testing.T) {
		e := newSecondPassEnv(t)
		e.completing(t)
		e.duringSecond(func(context.Context) { storetest.RefuseItemWrites(t, e.path, e.userID, e.id, "") })
		e.wantFirstKept(t, e.mustAnalyze(t, e.id), 2)
		spent, err := e.st.MonthSpend(context.Background(), e.userID, passStart.Add(-time.Hour), passStart.Add(time.Hour))
		if err != nil || !sameCost(spent, 0.004) {
			t.Errorf("month's spend = %v, %v; want the 0.004 of both calls", spent, err)
		}
		e.wantCost(t, e.id, 2_000)
		e.wantLog(t, map[string]string{"item_id": e.id, "outcome": "item_cost_not_added", "level": "ERROR"})
	})

	t.Run("a cost the item refuses does not stop the next second passes", func(t *testing.T) {
		e := newNightEnv(t, 2)
		e.allLacking(t)
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				storetest.RefuseItemWrites(t, e.path, e.userID, e.ids[0], "")
			}
		})
		e.follow(t)
		e.wantFiches(t, 2, false, true)
	})
}
