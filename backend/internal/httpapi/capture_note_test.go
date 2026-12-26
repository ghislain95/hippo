package httpapi_test

import (
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What a capture note leaves out of a fiche and adds to it, as the API answers it (RG-155,
// openspec/changes/archive/2026-12-26-capture-note): one subtest per scenario of item-analysis (« The two texts follow the
// analysis, and an addition leaves with its note »), item-reading and offline-sync, named after it. The
// checks of the two texts are tested in internal/analysis. Fictor is an invented tool.

const (
	noteOfFictor  = "sans le bootcamp, Fictor déjà testé"
	leftOfFictor  = "le bootcamp"
	addedToFictor = "Tu as déjà testé Fictor."
	addressFictor = "https://example.com/fictor"
)

// answerWithTexts is a valid answer whose two texts are leftOut and added.
func (f fixture) answerWithTexts(t *testing.T, leftOut, added string) analysistest.Answer {
	t.Helper()
	answer := f.validAnswer(t, tipFiche)
	var input map[string]any
	if err := json.Unmarshal(answer.Result.ToolCalls[0].Input, &input); err != nil {
		t.Fatal(err)
	}
	input["note_left_out"], input["note_added"] = leftOut, added
	raw, err := json.Marshal(input)
	if err != nil {
		t.Fatal(err)
	}
	answer.Result.ToolCalls[0].Input = raw
	return answer
}

// fictor is a link of the owner on Fictor with the capture note of these tests, analysed now with both
// texts.
func fictor(t *testing.T) (fixture, string) {
	t.Helper()
	f := newAnalysisFixture(t)
	in := linkTo(addressFictor)
	in.UserNote = ptrTo(noteOfFictor)
	id := f.extractedItem(t, f.userID, in)
	f.ai.ScriptMessages(f.answerWithTexts(t, leftOfFictor, addedToFictor))
	_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
	assertMembers(t, item, map[string]any{"note_left_out": leftOfFictor, "note_added": addedToFictor})
	f.clock.Advance(time.Minute)
	return f, id
}

func TestTextsOfANoteThatChanges(t *testing.T) {
	t.Parallel()

	// after changes the item of fictor by change, and checks the two texts, that the next sync brings the
	// item, that nothing else of the analysis moved and that the AI service received nothing.
	after := func(t *testing.T, change func(f fixture, id string) map[string]any, added any) {
		t.Helper()
		f, id := fictor(t)
		before, sent := f.storedItem(t, f.userID, id), f.ai.Messages()
		_, token := f.fullSync(t)
		item := change(f, id)
		assertMembers(t, item, map[string]any{"id": id, "note_left_out": leftOfFictor, "note_added": added, "title": before.Title, "status": "analyzed"})
		page := f.syncOK(t, testToken, params("sync_token", token))
		if len(page.Items) != 1 {
			t.Fatalf("the next sync brings %d items, want one", len(page.Items))
		}
		assertMembers(t, page.Items[0], map[string]any{"id": id, "note_left_out": leftOfFictor, "note_added": added})
		stored := f.storedItem(t, f.userID, id)
		if string(stored.FicheJSON) != string(before.FicheJSON) || !stored.AnalyzedAt.Equal(*before.AnalyzedAt) || len(stored.UserEdited) != 0 {
			t.Errorf("fiche %s of %v, corrected %q; want it as it was", stored.FicheJSON, stored.AnalyzedAt, stored.UserEdited)
		}
		if err := f.pass.Run(t.Context()); err != nil {
			t.Fatal(err)
		}
		if f.ai.Messages() != sent || len(f.ai.Bodies()) != 0 {
			t.Errorf("the AI service received %d calls and %d batches more", f.ai.Messages()-sent, len(f.ai.Bodies()))
		}
	}
	noted := func(note any) func(f fixture, id string) map[string]any {
		return func(f fixture, id string) map[string]any { return f.patchOK(t, id, members{"user_note": note}.json(t)) }
	}

	t.Run("An addition erased from the note leaves at once", func(t *testing.T) {
		after(t, noted("sans le bootcamp, Fictor"), nil)
	})

	t.Run("A note that still says the addition keeps it", func(t *testing.T) {
		after(t, noted("Fictor testé en mai, à revoir"), addedToFictor)
	})

	t.Run("A note that now says the contrary takes the addition away", func(t *testing.T) {
		const added = "Tu ne l'as pas encore testé."
		f := newAnalysisFixture(t)
		in := linkTo(addressFictor)
		in.UserNote = ptrTo("pas encore testé")
		id := f.extractedItem(t, f.userID, in)
		f.ai.ScriptMessages(f.answerWithTexts(t, "", added))
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"note_added": added})
		assertMembers(t, f.patchOK(t, id, members{"user_note": "testé, très bien"}.json(t)), map[string]any{"note_added": nil})
	})

	t.Run("Clearing the note leaves the line", func(t *testing.T) {
		after(t, noted(nil), nil)
	})

	t.Run("Sharing again with a note changes neither text", func(t *testing.T) {
		after(t, func(f fixture, id string) map[string]any {
			_, item := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": "sans les tarifs"}.json(t)), http.StatusOK)
			if note, _ := item["user_note"].(string); !strings.HasPrefix(note, noteOfFictor) || !strings.HasSuffix(note, "sans les tarifs") {
				t.Errorf("note %q, want both", note)
			}
			return item
		}, addedToFictor)
	})

	t.Run("a change of something else keeps the addition", func(t *testing.T) {
		after(t, func(f fixture, id string) map[string]any {
			return f.patchOK(t, id, members{"is_pinned": true, "user_note": noteOfFictor}.json(t))
		}, addedToFictor)
	})
}

func TestReadingTheTextsOfANote(t *testing.T) {
	t.Parallel()

	t.Run("An item answers the two texts of its note", func(t *testing.T) {
		f, id := fictor(t)
		_, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		assertMembers(t, item, map[string]any{"note_left_out": leftOfFictor, "note_added": addedToFictor})
	})

	t.Run("An item without them answers null", func(t *testing.T) {
		f := newFixture(t)
		_, captured := capturedItem(t, f.capture(t, testToken, members{"url": addressFictor, "user_note": noteOfFictor}.json(t)), http.StatusCreated)
		_, read := capturedItem(t, f.get(t, "/api/items/"+key(captured), testToken), http.StatusOK)
		for _, item := range []map[string]any{captured, read} {
			assertMembers(t, item, map[string]any{"note_left_out": nil, "note_added": nil})
		}
	})

	t.Run("The lists do not carry the two texts", func(t *testing.T) {
		f, id := fictor(t)
		for _, path := range []string{"/api/items", "/api/items?q=fictif", "/api/review"} {
			resp := f.get(t, path, testToken)
			body, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK || !strings.Contains(string(body), id) {
				t.Fatalf("GET %s: status %d, %v, want the item in\n%s", path, resp.StatusCode, err, body)
			}
			if strings.Contains(string(body), "note_left_out") || strings.Contains(string(body), "note_added") {
				t.Errorf("GET %s carries a text of the note:\n%s", path, body)
			}
		}
	})

	t.Run("A word that only the two texts hold finds nothing", func(t *testing.T) {
		f := newAnalysisFixture(t)
		in := linkTo(addressFictor)
		in.UserNote = ptrTo("sans la formation, pangolin déjà vu")
		id := f.extractedItem(t, f.userID, in)
		f.ai.ScriptMessages(f.answerWithTexts(t, "le zanzibar", "Pangolin aperçu"))
		_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		assertMembers(t, item, map[string]any{"note_left_out": "le zanzibar", "note_added": "Pangolin aperçu"})
		for word, want := range map[string]int{"zanzibar": 0, "aperçu": 0, "formation": 1} {
			if got := f.search(t, word).IDs; len(got) != want {
				t.Errorf("the search of %s finds %v, want %d", word, got, want)
			}
		}
	})
}

func TestSyncTheTextsOfANote(t *testing.T) {
	t.Parallel()
	t.Run("The two texts come with the next sync", func(t *testing.T) {
		f := newAnalysisFixture(t)
		in := linkTo(addressFictor)
		in.UserNote = ptrTo(noteOfFictor)
		id := f.extractedItem(t, f.userID, in)
		pages, token := f.fullSync(t)
		assertMembers(t, pages[0].Items[0], map[string]any{"id": id, "note_left_out": nil, "note_added": nil})
		f.clock.Advance(time.Minute)
		f.ai.ScriptMessages(f.answerWithTexts(t, leftOfFictor, addedToFictor))
		capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		page := f.syncOK(t, testToken, params("sync_token", token))
		if len(page.Items) != 1 {
			t.Fatalf("%d items, want one", len(page.Items))
		}
		assertMembers(t, page.Items[0], map[string]any{"id": id, "note_left_out": leftOfFictor, "note_added": addedToFictor})
	})
}

// « An item's file follows a fixed order » of markdown-export.
func TestExportTheTextsOfANote(t *testing.T) {
	t.Parallel()
	noted := func() seed {
		return seed{
			title: "Installer Fictor", note: ptrTo("sans le bootcamp, déjà testé"), extracted: "contenu", analysed: true, typeKey: "tip",
			fiche: tipFiche, annotations: ptrTo("Mes annotations"),
		}
	}

	t.Run("What the note adds and leaves out is around the fiche", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.seed(t, f.userID, noted()).id
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "le bootcamp", "Fictor déjà testé, trop lent sur ton portable.")
		f.supplement(t, id, "Fictor est sous licence MIT.")
		_, body := f.export(t).fileOf(t, id)
		wantContains(t, body,
			"\n\n## Note de capture\n\nsans le bootcamp, déjà testé\n\nNoté par toi : Fictor déjà testé, trop lent sur ton portable.\n\n## Astuce\n\n",
			"\n1. Faire ceci.\n\nLaissé de côté à ta demande : le bootcamp.\n\n## Trouvé sur le web\n\n")
		if !strings.HasSuffix(body, "\n\n## Annotations\n\nMes annotations\n") {
			t.Errorf("the file does not end with the annotations:\n%s", body)
		}
		for _, word := range []string{"ranscription", "original"} {
			if strings.Contains(body, word) {
				t.Errorf("the file holds %q:\n%s", word, body)
			}
		}
	})

	t.Run("The two texts of the note cannot break the file", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.seed(t, f.userID, noted()).id
		storetest.SetNoteTexts(t, f.dbPath, f.userID, id, "# le `bootcamp", "# déjà `testé <b> [ici](x)")
		_, body := f.export(t).fileOf(t, id)
		wantContains(t, body,
			"\n\nNoté par toi : # déjà \\`testé &lt;b> \\[ici\\](x)\n\n## Astuce\n\n",
			"\n\nLaissé de côté à ta demande : # le \\`bootcamp.\n\n## Annotations\n\nMes annotations\n")
	})

	t.Run("a line that was cut has one sign at its end, and an item without the texts neither paragraph", func(t *testing.T) {
		f := newExportFixture(t)
		cut, without := f.seed(t, f.userID, noted()).id, f.seed(t, f.userID, noted()).id
		storetest.SetNoteTexts(t, f.dbPath, f.userID, cut, "le bootcamp, les tarifs…", "Déjà testé…")
		archive := f.export(t)
		_, body := archive.fileOf(t, cut)
		wantContains(t, body, "\n\nLaissé de côté à ta demande : le bootcamp, les tarifs…\n\n", "\n\nNoté par toi : Déjà testé…\n\n")
		_, body = archive.fileOf(t, without)
		if strings.Contains(body, "Noté par toi") || strings.Contains(body, "Laissé de côté") {
			t.Errorf("the file has a paragraph of a text it does not have:\n%s", body)
		}
	})
}
