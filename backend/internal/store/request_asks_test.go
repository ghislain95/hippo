package store_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what an analysis and a change of the note make of the requests of an item
// (RG-158, capture-note design D16, D17). The scenarios that need the check of the passages run in
// internal/analysis/note_requests_test.go and internal/httpapi/note_requests_test.go.

const askedNote = "à lire, cherche le prix, compare avec Parlotte"

// noted is an analysed item of the first user whose capture note is askedNote.
func (e *resultsEnv) noted(t *testing.T) string {
	t.Helper()
	id := e.about(t, e.users[0], "Installer Fictor")
	storetest.SetCaptureNote(t, e.path, e.users[0], id, askedNote)
	return id
}

// asks writes an analysis of the item id that asks, for its note as it is.
func (e *resultsEnv) asks(t *testing.T, id string, asks ...store.NoteAsk) store.AnalysisWrite {
	t.Helper()
	a := validTip(e.categoryID(t, e.users[0], "Dev"), "page-fictive")
	a.Asks = asks
	a.SentNote = e.item(t, e.users[0], id).UserNote
	a.CheckedNote = a.SentNote
	written := e.writeCall(t, e.users[0], id, a)
	if written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, want the item analysed", written)
	}
	return written
}

func searchFor(passage, question string) store.NoteAsk {
	return store.NoteAsk{Kind: store.RequestWeb, Passage: passage, Asked: question}
}

func TestAnalysisWritesTheRequests(t *testing.T) {
	t.Parallel()
	const (
		again  = "Combien coûte Fictor ?"
		recent = 30 * 24 * time.Hour
	)
	in := func(r storetest.Request, state string) storetest.Request { r.State = state; return r }
	refused := searchFor(askPrice, again)
	refused.Refused = true
	for _, tt := range []struct {
		name  string
		given func(e *resultsEnv, other string) *storetest.Request
		age   time.Duration
		asks  []store.NoteAsk
		// want is the request after the analysis of now, nil for none; kept, what the write tells of it.
		want func(r storetest.Request, now time.Time) *storetest.Request
		kept bool
	}{
		{"a first request waits", nil, 0, []store.NoteAsk{searchFor(askPrice, again)}, func(_ storetest.Request, now time.Time) *storetest.Request {
			return &storetest.Request{Kind: store.RequestWeb, State: store.RequestWaiting, StateAt: now, Passage: askPrice, Asked: again}
		}, true},
		{"one that may not leave is not sent", nil, 0, []store.NoteAsk{refused}, func(_ storetest.Request, now time.Time) *storetest.Request {
			return &storetest.Request{Kind: store.RequestWeb, State: store.RequestNotSent, StateAt: now, Passage: askPrice, Asked: again}
		}, true},
		{"a request that nothing asks any more goes", func(e *resultsEnv, _ string) *storetest.Request {
			return &storetest.Request{Kind: store.RequestWeb, State: store.RequestNothing, StateAt: e.clock.Now(), Passage: askPrice, Asked: again}
		}, time.Hour, nil, func(storetest.Request, time.Time) *storetest.Request { return nil }, false},
		{"an answer that nothing asks any more stays", func(e *resultsEnv, _ string) *storetest.Request {
			r := noLongerAsked(e.searched(t, "Fictor coûte 5 €."))
			return &r
		}, time.Hour, nil, func(r storetest.Request, _ time.Time) *storetest.Request { return &r }, false},
		{"an answer whose new request nothing asks any more is asked no more", func(e *resultsEnv, _ string) *storetest.Request {
			r := waitingFor(e.searched(t, "Fictor coûte 5 €."), "cherche le prix en dollars")
			return &r
		}, time.Hour, nil, func(r storetest.Request, now time.Time) *storetest.Request {
			r = noLongerAsked(in(r, store.RequestAnswered))
			r.StateAt = now
			return &r
		}, false},
		{"a removal stays without a request", func(e *resultsEnv, _ string) *storetest.Request {
			r := withoutAnswer(e.searched(t), store.RequestRemoved, e.clock.Now())
			return &r
		}, time.Hour, nil, func(r storetest.Request, _ time.Time) *storetest.Request { return &r }, false},
		{"a removal stays with the same words, whatever their case", func(e *resultsEnv, _ string) *storetest.Request {
			r := withoutAnswer(e.searched(t), store.RequestRemoved, e.clock.Now())
			return &r
		}, 100 * 24 * time.Hour, []store.NoteAsk{searchFor("Cherche le prix", again)}, func(r storetest.Request, _ time.Time) *storetest.Request { return &r }, false},
		{"a removal ends with other words", func(e *resultsEnv, _ string) *storetest.Request {
			r := withoutAnswer(e.searched(t), store.RequestRemoved, e.clock.Now())
			return &r
		}, time.Hour, []store.NoteAsk{searchFor("cherche le prix en dollars", again)}, func(r storetest.Request, now time.Time) *storetest.Request {
			r.State, r.StateAt, r.Passage, r.Asked = store.RequestWaiting, now, "cherche le prix en dollars", again
			return &r
		}, true},
		{"a recent answer is not paid again", func(e *resultsEnv, _ string) *storetest.Request {
			r := e.searched(t, "Fictor coûte 5 €.")
			return &r
		}, recent, []store.NoteAsk{searchFor(askPrice, again)}, func(r storetest.Request, _ time.Time) *storetest.Request { return &r }, true},
		{"nor is it when it may not leave now", func(e *resultsEnv, _ string) *storetest.Request {
			r := e.searched(t, "Fictor coûte 5 €.")
			return &r
		}, recent, []store.NoteAsk{refused}, func(r storetest.Request, _ time.Time) *storetest.Request { return &r }, true},
		{"a recent answer asked otherwise since is the answer again", func(e *resultsEnv, _ string) *storetest.Request {
			r := waitingFor(e.searched(t, "Fictor coûte 5 €."), "cherche la licence")
			return &r
		}, recent, []store.NoteAsk{searchFor(askPrice, again)}, func(r storetest.Request, now time.Time) *storetest.Request {
			r.State, r.StateAt, r.Passage, r.Asked = store.RequestAnswered, now, r.AnsweredPassage, r.AnsweredAsked
			return &r
		}, true},
		{"an old answer is asked again, and stays meanwhile", func(e *resultsEnv, _ string) *storetest.Request {
			r := e.searched(t, "Fictor coûte 5 €.")
			return &r
		}, recent + time.Millisecond, []store.NoteAsk{searchFor(askPrice, again)}, func(r storetest.Request, now time.Time) *storetest.Request {
			r.State, r.StateAt, r.Asked = store.RequestWaiting, now, again
			return &r
		}, true},
		{"other words are asked at once", func(e *resultsEnv, _ string) *storetest.Request {
			r := e.searched(t, "Fictor coûte 5 €.")
			return &r
		}, time.Hour, []store.NoteAsk{searchFor("cherche la licence", again)}, func(r storetest.Request, now time.Time) *storetest.Request {
			r.State, r.StateAt, r.Passage, r.Asked = store.RequestWaiting, now, "cherche la licence", again
			return &r
		}, true},
		{"a comparison is asked at each analysis", func(e *resultsEnv, other string) *storetest.Request {
			r := e.comparedOnRequest(other)
			return &r
		}, time.Hour, []store.NoteAsk{{Kind: store.RequestCompare, Passage: askCompare, Asked: "Parlotte"}}, func(r storetest.Request, now time.Time) *storetest.Request {
			r.State, r.StateAt = store.RequestWaiting, now
			return &r
		}, true},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, other := e.noted(t), e.about(t, e.users[0], "Parlotte, dictée vocale")
			var given storetest.Request
			if tt.given != nil {
				given = *tt.given(e, other)
				storetest.SetRequest(t, e.path, e.users[0], id, given)
			}
			e.clock.Advance(tt.age)
			written := e.asks(t, id, tt.asks...)
			var want []storetest.Request
			if r := tt.want(given, e.clock.Now()); r != nil {
				want = append(want, *r)
			}
			e.wantRequests(t, id, want...)
			if tt.kept != (len(written.Asked) == 1) || tt.kept && written.Asked[0] != tt.asks[0].Kind {
				t.Errorf("the write tells the requests %q, want one: %t", written.Asked, tt.kept)
			}
		})
	}

	t.Run("a removal lasts although the case of the words changed since the answer", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		r := e.searched(t, "Fictor coûte 5 €.")
		storetest.SetRequest(t, e.path, e.users[0], id, r)
		e.clock.Advance(recent + time.Hour) // an old answer: the search waits beside it
		louder := strings.ToUpper(askPrice)
		e.asks(t, id, searchFor(louder, again))
		waits := r
		waits.State, waits.StateAt, waits.Asked = store.RequestWaiting, e.clock.Now(), again
		e.wantRequests(t, id, waits)
		if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, store.RequestWeb, r.AnsweredAt); err != nil {
			t.Fatal(err)
		}
		if written := e.asks(t, id, searchFor(louder, again)); len(written.Asked) != 0 {
			t.Errorf("the write tells the requests %q, want none: the answer was removed", written.Asked)
		}
		e.wantRequests(t, id, withoutAnswer(waits, store.RequestRemoved, e.clock.Now()))
	})

	t.Run("a note or a privacy changed since leaves the requests as they are", func(t *testing.T) {
		for name, change := range map[string]func(e *resultsEnv, id string, a *store.Analysis){
			"another note was sent": func(_ *resultsEnv, _ string, a *store.Analysis) { a.SentNote = ptr("cherche la licence") },
			"its passages were found in another note": func(_ *resultsEnv, _ string, a *store.Analysis) {
				a.CheckedNote = ptr("cherche la licence")
			},
			"private": func(e *resultsEnv, id string, _ *store.Analysis) {
				if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
					t.Fatal(err)
				}
			},
		} {
			e := newResultsEnv(t)
			id := e.noted(t)
			r := e.searched(t, "Fictor coûte 5 €.")
			storetest.SetRequest(t, e.path, e.users[0], id, r)
			e.clock.Advance(100 * 24 * time.Hour)
			a := validTip(e.categoryID(t, e.users[0], "Dev"), "page-fictive")
			a.SentNote, a.CheckedNote = ptr(askedNote), ptr(askedNote)
			a.Asks = []store.NoteAsk{searchFor("cherche la licence", again), {Kind: store.RequestCompare, Passage: askCompare, Asked: "Parlotte"}}
			change(e, id, &a)
			written := e.writeCall(t, e.users[0], id, a)
			if written.Settlement != store.SettledAnalyzed || len(written.Asked) != 0 {
				t.Errorf("%s: %+v, want the item analysed without request", name, written)
			}
			e.wantRequests(t, id, r)
		}
	})
}

func TestNoteThatChangesLeavesItsRequests(t *testing.T) {
	t.Parallel()
	still := func(kinds ...string) func(kind, passage, former, note string) bool {
		return func(kind, _, _, _ string) bool { return slices.Contains(kinds, kind) }
	}
	note := func(value *string) store.Change[string] { return store.Change[string]{Set: true, Value: value} }
	for _, tt := range []struct {
		name string
		edit store.ItemEdit
		left bool // the requests leave
	}{
		{"a note that still asks them", store.ItemEdit{UserNote: note(ptr("autre")), StillAsks: still(store.RequestWeb, store.RequestCompare)}, false},
		{"a note that no longer does", store.ItemEdit{UserNote: note(ptr("autre")), StillAsks: still()}, true},
		{"without the check", store.ItemEdit{UserNote: note(ptr("autre"))}, true},
		{"no note any more", store.ItemEdit{UserNote: note(nil), StillAsks: still(store.RequestWeb, store.RequestCompare)}, true},
		{"the same note", store.ItemEdit{UserNote: note(ptr(askedNote)), IsPinned: ptr(true), StillAsks: still()}, false},
		{"another member", store.ItemEdit{IsPinned: ptr(true)}, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, other := e.noted(t), e.about(t, e.users[0], "Parlotte, dictée vocale")
			search := withoutAnswer(e.searched(t), store.RequestWaiting, e.clock.Now())
			comparison := waitingFor(e.comparedOnRequest(other), "compare avec Trivio")
			storetest.SetRequest(t, e.path, e.users[0], id, search)
			storetest.SetRequest(t, e.path, e.users[0], id, comparison)
			e.clock.Advance(time.Minute)
			before := e.item(t, e.users[0], id)
			if _, err := e.st.EditItem(t.Context(), e.users[0], id, tt.edit); err != nil {
				t.Fatal(err)
			}
			e.assertWritten(t, before, e.item(t, e.users[0], id))
			if !tt.left {
				e.wantRequests(t, id, comparison, search)
				return
			}
			comparison = noLongerAsked(comparison)
			comparison.State, comparison.StateAt = store.RequestAnswered, e.clock.Now()
			e.wantRequests(t, id, comparison)
		})
	}

	t.Run("each request is judged by its own words, and a removal goes with them", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.noted(t), e.about(t, e.users[0], "Parlotte, dictée vocale")
		answered := e.comparedOnRequest(other)
		storetest.SetRequest(t, e.path, e.users[0], id, withoutAnswer(e.searched(t), store.RequestRemoved, e.clock.Now()))
		storetest.SetRequest(t, e.path, e.users[0], id, answered)
		e.clock.Advance(time.Minute)
		var asked []string
		if _, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{UserNote: note(ptr("à lire")), StillAsks: func(kind, passage, former, now string) bool {
			asked = append(asked, kind+": "+passage+" | "+former+" | "+now)
			return false
		}}); err != nil {
			t.Fatal(err)
		}
		slices.Sort(asked)
		if want := []string{"compare: " + askCompare + " | " + askedNote + " | à lire", "web: " + askPrice + " | " + askedNote + " | à lire"}; !slices.Equal(asked, want) {
			t.Errorf("judged %q, want %q", asked, want)
		}
		e.wantRequests(t, id, noLongerAsked(answered)) // answered already: its state began then
	})
}
