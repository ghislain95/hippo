package store_test

import (
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what a web search leaves on its item (E9-12, RG-143, web-supplement design
// D9, D10) at the level of the store. The scenarios of the specification that a client sees run through
// the API, in internal/httpapi/web_supplement_test.go.

const orane = "https://orane.example/licence"

// asked is a new public link of userID, analysed with the question question; the clock moves on after it.
func (e *resultsEnv) asked(t *testing.T, userID, question string) string {
	t.Helper()
	id := e.extractedLink(t, userID)
	e.analyseAsking(t, userID, id, question)
	return id
}

// analyseAsking analyses the item id of userID, with the question question.
func (e *resultsEnv) analyseAsking(t *testing.T, userID, id, question string) {
	t.Helper()
	a := validTip(e.categoryID(t, userID, "Dev"), "page-fictive")
	a.Title, a.WebQuestion = "Installer Orane", &question
	if got := e.writeCall(t, userID, id, a); got.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, want the item analysed", got)
	}
	e.clock.Advance(time.Minute)
}

// found is what a search about the item id of userID found, as the item is now.
func (e *resultsEnv) found(t *testing.T, userID, id string, sentences ...store.WebSentence) store.WebResult {
	t.Helper()
	return store.WebResult{
		ItemID: id, AnalyzedAt: *e.item(t, userID, id).AnalyzedAt, Sentences: sentences, Model: storetest.WebModel, PromptVersion: 1,
	}
}

// withdrawals are what may happen to an item while its web search is prepared, or gone.
func withdrawals(t *testing.T) map[string]struct {
	withdraw func(e *resultsEnv, id string) error
	want     error
} {
	return map[string]struct {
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
			e.analyseAsking(t, e.users[0], id, "Quelle est la licence d'Orane ?")
			return nil
		}, store.ErrAnalyzedAgain},
		"its supplement removed": {func(e *resultsEnv, id string) error {
			return e.st.RemoveWebSupplement(t.Context(), e.users[0], id)
		}, store.ErrWebRemoved},
	}
}

func TestWriteWebSupplement(t *testing.T) {
	t.Parallel()
	const question = "Quelle est la licence d'Orane ?"

	t.Run("a supplement is dated by the clock and touches nothing else of its item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		before, words := e.item(t, e.users[0], id), storetest.Web(t, e.path, e.users[0], id).SearchText
		sentences := []store.WebSentence{
			storetest.Cited(t, "Orane est sous licence MIT.", orane),
			storetest.Cited(t, "La version 9 « a & b » est sortie.", "https://www.orane.example/news?a=1&b=2", "https://tyl.example/"),
		}
		written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id, sentences...))
		if err != nil || !written {
			t.Fatalf("WriteWebSupplement = %t, %v; want it written", written, err)
		}
		after := e.item(t, e.users[0], id)
		want := &store.WebSupplement{SearchedAt: e.clock.Now().UTC(), Sentences: sentences}
		if !reflect.DeepEqual(after.WebSupplement, want) {
			t.Errorf("supplement %+v, want %+v", after.WebSupplement, want)
		}
		e.assertWritten(t, before, after)
		after.ChangeSeq, after.UpdatedAt, after.WebSupplement = before.ChangeSeq, before.UpdatedAt, nil
		if !reflect.DeepEqual(before, after) {
			t.Errorf("item\n%+v, want only its supplement and its revision changed:\n%+v", after, before)
		}
		columns := storetest.Web(t, e.path, e.users[0], id)
		if columns.SearchText != words || columns.Text != "Orane est sous licence MIT. La version 9 « a & b » est sortie." {
			t.Errorf("search_text %q, web_text %q; want the first unchanged and the sentences in the second", columns.SearchText, columns.Text)
		}
		if columns.Model != storetest.WebModel || columns.PromptVersion != 1 || columns.AnalyzedAt != before.AnalyzedAt.UTC().Format(store.TimeLayout) {
			t.Errorf("columns %+v, want the model, the prompt version and the analysis searched", columns)
		}
	})

	t.Run("a new supplement replaces the old one whole", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		storetest.Supplement(t, e.st, e.users[0], id, storetest.Cited(t, "Orane coûte 12 €.", orane), storetest.Cited(t, "Tyl est libre.", orane))
		e.clock.Advance(31 * day)
		last := storetest.Cited(t, "Orane est gratuit.", orane)
		storetest.Supplement(t, e.st, e.users[0], id, last)
		want := &store.WebSupplement{SearchedAt: e.clock.Now().UTC(), Sentences: []store.WebSentence{last}}
		if got := e.item(t, e.users[0], id).WebSupplement; !reflect.DeepEqual(got, want) {
			t.Errorf("supplement %+v, want %+v", got, want)
		}
		assertMatch(t, e.st, `"tyl"*`)
	})

	t.Run("nothing found ends the search of the analysis, keeps an old supplement and brings no item", func(t *testing.T) {
		for name, before := range map[string][]store.WebSentence{
			"never searched": nil, "an old supplement": {storetest.Cited(t, "Orane coûte 12 €.", orane)},
		} {
			e := newResultsEnv(t)
			id := e.asked(t, e.users[0], question)
			if before != nil {
				storetest.Supplement(t, e.st, e.users[0], id, before...)
				e.clock.Advance(31 * day)
				e.analyseAsking(t, e.users[0], id, question)
			}
			item, sequence := e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
			if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], store.WebResult{ItemID: id, AnalyzedAt: *item.AnalyzedAt}); err != nil || !written {
				t.Fatalf("%s: WriteWebSupplement = %t, %v; want the end of the search written", name, written, err)
			}
			if got := e.item(t, e.users[0], id); !reflect.DeepEqual(got, item) || store.SequenceForTest(t, e.st) != sequence {
				t.Errorf("%s: item %+v, want it unchanged: %+v", name, got, item)
			}
			if got := storetest.Web(t, e.path, e.users[0], id).AnalyzedAt; got != item.AnalyzedAt.UTC().Format(store.TimeLayout) {
				t.Errorf("%s: search over for the analysis of %q, want %v", name, got, item.AnalyzedAt)
			}
		}
	})

	t.Run("an item withdrawn during its search gets nothing", func(t *testing.T) {
		for name, c := range withdrawals(t) {
			for _, sentences := range [][]store.WebSentence{{storetest.Cited(t, "Orane est gratuit.", orane)}, nil} {
				e := newResultsEnv(t)
				id := e.asked(t, e.users[0], question)
				storetest.Supplement(t, e.st, e.users[0], id, storetest.Cited(t, "Orane coûte 12 €.", orane))
				result := e.found(t, e.users[0], id, sentences...)
				e.clock.Advance(time.Minute)
				if err := c.withdraw(e, id); err != nil {
					t.Fatal(err)
				}
				before := dumpRows(t, rawDB(t, e.path))
				if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], result); err != nil || written {
					t.Errorf("%s: WriteWebSupplement = %t, %v; want nothing written", name, written, err)
				}
				if after := dumpRows(t, rawDB(t, e.path)); !reflect.DeepEqual(before, after) {
					t.Errorf("%s: rows changed", name)
				}
			}
		}
	})

	t.Run("another user's item, a note and a link kept alone get nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		theirs := e.asked(t, e.users[1], question)
		alone := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/d"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		text := noteItem(t, e, e.users[0])
		for name, result := range map[string]store.WebResult{
			"another user's item": e.found(t, e.users[1], theirs, storetest.Cited(t, "Orane est gratuit.", orane)),
			"a link kept alone":   {ItemID: alone, AnalyzedAt: e.clock.Now()},
			"a note":              {ItemID: text, AnalyzedAt: *e.item(t, e.users[0], text).AnalyzedAt},
		} {
			before := dumpRows(t, rawDB(t, e.path))
			if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], result); err != nil || written {
				t.Errorf("%s: WriteWebSupplement = %t, %v; want nothing written", name, written, err)
			}
			if after := dumpRows(t, rawDB(t, e.path)); !reflect.DeepEqual(before, after) {
				t.Errorf("%s: rows changed", name)
			}
		}
	})

	t.Run("a capture note changed during the search leaves its answer", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		result := e.found(t, e.users[0], id, storetest.Cited(t, "Orane est gratuit.", orane))
		if _, err := e.st.EditItem(t.Context(), e.users[0], id, store.ItemEdit{UserNote: store.Change[string]{Set: true, Value: ptr("Pour Tyl")}}); err != nil {
			t.Fatal(err)
		}
		if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], result); err != nil || !written {
			t.Errorf("WriteWebSupplement = %t, %v; want it written", written, err)
		}
	})

	t.Run("a supplement out of its form is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.asked(t, e.users[0], question)
		page := store.WebSource{Site: "orane.example", URL: orane}
		one := func(text string, sources ...store.WebSource) []store.WebSentence {
			return []store.WebSentence{{Text: text, Sources: sources}}
		}
		seven := make([]store.WebSentence, 7)
		for i := range seven {
			seven[i] = one("Orane est gratuit.", page)[0]
		}
		for name, sentences := range map[string][]store.WebSentence{
			"seven sentences":     seven,
			"no text":             one("", page),
			"301 characters":      one(strings.Repeat("é", 301), page),
			"two lines":           one("Orane est\ngratuit.", page),
			"a hidden line":       one("Orane est\u2028gratuit.", page),
			"a control character": one("Orane est\x1b[31m gratuit.", page),
			"spaces around":       one(" Orane est gratuit.", page),
			"no page":             one("Orane est gratuit."),
			"four pages":          one("Orane est gratuit.", page, page, page, page),
			"a page without site": one("Orane est gratuit.", store.WebSource{URL: orane}),
			"a script":            one("Orane est gratuit.", store.WebSource{Site: "orane.example", URL: "javascript:alert(1)"}),
			"the name of another": one("Orane est gratuit.", store.WebSource{Site: "ma-banque.example", URL: orane}),
			"a www. kept":         one("Orane est gratuit.", store.WebSource{Site: "www.orane.example", URL: "https://www.orane.example/"}),
			"an imitated name":    one("Orane est gratuit.", store.WebSource{Site: "orané.example", URL: "https://orané.example/"}),
			"a user and password": one("Orane est gratuit.", store.WebSource{Site: "orane.example", URL: "https://user:secret@orane.example/"}),
			"a port":              one("Orane est gratuit.", store.WebSource{Site: "orane.example", URL: "https://orane.example:8443/"}),
			"an IP address":       one("Orane est gratuit.", store.WebSource{Site: "192.168.1.10", URL: "http://192.168.1.10/"}),
			"a short IP address":  one("Orane est gratuit.", store.WebSource{Site: "127.1", URL: "http://127.1/"}),
			"a coded IP address":  one("Orane est gratuit.", store.WebSource{Site: "0x7f.1", URL: "http://0x7f.1/"}),
			"an IPv6 address":     one("Orane est gratuit.", store.WebSource{Site: "[::1]", URL: "http://[::1]/"}),
			"a bare name":         one("Orane est gratuit.", store.WebSource{Site: "nas", URL: "http://nas/"}),
			"a local name":        one("Orane est gratuit.", store.WebSource{Site: "nas.home", URL: "http://nas.home/"}),
			"a local name, ended": one("Orane est gratuit.", store.WebSource{Site: "nas.local.", URL: "http://nas.local./"}),
			"an empty label":      one("Orane est gratuit.", store.WebSource{Site: "orane..example", URL: "https://orane..example/"}),
			"no host":             one("Orane est gratuit.", store.WebSource{Site: "orane.example", URL: "https:///licence"}),
			"a long address":      one("Orane est gratuit.", store.WebSource{Site: "orane.example", URL: orane + strings.Repeat("a", 2000)}),
		} {
			if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id, sentences...)); err == nil || written {
				t.Errorf("%s: WriteWebSupplement = %t, %v; want a refusal", name, written, err)
			}
		}
		for name, change := range map[string]func(*store.WebResult){
			"no item": func(r *store.WebResult) { r.ItemID = "" }, "no model": func(r *store.WebResult) { r.Model = "" },
			"no analysis": func(r *store.WebResult) { r.AnalyzedAt = time.Time{} }, "no prompt version": func(r *store.WebResult) { r.PromptVersion = 0 },
		} {
			result := e.found(t, e.users[0], id, one("Orane est gratuit.", page)...)
			change(&result)
			if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], result); err == nil || written {
				t.Errorf("%s: WriteWebSupplement = %t, %v; want a refusal", name, written, err)
			}
		}
		if got := e.item(t, e.users[0], id).WebSupplement; got != nil {
			t.Errorf("supplement %+v, want none", got)
		}
		longest := one(strings.Repeat("é", 300), page, page, page)
		if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id, longest...)); err != nil || !written {
			t.Errorf("300 characters and three pages: %t, %v; want it written", written, err)
		}
		www := one("Orane est gratuit.", store.WebSource{Site: "xn--caf-dma.example", URL: "https://www.xn--caf-dma.example/licence"})
		if written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id, www...)); err != nil || !written {
			t.Errorf("a host in its ASCII form, after www.: %t, %v; want it written", written, err)
		}
	})
}

// noteItem is an analysed note of userID, made to hold a question to search.
func noteItem(t *testing.T, e *resultsEnv, userID string) string {
	t.Helper()
	item, _ := capture(t, e.st, userID,
		store.NewItem{Kind: "note", Source: "app", Status: "extracted", Title: "Penser à Orane", UserNote: ptr("Penser à Orane")}, nil)
	e.writeCall(t, userID, item.ID, validTip(e.categoryID(t, userID, "Dev")))
	storetest.SetWebQuestion(t, e.path, userID, item.ID, "Quelle est la licence d'Orane ?")
	e.clock.Advance(time.Minute)
	return item.ID
}

func TestRemoveWebSupplement(t *testing.T) {
	t.Parallel()
	const question = "Quelle est la licence d'Orane ?"
	supplemented := func(t *testing.T, e *resultsEnv, userID string) string {
		t.Helper()
		id := e.asked(t, userID, question)
		storetest.Supplement(t, e.st, userID, id, storetest.Cited(t, "Orane est sous licence MIT.", orane))
		e.clock.Advance(time.Minute)
		return id
	}

	t.Run("a removal erases the supplement, for good, and nothing else", func(t *testing.T) {
		e := newResultsEnv(t)
		id := supplemented(t, e, e.users[0])
		before := e.item(t, e.users[0], id)
		if err := e.st.RemoveWebSupplement(t.Context(), e.users[0], id); err != nil {
			t.Fatal(err)
		}
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		if after.WebSupplement != nil {
			t.Errorf("supplement %+v, want none", after.WebSupplement)
		}
		after.ChangeSeq, after.UpdatedAt, before.WebSupplement = before.ChangeSeq, before.UpdatedAt, nil
		if !reflect.DeepEqual(before, after) {
			t.Errorf("item\n%+v, want only its supplement and its revision changed:\n%+v", after, before)
		}
		for _, line := range dumpRows(t, rawDB(t, e.path)) {
			if strings.Contains(line, "licence MIT") || strings.Contains(line, "orane.example") {
				t.Errorf("the database still holds %s", line)
			}
		}
		if !storetest.Web(t, e.path, e.users[0], id).Removed {
			t.Error("the item is not marked, want no search for it any more")
		}
		written, err := e.st.WriteWebSupplement(t.Context(), e.users[0], e.found(t, e.users[0], id, storetest.Cited(t, "Orane est gratuit.", orane)))
		if err != nil || written {
			t.Errorf("WriteWebSupplement after the removal = %t, %v; want nothing written", written, err)
		}
		sequence := store.SequenceForTest(t, e.st)
		if err := e.st.RemoveWebSupplement(t.Context(), e.users[0], id); err != nil || store.SequenceForTest(t, e.st) != sequence {
			t.Errorf("removed again: %v, sequence %d; want nothing done", err, store.SequenceForTest(t, e.st))
		}
	})

	t.Run("the supplement of an item made private is removed too", func(t *testing.T) {
		e := newResultsEnv(t)
		id := supplemented(t, e, e.users[0])
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
			t.Fatal(err)
		}
		if err := e.st.RemoveWebSupplement(t.Context(), e.users[0], id); err != nil || e.item(t, e.users[0], id).WebSupplement != nil {
			t.Errorf("RemoveWebSupplement = %v, want the supplement gone", err)
		}
	})

	t.Run("an item without supplement, deleted, unknown or another user's is not found", func(t *testing.T) {
		e := newResultsEnv(t)
		never, nothing := e.asked(t, e.users[0], question), e.asked(t, e.users[0], question)
		storetest.Supplement(t, e.st, e.users[0], nothing)
		deleted, theirs := supplemented(t, e, e.users[0]), supplemented(t, e, e.users[1])
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		before := dumpRows(t, rawDB(t, e.path))
		for name, id := range map[string]string{
			"never searched": never, "nothing found": nothing, "deleted": deleted, "another user's": theirs, "unknown": strangerID, "malformed": "?",
		} {
			if err := e.st.RemoveWebSupplement(t.Context(), e.users[0], id); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: %v, want ErrNotFound", name, err)
			}
		}
		if after := dumpRows(t, rawDB(t, e.path)); !reflect.DeepEqual(before, after) {
			t.Error("rows changed, want none")
		}
	})
}
