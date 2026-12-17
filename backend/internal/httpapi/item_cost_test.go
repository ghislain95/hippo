package httpapi_test

import (
	"context"
	"encoding/base64"
	"fmt"
	"net/http"
	"path/filepath"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file read what an item has cost through the API (RG-105, change analysis-cost):
// one subtest per scenario of the deltas of item-analysis, item-reading and offline-sync that a
// client sees, named after it. The others are in internal/analysis and internal/store.

// paid records a direct call of the owner for the item id that cost costUSD.
func (f fixture) paid(t *testing.T, id string, costUSD float64) {
	t.Helper()
	if _, err := f.store.RecordAnalysisCall(context.Background(), f.userID, store.NewAnalysisCall{
		ItemID: id, Model: "claude-haiku-5-5", PromptVersion: 3, EnvelopeVersion: 1, CostUSD: costUSD, SentAt: f.clock.Now(),
	}); err != nil {
		t.Fatalf("RecordAnalysisCall: %v", err)
	}
}

func TestItemCostDetail(t *testing.T) {
	t.Parallel()
	t.Run("The detail carries the cost", func(t *testing.T) {
		f := newFixture(t)
		id := f.newLink(t, testToken, false)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		f.paid(t, id, 0.0014)
		raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "analyzed", "analysis_cost_micro_usd": float64(1400)})
		wantItemSchema(t, raw)
	})

	t.Run("An item without cost answers null", func(t *testing.T) {
		f := newFixture(t)
		id := f.newLink(t, testToken, false)
		_, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		if cost, present := item["analysis_cost_micro_usd"]; !present || cost != nil {
			t.Errorf("analysis_cost_micro_usd = %v, present %t; want null", cost, present)
		}
	})
}

func TestItemCostAnalysis(t *testing.T) {
	t.Parallel()
	t.Run("An immediate analysis adds its cost", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		answer := f.validAnswer(t, newTipFiche)
		answer.Result.Usage = analysis.Usage{Input: 10000, Output: 2000, CacheWrite5m: 4000, CacheRead: 36000}
		f.ai.ScriptMessages(answer)
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "analyzed", "analysis_cost_micro_usd": float64(28_600)})
	})

	t.Run("An item deleted during the call gets no cost", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.paid(t, id, 0.001)
		f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
		release, wait := f.held(t, id)
		f.deleted(t, id)
		before := storetest.TombstoneOf(t, f.dbPath, f.userID, id)
		release()
		if status := wait(); status != http.StatusNotFound {
			t.Errorf("status %d, want 404", status)
		}
		if after := storetest.TombstoneOf(t, f.dbPath, f.userID, id); after.CostMicroUSD != nil || after.ChangeSeq != before.ChangeSeq {
			t.Errorf("tombstone %+v, was %+v; want no cost and the same change_seq", after, before)
		}
		wantCost(t, f.statsOf(t, testToken), 0.003)
	})

	t.Run("An analysis refused because another runs adds nothing", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
		release, wait := f.held(t, id)
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBusy)
		release()
		if status := wait(); status != http.StatusOK {
			t.Errorf("status %d, want 200", status)
		}
		_, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		assertMembers(t, item, map[string]any{"analysis_cost_micro_usd": float64(2000)})
	})
}

func TestItemCostMonth(t *testing.T) {
	t.Parallel()
	t.Run("The month counts each cost once", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		if !f.nightCarries(t, id) {
			t.Fatal("the nightly batch does not carry the item")
		}
		batches, err := f.store.Batches(context.Background(), f.userID)
		if err != nil || len(batches) != 1 {
			t.Fatalf("Batches = %v, %v", batches, err)
		}
		answer := f.validAnswer(t, newTipFiche)
		line := answer.Result
		line.CustomID, line.Kind = id, analysis.ResultSucceeded
		f.ai.ScriptStates(*batches[0].AnthropicBatchID, analysistest.Ended(f.clock.Now()))
		f.ai.ScriptResults(*batches[0].AnthropicBatchID, analysistest.Download{Lines: analysistest.Lines(line)})
		if err := f.pass.Follow(context.Background()); err != nil {
			t.Fatalf("Follow: %v", err)
		}
		f.ai.ScriptMessages(answer)
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"analysis_cost_micro_usd": float64(3000)})
		wantCost(t, f.statsOf(t, testToken), 0.003)
	})

	t.Run("the cost of an item changes neither the month's spend nor the budget", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.spent(t, f.userID, 4.9)
		f.callSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7G02", f.clock.Now().Add(-time.Hour), 0.05)
		id := f.extracted(t, "a")
		batchID := f.submit(t, id)
		before := f.statsOf(t, testToken)
		// More than the whole budget, on the item alone.
		if _, err := f.store.SettleItem(context.Background(), f.userID, batchID, id, store.OutcomeInvalid, 10); err != nil {
			t.Fatal(err)
		}
		after := f.statsOf(t, testToken)
		if after.MonthCostUsd != before.MonthCostUsd || after.BudgetReached || before.BudgetReached {
			t.Errorf("month %v → %v, budget reached %t → %t; want both unchanged", before.MonthCostUsd, after.MonthCostUsd,
				before.BudgetReached, after.BudgetReached)
		}
		f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"status": "analyzed", "analysis_cost_micro_usd": float64(10_002_000)})
	})
}

// « A cost alone brings its item again ».
func TestItemCostSync(t *testing.T) {
	t.Parallel()
	t.Run("A dropped second pass brings its item again", func(t *testing.T) {
		const firstFiche = `{"template":"tip","tip":"Le lot de 100 est le plus rapide.","steps":[],"materials":[],"warnings":[]}`
		f := newAnalysisFixture(t)
		it, _, err := f.store.CaptureItem(context.Background(), f.userID, linkTo("https://example.com/jobs"), nil)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := f.store.WriteExtraction(context.Background(), f.userID, it.ID, store.Extraction{
			Mode: "full", ContentText: ptrTo("Le lot de 20 donne 7900 jobs par seconde."),
		}); err != nil {
			t.Fatal(err)
		}
		lacking := f.validAnswer(t, firstFiche)
		f.ai.ScriptMessages(lacking, lacking) // the second answer adds no missing fact
		var token string
		f.ai.OnMessage(func(_ context.Context, n int) {
			if n != 1 {
				return
			}
			pages, last := f.fullSync(t)
			wantFiche(t, row(t, all(pages).Items, it.ID), firstFiche)
			token = last
		})
		capturedItem(t, f.analyzeNow(t, testToken, it.ID), http.StatusOK)
		if f.ai.Messages() != 2 {
			t.Fatalf("%d calls, want 2", f.ai.Messages())
		}

		next := all(f.syncPages(t, testToken, params("sync_token", token)))
		if got := keys(next.Items); len(got) != 1 || got[0] != it.ID {
			t.Fatalf("the sync answers the items %v, want %s", got, it.ID)
		}
		wantFiche(t, next.Items[0], firstFiche)
		assertMembers(t, next.Items[0], map[string]any{"analysis_cost_micro_usd": float64(4000)})
	})

	t.Run("The update brings no item again", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeItemCost(t, path)
		// The token of a sync that ended just before the update (docs/spec-v1.md, « Jeton et curseur »).
		token := "t1." + base64.RawURLEncoding.EncodeToString(fmt.Appendf(nil, `{"e":%q,"s":%d,"t":%d}`,
			storetest.DatabaseEpoch(t, path), seed.Sequence, fixtureStart.Add(-time.Hour).UnixMilli()))

		f := newFixtureAt(t, path) // the service starts on it and migrates it
		if f.userID != seed.UserID {
			t.Fatalf("owner = %s, want the seeded user %s", f.userID, seed.UserID)
		}
		next := all(f.syncPages(t, testToken, params("sync_token", token)))
		if got := keys(next.Items); len(got) != 0 {
			t.Errorf("the sync answers the items %v, want none", got)
		}
	})
}
