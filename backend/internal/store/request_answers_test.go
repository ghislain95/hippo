package store_test

import (
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what the answer of a request leaves on its item (RG-158, capture-note design
// D18 to D20), and the queue it leaves. The scenarios of the specification run in internal/analysis and
// internal/httpapi.

var requestOrigin = store.AnswerOrigin{Model: storetest.RequestModel, PromptVersion: 1}

// answeredFor is r answered now.
func (e *resultsEnv) answeredFor(r store.AskedRequest) storetest.Request {
	return storetest.Answered(r.Kind, r.Passage, r.Asked, e.clock.Now())
}

// beside is the item id of the first user as a comparison read it, with rows.
func (e *resultsEnv) beside(t *testing.T, id string, rows ...[3]string) store.ComparedWith {
	t.Helper()
	return store.ComparedWith{Other: e.compared(t, e.users[0], id), Rows: storetest.Compared(id, rows...).Rows}
}

var sizeRow = [3]string{"Taille", "40 Mo", "2 Go"}

func TestAnswerSearch(t *testing.T) {
	t.Parallel()
	free := storetest.Cited(t, "Fictor est gratuit.", orane)
	t.Run("replaces the former answer, and is searched", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		storetest.Supplement(t, e.st, e.users[0], id, storetest.Cited(t, "Fictor pèse 40 Mo.", orane))
		storetest.SetRequest(t, e.path, e.users[0], id, e.searched(t, "Fictor coûte 5 €."))
		e.clock.Advance(time.Hour)
		r := e.waiting(t, id, store.RequestWeb)
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if written, err := e.st.AnswerSearch(t.Context(), e.users[0], r, []store.WebSentence{free}, requestOrigin); err != nil || !written {
			t.Fatalf("AnswerSearch = %t, %v; want it written", written, err)
		}
		want := e.answeredFor(r)
		want.Sentences = []store.WebSentence{free}
		e.wantRequests(t, id, want)
		if text := storetest.Web(t, e.path, e.users[0], id).Text; text != "Fictor pèse 40 Mo. Fictor est gratuit." {
			t.Errorf("web_text %q, want the supplement then the answer", text)
		}
		after := e.item(t, e.users[0], id)
		if after.ChangeSeq <= before.ChangeSeq {
			t.Error("the item has no new revision")
		}
		after.ChangeSeq, after.UpdatedAt, after.Requests = before.ChangeSeq, before.UpdatedAt, before.Requests
		if !reflect.DeepEqual(after, before) {
			t.Errorf("item\n%+v, want only its request changed:\n%+v", after, before)
		}
	})

	t.Run("without a sentence leaves the former answer", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		former := waitingFor(e.searched(t, "Fictor coûte 5 €."), "cherche la licence")
		storetest.SetRequest(t, e.path, e.users[0], id, former)
		before := e.item(t, e.users[0], id).ChangeSeq
		r := store.AskedRequest{
			Kind: store.RequestWeb, Item: e.compared(t, e.users[0], id), Passage: former.Passage, Asked: former.Asked, Since: former.StateAt,
		}
		e.clock.Advance(time.Minute)
		if written, err := e.st.AnswerSearch(t.Context(), e.users[0], r, nil, store.AnswerOrigin{}); err != nil || !written {
			t.Fatalf("AnswerSearch = %t, %v; want it written", written, err)
		}
		former.State, former.StateAt = store.RequestNothing, e.clock.Now()
		e.wantRequests(t, id, former)
		if after := e.item(t, e.users[0], id).ChangeSeq; after <= before {
			t.Error("the item has no new revision: the iPhone would wait for ever")
		}
	})

	t.Run("out of its form is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.noted(t)
		r := e.waiting(t, id, store.RequestWeb)
		for name, answer := range map[string]struct {
			sentences []store.WebSentence
			by        store.AnswerOrigin
		}{
			"a sentence without a page": {[]store.WebSentence{{Text: "Fictor est gratuit."}}, requestOrigin},
			"no origin":                 {[]store.WebSentence{free}, store.AnswerOrigin{}},
		} {
			if written, err := e.st.AnswerSearch(t.Context(), e.users[0], r, answer.sentences, answer.by); err == nil || written {
				t.Errorf("%s: AnswerSearch = %t, %v; want an error", name, written, err)
			}
		}
	})
}

func TestAnswerComparison(t *testing.T) {
	t.Parallel()
	t.Run("replaces the fiches of the former answer", func(t *testing.T) {
		e := newResultsEnv(t)
		id, former, one, two := e.noted(t), e.noted(t), e.noted(t), e.noted(t)
		storetest.SetRequest(t, e.path, e.users[0], id, e.comparedOnRequest(former, one))
		e.clock.Advance(time.Hour)
		r := e.waiting(t, id, store.RequestCompare)
		fiches := []store.ComparedWith{e.beside(t, two, sizeRow, priceRow), e.beside(t, one, sizeRow)}
		if written, err := e.st.AnswerComparison(t.Context(), e.users[0], r, fiches, requestOrigin); err != nil || !written {
			t.Fatalf("AnswerComparison = %t, %v; want it written", written, err)
		}
		want := e.answeredFor(r)
		want.Compared = []store.FicheRows{storetest.Compared(two, sizeRow, priceRow), storetest.Compared(one, sizeRow)}
		e.wantRequests(t, id, want)
	})

	t.Run("leaves out a fiche whose item changed meanwhile", func(t *testing.T) {
		for name, change := range map[string]func(e *resultsEnv, id string) error{
			"private": func(e *resultsEnv, id string) error {
				_, err := e.st.SetPrivate(t.Context(), e.users[0], id, true)
				return err
			},
			"deleted": func(e *resultsEnv, id string) error {
				_, err := e.st.DeleteItem(t.Context(), e.users[0], id)
				return err
			},
			"analysed again": func(e *resultsEnv, id string) error {
				e.analyseAbout(t, e.users[0], id, "Parlotte, encore")
				return nil
			},
		} {
			e := newResultsEnv(t)
			id, changed, kept := e.noted(t), e.noted(t), e.noted(t)
			r := e.waiting(t, id, store.RequestCompare)
			fiches := []store.ComparedWith{e.beside(t, changed, sizeRow), e.beside(t, kept, sizeRow)}
			if err := change(e, changed); err != nil {
				t.Fatal(err)
			}
			if written, err := e.st.AnswerComparison(t.Context(), e.users[0], r, fiches[:1], requestOrigin); err != nil || written {
				t.Errorf("%s, alone: AnswerComparison = %t, %v; want nothing written", name, written, err)
			}
			e.wantRequests(t, id, storetest.Request{Kind: r.Kind, State: store.RequestWaiting, StateAt: r.Since, Passage: r.Passage, Asked: r.Asked})
			if written, err := e.st.AnswerComparison(t.Context(), e.users[0], r, fiches, requestOrigin); err != nil || !written {
				t.Fatalf("%s: AnswerComparison = %t, %v; want it written", name, written, err)
			}
			want := e.answeredFor(r)
			want.Compared = []store.FicheRows{storetest.Compared(kept, sizeRow)}
			e.wantRequests(t, id, want)
		}
	})

	// Public again, its analysis is still the one that was sent: only the date of the request tells it.
	t.Run("holds nothing of an item that was private meanwhile", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.noted(t), e.noted(t)
		r := e.waiting(t, id, store.RequestCompare)
		fiche := e.beside(t, other, sizeRow)
		if _, err := e.st.ReserveComparison(t.Context(), e.users[0], e.askedComparison(t, r, other, e.clock.Now(), 0.25), spendAt(e.clock.Now())); err != nil {
			t.Fatal(err)
		}
		before := e.item(t, e.users[0], id).ChangeSeq
		e.clock.Advance(time.Second)
		for _, private := range []bool{true, false} {
			if _, err := e.st.SetPrivate(t.Context(), e.users[0], other, private); err != nil {
				t.Fatal(err)
			}
		}
		if written, err := e.st.AnswerComparison(t.Context(), e.users[0], r, []store.ComparedWith{fiche}, requestOrigin); err != nil || written {
			t.Errorf("AnswerComparison = %t, %v; want nothing written", written, err)
		}
		e.wantRequests(t, id, storetest.Request{Kind: r.Kind, State: store.RequestWaiting, StateAt: e.clock.Now(), Passage: r.Passage, Asked: r.Asked})
		if after := e.item(t, e.users[0], id).ChangeSeq; after <= before {
			t.Error("the item has no new revision, and its request another date")
		}
	})

	t.Run("out of its form is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id, other := e.noted(t), e.noted(t)
		r := e.waiting(t, id, store.RequestCompare)
		good := e.beside(t, other, sizeRow)
		for name, fiches := range map[string][]store.ComparedWith{
			"no fiche":                {},
			"four fiches":             {good, good, good, good},
			"no row":                  {e.beside(t, other)},
			"six rows":                {e.beside(t, other, sizeRow, sizeRow, sizeRow, sizeRow, sizeRow, sizeRow)},
			"no row with two sides":   {e.beside(t, other, priceRow)},
			"a row that says nothing": {e.beside(t, other, sizeRow, [3]string{"Prix", "", ""})},
			"a row without a point":   {e.beside(t, other, [3]string{"", "40 Mo", "2 Go"})},
			"a long point":            {e.beside(t, other, [3]string{strings.Repeat("é", 41), "40 Mo", "2 Go"})},
			"a long side":             {e.beside(t, other, [3]string{"Taille", "40 Mo", strings.Repeat("é", 151)})},
			"a side on two lines":     {e.beside(t, other, [3]string{"Taille", "40\nMo", "2 Go"})},
		} {
			if written, err := e.st.AnswerComparison(t.Context(), e.users[0], r, fiches, requestOrigin); err == nil || written {
				t.Errorf("%s: AnswerComparison = %t, %v; want an error", name, written, err)
			}
		}
	})
}

// An answer, the end of a request and its postponing all read the request again: none is written on one that
// changed since its call was built.
func TestRequestThatChangedGetsNoAnswer(t *testing.T) {
	t.Parallel()
	for name, c := range requestChanges(t) {
		e := newResultsEnv(t)
		id, other := e.noted(t), e.noted(t)
		web, compare := e.waiting(t, id, store.RequestWeb), e.waiting(t, id, store.RequestCompare)
		fiche := e.beside(t, other, sizeRow)
		e.clock.Advance(time.Minute)
		if err := c.change(e, id); err != nil {
			t.Fatal(err)
		}
		before := dumpRows(t, rawDB(t, e.path))
		for what, write := range map[string]func() (bool, error){
			"AnswerSearch": func() (bool, error) {
				return e.st.AnswerSearch(t.Context(), e.users[0], web, []store.WebSentence{storetest.Cited(t, "Fictor est gratuit.", orane)}, requestOrigin)
			},
			"AnswerComparison": func() (bool, error) {
				return e.st.AnswerComparison(t.Context(), e.users[0], compare, []store.ComparedWith{fiche}, requestOrigin)
			},
			"EndRequest":      func() (bool, error) { return e.st.EndRequest(t.Context(), e.users[0], web, store.RequestNotSent) },
			"PostponeRequest": func() (bool, error) { return e.st.PostponeRequest(t.Context(), e.users[0], web, e.clock.Now()) },
			"another user": func() (bool, error) {
				return e.st.EndRequest(t.Context(), e.users[1], e.waitingAs(t, web), store.RequestNotSent)
			},
		} {
			if written, err := write(); err != nil || written {
				t.Errorf("%s: %s = %t, %v; want nothing written", name, what, written, err)
			}
		}
		if after := dumpRows(t, rawDB(t, e.path)); !reflect.DeepEqual(before, after) {
			t.Errorf("%s: rows changed", name)
		}
	}
}

// waitingAs is r as its item stands now, whatever became of its request.
func (e *resultsEnv) waitingAs(t *testing.T, r store.AskedRequest) store.AskedRequest {
	t.Helper()
	for _, now := range storetest.Requests(t, e.path, e.users[0], r.Item.ID) {
		if now.Kind == r.Kind {
			r.Passage, r.Asked, r.Since = now.Passage, now.Asked, now.StateAt
		}
	}
	return r
}

func TestPostponeRequest(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	id := e.noted(t)
	r := e.waiting(t, id, store.RequestWeb)
	postpone := func(month time.Time) bool {
		t.Helper()
		written, err := e.st.PostponeRequest(t.Context(), e.users[0], e.waitingAs(t, r), month)
		if err != nil {
			t.Fatal(err)
		}
		return written
	}
	month := e.clock.Now().Add(-time.Hour)
	if !postpone(month) {
		t.Error("the first time: nothing written, want the request postponed")
	}
	want := storetest.Request{Kind: r.Kind, State: store.RequestPostponed, StateAt: e.clock.Now(), Passage: r.Passage, Asked: r.Asked}
	e.wantRequests(t, id, want)
	seq := e.item(t, e.users[0], id).ChangeSeq
	e.clock.Advance(time.Hour)
	if postpone(month) || e.item(t, e.users[0], id).ChangeSeq != seq {
		t.Error("again in the month: written, want nothing")
	}
	e.wantRequests(t, id, want)
	if !postpone(e.clock.Now()) {
		t.Error("the month after: nothing written, want its date moved")
	}
	want.StateAt = e.clock.Now()
	e.wantRequests(t, id, want)
}

func TestRequestQueue(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	storetest.SetRequest(t, e.path, e.users[1], e.about(t, e.users[1], "Fictor"), storetest.Request{
		Kind: store.RequestWeb, State: store.RequestWaiting, StateAt: e.clock.Now(), Passage: askPrice, Asked: priceAsked,
	})
	var ids []string
	for range 9 {
		id := e.noted(t)
		e.waiting(t, id, store.RequestWeb)
		e.waiting(t, id, store.RequestCompare)
		e.clock.Advance(time.Minute)
		ids = append(ids, id)
	}
	for i, state := range []string{store.RequestNothing, store.RequestNoFiche, store.RequestNotSent, store.RequestRemoved, store.RequestAnswered} {
		for _, kind := range []string{store.RequestWeb, store.RequestCompare} {
			storetest.SetRequest(t, e.path, e.users[0], ids[i], storetest.Request{Kind: kind, State: state, StateAt: e.clock.Now(), Passage: askPrice, Asked: priceAsked})
		}
	}
	e.set(t, e.users[0], ids[5], "status", "'extracted'") // its fiche is about to be written again
	storetest.SetKind(t, e.path, e.users[0], ids[6], "note")
	for _, kind := range []string{store.RequestWeb, store.RequestCompare} { // postponed since, it is still the oldest but one
		storetest.SetRequest(t, e.path, e.users[0], ids[7], storetest.Request{Kind: kind, State: store.RequestPostponed, StateAt: e.clock.Now(), Passage: askPrice, Asked: priceAsked})
	}
	want := []string{ids[8], ids[7]}

	searches, err := e.st.RequestsToSearch(t.Context(), e.users[0], 10)
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, search := range searches {
		got = append(got, search.Item.ID)
	}
	if !slices.Equal(got, want) {
		t.Fatalf("requests to search %v, want %v", got, want)
	}
	item := e.item(t, e.users[0], ids[8])
	first := searches[0]
	if first.Item.Question != priceAsked || first.Item.Note == nil || *first.Item.Note != askedNote || first.Item.Title != item.Title ||
		first.Item.Sources.Content == nil || first.Request != e.waitingAs(t, store.AskedRequest{Kind: store.RequestWeb, Item: e.compared(t, e.users[0], ids[8])}) {
		t.Errorf("request %+v, want that of the item with its question and its note", first)
	}

	comparisons, err := e.st.RequestsToCompare(t.Context(), e.users[0], 10)
	if err != nil {
		t.Fatal(err)
	}
	got = nil
	for _, r := range comparisons {
		got = append(got, r.Item.ID)
		if r != e.waitingAs(t, store.AskedRequest{Kind: store.RequestCompare, Item: e.compared(t, e.users[0], r.Item.ID)}) {
			t.Errorf("request %+v, want it as stored", r)
		}
	}
	if !slices.Equal(got, want) {
		t.Errorf("requests to compare %v, want %v", got, want)
	}
	if one, err := e.st.RequestsToCompare(t.Context(), e.users[0], 1); err != nil || len(one) != 1 {
		t.Errorf("RequestsToCompare = %v, %v; want one", one, err)
	}
}
