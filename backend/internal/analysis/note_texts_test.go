package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow what a capture note leaves out of a fiche and adds to it (RG-155,
// capture-note design D1, D2, D7), one subtest per scenario of item-analysis, named after it, on a real
// database. Fictor is an invented tool.

const (
	noteBoth    = "sans le bootcamp, Fictor déjà testé"
	bothLeft    = "le bootcamp"
	bothAdded   = "Tu as déjà testé Fictor."
	noteTested  = "déjà testé, trop lent sur mon portable"
	addedTested = "Fictor déjà testé, trop lent sur ton portable."
	fictorPage  = "Fictor compile les gros projets en parallèle. Un bootcamp est proposé."
)

// noted is an answer of in with the two texts of the note, "" for null.
func (in input) noted(leftOut, added string) input {
	text := func(s string) any {
		if s == "" {
			return nil
		}
		return s
	}
	return in.with("note_left_out", text(leftOut)).with("note_added", text(added))
}

// fictor is an extracted link of the user on Fictor with the capture note note, "" for none.
func (e *resultsEnv) fictor(t *testing.T, note string) string {
	t.Helper()
	var value *string
	if note != "" {
		value = &note
	}
	return e.link(t, e.userID, "https://example.com/fictor", value, source(fictorPage))
}

// wantTexts checks the two texts of the item id, analysed without an attempt, "" for null, and returns it.
func (e *resultsEnv) wantTexts(t *testing.T, id, leftOut, added string) store.Item {
	t.Helper()
	it := e.item(t, e.userID, id)
	text := func(s *string) string {
		if s == nil {
			return ""
		}
		return *s
	}
	if it.Status != "analyzed" || it.Attempts != 0 || text(it.NoteLeftOut) != leftOut || text(it.NoteAdded) != added {
		t.Errorf("item %s with %d attempts, left out %q, added %q; want analyzed, %q and %q", it.Status, it.Attempts,
			text(it.NoteLeftOut), text(it.NoteAdded), leftOut, added)
	}
	for name, s := range map[string]*string{"note_left_out": it.NoteLeftOut, "note_added": it.NoteAdded} {
		if s != nil && *s == "" {
			t.Errorf("%s is empty, want null", name)
		}
	}
	return it
}

// wantEmptied checks what the log line msg tells of the texts that were not kept, nil for no attribute.
func (e *env) wantEmptied(t *testing.T, msg string, leftOut, added any) {
	t.Helper()
	for _, line := range e.logLines(t) {
		if line["msg"] == msg {
			if line["emptied_note_left_out"] != leftOut || line["emptied_note_added"] != added {
				t.Errorf("line %v, want %v and %v emptied", line, leftOut, added)
			}
			return
		}
	}
	t.Errorf("no line %q in\n%s", msg, e.logs)
}

// texts is an answer with the two texts.
func (e *resultsEnv) texts(t *testing.T, id, leftOut, added string) analysis.Result {
	t.Helper()
	return valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).noted(leftOut, added))
}

// answering analyses id now, the service answering the two texts.
func (e *immediateEnv) answering(t *testing.T, id, leftOut, added string) {
	t.Helper()
	e.answer(e.texts(t, "", leftOut, added))
	e.mustAnalyze(t, id)
}

func TestToolAsksForTheTextsOfTheNote(t *testing.T) {
	t.Parallel()
	t.Run("The tool asks for the two texts of the note", func(t *testing.T) {
		e := newResultsEnv(t)
		e.fictor(t, "")
		e.run(t, e.cfg)
		var sent struct {
			Requests []struct {
				Params struct {
					Tools []struct {
						InputSchema struct {
							Properties json.RawMessage `json:"properties"`
							Required   []string        `json:"required"`
						} `json:"input_schema"`
					} `json:"tools"`
				} `json:"params"`
			} `json:"requests"`
		}
		if err := json.Unmarshal(e.onlyBatch(t), &sent); err != nil {
			t.Fatal(err)
		}
		schema := sent.Requests[0].Params.Tools[0].InputSchema
		names, properties := orderedMembers(t, schema.Properties)
		at := func(name string) int {
			for i, n := range names {
				if n == name {
					return i
				}
			}
			t.Fatalf("no member %s among %q", name, names)
			return 0
		}
		for _, name := range []string{"note_left_out", "note_added"} {
			if at(name) > at("title") || at(name) > at("fiche") {
				t.Errorf("%s stands after the title or the fiche: %q", name, names)
			}
			if !strings.Contains(strings.Join(schema.Required, " "), name) {
				t.Errorf("%s is not required: %q", name, schema.Required)
			}
			if raw := properties[name]; bytes.Contains(raw, []byte("maxLength")) || bytes.Contains(raw, []byte("minLength")) {
				t.Errorf("%s has a length: %s", name, raw)
			}
		}
		if last := names[len(names)-1]; last != "web_question" {
			t.Errorf("the last member is %s, want web_question", last)
		}
	})
}

// orderedMembers are the names of the members of object in their order, and their values.
func orderedMembers(t *testing.T, object json.RawMessage) ([]string, map[string]json.RawMessage) {
	t.Helper()
	dec := json.NewDecoder(bytes.NewReader(object))
	if _, err := dec.Token(); err != nil {
		t.Fatal(err)
	}
	var names []string
	values := map[string]json.RawMessage{}
	for dec.More() {
		name, err := dec.Token()
		if err != nil {
			t.Fatal(err)
		}
		var value json.RawMessage
		if err := dec.Decode(&value); err != nil {
			t.Fatal(err)
		}
		names = append(names, name.(string))
		values[name.(string)] = value
	}
	return names, values
}

func TestAnswerWithTheTextsOfTheNote(t *testing.T) {
	t.Parallel()

	t.Run("An answer without one of the two texts is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		for i, name := range []string{"note_left_out", "note_added"} {
			id := e.link(t, e.userID, "https://example.com/"+name, ptr(noteBoth), source(fictorPage))
			b := e.sent(t, e.userID, e.newBatch(), id)
			e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).without(name)))
			it := e.item(t, e.userID, id)
			if it.Status != "extracted" || it.Attempts != 1 || it.FicheJSON != nil || it.NoteLeftOut != nil || it.NoteAdded != nil {
				t.Errorf("item %d is %s with %d attempts and the fiche %s, want extracted, 1 and nothing", i, it.Status, it.Attempts, it.FicheJSON)
			}
		}
	})

	t.Run("The length of the two texts rejects nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		leftOut, added := strings.Repeat("bootcamp ", 230)[:2000], strings.Repeat("Fictor teste ", 160)[:2000]
		id := e.fictor(t, noteBoth)
		e.apply(t, e.sent(t, e.userID, e.newBatch(), id), e.texts(t, id, leftOut, added))
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || it.Attempts != 0 || it.FicheJSON == nil || it.NoteLeftOut == nil || it.NoteAdded == nil {
			t.Errorf("item %s with %d attempts, fiche %s, texts %v and %v", it.Status, it.Attempts, it.FicheJSON, it.NoteLeftOut, it.NoteAdded)
		}
	})

	t.Run("The log tells what was emptied and says nothing", func(t *testing.T) {
		const word = "zanzibar"
		night := newResultsEnv(t)
		night.cfg.Logger = slog.New(slog.NewJSONHandler(night.logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
		id := night.fictor(t, noteBoth)
		night.ended(night.sent(t, night.userID, night.newBatch(), id), night.texts(t, id, bothLeft, word))
		if err := newFollowPass(t, night.cfg).Follow(t.Context()); err != nil {
			t.Fatal(err)
		}
		night.wantTexts(t, id, bothLeft, "")
		night.wantEmptied(t, "analysis follow-up item", nil, 1.0)
		night.wantEmptied(t, "analysis follow-up", 0.0, 1.0)

		now := newImmediateEnv(t)
		id = now.fictor(t, "")
		now.answering(t, id, word, word)
		now.wantTexts(t, id, "", "")
		now.wantEmptied(t, "immediate analysis", 1.0, 1.0)

		for name, logs := range map[string]*bytes.Buffer{"the night": night.logs, "a direct call": now.logs} {
			if strings.Contains(logs.String(), word) || strings.Contains(logs.String(), bothLeft) {
				t.Errorf("the logs of %s hold a text of the note:\n%s", name, logs)
			}
		}
	})
}

func TestNoteLeftOut(t *testing.T) {
	t.Parallel()

	t.Run("What the note left out is kept", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "sans le bootcamp")
		e.answering(t, id, "le bootcamp.", "")
		e.wantTexts(t, id, "le bootcamp", "")
	})

	t.Run("a line without a word of the note is kept", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "juste l'outil stp")
		e.answering(t, id, "la formation payante", "")
		e.wantTexts(t, id, "la formation payante", "")
	})

	t.Run("A long line is cut after a whole word", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "sans le bootcamp")
		long := strings.Repeat("bootcamp ", 14) + "\n" + strings.Repeat("tarifs ", 19) // 260 characters
		e.answering(t, id, long, "")
		it := e.item(t, e.userID, id)
		if it.NoteLeftOut == nil {
			t.Fatal("nothing left out")
		}
		line := *it.NoteLeftOut
		if n := utf8.RuneCountInString(line); n > 200 || n < 190 || strings.Contains(line, "\n") || !strings.HasSuffix(line, " tarifs…") {
			t.Errorf("%d characters: %q", n, line)
		}
	})

	t.Run("A line that names nothing is null", func(t *testing.T) {
		for _, line := range []string{"\u00a0", "…", "aucun"} {
			e := newImmediateEnv(t)
			id := e.fictor(t, noteTested)
			e.answering(t, id, line, addedTested)
			e.wantTexts(t, id, "", addedTested)
		}
	})

	t.Run("Without a capture note both texts are null", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.fictor(t, "")
		e.apply(t, e.sent(t, e.userID, e.newBatch(), id), e.texts(t, id, bothLeft, bothAdded))
		e.wantTexts(t, id, "", "")
	})

	t.Run("The text of a note item is no instruction", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.note(t, e.userID, noteBoth)
		e.answering(t, id, bothLeft, bothAdded)
		e.wantTexts(t, id, "", "")
	})

	t.Run("The capture note of an image is an instruction too", func(t *testing.T) {
		e := newImmediateEnv(t)
		id, _ := e.image(t, e.userID, imagetest.PNG(8, 8), "image/png", ptr("sans les tarifs, déjà goûté"))
		e.answering(t, id, "les tarifs", "Déjà goûté")
		e.wantTexts(t, id, "les tarifs", "Déjà goûté")
	})

	t.Run("A note removed while a batch is away leaves the line", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.fictor(t, noteBoth)
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.setNote(t.Context(), t, id, "")
		e.apply(t, b, e.texts(t, id, bothLeft, bothAdded))
		e.wantTexts(t, id, bothLeft, "")
	})

	t.Run("A note removed during a direct call leaves the line", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "sans le bootcamp")
		e.ai.OnMessage(func(ctx context.Context, _ int) { e.setNote(ctx, t, id, "") })
		e.answering(t, id, bothLeft, "")
		e.wantTexts(t, id, bothLeft, "")
	})

	t.Run("A note added during a direct call empties the line", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "")
		e.ai.OnMessage(func(ctx context.Context, _ int) { e.setNote(ctx, t, id, noteBoth) })
		e.answering(t, id, bothLeft, "")
		e.wantTexts(t, id, "", "")
	})

	t.Run("a note added while a batch is away keeps what the AI wrote", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.fictor(t, "")
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.setNote(t.Context(), t, id, noteBoth)
		e.apply(t, b, e.texts(t, id, bothLeft, ""))
		e.wantTexts(t, id, bothLeft, "")
	})
}

func TestNoteAdded(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct{ name, answered, want string }{
		{"What the note adds is kept", addedTested, addedTested},
		{"A number that the note does not hold empties the addition", "Fictor déjà testé 3 fois, trop lent sur ton portable.", ""},
		{"An address that the note does not hold empties the addition", addedTested + " https://fictor.example/avis", ""},
		{"A sentence of the content empties the addition", "Fictor compile les gros projets en parallèle", ""},
	} {
		t.Run(tc.name, func(t *testing.T) {
			e := newImmediateEnv(t)
			id := e.fictor(t, noteTested)
			e.answering(t, id, "", tc.answered)
			if it := e.wantTexts(t, id, "", tc.want); it.FicheJSON == nil || *it.UserNote != noteTested {
				t.Errorf("fiche %s, note %q", it.FicheJSON, *it.UserNote)
			}
		})
	}

	const paid = "Tu as payé le sac 12,5 €."
	for _, tc := range []struct {
		name, want string
		answered   []string
	}{
		{"A figure of the content told to compare is cut away", paid, []string{"Tu as payé le sac 12,5 €, contre 18,9 € ici."}},
		{"A comparison without a sign before it is cut too", paid, []string{"Tu as payé le sac 12,5 € au lieu de 18,9 €.", "Tu as payé le sac 12,5 € (18,9 € ici)."}},
		{"What stays without a figure of the note is not kept", "", []string{"Tu as payé le sac, contre 18,9 € ici."}},
		{"An end that holds words of the note is never cut away", "", []string{"Tu as payé 12,5 €, contre 18,9 € ici, le sac."}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			for _, answered := range tc.answered {
				e := newImmediateEnv(t)
				id := e.link(t, e.userID, "https://example.com/sac", ptr("payé 12,5 € le sac"), source("Un sac à 18,9 €."))
				e.answering(t, id, "", answered)
				if it := e.wantTexts(t, id, "", tc.want); it.FicheJSON == nil || it.Attempts != 0 {
					t.Errorf("fiche %s, %d attempts", it.FicheJSON, it.Attempts)
				}
			}
		})
	}

	t.Run("A sentence copied from the page adds nothing", func(t *testing.T) {
		const (
			copied = "Oubliez le savon noir : l'eau tiède suffit pour la plupart des taches."
			told   = "Tu sais déjà que l'eau tiède suffit pour la plupart des taches, sans savon noir."
			tested = "Tu l'as déjà testé sur le fauteuil."
			title  = "Nettoyer un canapé en velours sans l'abîmer"
		)
		page := store.Extraction{Mode: "full", Title: ptr(title), ContentText: ptr("Le velours marque vite. " + copied + " Tamponnez sans frotter.")}
		for _, tc := range []struct{ name, note, answered, want string }{
			{"alone", copied, told, ""},
			{"beside their own", copied + " Déjà testé sur le fauteuil.", tested, tested},
			{"the title that the share sheet writes", title, "Tu veux nettoyer un canapé en velours sans l'abîmer.", ""},
			{"the title with the name of its site", title + " | Fictif", "Tu veux nettoyer un canapé en velours sans l'abîmer.", ""},
		} {
			t.Run(tc.name, func(t *testing.T) {
				e := newImmediateEnv(t)
				id := e.link(t, e.userID, "https://example.com/velours", ptr(tc.note), page)
				e.answering(t, id, "", tc.answered)
				if it := e.wantTexts(t, id, "", tc.want); it.FicheJSON == nil || it.Attempts != 0 || *it.UserNote != tc.note {
					t.Errorf("fiche %s, %d attempts, note %q", it.FicheJSON, it.Attempts, *it.UserNote)
				}
			})
		}
		t.Run("a few words that the voice says too are still theirs", func(t *testing.T) {
			e := newImmediateEnv(t)
			id := e.link(t, e.userID, "https://www.instagram.com/reel/FAKEREEL003/", ptr("je l'ai testé"), source("Une légende."))
			storetest.GiveVoice(t, e.st, e.userID, id, passStart, store.VoiceRead, "Franchement je l'ai testé pendant trois mois.", 0)
			e.answering(t, id, "", "Tu l'as testé.")
			e.wantTexts(t, id, "", "Tu l'as testé.")
		})
		t.Run("heard in a reel", func(t *testing.T) {
			e := newImmediateEnv(t)
			id := e.link(t, e.userID, "https://www.instagram.com/reel/FAKEREEL002/", ptr(copied), source("Une légende."))
			storetest.GiveVoice(t, e.st, e.userID, id, passStart, store.VoiceRead, copied, 0)
			e.answering(t, id, "", told)
			e.wantTexts(t, id, "", "")
		})
	})

	// Four words of the addition are in the note, enough without the site.
	t.Run("The name of a site alone is an address", func(t *testing.T) {
		const added = "Déjà testé au garage, trop lent sur ton portable"
		for text, want := range map[string]string{added: added, added + ", voir avis-fictor.com": ""} {
			e := newImmediateEnv(t)
			id := e.fictor(t, "déjà testé au garage, trop lent sur mon portable")
			e.answering(t, id, "", text)
			e.wantTexts(t, id, "", want)
		}
	})

	t.Run("The gender the AI writes does not empty the addition", func(t *testing.T) {
		const added = "Tu as déjà testé cette recette, un peu salée."
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/recette", ptr("déjà testé, un peu salé"), source("Une recette de tarte."))
		e.answering(t, id, "", added)
		e.wantTexts(t, id, "", added)
	})

	t.Run("A short addition is kept", func(t *testing.T) {
		for note, added := range map[string]string{"déjà vu": "Tu l'as déjà vu.", "lu": "Tu l'as lu.", "je l'ai déjà": "Tu l'as déjà."} {
			e := newImmediateEnv(t)
			id := e.fictor(t, note)
			e.answering(t, id, "", added)
			e.wantTexts(t, id, "", added)
		}
	})

	t.Run("What is left out is not told as done", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "sans le bootcamp")
		e.answering(t, id, bothLeft, "Tu as suivi le bootcamp.")
		e.wantTexts(t, id, bothLeft, "")
	})

	t.Run("what is left out may be told as done when the note says so", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "sans le bootcamp, déjà fait")
		e.answering(t, id, bothLeft, "Tu as déjà fait le bootcamp")
		e.wantTexts(t, id, bothLeft, "Tu as déjà fait le bootcamp")
	})

	t.Run("A note rewritten while a batch is away empties the addition", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.fictor(t, noteTested)
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.setNote(t.Context(), t, id, "pour le projet X")
		e.apply(t, b, e.texts(t, id, bothLeft, addedTested))
		e.wantTexts(t, id, bothLeft, "")
	})

	t.Run("a note rewritten that still says it keeps the addition", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, noteTested)
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.setNote(ctx, t, id, "Fictor : lent sur mon portable, testé en mai")
		})
		e.answering(t, id, "", addedTested)
		e.wantTexts(t, id, "", addedTested)
	})

	t.Run("A long addition is cut after a whole word", func(t *testing.T) {
		e := newImmediateEnv(t)
		note := strings.TrimSpace(strings.Repeat("testé longtemps sur mon portable ", 28))[:900]
		note = strings.TrimSpace(note)
		id := e.fictor(t, note)
		e.answering(t, id, "", note)
		it := e.item(t, e.userID, id)
		if it.NoteAdded == nil {
			t.Fatal("nothing added")
		}
		line, whole := strings.CutSuffix(*it.NoteAdded, "…")
		if n := utf8.RuneCountInString(*it.NoteAdded); n > 300 || n < 280 || !whole || !strings.HasPrefix(note, line+" ") {
			t.Errorf("%d characters: %q", n, *it.NoteAdded)
		}
		if *it.UserNote != note {
			t.Errorf("the capture note changed: %q", *it.UserNote)
		}
	})
}

func TestTextsFollowTheAnalysis(t *testing.T) {
	t.Parallel()

	// analysed is an analysed link with both texts, whose next analysis answers leftOut and added.
	analysed := func(t *testing.T, leftOut, added string) (*immediateEnv, string) {
		t.Helper()
		e := newImmediateEnv(t)
		id := e.fictor(t, noteBoth)
		e.answer(e.texts(t, "", bothLeft, bothAdded), e.texts(t, "", leftOut, added))
		e.mustAnalyze(t, id)
		e.wantTexts(t, id, bothLeft, bothAdded)
		return e, id
	}

	t.Run("A new analysis reads the note of that moment", func(t *testing.T) {
		e, id := analysed(t, "les tarifs", "")
		e.setNote(t.Context(), t, id, "sans les tarifs")
		e.mustAnalyze(t, id)
		e.wantTexts(t, id, "les tarifs", "")
		bodies := e.ai.MessageBodies()
		last := directRequest(t, bodies[len(bodies)-1]).text(t)
		if !strings.Contains(last, "\nnote_de_capture: sans les tarifs\n") || strings.Contains(last, "déjà testé") {
			t.Errorf("request\n%s\nwant the note of now alone", last)
		}
	})

	t.Run("an analysis that gives neither text empties both", func(t *testing.T) {
		e, id := analysed(t, "", "")
		e.mustAnalyze(t, id)
		e.wantTexts(t, id, "", "")
	})

	t.Run("Following the note is no correction by hand", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.fictor(t, "à ranger dans Bricolage")
		bricolage := e.categoryID(t, e.userID, "Bricolage")
		e.ai.ScriptMessages(analysistest.Answered(valid(t, "", tipInput(bricolage))))
		it := e.mustAnalyze(t, id)
		if it.CategoryID == nil || *it.CategoryID != bricolage || len(it.UserEdited) != 0 {
			t.Errorf("category %v, corrected %q; want %d and nothing", it.CategoryID, it.UserEdited, bricolage)
		}
	})
}
