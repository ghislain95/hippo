package store_test

import (
	"errors"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what lets a search and a comparison asked by a capture note leave, and what
// they cost (RG-12, RG-81, RG-158, capture-note design D18). The scenarios of the specification run in
// internal/analysis and internal/httpapi.

// waiting gives the item id of the first user, whose note is askedNote, the request r as an analysis would,
// and returns it as the queue reads it.
func (e *resultsEnv) waiting(t *testing.T, id, kind string) store.AskedRequest {
	t.Helper()
	r := storetest.Request{Kind: kind, State: store.RequestWaiting, StateAt: e.clock.Now(), Passage: askPrice, Asked: priceAsked}
	if kind == store.RequestCompare {
		r.Passage, r.Asked = askCompare, "Parlotte"
	}
	storetest.SetRequest(t, e.path, e.users[0], id, r)
	return store.AskedRequest{Kind: kind, Item: e.compared(t, e.users[0], id), Passage: r.Passage, Asked: r.Asked, Since: r.StateAt}
}

// askedSearch is the search that r asks for, as its item is now.
func (e *resultsEnv) askedSearch(t *testing.T, r store.AskedRequest, at time.Time, maxCost float64) store.NewWebCall {
	t.Helper()
	return store.NewWebCall{
		ItemID: r.Item.ID, AnalyzedAt: r.Item.AnalyzedAt, Question: r.Asked, Note: e.item(t, e.users[0], r.Item.ID).UserNote,
		Model: storetest.WebModel, MaxCostUSD: maxCost, SentAt: at, Asked: &r,
	}
}

// askedComparison is the comparison with other that r asks for, as both items are now.
func (e *resultsEnv) askedComparison(t *testing.T, r store.AskedRequest, other string, at time.Time, maxCost float64) store.NewComparison {
	t.Helper()
	return store.NewComparison{
		Item: r.Item, Other: e.compared(t, e.users[0], other), Model: storetest.ComparisonModel, MaxCostUSD: maxCost, SentAt: at, Asked: &r,
	}
}

// requestChanges are what may happen to a request, or to its item, once its call is built.
func requestChanges(t *testing.T) map[string]struct {
	change func(e *resultsEnv, id string) error
	want   error
} {
	type change = struct {
		change func(e *resultsEnv, id string) error
		want   error
	}
	note := func(note string) func(e *resultsEnv, id string) error {
		return func(e *resultsEnv, id string) error {
			_, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{UserNote: store.Change[string]{Set: true, Value: &note}})
			return err
		}
	}
	return map[string]change{
		"private": {func(e *resultsEnv, id string) error {
			_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
			return err
		}, store.ErrPrivate},
		"private, then public again": {func(e *resultsEnv, id string) error {
			for _, private := range []bool{true, false} {
				if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, private); err != nil {
					return err
				}
			}
			return nil
		}, store.ErrRequestLeft},
		"deleted": {func(e *resultsEnv, id string) error {
			_, err := e.st.DeleteItem(t.Context(), e.users[0], id)
			return err
		}, store.ErrNotFound},
		"analysed again": {func(e *resultsEnv, id string) error {
			e.analyseAbout(t, e.users[0], id, "Fictor, encore")
			return nil
		}, store.ErrAnalyzedAgain},
		"no longer asked": {note("à lire"), store.ErrRequestLeft},
		"answered": {func(e *resultsEnv, id string) error {
			for _, kind := range []string{store.RequestWeb, store.RequestCompare} {
				storetest.SetRequest(t, e.path, e.users[0], id, storetest.Answered(kind, askPrice, priceAsked, e.clock.Now()))
			}
			return nil
		}, store.ErrRequestLeft},
		"asked otherwise": {func(e *resultsEnv, id string) error {
			for _, kind := range []string{store.RequestWeb, store.RequestCompare} {
				storetest.SetRequest(t, e.path, e.users[0], id, storetest.Request{
					Kind: kind, State: store.RequestWaiting, StateAt: e.clock.Now(), Passage: "cherche la licence", Asked: "Quelle est la licence de Fictor ?",
				})
			}
			return nil
		}, store.ErrRequestLeft},
	}
}

func TestReserveRequestedSearch(t *testing.T) {
	t.Parallel()
	t.Run("is marked as asked, and writes nothing on the item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		r := e.waiting(t, id, store.RequestWeb)
		before, now := e.item(t, e.users[0], id), e.clock.Now()
		if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.askedSearch(t, r, now, 0.033), webAt(now)); err != nil {
			t.Fatal(err)
		}
		want := []storetest.WebCall{{ItemID: id, Model: storetest.WebModel, AnalyzedAt: *before.AnalyzedAt, CostUSD: 0.033, CreatedAt: now, Asked: true}}
		if got := storetest.WebCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
	})

	t.Run("leaves for an image, and for a link whose supplement was removed", func(t *testing.T) {
		e := newResultsEnv(t)
		image, removed := e.noted(t), e.noted(t)
		storetest.SetKind(t, e.path, e.users[0], image, "image")
		storetest.Supplement(t, e.st, e.users[0], removed, storetest.Cited(t, "Fictor est gratuit.", orane))
		if err := e.st.RemoveWebSupplement(t.Context(), e.users[0], removed); err != nil {
			t.Fatal(err)
		}
		for _, id := range []string{image, removed} {
			call := e.askedSearch(t, e.waiting(t, id, store.RequestWeb), e.clock.Now(), 0.033)
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], call, webAt(call.SentAt)); err != nil {
				t.Errorf("ReserveWebSearch = %v, want the search to leave", err)
			}
		}
	})

	t.Run("does not leave once its request changed", func(t *testing.T) {
		changes := requestChanges(t)
		changes["another note that still asks"] = struct {
			change func(e *resultsEnv, id string) error
			want   error
		}{func(e *resultsEnv, id string) error {
			storetest.SetCaptureNote(t, e.path, e.users[0], id, askedNote+", pour Tyl")
			return nil
		}, store.ErrWebAsksOther}
		for name, c := range changes {
			e := newResultsEnv(t)
			id := e.noted(t)
			call := e.askedSearch(t, e.waiting(t, id, store.RequestWeb), e.clock.Now(), 0.033)
			e.clock.Advance(time.Minute)
			if err := c.change(e, id); err != nil {
				t.Fatal(err)
			}
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], call, webAt(call.SentAt)); !errors.Is(err, c.want) || !store.RequestWithdrawn(err) {
				t.Errorf("%s: ReserveWebSearch = %v, want %v", name, err, c.want)
			}
			if calls := storetest.WebCalls(t, e.path, e.users[0]); len(calls) != 0 {
				t.Errorf("%s: calls %+v, want none", name, calls)
			}
		}
	})

	t.Run("does not leave for another user, a note, nor the request of another item", func(t *testing.T) {
		e := newResultsEnv(t)
		id, text, other := e.noted(t), e.noted(t), e.noted(t)
		storetest.SetKind(t, e.path, e.users[0], text, "note")
		now := e.clock.Now()
		call := e.askedSearch(t, e.waiting(t, id, store.RequestWeb), now, 0.033)
		if _, err := e.st.ReserveWebSearch(t.Context(), e.users[1], call, webAt(now)); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user: %v, want ErrNotFound", err)
		}
		if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.askedSearch(t, e.waiting(t, text, store.RequestWeb), now, 0.033), webAt(now)); !errors.Is(err, store.ErrRequestLeft) {
			t.Errorf("a note: %v, want ErrRequestLeft", err)
		}
		call.ItemID = other
		if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], call, webAt(now)); err == nil {
			t.Error("the request of another item left")
		}
		if calls := storetest.WebCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("is out of the searches of the day and of the analysis, each way", func(t *testing.T) {
		e := newResultsEnv(t)
		id, question := e.noted(t), e.asked(t, e.users[0], licenceQuestion)
		now := e.clock.Now()
		for range 9 {
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now, 0.0125)
		}
		storetest.MarkCallsAsked(t, e.path, e.users[0])
		for range 9 {
			storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now, 0.0125)
		}
		own := func(id string) error {
			_, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.webSearch(t, e.users[0], id, now, 0.033), webAt(now))
			return err
		}
		if err := own(question); err != nil {
			t.Errorf("the 10th search of Hippo: %v, want it to leave", err)
		}
		if err := own(question); !errors.Is(err, store.ErrWebOfDay) {
			t.Errorf("the 11th search of Hippo: %v, want ErrWebOfDay", err)
		}
		r := e.waiting(t, id, store.RequestWeb)
		for i, want := range []error{nil, nil, store.ErrWebOfAnalysis} {
			if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.askedSearch(t, r, now, 0.033), webAt(now)); !errors.Is(err, want) {
				t.Errorf("requested search %d: %v, want %v", i+1, err, want)
			}
		}
		// Those of the request take none of the two that Hippo has for the same analysis.
		storetest.SetWebQuestion(t, e.path, e.users[0], id, licenceQuestion)
		if written, err := e.st.EndRequest(t.Context(), e.users[0], r, store.RequestNotSent); err != nil || !written {
			t.Fatalf("EndRequest = %t, %v; want the request ended", written, err)
		}
		if got := e.toSearch(t, e.users[0]); len(got) != 2 {
			t.Errorf("queue %v, want both items", got)
		}
	})

	t.Run("counts in the cap and in the budget, as the others do", func(t *testing.T) {
		for name, c := range map[string]struct {
			web, other float64
			want       error
		}{
			"that reaches the cap leaves":              {2.967, 0, nil},
			"one micro-dollar over the cap is refused": {2.967001, 0, store.ErrWebCap},
			"that reaches the last dollar is refused":  {1, 4.967, store.ErrWebBudget},
		} {
			for _, asked := range []bool{false, true} {
				e := newResultsEnv(t)
				id, now := e.noted(t), e.clock.Now()
				storetest.InsertWebCall(t, e.path, e.users[0], strangerID, now.Add(-time.Hour), c.web)
				if asked {
					storetest.MarkCallsAsked(t, e.path, e.users[0])
				}
				storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-time.Hour), c.other)
				if _, err := e.st.ReserveWebSearch(t.Context(), e.users[0], e.askedSearch(t, e.waiting(t, id, store.RequestWeb), now, 0.033), webAt(now)); !errors.Is(err, c.want) {
					t.Errorf("a requested search %s, those before it asked %t: %v, want %v", name, asked, err, c.want)
				}
			}
		}
	})
}

func TestReserveRequestedComparison(t *testing.T) {
	t.Parallel()
	t.Run("is marked as asked, for a pair whose link was removed or that waits too", func(t *testing.T) {
		e := newResultsEnv(t)
		older, newer := e.linkedPair(t, e.users[0], addsBackup)
		if err := e.st.RemoveRelation(t.Context(), e.users[0], older, newer); err != nil {
			t.Fatal(err)
		}
		waits := e.about(t, e.users[0], "Orane en grand", "Orane")
		storetest.Relate(t, e.st, e.users[0], older, waits, "")
		r, now, states := e.waiting(t, older, store.RequestCompare), e.clock.Now(), e.states(t, e.users[0])
		var want []storetest.ComparisonCall
		for _, other := range []string{newer, waits} {
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.askedComparison(t, r, other, now, 0.25), spendAt(now)); err != nil {
				t.Fatal(err)
			}
			want = append(want, storetest.ComparisonCall{
				ItemID: older, OtherID: other, Model: storetest.ComparisonModel, AnalyzedAt: r.Item.AnalyzedAt, CostUSD: 0.25, CreatedAt: now, Asked: true,
			})
		}
		if got := storetest.ComparisonCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if got := e.states(t, e.users[0]); !reflect.DeepEqual(got, states) {
			t.Errorf("pairs %v, want %v", got, states)
		}
	})

	t.Run("does not leave once its request, or the other fiche, changed", func(t *testing.T) {
		for name, c := range requestChanges(t) {
			for side := range 2 {
				if side == 1 && errors.Is(c.want, store.ErrRequestLeft) {
					continue // what the other item asks is its own
				}
				e := newResultsEnv(t)
				ids := [2]string{e.noted(t), e.noted(t)}
				call := e.askedComparison(t, e.waiting(t, ids[0], store.RequestCompare), ids[1], e.clock.Now(), 0.25)
				e.clock.Advance(time.Minute)
				if err := c.change(e, ids[side]); err != nil {
					t.Fatal(err)
				}
				if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, spendAt(call.SentAt)); !errors.Is(err, c.want) || !store.RequestWithdrawn(err) {
					t.Errorf("%s, side %d: ReserveComparison = %v, want %v", name, side, err, c.want)
				}
				if calls := storetest.ComparisonCalls(t, e.path, e.users[0]); len(calls) != 0 {
					t.Errorf("%s, side %d: calls %+v, want none", name, side, calls)
				}
			}
		}
	})

	t.Run("does not leave with the fiche of another user, nor a link kept alone", func(t *testing.T) {
		e := newResultsEnv(t)
		id, theirs := e.noted(t), e.about(t, e.users[1], "Parlotte")
		alone := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/d"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		now := e.clock.Now()
		call := e.askedComparison(t, e.waiting(t, id, store.RequestCompare), id, now, 0.25)
		for name, c := range map[string]struct {
			other store.Compared
			want  error
		}{
			"another user's":    {e.compared(t, e.users[1], theirs), store.ErrNotFound},
			"a link kept alone": {store.Compared{ID: alone, AnalyzedAt: now}, store.ErrLinkOnly},
		} {
			call.Other = c.other
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, spendAt(now)); !errors.Is(err, c.want) {
				t.Errorf("%s: ReserveComparison = %v, want %v", name, err, c.want)
			}
		}
	})

	t.Run("is out of the comparisons of the day and of the analysis, each way", func(t *testing.T) {
		e := newResultsEnv(t)
		var others []string
		for range 4 {
			others = append(others, e.about(t, e.users[0], "Orane", "Orane"))
		}
		id := e.about(t, e.users[0], "Orane sur un NAS", "Orane")
		now := e.clock.Now()
		for range 40 {
			storetest.InsertComparisonCall(t, e.path, e.users[0], now, 0.0001)
		}
		storetest.MarkCallsAsked(t, e.path, e.users[0])
		for range 36 {
			storetest.InsertComparisonCall(t, e.path, e.users[0], now, 0.0001)
		}
		r := e.waiting(t, id, store.RequestCompare)
		asked := func(other string) error {
			_, err := e.st.ReserveComparison(t.Context(), e.users[0], e.askedComparison(t, r, other, now, 0.0001), spendAt(now))
			return err
		}
		for _, other := range others[:3] {
			for i, want := range []error{nil, nil, store.ErrComparisonsOfAnalysis} {
				if err := asked(other); !errors.Is(err, want) {
					t.Errorf("requested comparison %d of a pair: %v, want %v", i+1, err, want)
				}
			}
		}
		if err := asked(others[3]); !errors.Is(err, store.ErrComparisonsOfAnalysis) {
			t.Errorf("a requested comparison with a fourth fiche: %v, want ErrComparisonsOfAnalysis", err)
		}
		for i, want := range []error{nil, nil, nil, store.ErrComparisonsOfAnalysis} {
			if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.comparison(t, e.users[0], id, others[i], now, 0.0001), spendAt(now)); !errors.Is(err, want) {
				t.Errorf("comparison %d of Hippo: %v, want %v", i+1, err, want)
			}
		}
	})

	t.Run("is refused when it could reach the budget", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other, now := e.noted(t), e.noted(t), e.clock.Now()
		storetest.InsertComparisonCall(t, e.path, e.users[0], now.Add(-time.Hour), 4.75)
		call := e.askedComparison(t, e.waiting(t, id, store.RequestCompare), other, now, 0.25)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, spendAt(now)); !errors.Is(err, store.ErrComparisonBudget) {
			t.Errorf("ReserveComparison = %v, want ErrComparisonBudget", err)
		}
	})

	// The pairs of Hippo wait after a privacy when their comparison has left; a requested one makes no pair.
	t.Run("leaves no pair behind when an item is made private", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other, now := e.noted(t), e.noted(t), e.clock.Now()
		call := e.askedComparison(t, e.waiting(t, id, store.RequestCompare), other, now, 0.25)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], call, spendAt(now)); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], other, true); err != nil {
			t.Fatal(err)
		}
		if got := e.states(t, e.users[0]); len(got) != 0 {
			t.Errorf("pairs %v, want none", got)
		}
	})
}
