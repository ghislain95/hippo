package store_test

import (
	"errors"
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what lets a web search leave and what it costs (RG-12, RG-80, RG-81,
// RG-105, RG-143, web-supplement design D6, D7). The scenarios of the specification that a client sees
// run through the API, in internal/httpapi/web_spend_test.go.

const licenceQuestion = "Quelle est la licence d'Orane ?"

// webAt is the month of a web search sent at at, with the default budget.
func webAt(at time.Time) store.SpendLimits {
	limits := spendAt(at)
	limits.BudgetUSD = 7
	return limits
}

// webSearch is the web search of the item id of userID, as read now.
func (e *resultsEnv) webSearch(t *testing.T, userID, id string, at time.Time, maxCost float64) store.NewWebCall {
	t.Helper()
	item := e.item(t, userID, id)
	call := store.NewWebCall{ItemID: id, AnalyzedAt: *item.AnalyzedAt, Note: item.UserNote, Model: storetest.WebModel, MaxCostUSD: maxCost, SentAt: at}
	if question := storetest.WebQuestion(t, e.path, userID, id); question != nil {
		call.Question = *question
	}
	return call
}

func TestReserveWebSearch(t *testing.T) {
	t.Parallel()
	t.Run("records the highest cost, and writes nothing on the item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], licenceQuestion)
		before, now := e.item(t, e.users[0], id), e.clock.Now()
		if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, now, 0.033), webAt(now)); err != nil {
			t.Fatal(err)
		}
		want := []storetest.WebCall{{ItemID: id, Model: storetest.WebModel, AnalyzedAt: *before.AnalyzedAt, CostUSD: 0.033, CreatedAt: now}}
		if got := storetest.WebCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
	})

	for _, c := range []struct {
		name       string
		web, other float64 // spent this month
		budget     float64
		want       error
	}{
		{"under both limits leaves", 1, 1, 7, nil},
		{"that reaches the cap of 3 dollars leaves", 2.967, 0, 7, nil},
		{"one micro-dollar over the cap is refused", 2.967001, 0, 7, store.ErrWebCap},
		// 2.9 + 0.1 passes 3 by a hair in floating point sums such as these.
		{"that reaches the cap but for a rounding leaves", 2.9670000000000005, 0, 7, nil},
		{"one micro-dollar under the last dollar leaves", 1, 4.966999, 7, nil},
		{"that reaches the last dollar is refused", 1, 4.967, 7, store.ErrWebBudget},
		{"that reaches the last dollar but for a rounding is refused", 1, 4.9669999999999996, 7, store.ErrWebBudget},
		{"over the cap and the budget is refused for the cap", 3, 4, 7, store.ErrWebCap},
		{"stops at 4 dollars with a budget of 5", 0, 3.99, 5, store.ErrWebBudget},
		{"never leaves with a budget of one dollar", 0, 0, 1, store.ErrWebBudget},
	} {
		t.Run("a web search "+c.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, now := e.asked(t, e.users[0], licenceQuestion), e.clock.Now()
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-time.Hour), c.web)
			storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-time.Hour), c.other)
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-25*time.Hour), 7) // the month before
			storetest.InsertWebCall(t, e.path, e.users[1], strangerID, now.Add(-time.Hour), 7)    // the other user's
			before, limits := storetest.WebCalls(t, e.path, e.users[0]), webAt(now)
			limits.BudgetUSD = c.budget
			_, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, now, 0.033), limits)
			if !errors.Is(err, c.want) {
				t.Errorf("ReserveWebSearch = %v, want %v", err, c.want)
			}
			if after := storetest.WebCalls(t, e.path, e.users[0]); c.want != nil && !reflect.DeepEqual(before, after) {
				t.Errorf("a refused web search was recorded: %+v", after)
			}
		})
	}

	t.Run("the web searches count in the guards of the other calls", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		now := e.clock.Now()
		storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-time.Hour), 4.75)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrComparisonBudget) {
			t.Errorf("ReserveComparison = %v, want ErrComparisonBudget", err)
		}
		if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(newer, store.ScreenRead, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrScreenBudget) {
			t.Errorf("ReserveScreenCall = %v, want ErrScreenBudget", err)
		}
		if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(newer, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrTranscriptionBudget) {
			t.Errorf("ReserveTranscription = %v, want ErrTranscriptionBudget", err)
		}
		edition := store.EditionLimits{From: now.Add(-24 * time.Hour), To: now.Add(24 * time.Hour), Sends: 3, CapUSD: 1, BudgetUSD: 4.875}
		call := store.NewEditionCall{Date: now.Format(time.DateOnly), Step: store.EditionSortGeneral, MaxCostUSD: 0.25, SentAt: now}
		if _, err := e.st.ReserveEditionCall(t.Context(), e.users[0], call, edition); !errors.Is(err, store.ErrEditionBudget) {
			t.Errorf("ReserveEditionCall = %v, want ErrEditionBudget", err)
		}
	})

	t.Run("an item withdrawn since it was read keeps its web search from leaving", func(t *testing.T) {
		changes := withdrawals(t)
		changes["a capture note of its own"] = struct {
			withdraw func(e *resultsEnv, id string) error
			want     error
		}{func(e *resultsEnv, id string) error {
			_, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{UserNote: store.Change[string]{Set: true, Value: ptr("Pour Tyl")}})
			storetest.SetWebQuestion(t, e.path, e.users[0], id, licenceQuestion) // the edit cleared it
			return err
		}, store.ErrWebAsksOther}
		changes["another question"] = struct {
			withdraw func(e *resultsEnv, id string) error
			want     error
		}{func(e *resultsEnv, id string) error {
			storetest.SetWebQuestion(t, e.path, e.users[0], id, "Combien coûte Orane ?")
			return nil
		}, store.ErrWebAsksOther}
		for name, c := range changes {
			e := newResultsEnv(t)
			id := e.asked(t, e.users[0], licenceQuestion)
			storetest.Supplement(t, e.st, e.users[0], id, storetest.Cited(t, "Orane coûte 12 €.", orane))
			call := e.webSearch(t, e.users[0], id, e.clock.Now(), 0.033)
			e.clock.Advance(time.Minute)
			if err := c.withdraw(e, id); err != nil {
				t.Fatal(err)
			}
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], call, webAt(call.SentAt)); !errors.Is(err, c.want) {
				t.Errorf("%s: ReserveWebSearch = %v, want %v", name, err, c.want)
			}
			if calls := storetest.WebCalls(t, e.path, e.users[0]); len(calls) != 0 {
				t.Errorf("%s: calls %+v, want none", name, calls)
			}
		}
	})

	t.Run("another user's item, a note, a link kept alone and an item without question do not leave", func(t *testing.T) {
		e := newResultsEnv(t)
		theirs, text := e.asked(t, e.users[1], licenceQuestion), noteItem(t, e, e.users[0])
		alone := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/d"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		silent, now := e.about(t, e.users[0], "Orane sur un NAS"), e.clock.Now()
		asking := e.webSearch(t, e.users[0], silent, now, 0.033)
		asking.Question = licenceQuestion
		for name, c := range map[string]struct {
			call store.NewWebCall
			want error
		}{
			"another user's item": {e.webSearch(t, e.users[1], theirs, now, 0.033), store.ErrNotFound},
			"a note":              {e.webSearch(t, e.users[0], text, now, 0.033), store.ErrNotALink},
			"a link kept alone": {store.NewWebCall{
				ItemID: alone, AnalyzedAt: now, Question: licenceQuestion, Model: storetest.WebModel, MaxCostUSD: 0.033, SentAt: now,
			}, store.ErrLinkOnly},
			"no question": {asking, store.ErrWebAsksOther},
		} {
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], c.call, webAt(now)); !errors.Is(err, c.want) {
				t.Errorf("%s: ReserveWebSearch = %v, want %v", name, err, c.want)
			}
		}
		if calls := storetest.WebCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("10 web searches leave in 24 hours for a user, those that cost nothing aside", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.asked(t, e.users[0], licenceQuestion), e.asked(t, e.users[0], licenceQuestion)
		now := e.clock.Now()
		for i := range 9 {
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-time.Duration(i)*time.Minute), 0.0125)
		}
		for range 5 {
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now, 0)                         // refused by the service
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-24*time.Hour), 0.0125) // a day ago
			storetest.InsertWebCall(t, e.path, e.users[1], strangerID, now, 0.0125)                    // the other user's
		}
		reserve := func(id string, at time.Time) error {
			_, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, at, 0.033), webAt(at))
			return err
		}
		if err := reserve(id, now); err != nil {
			t.Errorf("the 10th web search: %v, want it to leave", err)
		}
		if err := reserve(other, now); !errors.Is(err, store.ErrWebOfDay) {
			t.Errorf("the 11th web search: %v, want ErrWebOfDay", err)
		}
		if err := reserve(other, now.Add(24*time.Hour-time.Millisecond)); err != nil {
			t.Errorf("a web search a day after most of them: %v, want it to leave", err)
		}
	})

	t.Run("2 web searches leave for an analysis, lost and refused ones included", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.asked(t, e.users[0], licenceQuestion), e.asked(t, e.users[0], licenceQuestion)
		reserve := func(id string) (int64, error) {
			now := e.clock.Now()
			return e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, now, 0.033), webAt(now))
		}
		refused, err := reserve(id)
		if err != nil {
			t.Fatal(err)
		}
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], refused, store.WebUsage{}); err != nil {
			t.Fatal(err)
		}
		if _, err := reserve(id); err != nil { // no answer: its highest cost stays
			t.Fatalf("the second web search: %v, want it to leave", err)
		}
		if _, err := reserve(id); !errors.Is(err, store.ErrWebOfAnalysis) {
			t.Errorf("the third web search: %v, want ErrWebOfAnalysis", err)
		}
		if _, err := reserve(other); err != nil {
			t.Errorf("the web search of another item: %v, want it to leave", err)
		}
		// A new analysis starts its own bound, even at the same time of the clock.
		e.clock.Advance(-time.Minute)
		e.analyseAsking(t, e.users[0], id, licenceQuestion)
		if _, err := reserve(id); err != nil {
			t.Errorf("a web search after a new analysis: %v, want it to leave", err)
		}
	})

	t.Run("a web search the guards would misjudge is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id, now := e.asked(t, e.users[0], licenceQuestion), e.clock.Now()
		for name, change := range map[string]func(c *store.NewWebCall, l *store.SpendLimits){
			"no cost":            func(c *store.NewWebCall, _ *store.SpendLimits) { c.MaxCostUSD = 0 },
			"a negative cost":    func(c *store.NewWebCall, _ *store.SpendLimits) { c.MaxCostUSD = -1 },
			"not a number":       func(c *store.NewWebCall, _ *store.SpendLimits) { c.MaxCostUSD = math.NaN() },
			"no end":             func(c *store.NewWebCall, _ *store.SpendLimits) { c.MaxCostUSD = math.Inf(1) },
			"a budget of NaN":    func(_ *store.NewWebCall, l *store.SpendLimits) { l.BudgetUSD = math.NaN() },
			"another month":      func(c *store.NewWebCall, _ *store.SpendLimits) { c.SentAt = now.Add(48 * time.Hour) },
			"the zero of limits": func(_ *store.NewWebCall, l *store.SpendLimits) { *l = store.SpendLimits{} },
			"no item":            func(c *store.NewWebCall, _ *store.SpendLimits) { c.ItemID = "" },
			"no analysis":        func(c *store.NewWebCall, _ *store.SpendLimits) { c.AnalyzedAt = time.Time{} },
			"no question":        func(c *store.NewWebCall, _ *store.SpendLimits) { c.Question = "" },
			"no model":           func(c *store.NewWebCall, _ *store.SpendLimits) { c.Model = "" },
		} {
			call, limits := e.webSearch(t, e.users[0], id, now, 0.033), webAt(now)
			change(&call, &limits)
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], call, limits); err == nil {
				t.Errorf("%s: no error", name)
			}
		}
		if calls := storetest.WebCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})
}

func TestSettleWebSearch(t *testing.T) {
	t.Parallel()
	// reserved reserves the web search of a new link, at 0.033 $ at most.
	reserved := func(t *testing.T, e *resultsEnv) (call int64, itemID string) {
		t.Helper()
		itemID = e.asked(t, e.users[0], licenceQuestion)
		now := e.clock.Now()
		call, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], itemID, now, 0.033), webAt(now))
		if err != nil {
			t.Fatal(err)
		}
		return call, itemID
	}
	wantSpent := func(t *testing.T, e *resultsEnv, want float64) {
		t.Helper()
		limits := webAt(e.clock.Now())
		if spent, err := e.st.MonthSpend(t.Context(), e.users[0], limits.From, limits.To); err != nil || math.Abs(spent-want) > 1e-12 {
			t.Errorf("MonthSpend = %v, %v; want %v", spent, err, want)
		}
	}
	used := store.WebUsage{Searches: 1, InputTokens: 15_000, OutputTokens: 1_200, CostUSD: 0.0121}

	t.Run("the real cost replaces the highest one, once, and raises the item's", func(t *testing.T) {
		e := newResultsEnv(t)
		call, id := reserved(t, e)
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		calls := storetest.WebCalls(t, e.path, e.users[0])
		if len(calls) != 1 {
			t.Fatalf("calls %+v, want one", calls)
		}
		want := calls[0]
		want.Searches, want.InputTokens, want.OutputTokens, want.CostUSD = ptr[int64](1), ptr[int64](15_000), ptr[int64](1_200), 0.0121
		if !reflect.DeepEqual(calls[0], want) {
			t.Errorf("call %+v, want %+v", calls[0], want)
		}
		wantSpent(t, e, 0.0121)
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		wantItemCost(t, after, 12_100)
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("settled twice: %v, want ErrNotFound", err)
		}
		wantSpent(t, e, 0.0121)
	})

	t.Run("a real cost above the highest one is kept whole", func(t *testing.T) {
		e := newResultsEnv(t)
		call, id := reserved(t, e)
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, store.WebUsage{Searches: 2, InputTokens: 120_000, OutputTokens: 6_000, CostUSD: 0.095}); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, e, 0.095)
		wantItemCost(t, e.item(t, e.users[0], id), 95_000)
	})

	t.Run("a web search the service refuses costs nothing and leaves its item as it was", func(t *testing.T) {
		e := newResultsEnv(t)
		call, id := reserved(t, e)
		before := e.item(t, e.users[0], id)
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, store.WebUsage{}); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, e, 0)
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
	})

	t.Run("an item made private meanwhile pays its web search, a deleted one nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		call, id := reserved(t, e)
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		wantItemCost(t, e.item(t, e.users[0], id), 12_100)

		e = newResultsEnv(t)
		call, id = reserved(t, e)
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], id); err != nil {
			t.Fatal(err)
		}
		tombstone := store.TombstoneColumnsForTest(t, e.st, e.users[0], id)
		if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		if after := store.TombstoneColumnsForTest(t, e.st, e.users[0], id); !reflect.DeepEqual(after, tombstone) {
			t.Errorf("tombstone %v, was %v", after, tombstone)
		}
		wantSpent(t, e, 0.0121)
	})

	t.Run("a web search its item refuses still counts in the month", func(t *testing.T) {
		for at, refuse := range map[string]func(t *testing.T, path, userID, itemID string){
			"its first write": func(t *testing.T, path, userID, itemID string) {
				storetest.RefuseItemWrites(t, path, userID, itemID, "")
			},
			"its revision, once its cost is raised": func(t *testing.T, path, userID, itemID string) { storetest.RefuseItemRevision(t, path, userID, itemID) },
		} {
			t.Run(at, func(t *testing.T) {
				e := newResultsEnv(t)
				call, id := reserved(t, e)
				before, sequence := e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
				refuse(t, e.path, e.users[0], id)
				if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrItemCostNotAdded) {
					t.Errorf("SettleWebSearch = %v, want ErrItemCostNotAdded", err)
				}
				wantSpent(t, e, 0.0121)
				if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) || store.SequenceForTest(t, e.st) != sequence {
					t.Errorf("item %+v, want it unchanged", after)
				}
			})
		}
	})

	t.Run("another user's web search and impossible usages are refused", func(t *testing.T) {
		e := newResultsEnv(t)
		call, _ := reserved(t, e)
		if err := e.st.SettleWebSearch(t.Context(), e.users[1], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user's web search: %v, want ErrNotFound", err)
		}
		for _, u := range []store.WebUsage{{CostUSD: -1}, {CostUSD: math.NaN()}, {CostUSD: math.Inf(1)}, {Searches: -1}, {InputTokens: -1}, {OutputTokens: -1}} {
			if err := e.st.SettleWebSearch(t.Context(), e.users[0], call, u); err == nil || errors.Is(err, store.ErrNotFound) {
				t.Errorf("%+v: %v, want a refusal", u, err)
			}
		}
		wantSpent(t, e, 0.033)
	})
}
