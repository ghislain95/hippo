package store_test

import (
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check the requests of a capture note at the level of the store (E7-06, RG-158,
// capture-note design D15, D17). The scenarios of the specification that a client sees run through the API,
// in internal/httpapi/note_requests_test.go.

const (
	askPrice   = "cherche le prix"
	askCompare = "compare avec Parlotte"
	priceAsked = "Quel est le prix de Fictor ?"
)

var priceRow = [3]string{"Prix", "5 € par mois", ""}

// searched is an answered search of the note, with sentences.
func (e *resultsEnv) searched(t *testing.T, texts ...string) storetest.Request {
	t.Helper()
	r := storetest.Answered(store.RequestWeb, askPrice, priceAsked, e.clock.Now())
	for _, text := range texts {
		r.Sentences = append(r.Sentences, storetest.Cited(t, text, orane))
	}
	return r
}

// comparedOnRequest is an answered comparison of the note with the items others.
func (e *resultsEnv) comparedOnRequest(others ...string) storetest.Request {
	r := storetest.Answered(store.RequestCompare, askCompare, "Parlotte", e.clock.Now())
	for _, other := range others {
		r.Compared = append(r.Compared, storetest.Compared(other, priceRow))
	}
	return r
}

// waitingFor is r with a new request of passage that waits beside its answer.
func waitingFor(r storetest.Request, passage string) storetest.Request {
	r.State, r.Passage, r.Asked = store.RequestWaiting, passage, "Et "+r.Asked
	return r
}

// noLongerAsked is r, an answered request, once its note asks nothing.
func noLongerAsked(r storetest.Request) storetest.Request {
	r.Passage, r.Asked = "", ""
	return r
}

// withoutAnswer is r with state and without its answer.
func withoutAnswer(r storetest.Request, state string, at time.Time) storetest.Request {
	return storetest.Request{Kind: r.Kind, State: state, StateAt: at, Passage: r.Passage, Asked: r.Asked}
}

func (e *resultsEnv) wantRequests(t *testing.T, id string, want ...storetest.Request) {
	t.Helper()
	if got := storetest.Requests(t, e.path, e.users[0], id); !reflect.DeepEqual(got, want) {
		t.Errorf("requests of item %s\n%+v, want\n%+v", id, got, want)
	}
}

func TestRemoveRequestAnswer(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name    string
		request func(e *resultsEnv, t *testing.T, other string) storetest.Request
		want    func(r storetest.Request, now time.Time) []storetest.Request
	}{
		{"an answer whose note asks the same stays as removed", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			return e.searched(t, "Fictor coûte 5 €.")
		}, func(r storetest.Request, now time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestRemoved, now)}
		}},
		{"a comparison too, with its fiches", func(e *resultsEnv, _ *testing.T, other string) storetest.Request {
			return e.comparedOnRequest(other)
		}, func(r storetest.Request, now time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestRemoved, now)}
		}},
		{"a request that waits for the same words is cancelled", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			return waitingFor(e.searched(t, "Fictor coûte 5 €."), askPrice)
		}, func(r storetest.Request, now time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestRemoved, now)}
		}},
		{"a request of the same words that found nothing new is over", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			r := waitingFor(e.searched(t, "Fictor coûte 5 €."), askPrice)
			r.State = store.RequestNothing
			return r
		}, func(r storetest.Request, now time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestRemoved, now)}
		}},
		{"an answer kept for words written a little otherwise stays as removed", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			r := e.searched(t, "Fictor coûte 5 €.")
			r.Passage = "Cherche le prix !"
			return r
		}, func(r storetest.Request, now time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestRemoved, now)}
		}},
		{"a request that waits for other words stays as it is", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			return waitingFor(e.searched(t, "Fictor coûte 5 €."), "cherche le prix en dollars")
		}, func(r storetest.Request, _ time.Time) []storetest.Request {
			return []storetest.Request{withoutAnswer(r, store.RequestWaiting, r.StateAt)}
		}},
		{"an answer that the note no longer asks for leaves nothing", func(e *resultsEnv, t *testing.T, _ string) storetest.Request {
			return noLongerAsked(e.searched(t, "Fictor coûte 5 €."))
		}, func(storetest.Request, time.Time) []storetest.Request { return nil }},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, other := e.about(t, e.users[0], "Installer Fictor"), e.about(t, e.users[0], "Parlotte, dictée vocale")
			r := tt.request(e, t, other)
			storetest.SetRequest(t, e.path, e.users[0], id, r)
			e.clock.Advance(time.Minute)
			before, beforeOther := e.item(t, e.users[0], id), e.item(t, e.users[0], other)
			if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, r.Kind, r.AnsweredAt); err != nil {
				t.Fatal(err)
			}
			e.wantRequests(t, id, tt.want(r, e.clock.Now())...)
			after := e.item(t, e.users[0], id)
			e.assertWritten(t, before, after)
			after.ChangeSeq, after.UpdatedAt, after.Requests = before.ChangeSeq, before.UpdatedAt, before.Requests
			if !reflect.DeepEqual(before, after) {
				t.Errorf("item\n%+v, want only its requests and its revision changed:\n%+v", after, before)
			}
			assertUnchanged(t, beforeOther, e.item(t, e.users[0], other))
			if text := storetest.Web(t, e.path, e.users[0], id).Text; text != "" {
				t.Errorf("the search still reads %q", text)
			}
		})
	}

	t.Run("a removal takes the answer of its kind only, and a second one writes nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.about(t, e.users[0], "Installer Fictor"), e.about(t, e.users[0], "Parlotte, dictée vocale")
		search, comparison := e.searched(t, "Fictor coûte 5 €."), e.comparedOnRequest(other)
		storetest.SetRequest(t, e.path, e.users[0], id, search)
		storetest.SetRequest(t, e.path, e.users[0], id, comparison)
		e.clock.Advance(time.Minute)
		removed := withoutAnswer(search, store.RequestRemoved, e.clock.Now())
		if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, store.RequestWeb, search.AnsweredAt); err != nil {
			t.Fatal(err)
		}
		e.wantRequests(t, id, comparison, removed)
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, store.RequestWeb, search.AnsweredAt); err != nil {
			t.Fatal(err)
		}
		e.wantRequests(t, id, comparison, removed)
		assertUnchanged(t, before, e.item(t, e.users[0], id))
	})

	t.Run("only the answer of this instant is removed, however it is written", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.about(t, e.users[0], "Installer Fictor"), e.about(t, e.users[0], "Parlotte, dictée vocale")
		for _, r := range []storetest.Request{e.searched(t, "Fictor coûte 5 €."), waitingFor(e.comparedOnRequest(other), askCompare)} {
			storetest.SetRequest(t, e.path, e.users[0], id, r)
			before, stored := e.item(t, e.users[0], id), storetest.Requests(t, e.path, e.users[0], id)
			sequence := store.SequenceForTest(t, e.st)
			for _, at := range []time.Time{r.AnsweredAt.Add(-time.Hour), r.AnsweredAt.Add(-time.Millisecond), r.AnsweredAt.Add(time.Millisecond), {}} {
				if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, r.Kind, at); !errors.Is(err, store.ErrNotFound) {
					t.Errorf("%s of %v: %v, want ErrNotFound", r.Kind, at, err)
				}
			}
			if got := store.SequenceForTest(t, e.st); got != sequence {
				t.Errorf("the sequence went from %d to %d, want nothing written", sequence, got)
			}
			e.wantRequests(t, id, stored...)
			assertUnchanged(t, before, e.item(t, e.users[0], id))
			elsewhere := r.AnsweredAt.In(time.FixedZone("elsewhere", 2*60*60))
			if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], id, r.Kind, elsewhere); err != nil {
				t.Errorf("%s of the same instant: %v", r.Kind, err)
			}
		}
	})

	t.Run("nothing is removed where no answer is", func(t *testing.T) {
		e := newResultsEnv(t)
		id, theirs, gone := e.about(t, e.users[0], "Installer Fictor"), e.about(t, e.users[1], "Installer Fictor"), e.about(t, e.users[0], "Fluxoir")
		waiting := withoutAnswer(e.comparedOnRequest(), store.RequestWaiting, e.clock.Now())
		storetest.SetRequest(t, e.path, e.users[0], id, waiting)
		storetest.SetRequest(t, e.path, e.users[1], theirs, e.searched(t, "Fictor coûte 5 €."))
		storetest.SetRequest(t, e.path, e.users[0], gone, e.searched(t, "Fluxoir coûte 5 €."))
		storetest.DeleteItem(t, e.path, e.users[0], gone) // by SQL: its rows stay
		sequence := store.SequenceForTest(t, e.st)
		for _, c := range [][2]string{
			{id, store.RequestWeb}, {id, store.RequestCompare}, {id, "mail"}, {id, ""}, {theirs, store.RequestWeb}, {gone, store.RequestWeb}, {strangerID, store.RequestWeb},
		} {
			if err := e.st.RemoveRequestAnswer(t.Context(), e.users[0], c[0], c[1], waiting.StateAt); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%v: %v, want ErrNotFound", c, err)
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("the sequence went from %d to %d, want nothing written", sequence, got)
		}
		e.wantRequests(t, id, waiting)
	})
}

// writersOfPrivacy are the three writers that make an item private (madePrivate), and the deletion.
func writersOfPrivacy(t *testing.T) map[string]func(e *resultsEnv, id string) error {
	t.Helper()
	private := true
	return map[string]func(e *resultsEnv, id string) error{
		"SetPrivate": func(e *resultsEnv, id string) error {
			_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
			return err
		},
		"EditItem": func(e *resultsEnv, id string) error {
			_, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{IsPrivate: &private})
			return err
		},
		"a capture again as private": func(e *resultsEnv, id string) error {
			again := link(*e.item(t, e.users[0], id).URL)
			again.IsPrivate = true
			_, _, err := e.st.CaptureItem(t.Context(), e.users[0], again, keepNote)
			return err
		},
	}
}

// RG-12, RG-79: what a fiche gave to the comparisons of other items leaves in the write that makes it private,
// whichever makes it, or that deletes it.
func TestFicheLeavesTheComparisons(t *testing.T) {
	t.Parallel()
	writers := writersOfPrivacy(t)
	writers["DeleteItem"] = func(e *resultsEnv, id string) error {
		_, err := e.st.DeleteItem(t.Context(), e.users[0], id)
		return err
	}
	for name, withdraw := range writers {
		t.Run(name, func(t *testing.T) {
			e := newResultsEnv(t)
			me, them := e.users[0], e.users[1]
			gone, kept := e.about(t, me, "Parlotte, dictée vocale"), e.about(t, me, "Trivio")
			two, only, former, waits, nothing, apart := e.about(t, me, "A"), e.about(t, me, "B"), e.about(t, me, "C"), e.about(t, me, "D"), e.about(t, me, "E"), e.about(t, me, "F")
			theirs, theirGone := e.about(t, them, "Installer Fictor"), e.about(t, them, "Parlotte")
			withRows := func(other string) storetest.Request {
				r := e.comparedOnRequest()
				r.Compared = []store.FicheRows{storetest.Compared(other, [3]string{"Prix", "5 €", "zanzibar"}, [3]string{"Langue", "", "zanzibar"})}
				return r
			}
			set := map[string]storetest.Request{
				two: withRows(gone), only: withRows(gone), former: noLongerAsked(withRows(gone)), waits: waitingFor(withRows(gone), "compare avec Trivio"),
				nothing: waitingFor(withRows(gone), askCompare), apart: e.comparedOnRequest(kept), gone: e.comparedOnRequest(kept),
			}
			set[two] = func(r storetest.Request) storetest.Request {
				r.Compared = append(r.Compared, storetest.Compared(kept, priceRow))
				return r
			}(set[two])
			set[nothing] = func(r storetest.Request) storetest.Request { r.State = store.RequestNothing; return r }(set[nothing])
			for id, r := range set {
				storetest.SetRequest(t, e.path, me, id, r)
			}
			storetest.SetRequest(t, e.path, them, theirs, e.comparedOnRequest(theirGone))
			storetest.Relate(t, e.st, me, gone, two, addsBackup) // linked too: one revision is enough
			e.clock.Advance(time.Minute)
			before := map[string]store.Item{}
			for _, id := range []string{two, only, former, waits, nothing, apart, kept} {
				before[id] = e.item(t, me, id)
			}
			beforeTheirs, sequence := e.item(t, them, theirs), store.SequenceForTest(t, e.st)
			if err := withdraw(e, gone); err != nil {
				t.Fatal(err)
			}
			if drawn := store.SequenceForTest(t, e.st) - sequence; drawn != 6 {
				t.Errorf("%d revisions, want one for each of the item and the five compared with it", drawn)
			}
			now := e.clock.Now()
			set[two] = func(r storetest.Request) storetest.Request { r.Compared = r.Compared[1:]; return r }(set[two])
			e.wantRequests(t, two, set[two])
			e.wantRequests(t, only, withoutAnswer(set[only], store.RequestNoFiche, now))
			e.wantRequests(t, former)
			e.wantRequests(t, waits, withoutAnswer(set[waits], store.RequestWaiting, set[waits].StateAt))
			e.wantRequests(t, nothing, withoutAnswer(set[nothing], store.RequestNothing, set[nothing].StateAt))
			for _, id := range []string{two, only, former, waits, nothing} {
				e.assertWritten(t, before[id], e.item(t, me, id))
			}
			assertUnchanged(t, before[apart], e.item(t, me, apart))
			assertUnchanged(t, before[kept], e.item(t, me, kept))
			assertUnchanged(t, beforeTheirs, e.item(t, them, theirs))
			for _, line := range dumpRows(t, rawDB(t, e.path)) {
				if strings.Contains(line, "zanzibar") {
					t.Errorf("the database still holds %s", line)
				}
			}
			if name == "DeleteItem" {
				e.wantRequests(t, gone)
				return
			}
			e.wantRequests(t, gone, set[gone]) // its own answer stays (RG-14)
			if _, err := e.st.SetPrivate(t.Context(), me, gone, false); err != nil {
				t.Fatal(err)
			}
			e.wantRequests(t, only, withoutAnswer(set[only], store.RequestNoFiche, now))
		})
	}
}

// RG-12, RG-14: a private item asks nothing, and keeps what was answered.
func TestRequestsOfAPrivateItem(t *testing.T) {
	t.Parallel()
	for name, makePrivate := range writersOfPrivacy(t) {
		t.Run(name, func(t *testing.T) {
			e := newResultsEnv(t)
			me := e.users[0]
			other := e.about(t, me, "Parlotte, dictée vocale")
			at := e.clock.Now()
			search, comparison := e.searched(t, "Fictor coûte 5 €."), e.comparedOnRequest(other)
			in := func(r storetest.Request, state string) storetest.Request { r.State = state; return r }
			for _, tt := range []struct {
				given, want []storetest.Request // the comparison first
			}{
				{[]storetest.Request{withoutAnswer(comparison, store.RequestWaiting, at), search}, []storetest.Request{search}},
				{[]storetest.Request{withoutAnswer(comparison, store.RequestPostponed, at), withoutAnswer(search, store.RequestWaiting, at)}, nil},
				{
					[]storetest.Request{waitingFor(comparison, "compare avec Trivio"), in(waitingFor(search, askPrice), store.RequestPostponed)},
					[]storetest.Request{noLongerAsked(comparison), search}, // the second was asked again with the same words
				},
				{
					[]storetest.Request{withoutAnswer(comparison, store.RequestNoFiche, at), withoutAnswer(search, store.RequestRemoved, at)},
					[]storetest.Request{withoutAnswer(comparison, store.RequestNoFiche, at), withoutAnswer(search, store.RequestRemoved, at)},
				},
				{[]storetest.Request{comparison, withoutAnswer(search, store.RequestNotSent, at)}, []storetest.Request{comparison, withoutAnswer(search, store.RequestNotSent, at)}},
			} {
				id, untouched := e.about(t, me, "Installer Fictor"), e.about(t, me, "Installer Fictor aussi")
				for _, r := range tt.given {
					storetest.SetRequest(t, e.path, me, id, r)
				}
				storetest.SetRequest(t, e.path, me, untouched, withoutAnswer(search, store.RequestWaiting, at))
				e.clock.Advance(time.Minute)
				before := e.item(t, me, id)
				if err := makePrivate(e, id); err != nil {
					t.Fatal(err)
				}
				for i, want := range tt.want {
					for _, given := range tt.given {
						if given.Kind == want.Kind && given.State != want.State { // cancelled beside its answer: this state begins now
							tt.want[i].StateAt = e.clock.Now()
						}
					}
				}
				e.wantRequests(t, id, tt.want...)
				e.wantRequests(t, untouched, withoutAnswer(search, store.RequestWaiting, at))
				after := e.item(t, me, id)
				e.assertWritten(t, before, after)
				if _, err := e.st.SetPrivate(t.Context(), me, id, false); err != nil {
					t.Fatal(err)
				}
				e.wantRequests(t, id, tt.want...)
			}
		})
	}
}

// « An answer removed while its item is private stays removed » of note-requests: the next analysis would
// pay for it again otherwise. That it does not ask is tested with the analysis.
func TestRemovedWhilePrivate(t *testing.T) {
	t.Parallel()
	for name, makePrivate := range writersOfPrivacy(t) {
		t.Run(name, func(t *testing.T) {
			e := newResultsEnv(t)
			me := e.users[0]
			id, other := e.about(t, me, "Installer Fictor"), e.about(t, me, "Parlotte, dictée vocale")
			search, comparison := waitingFor(e.searched(t, "Fictor coûte 5 €."), askPrice), waitingFor(e.comparedOnRequest(other), askCompare)
			storetest.SetRequest(t, e.path, me, id, search)
			storetest.SetRequest(t, e.path, me, id, comparison)
			e.clock.Advance(time.Minute)
			if err := makePrivate(e, id); err != nil {
				t.Fatal(err)
			}
			e.clock.Advance(time.Minute)
			for _, r := range []storetest.Request{search, comparison} {
				if err := e.st.RemoveRequestAnswer(t.Context(), me, id, r.Kind, r.AnsweredAt); err != nil {
					t.Fatal(err)
				}
			}
			now := e.clock.Now()
			if _, err := e.st.SetPrivate(t.Context(), me, id, false); err != nil {
				t.Fatal(err)
			}
			for _, r := range []*storetest.Request{&search, &comparison} {
				r.Asked = r.AnsweredAsked // the words of the answer that was removed
			}
			e.wantRequests(t, id, withoutAnswer(comparison, store.RequestRemoved, now), withoutAnswer(search, store.RequestRemoved, now))
		})
	}
}

// Requirement « Deleting an item removes it for good » of openspec/changes/capture-note/specs/item-deletion.
func TestRequestsOfADeletedItem(t *testing.T) {
	t.Parallel()
	const word = "zanzibar"
	// full are the requests of an item, in turn, each holding the word everywhere.
	full := func(e *resultsEnv, t *testing.T, other string) [][]storetest.Request {
		t.Helper()
		search := storetest.Answered(store.RequestWeb, "cherche "+word, word+" ?", e.clock.Now())
		search.Sentences = []store.WebSentence{storetest.Cited(t, "Fictor vient de "+word+".", "https://"+word+".example/")}
		comparison := storetest.Answered(store.RequestCompare, "compare avec "+word, word, e.clock.Now())
		comparison.Compared = []store.FicheRows{storetest.Compared(other, [3]string{word, word, word})}
		return [][]storetest.Request{
			{waitingFor(search, "cherche aussi "+word), withoutAnswer(comparison, store.RequestRemoved, e.clock.Now())},
			{withoutAnswer(search, store.RequestRemoved, e.clock.Now()), waitingFor(comparison, "compare "+word)},
			{search, withoutAnswer(comparison, store.RequestWaiting, e.clock.Now())},
			{noLongerAsked(search), noLongerAsked(comparison)},
		}
	}
	// given is an item with requests, that another item was compared with at its request.
	given := func(e *resultsEnv, t *testing.T, requests []storetest.Request, other string) (id string) {
		t.Helper()
		id = e.about(t, e.users[0], "Installer Fictor")
		for _, r := range requests {
			storetest.SetRequest(t, e.path, e.users[0], id, r)
		}
		asking := e.comparedOnRequest()
		asking.Compared = []store.FicheRows{storetest.Compared(id, [3]string{"Prix", "", word})}
		storetest.SetRequest(t, e.path, e.users[0], other, asking)
		return id
	}

	t.Run("The requests and what they gave go with the item", func(t *testing.T) {
		e := newResultsEnv(t)
		other := e.about(t, e.users[0], "Parlotte, dictée vocale")
		for _, requests := range full(e, t, other) {
			id := given(e, t, requests, other)
			now := e.clock.Now()
			storetest.InsertWebCall(t, e.path, e.users[0], id, now, 0.25)
			storetest.InsertComparisonCall(t, e.path, e.users[0], now, 0.25)
			before := e.item(t, e.users[0], other)
			spent, err := e.st.MonthSpend(t.Context(), e.users[0], now.Add(-24*time.Hour), now.Add(time.Hour))
			if err != nil || spent < 0.5 {
				t.Fatalf("MonthSpend = %v, %v; want the search and the comparison counted", spent, err)
			}
			e.clock.Advance(time.Minute)
			if _, err := e.st.DeleteItem(t.Context(), e.users[0], id); err != nil {
				t.Fatal(err)
			}
			for _, line := range dumpRows(t, rawDB(t, e.path)) {
				if strings.Contains(line, word) {
					t.Errorf("the database still holds %s", line)
				}
			}
			e.wantRequests(t, id)
			e.assertWritten(t, before, e.item(t, e.users[0], other))
			if after, err := e.st.MonthSpend(t.Context(), e.users[0], now.Add(-24*time.Hour), now.Add(time.Hour)); err != nil || after != spent {
				t.Errorf("MonthSpend = %v, %v; want %v: the money spent stays counted", after, err, spent)
			}
		}
	})

	t.Run("the purge succeeds for a tombstone that kept its requests", func(t *testing.T) {
		e := newResultsEnv(t)
		other := e.about(t, e.users[0], "Parlotte, dictée vocale")
		id := given(e, t, full(e, t, other)[1], other)
		storetest.DeleteItem(t, e.path, e.users[0], id) // by SQL: its rows stay
		counts, err := e.st.PurgeTombstones(t.Context(), afterEveryTombstone())
		if err != nil || counts.Items != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the item purged", counts, err)
		}
		if storetest.HasItem(t, e.path, e.users[0], id) || len(storetest.Requests(t, e.path, e.users[0], id)) != 0 {
			t.Error("the purged item left something")
		}
	})
}

// One writer of the words that the search reads of the web (capture-note design D15): each part stays when
// the other changes.
func TestWebText(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	me, id := e.users[0], e.asked(t, e.users[0], "Quelle est la licence de Fictor ?")
	asked := e.searched(t, "Fictor vient de Zanzibar.", "Il coûte 5 €.")
	storetest.SetRequest(t, e.path, me, id, asked)
	want := func(step, text string) {
		t.Helper()
		if got := storetest.Web(t, e.path, me, id).Text; got != text {
			t.Errorf("%s: the search reads %q, want %q", step, got, text)
		}
		assertIndexExact(t, e.st, e.path)
	}
	want("the request alone", "Fictor vient de Zanzibar. Il coûte 5 €.")
	storetest.Supplement(t, e.st, me, id, storetest.Cited(t, "Un quokka l'a écrit.", orane))
	want("then a supplement", "Un quokka l'a écrit. Fictor vient de Zanzibar. Il coûte 5 €.")
	storetest.Supplement(t, e.st, me, id, storetest.Cited(t, "Un wombat l'a écrit.", orane))
	want("then another", "Un wombat l'a écrit. Fictor vient de Zanzibar. Il coûte 5 €.")
	if err := e.st.RemoveWebSupplement(t.Context(), me, id); err != nil {
		t.Fatal(err)
	}
	want("the supplement removed", "Fictor vient de Zanzibar. Il coûte 5 €.")
	if err := e.st.RemoveRequestAnswer(t.Context(), me, id, store.RequestWeb, asked.AnsweredAt); err != nil {
		t.Fatal(err)
	}
	want("the answer removed", "")
}

// The requests of a page are read at once, each on its item, whatever the page holds.
func TestRequestsInBulk(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	me := e.users[0]
	var ids []string
	for i := range 105 { // more than a chunk
		e.clock.Advance(time.Second)
		item, _ := capture(t, e.st, me, link(fmt.Sprintf("https://example.com/bulk/%d", i)), nil)
		ids = append(ids, item.ID)
	}
	theirs, _ := capture(t, e.st, e.users[1], link("https://example.com/bulk/0"), nil)
	storetest.SetRequest(t, e.path, e.users[1], theirs.ID, e.searched(t, "À l'autre."))
	first, last := ids[0], ids[104]
	storetest.SetRequest(t, e.path, me, first, e.comparedOnRequest(ids[3], ids[1], ids[2]))
	storetest.SetRequest(t, e.path, me, first, waitingFor(e.searched(t, "Fictor coûte 5 €."), "cherche mieux"))
	storetest.SetRequest(t, e.path, me, last, e.searched(t, "Fluxoir coûte 9 €."))
	storetest.SetRequest(t, e.path, me, last, withoutAnswer(e.comparedOnRequest(), store.RequestRemoved, e.clock.Now()))

	page, err := e.st.ReadSync(t.Context(), me, store.SyncWindow{Full: true, Limit: 500})
	if err != nil {
		t.Fatal(err)
	}
	read := map[string]store.Item{}
	for _, item := range page.Items {
		read[item.ID] = item
		if len(item.Requests) > 0 && item.ID != first && item.ID != last {
			t.Errorf("item %s has the requests of another: %+v", item.ID, item.Requests)
		}
		if alone := e.item(t, me, item.ID); !reflect.DeepEqual(alone, item) {
			t.Errorf("the sync gives\n%+v, want the detail\n%+v", item, alone)
		}
	}
	if len(read) != len(ids) {
		t.Fatalf("%d items, want %d", len(read), len(ids))
	}
	if len(read[first].Requests) != 2 {
		t.Fatalf("requests %+v, want the search and the comparison", read[first].Requests)
	}
	search, comparison := read[first].Requests[0], read[first].Requests[1]
	if search.Kind != store.RequestWeb || search.State != store.RequestWaiting || *search.Asked != "Et "+priceAsked || search.Answer.Asked != priceAsked ||
		len(search.Answer.Sentences) != 1 || search.Answer.Compared != nil {
		t.Errorf("search %+v with the answer %+v", search, search.Answer)
	}
	var others []string
	for _, fiche := range comparison.Answer.Compared {
		others = append(others, fiche.ItemID)
		if fiche.Title != "example.com" || !slices.Equal(fiche.Rows, []store.ComparedRow{{Aspect: "Prix", Here: "5 € par mois"}}) {
			t.Errorf("compared %+v", fiche)
		}
	}
	if want := []string{ids[3], ids[1], ids[2]}; !slices.Equal(others, want) || comparison.Kind != store.RequestCompare {
		t.Errorf("%s with %v, want the comparison with %v, in its order", comparison.Kind, others, want)
	}
	if got := read[last].Requests; len(got) != 1 || got[0].Kind != store.RequestWeb {
		t.Errorf("requests %+v, want the search alone: a removed answer is not told", got)
	}
	listed, err := e.st.ListItems(t.Context(), me, store.ListQuery{Limit: 10})
	if err != nil {
		t.Fatal(err)
	}
	for _, item := range listed {
		if item.Requests != nil {
			t.Errorf("the list reads the requests of %s: %+v", item.ID, item.Requests)
		}
	}
}
