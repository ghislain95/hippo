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

// The tests of this file check what lets a comparison leave and what it costs (RG-12, RG-80, RG-81,
// RG-105, RG-144, related-items design D6). The costs are sums of powers of two but where a test says
// otherwise: a budget is reached exactly.

// comparison is the comparison of the item id with other, both of userID, as read now.
func (e *resultsEnv) comparison(t *testing.T, userID, id, other string, at time.Time, maxCost float64) store.NewComparison {
	t.Helper()
	read := func(id string) store.Compared {
		return store.Compared{ID: id, AnalyzedAt: *e.item(t, userID, id).AnalyzedAt}
	}
	return store.NewComparison{Item: read(id), Other: read(other), Model: storetest.ComparisonModel, MaxCostUSD: maxCost, SentAt: at}
}

func TestReserveComparison(t *testing.T) {
	t.Parallel()
	t.Run("records the highest cost of each side, and writes nothing on the items", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		beforeOlder, beforeNewer, now := e.item(t, e.users[0], older), e.item(t, e.users[0], newer), e.clock.Now()
		for _, ids := range [][2]string{{newer, older}, {older, newer}} {
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], ids[0], ids[1], now, 0.25), spendAt(now)); err != nil {
				t.Fatal(err)
			}
		}
		want := []storetest.ComparisonCall{
			{ItemID: newer, OtherID: older, Model: storetest.ComparisonModel, AnalyzedAt: *beforeNewer.AnalyzedAt, CostUSD: 0.25, CreatedAt: now},
			{ItemID: older, OtherID: newer, Model: storetest.ComparisonModel, AnalyzedAt: *beforeOlder.AnalyzedAt, CostUSD: 0.25, CreatedAt: now},
		}
		if got := storetest.ComparisonCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if !reflect.DeepEqual(e.item(t, e.users[0], older), beforeOlder) || !reflect.DeepEqual(e.item(t, e.users[0], newer), beforeNewer) {
			t.Error("an item changed, want both as they were")
		}
		if got := storetest.Relations(t, e.path, e.users[0]); len(got) != 0 {
			t.Errorf("relations %+v, want none before an answer", got)
		}
	})

	for _, c := range []struct {
		name           string
		spent, maxCost float64
		want           error
	}{
		{"under the budget leaves", 4.5, 0.25, nil},
		{"one micro-dollar under the budget leaves", 4.749999, 0.25, nil},
		{"that reaches the budget to the micro-dollar is refused", 4.75, 0.25, store.ErrComparisonBudget},
		{"that passes the budget is refused", 4.875, 0.25, store.ErrComparisonBudget},
		// 4.9 + 0.1 is under 5 by a hair in floating point sums such as these.
		{"that reaches the budget but for a rounding is refused", 4.8999999999999995, 0.09999999999999999, store.ErrComparisonBudget},
	} {
		t.Run("a comparison "+c.name, func(t *testing.T) {
			e := newResultsEnv(t)
			older, newer := e.pair(t, e.users[0])
			now := e.clock.Now()
			storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-time.Hour), c.spent)
			storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-25*time.Hour), 5) // the month before
			storetest.InsertComparisonCall(t, e.path, e.users[1], now.Add(-time.Hour), 5)    // the other user's
			before := storetest.ComparisonCalls(t, e.path, e.users[0])
			_, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, now, c.maxCost), spendAt(now))
			if !errors.Is(err, c.want) {
				t.Errorf("ReserveComparison = %v, want %v", err, c.want)
			}
			if after := storetest.ComparisonCalls(t, e.path, e.users[0]); c.want != nil && !reflect.DeepEqual(before, after) {
				t.Errorf("a refused comparison was recorded: %+v", after)
			}
		})
	}

	t.Run("every part of the month counts in the guard of a comparison, and the comparisons in the others", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		now := e.clock.Now()
		storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-time.Hour), 2)
		storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-time.Hour), 2.75)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrComparisonBudget) {
			t.Errorf("ReserveComparison = %v, want ErrComparisonBudget", err)
		}
		if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(newer, store.ScreenRead, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrScreenBudget) {
			t.Errorf("ReserveScreenCall = %v, want ErrScreenBudget: the comparisons count for the screen", err)
		}
		if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(newer, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrTranscriptionBudget) {
			t.Errorf("ReserveTranscription = %v, want ErrTranscriptionBudget: the comparisons count for the voice", err)
		}
	})

	t.Run("either item withdrawn since it was read keeps the comparison from leaving", func(t *testing.T) {
		for name, c := range map[string]struct {
			withdraw func(e *resultsEnv, id string) error
			want     error
		}{
			"private": {func(e *resultsEnv, id string) error {
				_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
				return err
			}, store.ErrPrivate},
			"deleted": {func(e *resultsEnv, id string) error {
				_, err := e.st.DeleteItem(t.Context(), e.users[0], id)
				return err
			}, store.ErrNotFound},
			"analysed again": {func(e *resultsEnv, id string) error {
				e.analyseAbout(t, e.users[0], id, "Orane, encore", "Orane")
				return nil
			}, store.ErrAnalyzedAgain},
		} {
			for side := range 2 {
				for _, compared := range [][2]int{{0, 1}, {1, 0}} {
					e := newResultsEnv(t)
					older, newer := e.pair(t, e.users[0])
					ids := [2]string{older, newer}
					call := e.comparison(t, e.users[0], ids[compared[0]], ids[compared[1]], e.clock.Now(), 0.25)
					if err := c.withdraw(e, ids[side]); err != nil {
						t.Fatal(err)
					}
					if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, spendAt(call.SentAt)); !errors.Is(err, c.want) {
						t.Errorf("%s, side %d: ReserveComparison = %v, want %v", name, side, err, c.want)
					}
					if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 0 {
						t.Errorf("%s, side %d: calls %+v, want none", name, side, calls)
					}
				}
			}
		}
	})

	t.Run("an item in link alone or of another user, and a pair whose link was removed, do not leave", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.linkedPair(t, e.users[0], addsBackup)
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Fatal(err)
		}
		theirs := e.about(t, e.users[1], "Orane sur un NAS", "Orane")
		linkOnly := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/d"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		now := e.clock.Now()
		removed := e.comparison(t, e.users[0], newer, older, now, 0.25)
		with := func(other store.Compared) store.NewComparison {
			call := removed
			call.Other = other
			return call
		}
		for name, c := range map[string]struct {
			call store.NewComparison
			want error
		}{
			"a removed link":      {removed, store.ErrLinkRemoved},
			"another user's item": {with(store.Compared{ID: theirs, AnalyzedAt: *e.item(t, e.users[1], theirs).AnalyzedAt}), store.ErrNotFound},
			"a link alone":        {with(store.Compared{ID: linkOnly, AnalyzedAt: now}), store.ErrLinkOnly},
		} {
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], c.call, spendAt(now)); !errors.Is(err, c.want) {
				t.Errorf("%s: ReserveComparison = %v, want %v", name, err, c.want)
			}
		}
		if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("40 comparisons leave in 24 hours for a user, those that cost nothing aside", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		now := e.clock.Now()
		for i := range 39 {
			storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-time.Duration(i)*time.Minute), 0.0001)
		}
		for range 5 {
			storetest.InsertComparisonCall(t, e.path, e.users[0], now, 0)                         // refused by the service
			storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-24*time.Hour), 0.0001) // a day ago
			storetest.InsertComparisonCall(t, e.path, e.users[1], now, 0.0001)                    // the other user's
		}
		reserve := func(at time.Time) error {
			_, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], newer, older, at, 0.0001), spendAt(at))
			return err
		}
		if err := reserve(now); err != nil {
			t.Errorf("the 40th comparison: %v, want it to leave", err)
		}
		if err := reserve(now); !errors.Is(err, store.ErrComparisonsOfDay) {
			t.Errorf("the 41st comparison: %v, want ErrComparisonsOfDay", err)
		}
		if err := reserve(now.Add(24*time.Hour - time.Millisecond)); err != nil {
			t.Errorf("a comparison a day after most of them: %v, want it to leave", err)
		}
	})

	t.Run("3 comparisons leave for an analysis, lost answers included and refusals aside", func(t *testing.T) {
		e := newResultsEnv(t)
		var others []string
		for range 4 {
			others = append(others, e.about(t, e.users[0], "Orane", "Orane"))
		}
		item := e.about(t, e.users[0], "Orane sur un NAS", "Orane")
		reserve := func(other string) (int64, error) {
			now := e.clock.Now()
			return e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], item, other, now, 0.25), spendAt(now))
		}
		for i := range 3 {
			refused, err := reserve(others[i])
			if err != nil {
				t.Fatal(err)
			}
			if err := e.st.SettleComparison(t.Context(), e.users[0], refused, store.ComparisonUsage{}); err != nil {
				t.Fatal(err)
			}
			if _, err := reserve(others[i]); err != nil { // no answer: its highest cost stays
				t.Fatalf("comparison %d: %v, want it to leave", i+1, err)
			}
		}
		if _, err := reserve(others[3]); !errors.Is(err, store.ErrComparisonsOfAnalysis) {
			t.Errorf("a fourth comparison: %v, want ErrComparisonsOfAnalysis", err)
		}
		// The bound is that of the item compared: another one starts its own.
		now := e.clock.Now()
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], others[3], item, now, 0.25), spendAt(now)); err != nil {
			t.Errorf("the comparison of another item: %v, want it to leave", err)
		}
		// So does a new analysis, even at the same time of the clock.
		e.clock.Advance(-time.Minute)
		e.analyseAbout(t, e.users[0], item, "Orane sur un NAS", "Orane")
		if _, err := reserve(others[3]); err != nil {
			t.Errorf("a comparison after a new analysis: %v, want it to leave", err)
		}
	})

	t.Run("a comparison the guards would misjudge is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.pair(t, e.users[0])
		now := e.clock.Now()
		for name, change := range map[string]func(c *store.NewComparison, l *store.SpendLimits){
			"no cost":           func(c *store.NewComparison, _ *store.SpendLimits) { c.MaxCostUSD = 0 },
			"a negative cost":   func(c *store.NewComparison, _ *store.SpendLimits) { c.MaxCostUSD = -1 },
			"not a number":      func(c *store.NewComparison, _ *store.SpendLimits) { c.MaxCostUSD = math.NaN() },
			"no end":            func(c *store.NewComparison, _ *store.SpendLimits) { c.MaxCostUSD = math.Inf(1) },
			"a budget of NaN":   func(_ *store.NewComparison, l *store.SpendLimits) { l.BudgetUSD = math.NaN() },
			"another month":     func(c *store.NewComparison, _ *store.SpendLimits) { c.SentAt = now.Add(48 * time.Hour) },
			"the zero of limit": func(_ *store.NewComparison, l *store.SpendLimits) { *l = store.SpendLimits{} },
			"no item":           func(c *store.NewComparison, _ *store.SpendLimits) { c.Item.ID = "" },
			"no other item":     func(c *store.NewComparison, _ *store.SpendLimits) { c.Other.ID = "" },
			"one item":          func(c *store.NewComparison, _ *store.SpendLimits) { c.Other = c.Item },
			"no model":          func(c *store.NewComparison, _ *store.SpendLimits) { c.Model = "" },
		} {
			call, limits := e.comparison(t, e.users[0], newer, older, now, 0.25), spendAt(now)
			change(&call, &limits)
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, limits); err == nil {
				t.Errorf("%s: no error", name)
			}
		}
		if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})
}

func TestSettleComparison(t *testing.T) {
	t.Parallel()
	// reserved reserves a comparison of the last captured item of a new pair, at 0.25 $ at most.
	reserved := func(t *testing.T, e *resultsEnv) (call int64, older, newer string) {
		t.Helper()
		older, newer = e.pair(t, e.users[0])
		call, err := e.st.ReserveComparison(t.Context(), e.users[0],
			e.comparison(t, e.users[0], newer, older, e.clock.Now(), 0.25), spendAt(e.clock.Now()))
		if err != nil {
			t.Fatal(err)
		}
		return call, older, newer
	}
	wantSpent := func(t *testing.T, e *resultsEnv, want float64) {
		t.Helper()
		limits := spendAt(e.clock.Now())
		if spent, err := e.st.MonthSpend(t.Context(), e.users[0], limits.From, limits.To); err != nil || math.Abs(spent-want) > 1e-12 {
			t.Errorf("MonthSpend = %v, %v; want %v", spent, err, want)
		}
	}
	used := store.ComparisonUsage{InputTokens: 3000, OutputTokens: 100, CostUSD: 0.00035}

	t.Run("A comparison counts at its real cost", func(t *testing.T) {
		e := newResultsEnv(t)
		call, older, newer := reserved(t, e)
		beforeOlder, beforeNewer := e.item(t, e.users[0], older), e.item(t, e.users[0], newer)
		e.clock.Advance(time.Minute)
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		calls := storetest.ComparisonCalls(t, e.path, e.users[0])
		if len(calls) != 1 || calls[0].CostUSD != 0.00035 || calls[0].InputTokens == nil || *calls[0].InputTokens != 3000 ||
			calls[0].OutputTokens == nil || *calls[0].OutputTokens != 100 {
			t.Errorf("calls %+v, want one settled", calls)
		}
		wantSpent(t, e, 0.00035)
		after := e.item(t, e.users[0], newer)
		e.assertWritten(t, beforeNewer, after)
		wantItemCost(t, after, 350)
		if got := e.item(t, e.users[0], older); !reflect.DeepEqual(got, beforeOlder) {
			t.Errorf("the other item %+v, want it unchanged", got)
		}
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("settled twice: %v, want ErrNotFound", err)
		}
	})

	t.Run("A comparison without answer keeps its highest cost", func(t *testing.T) {
		e := newResultsEnv(t)
		_, _, newer := reserved(t, e)
		wantSpent(t, e, 0.25)
		wantItemCost(t, e.item(t, e.users[0], newer), 0)
	})

	t.Run("A comparison the service refuses costs nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		call, _, newer := reserved(t, e)
		before := e.item(t, e.users[0], newer)
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, store.ComparisonUsage{}); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, e, 0)
		if after := e.item(t, e.users[0], newer); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
	})

	t.Run("a real cost above the highest stays at the highest", func(t *testing.T) {
		e := newResultsEnv(t)
		call, _, newer := reserved(t, e)
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, store.ComparisonUsage{InputTokens: 1, OutputTokens: 1, CostUSD: 0.5}); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, e, 0.25)
		wantItemCost(t, e.item(t, e.users[0], newer), 250_000)
	})

	t.Run("an item made private meanwhile pays its comparison, a deleted one nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		call, _, newer := reserved(t, e)
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], newer, true); err != nil {
			t.Fatal(err)
		}
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		wantItemCost(t, e.item(t, e.users[0], newer), 350)

		e = newResultsEnv(t)
		call, _, newer = reserved(t, e)
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], newer); err != nil {
			t.Fatal(err)
		}
		tombstone := store.TombstoneColumnsForTest(t, e.st, e.users[0], newer)
		if err := e.st.SettleComparison(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		if after := store.TombstoneColumnsForTest(t, e.st, e.users[0], newer); !reflect.DeepEqual(after, tombstone) {
			t.Errorf("tombstone %v, was %v", after, tombstone)
		}
		wantSpent(t, e, 0.00035)
	})

	t.Run("a comparison its item refuses still counts in the month", func(t *testing.T) {
		for at, refuse := range map[string]func(t *testing.T, path, userID, itemID string){
			"its first write": func(t *testing.T, path, userID, itemID string) {
				storetest.RefuseItemWrites(t, path, userID, itemID, "")
			},
			"its revision, once its cost is raised": func(t *testing.T, path, userID, itemID string) { storetest.RefuseItemRevision(t, path, userID, itemID) },
		} {
			t.Run(at, func(t *testing.T) {
				e := newResultsEnv(t)
				call, _, newer := reserved(t, e)
				before, sequence := e.item(t, e.users[0], newer), store.SequenceForTest(t, e.st)
				refuse(t, e.path, e.users[0], newer)
				if err := e.st.SettleComparison(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrItemCostNotAdded) {
					t.Errorf("SettleComparison = %v, want ErrItemCostNotAdded", err)
				}
				wantSpent(t, e, 0.00035)
				if after := e.item(t, e.users[0], newer); !reflect.DeepEqual(after, before) || store.SequenceForTest(t, e.st) != sequence {
					t.Errorf("item %+v, want it unchanged", after)
				}
			})
		}
	})

	t.Run("another user's comparison and impossible usages are refused", func(t *testing.T) {
		e := newResultsEnv(t)
		call, _, _ := reserved(t, e)
		if err := e.st.SettleComparison(t.Context(), e.users[1], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user's comparison: %v, want ErrNotFound", err)
		}
		for _, u := range []store.ComparisonUsage{{CostUSD: -1}, {CostUSD: math.NaN()}, {InputTokens: -1}, {OutputTokens: -1}} {
			if err := e.st.SettleComparison(t.Context(), e.users[0], call, u); err == nil || errors.Is(err, store.ErrNotFound) {
				t.Errorf("%+v: %v, want a refusal", u, err)
			}
		}
		wantSpent(t, e, 0.25)
	})
}
