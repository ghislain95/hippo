package httpapi_test

import (
	"errors"
	"net/http"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirements « The web has its own cap and leaves the end of the
// budget to the analyses » and « Each user has their own searches » of
// openspec/changes/web-supplement/specs/web-supplement (RG-81, RG-105, RG-143), one subtest per
// scenario, named after it. They call the guard and the settlement of the store, which the follow-up of the
// analyses goes through: internal/analysis/web_test.go tests that path.

// highestWebCost is the highest cost of a web search (web-supplement design D7).
const highestWebCost = 0.033

// asking is an analysed link of the owner that left a question to search.
func (f fixture) asking(t *testing.T, name string) string {
	t.Helper()
	f.clock.Advance(time.Minute)
	id := f.analysedLink(t, name)
	storetest.SetWebQuestion(t, f.dbPath, f.userID, id, "Quelle est la licence d'Orane ?")
	f.clock.Advance(time.Minute)
	return id
}

// webSearch reserves the web search of the item id of the owner now, within budgetUSD.
func (f fixture) webSearch(t *testing.T, id string, budgetUSD float64) (int64, error) {
	t.Helper()
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	item, now := f.storedItem(t, f.userID, id), f.clock.Now()
	from, to := schedule.MonthBounds(now, paris)
	return f.store.ReserveWebSearch(t.Context(), f.userID, store.NewWebCall{
		ItemID: id, AnalyzedAt: *item.AnalyzedAt, Question: *storetest.WebQuestion(t, f.dbPath, f.userID, id), Note: item.UserNote,
		Model: storetest.WebModel, MaxCostUSD: highestWebCost, SentAt: now,
	}, store.SpendLimits{From: from, To: to, BudgetUSD: budgetUSD})
}

// webRefused checks that the web search of id does not leave, and records nothing.
func (f fixture) webRefused(t *testing.T, id string, budgetUSD float64, want error) {
	t.Helper()
	before := len(storetest.WebCalls(t, f.dbPath, f.userID))
	if _, err := f.webSearch(t, id, budgetUSD); !errors.Is(err, want) {
		t.Errorf("the web search: %v, want %v", err, want)
	}
	if after := len(storetest.WebCalls(t, f.dbPath, f.userID)); after != before {
		t.Errorf("%d web searches recorded, want %d", after, before)
	}
}

// webSent reserves the web search of id, which must leave.
func (f fixture) webSent(t *testing.T, id string) int64 {
	t.Helper()
	call, err := f.webSearch(t, id, 7)
	if err != nil {
		t.Fatalf("the web search: %v, want it to leave", err)
	}
	return call
}

func (f fixture) webSettled(t *testing.T, call int64, u analysis.Usage) {
	t.Helper()
	if err := f.store.SettleWebSearch(t.Context(), f.userID, call, store.WebUsage{
		Searches: int64(u.WebSearches), InputTokens: u.Input, OutputTokens: u.Output,
		CostUSD: analysis.WebSearchCost(u, analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50}),
	}); err != nil {
		t.Fatal(err)
	}
}

// analysedAtOnce analyses a new link of the owner at once, which must succeed.
func (f fixture) analysedAtOnce(t *testing.T) {
	t.Helper()
	f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
	_, item := capturedItem(t, f.analyzeNow(t, testToken, f.extracted(t, "a-lire-maintenant")), http.StatusOK)
	assertMembers(t, item, map[string]any{"status": "analyzed"})
}

func TestWebSpend(t *testing.T) {
	t.Parallel()
	withBudget := func(budget float64) func(*analysis.PassConfig) {
		return func(cfg *analysis.PassConfig) { cfg.BudgetUSD = budget }
	}

	t.Run("The web has its own cap and leaves the end of the budget to the analyses", func(t *testing.T) {
		t.Run("The cap of the web stops the web only", func(t *testing.T) {
			f := newAnalysisFixture(t, withBudget(7))
			id := f.asking(t, "installer-orane")
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, f.clock.Now().Add(-25*time.Hour), 2.99)
			f.webRefused(t, id, 7, store.ErrWebCap)
			f.analysedAtOnce(t)
		})

		t.Run("The web stops before the analyses", func(t *testing.T) {
			f := newAnalysisFixture(t, withBudget(7))
			id := f.asking(t, "installer-orane")
			f.spent(t, f.userID, 4.99)
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, f.clock.Now().Add(-25*time.Hour), 1)
			f.webRefused(t, id, 7, store.ErrWebBudget)
			f.analysedAtOnce(t)
		})

		t.Run("A budget kept at 5 stops the web at 4", func(t *testing.T) {
			f := newFixture(t)
			id := f.asking(t, "installer-orane")
			f.spent(t, f.userID, 3.99)
			f.webRefused(t, id, 5, store.ErrWebBudget)
		})

		t.Run("What waits for the budget is searched the next month", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(time.Date(2027, 1, 31, 22, 50, 0, 0, time.UTC)) // 23:50 in Paris
			id := f.asking(t, "installer-orane")
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, time.Date(2027, 1, 2, 9, 0, 0, 0, time.UTC), 2.99)
			f.webRefused(t, id, 7, store.ErrWebCap)
			f.clock.Set(time.Date(2027, 1, 31, 23, 0, 0, 0, time.UTC)) // midnight, 1 February
			f.webSent(t, id)
		})

		t.Run("A search counts at its real cost", func(t *testing.T) {
			f := newFixture(t)
			id := f.asking(t, "installer-orane")
			storetest.InsertComparisonCall(t, f.dbPath, f.userID, f.clock.Now().Add(-time.Hour), 0.25)
			call := f.webSent(t, id)
			wantCost(t, f.statsOf(t, testToken), 0.283)
			f.webSettled(t, call, analysis.Usage{WebSearches: 1, Input: 15_000, Output: 1_200})
			wantCost(t, f.statsOf(t, testToken), 0.2621)
			assertMembers(t, f.itemJSON(t, id), map[string]any{"analysis_cost_micro_usd": float64(12_100)})
		})

		t.Run("A real cost above the highest one is recorded whole", func(t *testing.T) {
			f := newFixture(t)
			call := f.webSent(t, f.asking(t, "installer-orane"))
			f.webSettled(t, call, analysis.Usage{WebSearches: 2, Input: 120_000, Output: 6_000})
			wantCost(t, f.statsOf(t, testToken), 0.095)
		})

		t.Run("A search without answer keeps its highest cost", func(t *testing.T) {
			f := newFixture(t)
			id := f.asking(t, "installer-orane")
			before := f.itemJSON(t, id)["analysis_cost_micro_usd"]
			f.webSent(t, id)
			wantCost(t, f.statsOf(t, testToken), highestWebCost)
			if after := f.itemJSON(t, id)["analysis_cost_micro_usd"]; after != before {
				t.Errorf("cost of the item = %v, want %v", after, before)
			}
		})

		t.Run("the web searches count for an immediate analysis", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.spent(t, f.userID, 4.5)
			storetest.InsertWebCall(t, f.dbPath, f.userID, unknownItemID, f.clock.Now().Add(-time.Hour), 0.5)
			id := f.extracted(t, "a")
			before := f.storedItem(t, f.userID, id)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemBudgetExceeded)
			f.unchanged(t, f.userID, id, before)
			if f.ai.Messages() != 0 {
				t.Errorf("%d calls, want none", f.ai.Messages())
			}
		})
	})

	t.Run("Each user has their own searches", func(t *testing.T) {
		t.Run("Another user's searches do not count", func(t *testing.T) {
			f := newFixture(t)
			id := f.asking(t, "installer-orane")
			for range 10 {
				storetest.InsertWebCall(t, f.dbPath, f.otherID, unknownItemID, f.clock.Now().Add(-time.Hour), 0.30)
			}
			f.webSent(t, id)
		})
	})
}
