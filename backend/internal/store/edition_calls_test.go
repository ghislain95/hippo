package store_test

import (
	"errors"
	"math"
	"reflect"
	"sync"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The costs of these tests are sums of powers of two: a limit is reached exactly, without the
// rounding of 0.1.

// limitsAt are the limits of the editions at now: 3 sends, a cap of 1 $, a budget of 5 $, over
// the Paris calendar month.
func limitsAt(t *testing.T, now time.Time) store.EditionLimits {
	t.Helper()
	paris, err := time.LoadLocation("Europe/Paris")
	if err != nil {
		t.Fatal(err)
	}
	from, to := schedule.MonthBounds(now, paris)
	return store.EditionLimits{From: from, To: to, Sends: 3, CapUSD: 1, BudgetUSD: 5}
}

// sortAt is a sorting of the general news that leaves at at and costs maxCost at most.
func sortAt(at time.Time, maxCost float64) store.NewEditionCall {
	return store.NewEditionCall{Date: at.Format(time.DateOnly), Step: store.EditionSortGeneral, MaxCostUSD: maxCost, SentAt: at}
}

// reserve reserves call for userID, and checks that it is accepted when want is nil, else
// refused with want without writing anything.
func reserve(t *testing.T, st *store.Store, path, userID string, call store.NewEditionCall, limits store.EditionLimits, want error) int64 {
	t.Helper()
	before := storetest.EditionCalls(t, path, userID)
	id, err := st.ReserveEditionCall(t.Context(), userID, call, limits)
	after := storetest.EditionCalls(t, path, userID)
	if want == nil {
		if err != nil || len(after) != len(before)+1 || after[len(before)].ID != id {
			t.Fatalf("ReserveEditionCall(%+v) = %d, %v with %d rows, then %d; want one more", call, id, err, len(before), len(after))
		}
		return id
	}
	if !errors.Is(err, want) || id != 0 {
		t.Errorf("ReserveEditionCall(%+v) = %d, %v; want %v", call, id, err, want)
	}
	if !reflect.DeepEqual(before, after) {
		t.Errorf("a refused call changed the rows from %+v to %+v", before, after)
	}
	return 0
}

// settle replaces the cost of the call id of userID.
func settle(t *testing.T, st *store.Store, userID string, id int64, tokens store.EditionTokens, cost float64) {
	t.Helper()
	if err := st.SettleEditionCall(t.Context(), userID, id, tokens, cost); err != nil {
		t.Fatalf("SettleEditionCall: %v", err)
	}
}

func TestReserveEditionCall(t *testing.T) {
	t.Parallel()
	limits := limitsAt(t, editionTime)

	t.Run("records the highest cost of the call for its user, without token", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		id := reserve(t, st, path, userID, sortAt(editionTime, 0.012), limits, nil)
		want := []storetest.EditionCall{{ID: id, Date: "2026-12-16", Step: "sort_general", CostUSD: 0.012, CreatedAt: editionTime}}
		if got := storetest.EditionCalls(t, path, userID); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if got := storetest.EditionCalls(t, path, otherID); len(got) != 0 {
			t.Errorf("calls of the other user %+v, want none", got)
		}
	})

	t.Run("a step leaves three times a day at most, those that cost nothing aside", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		call := sortAt(editionTime, 0.0625)
		settle(t, st, userID, reserve(t, st, path, userID, call, limits, nil), store.EditionTokens{}, 0) // refused by the service
		first := reserve(t, st, path, userID, call, limits, nil)
		settle(t, st, userID, first, store.EditionTokens{Input: 1000, Output: 200}, 0.0002) // an unusable answer
		reserve(t, st, path, userID, call, limits, nil)                                     // no answer
		reserve(t, st, path, userID, call, limits, nil)
		reserve(t, st, path, userID, call, limits, store.ErrEditionSends)

		for _, step := range []string{store.EditionSortTech, store.EditionWriteGeneral, store.EditionWriteTech} {
			other := call
			other.Step = step
			reserve(t, st, path, userID, other, limits, nil)
		}
		reserve(t, st, path, otherID, call, limits, nil)
		reserve(t, st, path, userID, sortAt(editionTime.AddDate(0, 0, 1), 0.0625), limits, nil)
	})

	t.Run("a call that could pass the cap of the editions is refused, one that reaches it leaves", func(t *testing.T) {
		for _, c := range []struct {
			name           string
			spent, maxCost float64
			want           error
		}{
			{"under", 0.5, 0.25, nil},
			{"at the cap", 0.75, 0.25, nil},
			{"just above", 0.75, 0.25 + 1e-9, store.ErrEditionCap},
			{"reached", 1, 0.0001, store.ErrEditionCap},
			{"alone above", 0, 1.5, store.ErrEditionCap},
			{"0.999 $ spent", 0.999, 0.012, store.ErrEditionCap},
		} {
			t.Run(c.name, func(t *testing.T) {
				st, path, userID, otherID := newsStore(t)
				storetest.AddEditionCall(t, st, otherID, editionTime, 0.875) // the other user's does not count
				if c.spent > 0 {
					storetest.AddEditionCall(t, st, userID, editionTime.AddDate(0, 0, -1), c.spent)
				}
				reserve(t, st, path, userID, sortAt(editionTime, c.maxCost), limits, c.want)
			})
		}
	})

	t.Run("a call that could pass the monthly budget is refused, one that reaches it leaves", func(t *testing.T) {
		for _, c := range []struct {
			name                              string
			batches, analyses, spent, maxCost float64
			budget                            float64
			want                              error
		}{
			{"under", 2, 1, 0.5, 0.25, 5, nil},
			{"at the budget", 3, 1.5, 0.25, 0.25, 5, nil},
			{"just above", 3, 1.5, 0.25, 0.25 + 1e-9, 5, store.ErrEditionBudget},
			{"4.999 $ of captures", 4.999, 0, 0, 0.012, 5, store.ErrEditionBudget},
			{"passed by the captures", 6, 0, 0, 0.012, 5, store.ErrEditionBudget},
			{"a budget of zero", 0, 0, 0, 0.0001, 0, store.ErrEditionBudget},
			{"a budget under the cap", 0, 0, 0.25, 0.5, 0.5, store.ErrEditionBudget},
		} {
			t.Run(c.name, func(t *testing.T) {
				st, path, userID, otherID := newsStore(t)
				day := editionTime.AddDate(0, 0, -1)
				for i, b := range []struct {
					user string
					cost float64
				}{{userID, c.batches}, {otherID, 4.5}} {
					id := []string{"01JB8Z6Q4M1X2Y3Z4A5B6C7DH0", "01JB8Z6Q4M1X2Y3Z4A5B6C7DH1"}[i]
					storetest.InsertBatch(t, path, b.user, storetest.Batch{
						ID: id, Status: store.BatchEnded, AnthropicBatchID: ptr("msgbatch_" + id), ItemCount: 1, CostUSD: &b.cost, CreatedAt: day,
					})
				}
				storetest.InsertAnalysisCall(t, path, userID, storetest.AnalysisCall{
					ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DH2", ItemID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DF0", CostUSD: c.analyses, CreatedAt: day,
				})
				if c.spent > 0 {
					storetest.AddEditionCall(t, st, userID, day, c.spent)
				}
				budget := limits
				budget.BudgetUSD = c.budget
				reserve(t, st, path, userID, sortAt(editionTime, c.maxCost), budget, c.want)
			})
		}
	})

	t.Run("a call without answer counts its highest cost, a settled one its real cost", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		first := reserve(t, st, path, userID, sortAt(editionTime, 0.75), limits, nil)
		tech := sortAt(editionTime, 0.5)
		tech.Step = store.EditionSortTech
		reserve(t, st, path, userID, tech, limits, store.ErrEditionCap)
		settle(t, st, userID, first, store.EditionTokens{Input: 1000, Output: 200}, 0.5)
		reserve(t, st, path, userID, tech, limits, nil)
	})

	t.Run("the month starts at midnight in Paris, in winter as in summer", func(t *testing.T) {
		for _, c := range []struct {
			name  string
			start time.Time // 1st of the month, 00:00 in Paris
		}{
			{"1 February 2027", time.Date(2027, 1, 31, 23, 0, 0, 0, time.UTC)},
			{"1 July 2027", time.Date(2027, 6, 30, 22, 0, 0, 0, time.UTC)},
			{"1 January 2027", time.Date(2026, 12, 31, 23, 0, 0, 0, time.UTC)},
			{"1 April 2027, after the change of clock", time.Date(2027, 3, 31, 22, 0, 0, 0, time.UTC)},
		} {
			t.Run(c.name, func(t *testing.T) {
				st, path, userID, _ := newsStore(t)
				last, first := c.start.Add(-time.Millisecond), c.start
				storetest.AddEditionCall(t, st, userID, last, 1)
				// The last instant of the month before finds the cap reached, the first of the month nothing.
				reserve(t, st, path, userID, sortAt(last, 0.25), limitsAt(t, last), store.ErrEditionCap)
				morning := c.start.Add(5 * time.Hour)
				reserve(t, st, path, userID, sortAt(morning, 1), limitsAt(t, morning), nil)

				// A call of the first instant counts in the new month, not in the one before.
				st, path, userID, _ = newsStore(t)
				storetest.AddEditionCall(t, st, userID, first, 1)
				reserve(t, st, path, userID, sortAt(morning, 0.25), limitsAt(t, morning), store.ErrEditionCap)
				reserve(t, st, path, userID, sortAt(last, 0.25), limitsAt(t, last), nil)
			})
		}
	})

	t.Run("calls reserved at once never pass a limit together", func(t *testing.T) {
		for _, c := range []struct {
			name     string
			limit    func(*store.EditionLimits)
			refusal  error
			accepted int
		}{
			{"the cap", func(l *store.EditionLimits) { l.CapUSD = 0.5 }, store.ErrEditionCap, 4},
			{"the budget", func(l *store.EditionLimits) { l.BudgetUSD = 0.75 }, store.ErrEditionBudget, 6},
			{"the sends", func(l *store.EditionLimits) { l.Sends = 3 }, store.ErrEditionSends, 3},
		} {
			t.Run(c.name, func(t *testing.T) {
				st, path, userID, _ := newsStore(t)
				// Two stores on one file: what holds must hold between two processes.
				stores := []*store.Store{st, storetest.OpenAt(t, path, time.Now)}
				together := limits
				together.Sends = 100
				c.limit(&together)

				const callers = 16
				errs := make([]error, callers)
				start := make(chan struct{})
				var wg sync.WaitGroup
				for i := range callers {
					wg.Go(func() {
						<-start
						_, errs[i] = stores[i%len(stores)].ReserveEditionCall(t.Context(), userID, sortAt(editionTime, 0.125), together)
					})
				}
				close(start)
				wg.Wait()
				accepted := 0
				for _, err := range errs {
					switch {
					case err == nil:
						accepted++
					case !errors.Is(err, c.refusal):
						t.Errorf("a call was refused with %v, want %v", err, c.refusal)
					}
				}
				if rows := storetest.EditionCalls(t, path, userID); accepted != c.accepted || len(rows) != accepted {
					t.Errorf("%d calls accepted, %d rows; want %d", accepted, len(rows), c.accepted)
				}
			})
		}
	})

	t.Run("a call that the guards cannot judge is refused, and nothing is written", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		good := sortAt(editionTime, 0.012)
		for name, change := range map[string]func(*store.NewEditionCall, *store.EditionLimits){
			"a cost of zero, which would not count among the sends": func(c *store.NewEditionCall, _ *store.EditionLimits) { c.MaxCostUSD = 0 },
			"a negative cost":          func(c *store.NewEditionCall, _ *store.EditionLimits) { c.MaxCostUSD = -1 },
			"a cost that is no number": func(c *store.NewEditionCall, _ *store.EditionLimits) { c.MaxCostUSD = math.NaN() },
			"a cap that is no number":  func(_ *store.NewEditionCall, l *store.EditionLimits) { l.CapUSD = math.NaN() },
			"a budget that is no number": func(_ *store.NewEditionCall, l *store.EditionLimits) {
				l.BudgetUSD = math.NaN()
			},
			"sent before the month of the limits": func(c *store.NewEditionCall, l *store.EditionLimits) { c.SentAt = l.From.Add(-time.Millisecond) },
			"sent after the month of the limits":  func(c *store.NewEditionCall, l *store.EditionLimits) { c.SentAt = l.To },
			"without send time":                   func(c *store.NewEditionCall, _ *store.EditionLimits) { c.SentAt = time.Time{} },
			"a day in another form":               func(c *store.NewEditionCall, _ *store.EditionLimits) { c.Date = "16/12/2026" },
			"an unknown step":                     func(c *store.NewEditionCall, _ *store.EditionLimits) { c.Step = "sort_sport" },
			"no limit":                            func(_ *store.NewEditionCall, l *store.EditionLimits) { *l = store.EditionLimits{} },
		} {
			call, changed := good, limits
			change(&call, &changed)
			if id, err := st.ReserveEditionCall(t.Context(), userID, call, changed); err == nil || id != 0 {
				t.Errorf("%s: ReserveEditionCall = %d, %v; want a refusal", name, id, err)
			}
		}
		if _, err := st.ReserveEditionCall(t.Context(), "nobody", good, limits); err == nil {
			t.Error("a call of nobody was accepted")
		}
		if got := storetest.EditionCalls(t, path, userID); len(got) != 0 {
			t.Errorf("calls %+v, want none", got)
		}
	})
}

func TestEditionSends(t *testing.T) {
	t.Parallel()
	st, path, userID, otherID := newsStore(t)
	limits := limitsAt(t, editionTime)
	date := editionTime.Format(time.DateOnly)
	// sends checks how many times the step that left the most has left.
	sends := func(id, date string, want int) {
		t.Helper()
		if got, err := st.EditionSends(t.Context(), id, date); err != nil || got != want {
			t.Errorf("EditionSends(%s) = %d, %v; want %d", date, got, err, want)
		}
	}
	sends(userID, date, 0)
	call := func(step string) store.NewEditionCall {
		c := sortAt(editionTime, 0.015625)
		c.Step = step
		return c
	}
	reserve(t, st, path, userID, call(store.EditionSortGeneral), limits, nil) // no answer
	settle(t, st, userID, reserve(t, st, path, userID, call(store.EditionWriteTech), limits, nil), store.EditionTokens{Input: 10, Output: 1}, 0.001)
	sends(userID, date, 1) // of each of two steps
	reserve(t, st, path, userID, call(store.EditionWriteTech), limits, nil)
	settle(t, st, userID, reserve(t, st, path, userID, call(store.EditionWriteTech), limits, nil), store.EditionTokens{}, 0) // refused
	sends(userID, date, 2)
	reserve(t, st, path, otherID, call(store.EditionSortTech), limits, nil)
	sends(otherID, date, 1)
	sends(userID, editionTime.AddDate(0, 0, 1).Format(time.DateOnly), 0)
}

func TestSettleEditionCall(t *testing.T) {
	t.Parallel()
	limits := limitsAt(t, editionTime)
	tokens := store.EditionTokens{Input: 62000, Output: 2000}

	t.Run("replaces the highest cost by the real one, in the spend of the month too", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		id := reserve(t, st, path, userID, sortAt(editionTime, 0.5), limits, nil)
		spend := func() float64 {
			t.Helper()
			got, err := st.MonthSpend(t.Context(), userID, limits.From, limits.To)
			if err != nil {
				t.Fatal(err)
			}
			return got
		}
		if got := spend(); got != 0.5 {
			t.Errorf("month spend %v before the answer, want 0.5", got)
		}
		settle(t, st, userID, id, tokens, 0.125)
		want := []storetest.EditionCall{{ID: id, Date: "2026-12-16", Step: "sort_general", Tokens: &tokens, CostUSD: 0.125, CreatedAt: editionTime}}
		if got := storetest.EditionCalls(t, path, userID); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if got := spend(); got != 0.125 {
			t.Errorf("month spend %v after the answer, want 0.125", got)
		}
	})

	t.Run("a call is settled once, by its user, with a cost that can be", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		id := reserve(t, st, path, userID, sortAt(editionTime, 0.5), limits, nil)
		unchanged := func(what string) {
			t.Helper()
			if got := storetest.EditionCalls(t, path, userID); len(got) != 1 || got[0].Tokens != nil || got[0].CostUSD != 0.5 {
				t.Errorf("%s: calls %+v, want the one at 0.5 $, not settled", what, got)
			}
		}
		if err := st.SettleEditionCall(t.Context(), otherID, id, tokens, 0.125); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user: %v, want ErrNotFound", err)
		}
		unchanged("another user")
		if err := st.SettleEditionCall(t.Context(), userID, id+1, tokens, 0.125); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("an unknown call: %v, want ErrNotFound", err)
		}
		for _, cost := range []float64{-0.1, math.NaN(), math.Inf(1)} {
			if err := st.SettleEditionCall(t.Context(), userID, id, tokens, cost); err == nil {
				t.Errorf("a cost of %v was accepted", cost)
			}
		}
		if err := st.SettleEditionCall(t.Context(), userID, id, store.EditionTokens{Input: -1}, 0.125); err == nil {
			t.Error("negative tokens were accepted")
		}
		unchanged("an impossible answer")

		settle(t, st, userID, id, tokens, 0.125)
		if err := st.SettleEditionCall(t.Context(), userID, id, store.EditionTokens{}, 0); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("a second settlement: %v, want ErrNotFound", err)
		}
		if got := storetest.EditionCalls(t, path, userID); len(got) != 1 || got[0].CostUSD != 0.125 {
			t.Errorf("calls %+v, want the one at 0.125 $", got)
		}
	})
}
