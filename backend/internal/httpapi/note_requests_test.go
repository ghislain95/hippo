package httpapi_test

import (
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The requests of the capture note as a client sees them (RG-158): one subtest per scenario of
// openspec/changes/capture-note/specs, named after it. The answers are written by storetest.SetRequest,
// until an analysis and its follow-up write them. Every name and address is invented.

const fictorPage = "https://fictor.example/tarifs"

// requestPath is the answer of at to the request of kind.
func requestPath(id, kind string, at time.Time) string {
	return "/api/items/" + id + "/requests/" + kind + "?" + params("answered_at", at.Format(time.RFC3339Nano))
}

// searchOf is an answered search of a note, its sentences drawn from fictorPage.
func (f fixture) searchOf(t *testing.T, question string, texts ...string) storetest.Request {
	t.Helper()
	r := storetest.Answered(store.RequestWeb, "cherche le prix", question, f.clock.Now())
	for _, text := range texts {
		r.Sentences = append(r.Sentences, storetest.Cited(t, text, fictorPage))
	}
	return r
}

// comparisonOf is an answered comparison of a note with fiches.
func (f fixture) comparisonOf(fiches ...store.FicheRows) storetest.Request {
	r := storetest.Answered(store.RequestCompare, "compare avec Parlotte", "Parlotte", f.clock.Now())
	r.Compared = fiches
	return r
}

// waiting is a request of kind without answer.
func (f fixture) waiting(kind, asked string) storetest.Request {
	return storetest.Request{Kind: kind, State: store.RequestWaiting, StateAt: f.clock.Now(), Passage: "cherche " + asked, Asked: asked}
}

func (f fixture) request(t *testing.T, id string, requests ...storetest.Request) {
	t.Helper()
	for _, r := range requests {
		storetest.SetRequest(t, f.dbPath, f.userID, id, r)
	}
	f.clock.Advance(time.Minute)
}

// wantRequests checks the requests of the item id of the owner, whose detail matches the contract.
func (f fixture) wantRequests(t *testing.T, id string, want ...any) {
	t.Helper()
	if want == nil {
		want = []any{}
	}
	if got := f.itemJSON(t, id)["requests"]; !reflect.DeepEqual(got, want) {
		t.Errorf("requests\n%v, want\n%v", got, want)
	}
}

// answeredRequest is an answered request of the contract, as the client reads it, of state.
func answeredRequest(kind, state string, stateAt time.Time, asked any, former string, at time.Time, sentences, compared []any) map[string]any {
	return map[string]any{
		"kind": kind, "state": state, "state_at": stateAt.Format(time.RFC3339), "asked": asked,
		"answer": map[string]any{"asked": former, "answered_at": at.Format(time.RFC3339), "sentences": sentences, "compared": compared},
	}
}

func citedBody(text string) any {
	return map[string]any{"text": text, "sources": []any{map[string]any{"site": "fictor.example", "url": fictorPage}}}
}

func (f fixture) removeRequest(t *testing.T, token, id, kind string, at time.Time) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, requestPath(id, kind, at), token, "", "")
}

func (f fixture) requestRemoved(t *testing.T, id, kind string, at time.Time) {
	t.Helper()
	resp := f.removeRequest(t, testToken, id, kind, at)
	raw, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE of an answer: status %d, body %q, %v; want an empty 204", resp.StatusCode, raw, err)
	}
}

// broughtSince are the ids of the items that the sync of the owner brings since token.
func (f fixture) broughtSince(t *testing.T, token string) []string {
	t.Helper()
	return keys(all(f.syncPages(t, testToken, params("sync_token", token))).Items)
}

func (f fixture) wantBrought(t *testing.T, token string, want ...string) {
	t.Helper()
	got := f.broughtSince(t, token)
	if len(got) != len(want) || len(got) > 0 && !reflect.DeepEqual(got, want) {
		t.Errorf("the sync brings %v, want %v", got, want)
	}
}

func TestReadingTheRequestsOfANote(t *testing.T) {
	t.Parallel()
	const question = "Quel est le prix de Fictor ?"
	t.Run("An item answers its requests", func(t *testing.T) {
		f := newFixture(t)
		id, other := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		_, token := f.fullSync(t)
		at := f.clock.Now()
		f.request(t, id, f.waiting(store.RequestCompare, "Parlotte"), f.searchOf(t, question, "Fictor coûte 5 €."))
		search := answeredRequest("web", "answered", at, question, question, at, []any{citedBody("Fictor coûte 5 €.")}, []any{})
		f.wantRequests(t, id, search, map[string]any{
			"kind": "compare", "state": "waiting", "state_at": at.Format(time.RFC3339), "asked": "Parlotte", "answer": nil,
		})
		f.wantBrought(t, token, id)

		f.request(t, id, f.comparisonOf(storetest.Compared(other, [3]string{"Prix", "5 €", ""}, [3]string{"Langue", "", "Français"})))
		f.wantRequests(t, id, search, answeredRequest("compare", "answered", at.Add(time.Minute), "Parlotte", "Parlotte", at.Add(time.Minute), []any{}, []any{
			map[string]any{"item_id": other, "rows": []any{
				map[string]any{"aspect": "Prix", "here": "5 €", "other": ""}, map[string]any{"aspect": "Langue", "here": "", "other": "Français"},
			}},
		}))
		page := f.syncOK(t, testToken, params("sync_token", token))
		if len(page.Items) != 1 || !reflect.DeepEqual(page.Items[0]["requests"], f.itemJSON(t, id)["requests"]) {
			t.Errorf("the sync brings %v, want the item with the requests of its detail", page.Items)
		}
	})

	t.Run("A former answer stays beside a new request", func(t *testing.T) {
		f := newFixture(t)
		id, at := f.analysedLink(t, "installer-fictor"), f.clock.Now()
		r := f.searchOf(t, question, "Fictor coûte 5 €.")
		f.clock.Advance(time.Hour)
		r.State, r.StateAt, r.Passage, r.Asked = store.RequestWaiting, f.clock.Now(), "cherche le prix en dollars", "Et en dollars ?"
		f.request(t, id, r)
		sentences := []any{citedBody("Fictor coûte 5 €.")}
		f.wantRequests(t, id, answeredRequest("web", "waiting", r.StateAt, "Et en dollars ?", question, at, sentences, []any{}))
		r.State, r.Passage, r.Asked = store.RequestAnswered, "", ""
		f.request(t, id, r)
		f.wantRequests(t, id, answeredRequest("web", "answered", r.StateAt, nil, question, at, sentences, []any{}))
	})

	t.Run("The lists do not carry the requests", func(t *testing.T) {
		f := newFixture(t)
		id := f.analysedLink(t, "installer-fictor")
		f.request(t, id, f.searchOf(t, question, "Un quokka coûte 5 €."))
		for _, path := range []string{"/api/items", "/api/items?q=quokka", "/api/review"} {
			resp := f.get(t, path, testToken)
			body, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK || !strings.Contains(string(body), id) {
				t.Fatalf("GET %s: status %d, %v, want the item in\n%s", path, resp.StatusCode, err, body)
			}
			if strings.Contains(string(body), `"requests"`) {
				t.Errorf("GET %s carries the requests:\n%s", path, body)
			}
		}
	})

	t.Run("An item without request answers an empty list", func(t *testing.T) {
		f := newFixture(t)
		_, captured := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": "cherche le prix"}.json(t)), http.StatusCreated)
		_, read := capturedItem(t, f.get(t, "/api/items/"+key(captured), testToken), http.StatusOK)
		for _, item := range []map[string]any{captured, read} {
			if requests, ok := item["requests"].([]any); !ok || len(requests) != 0 {
				t.Errorf("requests = %v, want an empty list", item["requests"])
			}
		}
	})
}

// « What was found at the request of the note is searched » of item-reading.
func TestSearchingTheRequestsOfANote(t *testing.T) {
	t.Parallel()
	// both is an item with a supplement that alone holds quokka, and a search that alone holds zanzibar.
	both := func(t *testing.T) (f fixture, id string, at time.Time) {
		t.Helper()
		f = newFixture(t)
		id, at = f.supplemented(t, "installer-fictor", "Un quokka l'a écrit."), f.clock.Now()
		f.request(t, id, f.searchOf(t, "Et le wombat ?", "Fictor vient de Zanzibar."))
		return f, id, at
	}
	found := func(t *testing.T, f fixture, want map[string]int) {
		t.Helper()
		for word, n := range want {
			if got := f.search(t, word).IDs; len(got) != n {
				t.Errorf("the search of %q finds %v, want %d", word, got, n)
			}
		}
	}

	t.Run("A word that only a requested search gave finds the item", func(t *testing.T) {
		f, id, at := both(t)
		found(t, f, map[string]int{"quokka": 1, "zanzibar": 1, "wombat": 0, "tarifs": 0})
		f.requestRemoved(t, id, "web", at)
		found(t, f, map[string]int{"quokka": 1, "zanzibar": 0})
	})

	t.Run("A removed supplement leaves the requested sentences searched", func(t *testing.T) {
		f, id, _ := both(t)
		f.supplementRemoved(t, id)
		found(t, f, map[string]int{"quokka": 0, "zanzibar": 1})
	})

	t.Run("A row of a comparison finds nothing", func(t *testing.T) {
		f := newFixture(t)
		id, other := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		f.request(t, id, f.comparisonOf(storetest.Compared(other, [3]string{"zanzibar", "zanzibar", "zanzibar"})))
		found(t, f, map[string]int{"zanzibar": 0})
	})
}

// « The user removes an answer » of note-requests. What a new analysis does of a removed answer is tested
// with the analysis.
func TestRemovingTheAnswerToARequest(t *testing.T) {
	t.Parallel()
	t.Run("A removed answer leaves the item", func(t *testing.T) {
		f := newFixture(t)
		id, other := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		at := f.clock.Now()
		f.request(t, id, f.searchOf(t, "Quel est le prix ?", "Fictor coûte 5 €."), f.comparisonOf(storetest.Compared(other, [3]string{"Prix", "5 €", ""})))
		before := f.itemJSON(t, id)
		_, token := f.fullSync(t)
		f.requestRemoved(t, id, "web", at)
		after := f.itemJSON(t, id)
		comparison := answeredRequest("compare", "answered", at, "Parlotte", "Parlotte", at, []any{}, []any{
			map[string]any{"item_id": other, "rows": []any{map[string]any{"aspect": "Prix", "here": "5 €", "other": ""}}},
		})
		f.wantRequests(t, id, comparison)
		for member, value := range before {
			if member != "requests" && member != "updated_at" && !reflect.DeepEqual(after[member], value) {
				t.Errorf("%s = %v, want it unchanged: %v", member, after[member], value)
			}
		}
		f.wantBrought(t, token, id)
		_, token = f.fullSync(t)
		f.requestRemoved(t, id, "web", at)
		f.wantBrought(t, token)
		f.requestRemoved(t, id, "compare", at)
		f.wantRequests(t, id)
		f.wantBrought(t, token, id)
	})

	t.Run("Removing what is not there answers 404", func(t *testing.T) {
		f := newFixture(t)
		without, waits := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		at := f.clock.Now()
		f.request(t, waits, f.waiting(store.RequestWeb, "le prix"), f.comparisonOf(storetest.Compared(without, [3]string{"Prix", "5 €", ""})))
		theirs := f
		theirs.userID = f.otherID
		theirItem := theirs.analysedLink(t, "installer-fictor")
		theirAnswer := f.clock.Now()
		theirs.request(t, theirItem, theirs.searchOf(t, "Quel est le prix ?", "Fictor coûte 5 €."))
		_, token := f.fullSync(t)
		before := storetest.Requests(t, f.dbPath, f.otherID, theirItem)
		for _, c := range [][2]string{
			{without, "web"},
			{without, "compare"},
			{waits, "web"},
			{waits, "mail"},
			{waits, "WEB"},
			{theirItem, "web"},
			{unknownItemID, "web"},
			{"pas-un-identifiant", "web"},
			{"%3F", "web"},
		} {
			assertProblemType(t, f.removeRequest(t, testToken, c[0], c[1], at), http.StatusNotFound, blankType)
		}
		assertProblemType(t, f.removeRequest(t, testToken, theirItem, "web", theirAnswer), http.StatusNotFound, blankType)
		assertProblem(t, f.removeRequest(t, "", waits, "compare", at), http.StatusUnauthorized)
		f.wantBrought(t, token)
		if got := storetest.Requests(t, f.dbPath, f.otherID, theirItem); !reflect.DeepEqual(got, before) {
			t.Errorf("the other user's requests are %+v, want them unchanged: %+v", got, before)
		}
	})

	t.Run("Removing an answer leaves a later one", func(t *testing.T) {
		f := newFixture(t)
		id, seen := f.analysedLink(t, "installer-fictor"), f.clock.Now()
		f.request(t, id, f.searchOf(t, "Quel est le prix ?", "Fictor coûte 5 €."))
		_, token := f.fullSync(t)
		later := f.clock.Now()
		f.request(t, id, f.searchOf(t, "Quel est le prix ?", "Fictor coûte 6 €."))
		_, latest := f.fullSync(t)
		assertProblemType(t, f.removeRequest(t, testToken, id, "web", seen), http.StatusNotFound, blankType)
		f.wantRequests(t, id, answeredRequest("web", "answered", later, "Quel est le prix ?", "Quel est le prix ?", later, []any{citedBody("Fictor coûte 6 €.")}, []any{}))
		f.wantBrought(t, latest)
		f.wantBrought(t, token, id)
		// The same instant, written otherwise.
		f.requestRemoved(t, id, "web", later.In(time.FixedZone("elsewhere", 5*60*60+30*60)))
		f.wantRequests(t, id)
	})

	t.Run("a removal without the date of its answer is refused", func(t *testing.T) {
		f := newFixture(t)
		id, at := f.analysedLink(t, "installer-fictor"), f.clock.Now()
		f.request(t, id, f.searchOf(t, "Quel est le prix ?", "Fictor coûte 5 €."))
		path, _, _ := strings.Cut(requestPath(id, "web", at), "?")
		_, token := f.fullSync(t)
		for _, query := range []string{"", "?answered_at=", "?answered_at=hier"} {
			assertProblemType(t, f.do(t, http.MethodDelete, path+query, testToken, "", ""), http.StatusBadRequest, blankType)
		}
		day := "?answered_at=" + at.Format(time.DateOnly) // read as its midnight, which names no answer
		assertProblemType(t, f.do(t, http.MethodDelete, path+day, testToken, "", ""), http.StatusNotFound, blankType)
		f.wantBrought(t, token)
	})

	t.Run("A second removal finds nothing once the note no longer asks", func(t *testing.T) {
		f := newFixture(t)
		noLonger, other := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		at := f.clock.Now()
		former := f.searchOf(t, "Quel est le prix ?", "Fictor coûte 5 €.")
		waits := former
		former.Passage, former.Asked = "", ""
		waits.State, waits.Passage, waits.Asked = store.RequestWaiting, "cherche le prix en dollars", "Et en dollars ?"
		f.request(t, noLonger, former)
		f.request(t, other, waits)
		for _, id := range []string{noLonger, other} {
			f.requestRemoved(t, id, "web", at)
			assertProblemType(t, f.removeRequest(t, testToken, id, "web", at), http.StatusNotFound, blankType)
		}
		f.wantRequests(t, noLonger)
		f.wantRequests(t, other, map[string]any{
			"kind": "web", "state": "waiting", "state_at": at.Format(time.RFC3339), "asked": "Et en dollars ?", "answer": nil,
		})
	})

	t.Run("the logs of a removal hold no word of the answer", func(t *testing.T) {
		f := newFixture(t)
		f.logLevel.Set(-4)
		id, at := f.analysedLink(t, "installer-fictor"), f.clock.Now()
		f.request(t, id, f.searchOf(t, "Et le wombat ?", "Fictor vient de Zanzibar."))
		f.requestRemoved(t, id, "web", at)
		logs := f.logs.String()
		for _, word := range []string{"Zanzibar", "wombat", "fictor.example", "cherche"} {
			if strings.Contains(logs, word) {
				t.Errorf("the logs hold %q:\n%s", word, logs)
			}
		}
		if !strings.Contains(logs, id) {
			t.Errorf("the logs do not name the item:\n%s", logs)
		}
	})
}

// « What a fiche gave to a comparison leaves with it » of note-requests, and « Deleting an item removes it
// for good » of item-deletion, as a client sees them. Each writer is in internal/store.
func TestFichesThatLeaveAComparison(t *testing.T) {
	t.Parallel()
	t.Run("A compared fiche made private leaves the comparison", func(t *testing.T) {
		f := newFixture(t)
		for name, withdraw := range map[string]func(id, url string){
			"by hand": func(id, _ string) { f.private(t, id, true) },
			"by sharing its link again": func(_, url string) {
				capturedItem(t, f.capture(t, testToken, members{"url": url, "is_private": true}.json(t)), http.StatusOK)
			},
		} {
			id, gone, kept := f.analysedLink(t, "fictor-"+name[3:7]), f.analysedLink(t, "parlotte-"+name[3:7]), f.analysedLink(t, "trivio-"+name[3:7])
			at := f.clock.Now()
			f.request(t, id, f.comparisonOf(storetest.Compared(gone, [3]string{"Prix", "", "zanzibar"}), storetest.Compared(kept, [3]string{"Prix", "5 €", ""})))
			_, token := f.fullSync(t)
			url, _ := f.itemJSON(t, gone)["url"].(string)
			withdraw(gone, url)
			f.wantRequests(t, id, answeredRequest("compare", "answered", at, "Parlotte", "Parlotte", at, []any{}, []any{
				map[string]any{"item_id": kept, "rows": []any{map[string]any{"aspect": "Prix", "here": "5 €", "other": ""}}},
			}))
			brought := strings.Join(f.broughtSince(t, token), " ")
			if !strings.Contains(brought, id) || !strings.Contains(brought, gone) || strings.Contains(brought, kept) {
				t.Errorf("%s: the sync brings %s, want %s and %s", name, brought, id, gone)
			}
		}
	})

	t.Run("The only fiche compared is deleted", func(t *testing.T) {
		f := newFixture(t)
		id, gone := f.analysedLink(t, "installer-fictor"), f.analysedLink(t, "parlotte")
		f.request(t, id, f.comparisonOf(storetest.Compared(gone, [3]string{"Prix", "", "zanzibar"})))
		_, token := f.fullSync(t)
		at := f.clock.Now()
		f.deleted(t, gone)
		f.wantRequests(t, id, map[string]any{
			"kind": "compare", "state": "no_fiche", "state_at": at.Format(time.RFC3339), "asked": "Parlotte", "answer": nil,
		})
		f.wantBrought(t, token, id)
		counts, err := f.store.PurgeTombstones(t.Context(), at.Add(store.TombstoneRetention))
		if err != nil || counts.Items != 1 {
			t.Errorf("PurgeTombstones = %+v, %v; want the deleted item purged", counts, err)
		}
	})
}

// « An item's file follows a fixed order » of markdown-export.
func TestExportTheAnswersToTheRequests(t *testing.T) {
	t.Parallel()
	analysed := func(title string) seed {
		return seed{title: title, extracted: "contenu", analysed: true, typeKey: "tip", fiche: tipFiche, annotations: ptrTo("Mes annotations")}
	}
	const question = "Quel est le prix de Fictor ?"

	t.Run("The answers to the requests are between the fiche and the supplement", func(t *testing.T) {
		f := newExportFixture(t)
		id, other := f.seed(t, f.userID, analysed("Installer Fictor")).id, f.seed(t, f.userID, analysed("Parlotte, dictée vocale")).id
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "le bootcamp", "Déjà testé.")
		f.supplement(t, id, "Fictor est sous licence MIT.")
		f.clock.Set(time.Date(2026, 12, 21, 23, 30, 0, 0, time.UTC)) // 22 December in Paris
		f.request(t, id, f.searchOf(t, question, "Fictor coûte 5 €."),
			f.comparisonOf(storetest.Compared(other, [3]string{"Prix", "5 € par mois", ""}, [3]string{"Langue", " ", "Français"})))
		_, body := f.export(t).fileOf(t, id)
		wantContains(t, body, "\n1. Faire ceci.\n\nLaissé de côté à ta demande : le bootcamp.\n\n"+
			"## Cherché à ta demande\n\n"+question+"\n\nRecherché et écrit par l'IA le 22 décembre 2026\n\n"+
			"Fictor coûte 5 €.\n\n[fictor.example]("+fictorPage+")\n\n"+
			"## Comparé à ta demande\n\nParlotte\n\nÉcrit par l'IA d'après tes fiches, le 22 décembre 2026\n\n"+
			"|  | Ici | Parlotte, dictée vocale |\n| --- | --- | --- |\n| Prix | 5 € par mois | Ne le dit pas |\n| Langue | Ne le dit pas | Français |\n\n"+
			"## Trouvé sur le web\n\n")
		if _, body := f.export(t).fileOf(t, other); strings.Contains(body, "à ta demande") {
			t.Errorf("the other fiche holds the comparison:\n%s", body)
		}
	})

	t.Run("A request without answer is not exported", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.seed(t, f.userID, analysed("Installer Fictor")).id
		f.request(t, id, f.waiting(store.RequestWeb, question), f.waiting(store.RequestCompare, "Parlotte"))
		_, body := f.export(t).fileOf(t, id)
		for _, text := range []string{"à ta demande", question, "Parlotte"} {
			if strings.Contains(body, text) {
				t.Errorf("the file holds %q:\n%s", text, body)
			}
		}
	})

	t.Run("a former answer is under its own question", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.seed(t, f.userID, analysed("Installer Fictor")).id
		r := f.searchOf(t, question, "Fictor coûte 5 €.")
		r.State, r.Asked = store.RequestWaiting, "Et en dollars ?"
		f.request(t, id, r)
		_, body := f.export(t).fileOf(t, id)
		wantContains(t, body, "\n\n## Cherché à ta demande\n\n"+question+"\n\n")
		if strings.Contains(body, "dollars") {
			t.Errorf("the file holds the question that waits:\n%s", body)
		}
	})

	t.Run("A cell of a comparison cannot break its table", func(t *testing.T) {
		f := newExportFixture(t)
		id, other := f.seed(t, f.userID, analysed("Installer Fictor")).id, f.seed(t, f.userID, analysed("Parlotte | la\n`dictée")).id
		blank := f.seed(t, f.userID, analysed(" ")).id
		r := f.comparisonOf(
			storetest.Compared(other, [3]string{"Prix | a", "a\nb `c", `un \| deux`}, [3]string{"`x | y`", "# <b> **gras", "- [ici](x)"}),
			storetest.Compared(blank, [3]string{"Code", "`go test`", "\r\n"}))
		r.AnsweredAsked = "# Parlotte `"
		f.request(t, id, r)
		_, body := f.export(t).fileOf(t, id)
		wantContains(t, body, "\n\n## Comparé à ta demande\n\n\\# Parlotte \\`\n\nÉcrit par l'IA",
			"\n\n|  | Ici | Parlotte \\| la \\`dictée |\n| --- | --- | --- |\n"+
				`| Prix \| a | a b \`+"`"+`c | un \\\| deux |`+"\n"+
				"| \\`x \\| y\\` | # &lt;b> \\*\\*gras | - \\[ici\\](x) |\n\n"+
				"|  | Ici | Sans titre |\n| --- | --- | --- |\n| Code | `go test` | Ne le dit pas |\n\n## Annotations\n\n")
	})
}

// « The capture note and the text of a note can be changed » of item-editing: a change from the app names
// the note it started from, and what sharing the link again added meanwhile stays (RG-04). Each case of the
// merge is in internal/capture.
func TestNoteChangedFromItsBase(t *testing.T) {
	t.Parallel()
	const entry = "2026-10-27 — cherche le prix" // of fixtureStart, in Paris
	link := func(t *testing.T, f fixture, note any) string {
		t.Helper()
		_, item := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": note}.json(t)), http.StatusCreated)
		return key(item)
	}
	shared := func(t *testing.T, f fixture) {
		t.Helper()
		capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": "cherche le prix"}.json(t)), http.StatusOK)
	}
	// twice sends body twice for the item id, and checks the note after each.
	twice := func(t *testing.T, f fixture, id string, body members, want any) {
		t.Helper()
		for range 2 {
			f.clock.Advance(time.Minute)
			assertMembers(t, f.patchOK(t, id, body.json(t)), map[string]any{"user_note": want})
		}
		_, read := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		assertMembers(t, read, map[string]any{"user_note": want})
	}

	t.Run("A note shared meanwhile is kept after the new one", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "pour le projet X")
		shared(t, f)
		twice(t, f, id, members{"user_note": "  pour le projet Y \n", "user_note_bases": []any{" pour le projet X"}}, "pour le projet Y\n\n"+entry)
	})

	t.Run("A first note shared meanwhile is kept too", func(t *testing.T) {
		for _, none := range []any{nil, "", " \n"} {
			f := newFixture(t)
			id := link(t, f, nil)
			shared(t, f)
			twice(t, f, id, members{"user_note": "pour le projet X", "user_note_bases": []any{none}}, "pour le projet X\n\n"+entry)
		}
	})

	t.Run("Clearing a note erases nothing the user did not see", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "pour le projet X")
		cleared := members{"user_note": nil, "user_note_bases": []any{"pour le projet X"}}
		twice(t, f, id, cleared, nil)
		shared(t, f)
		twice(t, f, id, cleared, "cherche le prix")
	})

	t.Run("A note that grew by the hand of the user is sent twice", func(t *testing.T) {
		f := newFixture(t)
		twice(t, f, link(t, f, "A"), members{"user_note": "A\n\nB", "user_note_bases": []any{"A"}}, "A\n\nB")
	})

	t.Run("Clearing a note keeps what was shared meanwhile", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "pour le projet X")
		shared(t, f)
		twice(t, f, id, members{"user_note": nil, "user_note_bases": []any{"pour le projet X"}}, entry)
	})

	t.Run("A note changed elsewhere is replaced", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "A")
		f.patchOK(t, id, members{"user_note": "C"}.json(t))
		twice(t, f, id, members{"user_note": "B", "user_note_bases": []any{"A"}}, "B")
	})

	t.Run("A note changed again after an answer that was lost", func(t *testing.T) {
		for _, arrived := range []bool{true, false} {
			f := newFixture(t)
			id := link(t, f, nil)
			if arrived {
				f.patchOK(t, id, members{"user_note": "B", "user_note_bases": []any{nil}}.json(t))
			}
			twice(t, f, id, members{"user_note": "C", "user_note_bases": []any{nil, " B\n"}}, "C")
		}
	})

	t.Run("A note cleared after an answer that was lost stays cleared", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, nil)
		f.patchOK(t, id, members{"user_note": "B", "user_note_bases": []any{nil}}.json(t))
		twice(t, f, id, members{"user_note": nil, "user_note_bases": []any{nil, "B"}}, nil)
	})

	t.Run("A note shared meanwhile is kept whichever change arrived", func(t *testing.T) {
		for _, arrived := range []bool{true, false} {
			f := newFixture(t)
			id := link(t, f, "A")
			if arrived {
				f.patchOK(t, id, members{"user_note": "B", "user_note_bases": []any{"A"}}.json(t))
			}
			shared(t, f)
			twice(t, f, id, members{"user_note": "C", "user_note_bases": []any{"A", "B"}}, "C\n\n"+entry)
		}
	})

	t.Run("twenty bases are the most", func(t *testing.T) {
		f := newFixture(t)
		bases := make([]any, 19)
		twice(t, f, link(t, f, "A"), members{"user_note": "B", "user_note_bases": append(bases, "A")}, "B")
	})

	t.Run("Bases out of their form are refused", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "A")
		before := f.storedItem(t, f.userID, id)
		for _, body := range []string{
			`{"user_note_bases": ["A"]}`, `{"user_note_bases": [null]}`, `{"user_note_bases": ["A"], "is_pinned": true}`,
			members{"user_note": "B", "user_note_bases": []any{}}.json(t), members{"user_note": "B", "user_note_bases": make([]any, 21)}.json(t),
			`{"user_note": "B", "user_note_bases": null}`, `{"user_note": "B", "user_note_bases": "A"}`, `{"user_note": "B", "user_note_bases": [1]}`,
		} {
			assertProblemType(t, f.patchItem(t, testToken, id, body), http.StatusBadRequest, blankType)
		}
		f.assertUnchanged(t, id, before)
	})

	t.Run("a change without a base replaces the note, whatever was shared since", func(t *testing.T) {
		f := newFixture(t)
		id := link(t, f, "pour le projet X")
		shared(t, f)
		twice(t, f, id, members{"user_note": "pour le projet Y"}, "pour le projet Y")
	})

	t.Run("the text of a note cannot be emptied from its base either", func(t *testing.T) {
		f := newFixture(t)
		_, item := capturedItem(t, f.capture(t, testToken, `{"note": "Lire Fictor"}`), http.StatusCreated)
		// Its user wrote a date as sharing again does: what is sent is empty all the same.
		f.patchOK(t, key(item), members{"user_note": "Lire Fictor\n\n2026-10-20 — vu"}.json(t))
		assertProblemType(t, f.patchItem(t, testToken, key(item), `{"user_note": null, "user_note_bases": ["Lire Fictor"]}`), http.StatusBadRequest, emptyNoteType)
		twice(t, f, key(item), members{"user_note": "Relire Fictor", "user_note_bases": []any{"Lire Fictor"}}, "Relire Fictor\n\n2026-10-20 — vu")
	})
}

// « A request without answer leaves with its passage »: the change of a note cancels what it no longer asks.
// What its follow-up sends then is in requests_life_test.go.
func TestNoteThatNoLongerAsks(t *testing.T) {
	t.Parallel()
	const question = "Quel est le prix de Fictor ?"
	// asking is an analysed link of note whose search of passage waits.
	asking := func(t *testing.T, f fixture, note, passage string) string {
		t.Helper()
		_, item := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": note}.json(t)), http.StatusCreated)
		r := f.waiting(store.RequestWeb, question)
		r.Passage = passage
		f.request(t, key(item), r)
		return key(item)
	}
	waits := map[string]any{"kind": "web", "state": "waiting", "state_at": fixtureStart.UTC().Format(time.RFC3339), "asked": question, "answer": nil}

	t.Run("A waiting request erased from the note is cancelled", func(t *testing.T) {
		f := newFixture(t)
		id := asking(t, f, "sans le bootcamp. Cherche le prix.", "Cherche le prix.")
		_, token := f.fullSync(t)
		f.patchOK(t, id, `{"user_note": "sans le bootcamp."}`)
		f.wantRequests(t, id)
		f.wantBrought(t, token, id)
	})

	t.Run("A waiting request whose words change is cancelled", func(t *testing.T) {
		f := newFixture(t)
		id := asking(t, f, "sans le bootcamp. Cherche le prix.", "Cherche le prix.")
		f.patchOK(t, id, `{"user_note": "sans le bootcamp. Cherche le prix en dollars."}`)
		f.wantRequests(t, id)
	})

	t.Run("a note that still asks it in the same words leaves it", func(t *testing.T) {
		f := newFixture(t)
		id := asking(t, f, "sans le bootcamp. Cherche le prix.", "Cherche le prix.")
		f.patchOK(t, id, `{"user_note": "avec le bootcamp. Cherche le prix. Compare avec Parlotte."}`)
		f.wantRequests(t, id, waits)
	})

	t.Run("Sharing again leaves what waits", func(t *testing.T) {
		f := newFixture(t)
		id := asking(t, f, "sans le bootcamp. Cherche le prix.", "Cherche le prix.")
		_, item := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": "et compare avec Parlotte"}.json(t)), http.StatusOK)
		assertMembers(t, item, map[string]any{"id": id})
		f.wantRequests(t, id, waits)
	})

	t.Run("An answer stays when the note no longer asks", func(t *testing.T) {
		f := newFixture(t)
		id, at := f.analysedLink(t, "installer-fictor"), f.clock.Now()
		f.patchOK(t, id, `{"user_note": "cherche le prix"}`)
		f.request(t, id, f.searchOf(t, question, "Fictor coûte 5 €."))
		f.patchOK(t, id, `{"user_note": "à lire ce soir"}`)
		f.wantRequests(t, id, answeredRequest("web", "answered", at, nil, question, at, []any{citedBody("Fictor coûte 5 €.")}, []any{}))
	})
}
