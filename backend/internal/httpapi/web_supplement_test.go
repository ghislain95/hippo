package httpapi_test

import (
	"encoding/json"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/web-supplement/specs: what a client sees of what was
// found on the web about a link (E9-12, RG-143), one subtest per scenario, named after it, grouped by
// requirement. The supplements are written by the store function of the pipeline (storetest.Supplement).

const oranePage = "https://orane.example/licence"

// supplementBody is a WebSupplement of the contract as the client reads it.
type supplementBody struct {
	SearchedAt time.Time `json:"searched_at"`
	Sentences  []struct {
		Text    string `json:"text"`
		Sources []struct {
			Site string `json:"site"`
			URL  string `json:"url"`
		} `json:"sources"`
	} `json:"sentences"`
}

// texts are the sentences of a supplement, nil without any.
func (s *supplementBody) texts() []string {
	if s == nil {
		return nil
	}
	texts := make([]string, len(s.Sentences))
	for i, sentence := range s.Sentences {
		texts[i] = sentence.Text
	}
	return texts
}

// supplementOf reads the supplement of an item of the owner of token: its detail matches the contract.
func (f fixture) supplementOf(t *testing.T, token, id string) *supplementBody {
	t.Helper()
	raw, _ := capturedItem(t, f.get(t, "/api/items/"+id, token), http.StatusOK)
	wantItemSchema(t, raw)
	return supplementIn(t, raw)
}

// supplementIn reads the supplement of an answered item, whose member is never missing.
func supplementIn(t *testing.T, raw []byte) *supplementBody {
	t.Helper()
	var members map[string]json.RawMessage
	if err := json.Unmarshal(raw, &members); err != nil {
		t.Fatalf("decode item: %v", err)
	}
	member, present := members["web_supplement"]
	if !present {
		t.Fatalf("web_supplement is missing: %s", raw)
	}
	var supplement *supplementBody
	if err := json.Unmarshal(member, &supplement); err != nil {
		t.Fatalf("decode web_supplement: %v", err)
	}
	return supplement
}

func (f fixture) wantSupplement(t *testing.T, id string, want ...string) {
	t.Helper()
	if got := f.supplementOf(t, testToken, id).texts(); !reflect.DeepEqual(got, want) {
		t.Errorf("supplement of %s = %q, want %q", id, got, want)
	}
}

// supplemented is an analysed link of the owner of the fixture, with the supplement of texts.
func (f fixture) supplemented(t *testing.T, name string, texts ...string) string {
	t.Helper()
	f.clock.Advance(time.Minute)
	id := f.analysedLink(t, name)
	f.clock.Advance(time.Minute)
	f.supplement(t, id, texts...)
	f.clock.Advance(time.Minute)
	return id
}

func (f fixture) supplement(t *testing.T, id string, texts ...string) {
	t.Helper()
	sentences := make([]store.WebSentence, len(texts))
	for i, text := range texts {
		sentences[i] = storetest.Cited(t, text, oranePage)
	}
	storetest.Supplement(t, f.store, f.userID, id, sentences...)
}

func (f fixture) removeSupplement(t *testing.T, token, id string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, supplementPath(id), token, "", "")
}

func supplementPath(id string) string { return "/api/items/" + id + "/web-supplement" }

// supplementRemoved removes the supplement of an item of the owner and checks its empty 204.
func (f fixture) supplementRemoved(t *testing.T, id string) {
	t.Helper()
	resp := f.removeSupplement(t, testToken, id)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE of a supplement: status %d, body %q; want an empty 204", resp.StatusCode, raw)
	}
}

// supplementsSince are the supplements of the items the sync of the owner brings since token.
func (f fixture) supplementsSince(t *testing.T, token string) map[string][]string {
	t.Helper()
	brought := map[string][]string{}
	for _, item := range all(f.syncPages(t, testToken, params("sync_token", token))).Items {
		raw, err := json.Marshal(item)
		if err != nil {
			t.Fatal(err)
		}
		brought[key(item)] = supplementIn(t, raw).texts()
	}
	return brought
}

func wantSupplements(t *testing.T, got, want map[string][]string) {
	t.Helper()
	if !reflect.DeepEqual(got, want) {
		t.Errorf("the sync brings %q, want %q", got, want)
	}
}

func TestSupplementOfAnItem(t *testing.T) {
	t.Parallel()
	const licence = "Orane est sous licence MIT."

	t.Run("The detail of an item carries its supplement", func(t *testing.T) {
		t.Run("An item answers its supplement", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "installer-orane")
			f.clock.Advance(time.Hour)
			storetest.Supplement(t, f.store, f.userID, id,
				storetest.Cited(t, licence, oranePage),
				storetest.Cited(t, "Tyl en est proche.", "https://www.tyl.example/a?b=1&c=2", "http://orane.example/faq"))
			got := f.supplementOf(t, testToken, id)
			if got == nil || !got.SearchedAt.Equal(f.clock.Now()) {
				t.Fatalf("supplement %+v, want it searched at %v", got, f.clock.Now())
			}
			raw, err := json.Marshal(got.Sentences)
			if err != nil {
				t.Fatal(err)
			}
			want := `[{"text":"Orane est sous licence MIT.","sources":[{"site":"orane.example","url":"https://orane.example/licence"}]},` +
				`{"text":"Tyl en est proche.","sources":[{"site":"tyl.example","url":"https://www.tyl.example/a?b=1\u0026c=2"},` +
				`{"site":"orane.example","url":"http://orane.example/faq"}]}]`
			if string(raw) != want {
				t.Errorf("sentences %s\nwant %s", raw, want)
			}
		})

		t.Run("An item without supplement answers null", func(t *testing.T) {
			f := newFixture(t)
			raw, item := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/seul"}`), http.StatusCreated)
			wantItemSchema(t, raw)
			if got := supplementIn(t, raw); got != nil {
				t.Errorf("supplement of a capture = %+v, want null", got)
			}
			f.wantSupplement(t, key(item))
		})

		t.Run("The lists do not carry the supplement", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", licence)
			list := f.list(t, "")
			wantIDs(t, "items", list.IDs, id)
			for _, entry := range append(list.Entries, f.review(t, testToken).Items...) {
				if _, present := entry["web_supplement"]; present {
					t.Errorf("the entry of %v has a web_supplement member", entry["id"])
				}
			}
			if strings.Contains(string(list.Raw), licence) {
				t.Errorf("the list holds a sentence of the supplement: %s", list.Raw)
			}
		})
	})

	t.Run("A supplement brings its item again", func(t *testing.T) {
		t.Run("A supplement comes with the next sync", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "installer-orane")
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.supplement(t, id, licence)
			wantSupplements(t, f.supplementsSince(t, token), map[string][]string{id: {licence}})
		})
	})

	t.Run("The supplement rewrites nothing of its item", func(t *testing.T) {
		t.Run("A read item stays read, at its place", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "installer-orane")
			f.clock.Advance(time.Minute)
			f.progressOK(t, id, `{"read_progress": 0.75, "read_status": "read"}`)
			f.completed(t, doneBody(*f.review(t, testToken).ReviewedUntil))
			before := f.itemJSON(t, id)
			f.clock.Advance(time.Minute)
			f.supplement(t, id, licence)
			after := f.itemJSON(t, id)
			if before["read_status"] != "read" || before["read_progress"] != 0.75 {
				t.Fatalf("item %+v, want it read with its position before the supplement", before)
			}
			if before["updated_at"] == after["updated_at"] {
				t.Error("updated_at did not move, want the supplement to bring the item")
			}
			for _, member := range []string{"web_supplement", "updated_at"} {
				delete(before, member)
				delete(after, member)
			}
			if !reflect.DeepEqual(before, after) {
				t.Errorf("item\n%+v, want nothing changed but its supplement:\n%+v", after, before)
			}
			wantIDs(t, "items to review", keys(f.review(t, testToken).Items))
			wantIDs(t, "items to read", f.list(t, "read_status=to_read").IDs)
		})
	})

	t.Run("reorganising the library, or the privacy, keeps the supplement", func(t *testing.T) {
		f := newFixture(t)
		id := f.supplemented(t, "installer-orane", licence)
		outils := f.category(t, f.userID, "Outils fictifs", nil)
		f.patchOK(t, id, members{"category_id": outils, "content_type": "resource", "tags": []string{"orane"}, "is_pinned": true}.json(t))
		f.merged(t, outils, f.categoryID(t, "Dev"))
		f.wantSupplement(t, id, licence)
		f.private(t, id, true)
		f.wantSupplement(t, id, licence)
	})
}

func TestSearchOfSupplements(t *testing.T) {
	t.Parallel()
	const zanzibar = "Orane vient de Zanzibar."
	t.Run("The supplement is searched", func(t *testing.T) {
		t.Run("A word that only the web gave finds the item", func(t *testing.T) {
			f := newFixture(t)
			other, id := f.analysedLink(t, "tyl"), f.supplemented(t, "installer-orane", "Orane est gratuit.", zanzibar)
			f.supplement(t, other, "Tyl est gratuit.")
			wantIDs(t, "search", f.search(t, "zanzibar").IDs, id)
			wantIDs(t, "search of a start of a word", f.search(t, "zanz").IDs, id)
		})

		t.Run("A removed supplement is no longer searched", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", zanzibar)
			f.supplementRemoved(t, id)
			wantIDs(t, "search", f.search(t, "zanzibar").IDs)
		})

		t.Run("A change of tag keeps the supplement searched", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", zanzibar)
			f.patchOK(t, id, `{"tags": ["orane"]}`)
			wantIDs(t, "search after a tag", f.search(t, "zanzibar").IDs, id)
			tag := f.tagIDs(t, "orane")[0].(float64)
			wantTag(t, f.patchTag(t, testToken, int64(tag), `{"name": "outil"}`), http.StatusOK)
			wantIDs(t, "search after a renamed tag", f.search(t, "zanzibar outil").IDs, id)
		})

		t.Run("The name of a site finds nothing", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "installer-orane")
			storetest.Supplement(t, f.store, f.userID, id, storetest.Cited(t, "Orane est gratuit.", "https://quokka.example/quokka"))
			wantIDs(t, "search", f.search(t, "quokka").IDs)
		})
	})
}

func TestRemoveWebSupplement(t *testing.T) {
	t.Parallel()
	const licence = "Orane est sous licence MIT."
	t.Run("The user removes the supplement for good", func(t *testing.T) {
		t.Run("A removed supplement leaves the item", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", licence)
			before := f.itemJSON(t, id)
			_, token := f.fullSync(t)
			f.supplementRemoved(t, id)
			f.wantSupplement(t, id)
			if after := f.itemJSON(t, id); !reflect.DeepEqual(after["fiche"], before["fiche"]) || after["fiche"] == nil {
				t.Errorf("fiche %v, want it unchanged: %v", after["fiche"], before["fiche"])
			}
			wantSupplements(t, f.supplementsSince(t, token), map[string][]string{id: nil})
		})

		t.Run("A removal sent twice", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", licence)
			f.supplementRemoved(t, id)
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.supplementRemoved(t, id)
			wantSupplements(t, f.supplementsSince(t, token), map[string][]string{})
		})

		t.Run("An item without supplement answers 404", func(t *testing.T) {
			f := newFixture(t)
			never, nothing := f.analysedLink(t, "installer-orane"), f.supplemented(t, "tyl")
			_, token := f.fullSync(t)
			for _, id := range []string{never, nothing} {
				assertProblemType(t, f.removeSupplement(t, testToken, id), http.StatusNotFound, blankType)
			}
			wantSupplements(t, f.supplementsSince(t, token), map[string][]string{})
		})

		t.Run("A removal does not reach another user's item", func(t *testing.T) {
			f := newFixture(t)
			theirs := f
			theirs.userID = f.otherID
			id := theirs.supplemented(t, "installer-orane", licence)
			for _, path := range []string{id, unknownItemID, "pas-un-identifiant", "%3F"} {
				assertProblemType(t, f.removeSupplement(t, testToken, path), http.StatusNotFound, blankType)
			}
			if got := f.supplementOf(t, otherToken, id).texts(); !reflect.DeepEqual(got, []string{licence}) {
				t.Errorf("supplement of the other user's item = %q, want %q", got, licence)
			}
		})

		t.Run("A removal without token is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", licence)
			assertProblem(t, f.removeSupplement(t, "", id), http.StatusUnauthorized)
			f.wantSupplement(t, id, licence)
		})

		t.Run("the logs of a removal hold no word of the supplement", func(t *testing.T) {
			f := newFixture(t)
			f.logLevel.Set(-4)
			id := f.supplemented(t, "installer-orane", "Orane vient de Zanzibar.")
			f.supplementRemoved(t, id)
			if logs := f.logs.String(); strings.Contains(logs, "Zanzibar") || strings.Contains(logs, "orane.example") || !strings.Contains(logs, id) {
				t.Errorf("logs %s, want the id of the item and nothing of its supplement", logs)
			}
		})
	})
}

func TestExportOfSupplements(t *testing.T) {
	t.Parallel()
	const licence = "Orane est sous licence MIT."
	t.Run("An item's file follows a fixed order", func(t *testing.T) {
		// titledSeed is an analysed item with a fiche and annotations.
		titledSeed := func(title string) seed {
			return seed{title: title, extracted: "contenu", analysed: true, typeKey: "tip", fiche: tipFiche, annotations: ptrTo("Mes annotations")}
		}

		t.Run("The supplement of an item is between its fiche and its links", func(t *testing.T) {
			f := newExportFixture(t)
			older := f.seed(t, f.userID, titledSeed("Installer Orane"))
			newer := f.seed(t, f.userID, titledSeed("Orane sur un NAS"))
			storetest.Relate(t, f.store, f.userID, older.id, newer.id, addsBackup)
			f.clock.Set(time.Date(2026, 12, 21, 23, 30, 0, 0, time.UTC)) // 22 December in Paris
			f.supplement(t, older.id, licence)
			_, body := f.export(t).fileOf(t, older.id)
			want := "\n1. Faire ceci.\n\n## Trouvé sur le web\n\nRecherché et écrit par l'IA le 22 décembre 2026\n\n" +
				licence + "\n\n[orane.example](https://orane.example/licence)\n\n## Dans tes autres fiches\n\n"
			wantContains(t, body, want)
			if !strings.HasSuffix(body, "\n\n## Annotations\n\nMes annotations\n") {
				t.Errorf("the file does not end with the annotations:\n%s", body)
			}
		})

		t.Run("A sentence of the web cannot break the file", func(t *testing.T) {
			f := newExportFixture(t)
			id := f.seed(t, f.userID, titledSeed("Installer Orane")).id
			storetest.Supplement(t, f.store, f.userID, id,
				storetest.Cited(t, "# *Orane* [lire](x) ```", "https://orane.example/wiki/Orane_(outil)", "http://tyl.example/a b"),
				storetest.Cited(t, "- Tyl est libre.", "https://tyl.example/"))
			_, body := f.export(t).fileOf(t, id)
			wantContains(t, body,
				"\n\n\\# \\*Orane\\* \\[lire\\](x) \\`\\`\\`\n\n"+
					"[orane.example](https://orane.example/wiki/Orane_%28outil%29), [tyl.example](http://tyl.example/a%20b)\n\n"+
					"\\- Tyl est libre.\n\n[tyl.example](https://tyl.example/)\n\n## Annotations\n\nMes annotations\n")
		})

		t.Run("The front matter does not change with a supplement", func(t *testing.T) {
			f := newExportFixture(t)
			id := f.seed(t, f.userID, titledSeed("Installer Orane")).id
			frontMatterOf := func() string {
				_, body := f.export(t).fileOf(t, id)
				head, _, found := strings.Cut(strings.TrimPrefix(body, "---\n"), "\n---\n")
				if !found {
					t.Fatalf("no front matter:\n%s", body)
				}
				return head
			}
			before := frontMatterOf()
			f.supplement(t, id, licence)
			if after := frontMatterOf(); after != before {
				t.Errorf("front matter\n%s\nwant it unchanged\n%s", after, before)
			}
		})

		t.Run("an item without supplement has no heading, a private item keeps its own", func(t *testing.T) {
			f := newExportFixture(t)
			without, private := f.seed(t, f.userID, titledSeed("Installer Orane")).id, f.seed(t, f.userID, titledSeed("Orane sur un NAS")).id
			f.supplement(t, private, licence)
			f.private(t, private, true)
			a := f.export(t)
			_, body := a.fileOf(t, without)
			if strings.Contains(body, "Trouvé sur le web") {
				t.Errorf("the file has the heading of a supplement:\n%s", body)
			}
			_, body = a.fileOf(t, private)
			wantContains(t, body, "## Trouvé sur le web\n", licence)
		})
	})
}

func TestDeletedSupplement(t *testing.T) {
	t.Parallel()
	t.Run("Deleting an item deletes its supplement", func(t *testing.T) {
		t.Run("The supplement goes with its item", func(t *testing.T) {
			f := newFixture(t)
			id := f.supplemented(t, "installer-orane", "Orane vient de Zanzibar.")
			storetest.InsertWebCall(t, f.dbPath, f.userID, id, f.clock.Now(), 0.0125)
			before := f.statsOf(t, testToken)
			f.deleted(t, id)
			after := f.statsOf(t, testToken)
			wantCost(t, before, 0.0125)
			wantCost(t, after, 0.0125)
			if left := storetest.Web(t, f.dbPath, f.userID, id); left != (storetest.WebColumns{}) {
				t.Errorf("the tombstone holds %+v, want nothing", left)
			}
			wantIDs(t, "search", f.search(t, "zanzibar").IDs)
		})

		t.Run("The purge of an item that was searched succeeds", func(t *testing.T) {
			f := newFixture(t)
			// October has 31 days and an hour in Paris: an item deleted on its first minutes is 31 days
			// old within the month.
			f.clock.Set(time.Date(2026, 9, 30, 22, 5, 0, 0, time.UTC))
			id := f.supplemented(t, "installer-orane", "Orane vient de Zanzibar.")
			storetest.InsertWebCall(t, f.dbPath, f.userID, id, f.clock.Now(), 0.0125)
			f.deleted(t, id)
			f.clock.Advance(31 * day)
			counts, err := f.store.PurgeTombstones(t.Context(), f.clock.Now().Add(-store.TombstoneRetention))
			if err != nil || counts.Items != 1 {
				t.Fatalf("PurgeTombstones = %+v, %v; want the item purged", counts, err)
			}
			wantCost(t, f.statsOf(t, testToken), 0.0125)
		})
	})
}
