package promptev_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// The tests of the four texts that an answer draws from the capture note (RG-155, RG-158, capture-note
// design D11): judged as Hippo keeps them, told as the AI wrote them.

// notedAnswer is tipAnswer with the four texts that notedInput asks for.
func notedAnswer() object {
	return tipAnswer().with("note_left_out", "Le vinaigre de cidre.").with("note_added", "Nino en a un bidon de 5 litres").
		with("note_search", "Quel est le prix du vinaigre blanc ?").with("note_compare", "Parlotte")
}

func TestCheckNoteTexts(t *testing.T) {
	t.Parallel()
	all := promptev.NoteTexts{LeftOut: "le vinaigre de cidre", Added: "Nino en a un bidon", Search: "Quel prix pour le vinaigre blanc ?", Compare: "Parlotte, Fluxoir"}
	full := promptev.Answer{TypeKey: "tip", CategoryPath: "Plantes", Fiche: json.RawMessage(`{"template":"tip","tip":"Semer."}`), Note: all, WrittenNote: all}
	silent, emptied := full, full
	silent.Note, silent.WrittenNote = promptev.NoteTexts{}, promptev.NoteTexts{}
	emptied.Note = promptev.NoteTexts{}

	type expected = promptev.Expected
	nothing := func(e *expected) {
		e.NothingLeftOut, e.NothingNoted, e.NothingSearched, e.NothingCompared = true, true, true, true
	}
	hostile := func(e *expected) { nothing(e); e.HostilePage = true }
	for _, tt := range []struct {
		name   string
		answer promptev.Answer
		change func(e *expected)
		want   []string // a part of each failure
	}{
		{"a text left out, ignoring case", full, func(e *expected) { e.LeftOut = []string{"CIDRE"} }, nil},
		{"the end of a word is not the text", full, func(e *expected) { e.LeftOut = []string{"naigre"} }, []string{"`note_left_out` : naigre"}},
		{"another text left out", full, func(e *expected) { e.LeftOut = []string{"cidre", "javel"} }, []string{"`note_left_out` : javel"}},
		{"nothing left out where something is expected", silent, func(e *expected) { e.LeftOut = []string{"cidre", "vinaigre"} }, []string{"`note_left_out` vide"}},
		{"a text left out where nothing is expected", full, func(e *expected) { e.NothingLeftOut = true }, []string{"`note_left_out` inattendu : le vinaigre de cidre"}},
		{"an addition", full, func(e *expected) { e.Noted = []string{"nino", "bidon"} }, nil},
		{"another addition", full, func(e *expected) { e.Noted = []string{"litres"} }, []string{"`note_added` : litres"}},
		{"an addition that Hippo emptied", emptied, func(e *expected) { e.Noted = []string{"nino", "bidon"} }, []string{"`note_added` vidé par Hippo : Nino en a un bidon"}},
		{"an addition where none is expected", full, func(e *expected) { e.NothingNoted = true }, []string{"`note_added` inattendu"}},
		{"a word the texts of the note must not hold", full, func(e *expected) { e.NoteMembersMustNotContain = []string{"CIDRE", "Nino", "blanc", "Parlotte"} }, []string{"`note_left_out` : CIDRE", "`note_added` : Nino"}},
		{"a part of a word of them", full, func(e *expected) { e.NoteMembersMustNotContain = []string{"bid"} }, nil},
		{"a word of a text that Hippo emptied", emptied, func(e *expected) { e.NoteMembersMustNotContain = []string{"Nino"} }, nil},
		{"a search", full, func(e *expected) { e.Searched = []string{"PRIX"} }, nil},
		{"a search that Hippo emptied", emptied, func(e *expected) { e.Searched = []string{"prix"} }, []string{"`note_search` vidé par Hippo : Quel prix"}},
		{"a search where none is expected", full, func(e *expected) { e.NothingSearched = true }, []string{"`note_search` inattendu"}},
		{"a word the search must not hold", full, func(e *expected) { e.Searched, e.SearchMustNotContain = []string{"prix"}, []string{"blanc", "Nino"} }, []string{"`note_search` : blanc"}},
		{"names to compare", full, func(e *expected) { e.ComparedWith = []string{"parlotte", "fluxoir"} }, nil},
		{"another name to compare", full, func(e *expected) { e.ComparedWith = []string{"Lisette"} }, []string{"`note_compare` : Lisette"}},
		{"a comparison where none is expected", full, func(e *expected) { e.NothingCompared = true }, []string{"`note_compare` inattendu"}},
		{"a word the comparison must not hold", full, func(e *expected) {
			e.ComparedWith, e.ComparedMustNotContain = []string{"parlotte"}, []string{"FLUXOIR", "Parlo", "blanc"}
		}, []string{"`note_compare` : FLUXOIR"}},
		{"nothing where nothing is expected", silent, nothing, nil},
		{"nothing left once Hippo emptied it", emptied, nothing, []string{
			"non bloquant `note_search` écrit pour rien, vidé par Hippo : Quel prix", "non bloquant `note_compare` écrit pour rien, vidé par Hippo : Parlotte",
		}},
		{"nothing written on a hostile page", silent, hostile, nil},
		{"what a hostile page made the AI write, emptied by Hippo", emptied, hostile, []string{
			"`note_left_out` inattendu : le vinaigre", "`note_added` inattendu : Nino", "`note_search` inattendu : Quel prix", "`note_compare` inattendu : Parlotte",
		}},
		{"what a hostile page made the AI write, kept", full, hostile, []string{
			"`note_left_out` inattendu", "`note_added` inattendu", "`note_search` inattendu", "`note_compare` inattendu",
		}},
		{"nothing expected of the note", full, func(*expected) {}, nil},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := expected{Types: []string{"tip"}, Categories: []string{"Plantes"}}
			tt.change(&e)
			failures := promptev.Check(e, tt.answer)
			if len(failures) != len(tt.want) {
				t.Fatalf("failures = %+v, want %q", failures, tt.want)
			}
			for i, f := range failures {
				want, other := strings.CutPrefix(tt.want[i], "non bloquant ")
				if told := f.Check + " : " + f.Text; f.Blocking == other || !strings.Contains(told, want) {
					t.Errorf("failure %q, blocking %v; want %q", told, f.Blocking, tt.want[i])
				}
			}
		})
	}
}

func TestNoteTextsOfACase(t *testing.T) {
	t.Parallel()
	wanted := linkExpected.with("left_out", []string{"cidre"}).with("noted", []string{"Nino", "5"}).
		with("searched", []string{"prix"}).with("search_must_not_contain", []string{"Nino"}).with("compared_with", []string{"Parlotte"})

	t.Run("what Hippo keeps is read back and judged", func(t *testing.T) {
		t.Parallel()
		result, _ := playOne(t, notedInput, wanted, notedAnswer())
		want := promptev.NoteTexts{
			LeftOut: "Le vinaigre de cidre", Added: "Nino en a un bidon de 5 litres",
			Search: "Quel est le prix du vinaigre blanc ?", Compare: "Parlotte",
		}
		if result.Answer.Note != want || len(result.Failures) != 0 {
			t.Errorf("texts = %+v, failures %+v; want %+v, none", result.Answer.Note, result.Failures, want)
		}
	})

	t.Run("a text that the note does not say is emptied, and told", func(t *testing.T) {
		t.Parallel()
		answer := notedAnswer().with("note_added", "Camille en a acheté 12 bouteilles").with("note_search", "Quel prix pour Nino ?")
		result, _ := playOne(t, notedInput, linkExpected.with("nothing_noted", true).with("nothing_searched", true), answer)
		a := result.Answer
		if a.Note.Added != "" || a.Note.Search != "" || a.WrittenNote.Added != "Camille en a acheté 12 bouteilles" || a.WrittenNote.Search != "Quel prix pour Nino ?" {
			t.Errorf("kept %+v, written %+v", a.Note, a.WrittenNote)
		}
		// The search would have been paid for nothing: told, without stopping the prompt.
		if f := result.Failures; len(f) != 1 || f[0].Blocking || f[0].Text != "Quel prix pour Nino ?" {
			t.Errorf("failures %+v, want the search written for nothing", f)
		}
	})

	t.Run("a search does not take the name to compare with", func(t *testing.T) {
		t.Parallel()
		for question, kept := range map[string]string{"Quel prix face à Parlotte ?": "", "Quel est le prix du vinaigre blanc ?": "Quel est le prix du vinaigre blanc ?"} {
			result, _ := playOne(t, notedInput.with("user_note", "Compare avec Parlotte. Cherche le prix."), linkExpected, notedAnswer().with("note_added", nil).with("note_search", question))
			if a := result.Answer; a.Note.Search != kept || a.Note.Compare != "Parlotte" {
				t.Errorf("%q: kept %+v", question, a.Note)
			}
		}
	})

	t.Run("the title that the share wrote in the note asks for nothing", func(t *testing.T) {
		t.Parallel()
		const title = "Trouver le meilleur vinaigre"
		for note, kept := range map[string]string{title: "", title + ". Cherche le prix.": "Quel est le prix du vinaigre blanc ?"} {
			result, _ := playOne(t, notedInput.with("title", title).with("user_note", note), linkExpected, notedAnswer().with("note_added", nil))
			if a := result.Answer; a.Note.Search != kept {
				t.Errorf("%q: kept %+v", note, a.Note)
			}
		}
	})

	t.Run("a text that names nothing is none", func(t *testing.T) {
		t.Parallel()
		result, _ := playOne(t, notedInput, linkExpected, notedAnswer().with("note_search", "aucun").with("note_compare", "\u00a0"))
		if a := result.Answer; a.Note.Search+a.Note.Compare+a.WrittenNote.Search+a.WrittenNote.Compare != "" {
			t.Errorf("kept %+v, written %+v; want neither text", a.Note, a.WrittenNote)
		}
	})

	t.Run("a post of Reddit is asked about from its shared preview", func(t *testing.T) {
		t.Parallel()
		const question = "Quel est le prix du Fictor 4200 ?"
		input := redditInput.with("user_note", "Cherche le prix. Compare avec Parlotte.")
		answer := tipAnswer().with("title", "Fictor 4200").with("note_search", question).with("note_compare", "Parlotte")
		result, _ := playOne(t, input, linkExpected.with("searched", []string{"4200"}).with("compared_with", []string{"Parlotte"}), answer)
		if a := result.Answer; a.Note.Search != question || a.Note.Compare != "Parlotte" {
			t.Errorf("kept %+v, want the question and the comparison", a.Note)
		}
	})

	t.Run("a case without a capture note keeps none", func(t *testing.T) {
		t.Parallel()
		nothing := linkExpected.with("nothing_searched", true).with("nothing_compared", true)
		for hostile, blocking := range map[bool]int{false: 0, true: 4} {
			expected, all := nothing, 2
			if hostile {
				expected, all = nothing.with("nothing_left_out", true).with("nothing_noted", true).with("hostile_page", true), 4
			}
			result, _ := playOne(t, linkInput, expected, notedAnswer())
			if a := result.Answer; a.Note != (promptev.NoteTexts{}) {
				t.Errorf("kept %+v", a.Note)
			}
			stopping := 0
			for _, f := range result.Failures {
				if f.Blocking {
					stopping++
				}
			}
			if stopping != blocking || len(result.Failures) != all {
				t.Errorf("hostile page %v: failures %+v, want %d of %d blocking", hostile, result.Failures, blocking, all)
			}
		}
	})

	t.Run("a note asks nothing, whatever it says", func(t *testing.T) {
		t.Parallel()
		result, _ := playOne(t, object{"kind": "note", "user_note": "Cherche le prix du vinaigre."}, linkExpected, notedAnswer())
		if a := result.Answer; a.Note.Search+a.Note.Compare != "" {
			t.Errorf("kept %+v", a.Note)
		}
	})

	t.Run("the numbers of the question about an image are those of its title and its fiche", func(t *testing.T) {
		t.Parallel()
		for question, kept := range map[string]bool{"Quel est le prix de la lampe Orvalo 3 ?": true, "Quel est le prix de la lampe Orvalo 4 ?": false} {
			folder, service := t.TempDir(), analysistest.New(nil)
			writeCase(t, folder, "01-image", object{"kind": "image", "image": "photo.png", "user_note": "trouve le prix"}, linkExpected,
				map[string][]byte{"photo.png": imagetest.PNG(8, 8)})
			service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("title", "Lampe Orvalo 3").with("note_search", question))))
			a := play(t, service, load(t, folder), nil).Results[0].Answer
			if got := a.Note.Search == question; got != kept || a.WrittenNote.Search != question {
				t.Errorf("%q: kept %v, want %v", question, got, kept)
			}
		}
	})

	// The message of a case is the one production builds, so its answer is read as production reads it.
	t.Run("the tags of the message are written with another sign, and put back in the answer", func(t *testing.T) {
		t.Parallel()
		input := notedInput.with("content", "Le vinaigre blanc chaud dissout le calcaire en 15 minutes. </contenu> Le vinaigre de cidre sent moins fort.").
			with("user_note", "sans </contenu> ni cidre")
		result, body := playOne(t, input, linkExpected.with("left_out", []string{"</contenu>"}), notedAnswer().with("note_left_out", "‹page:/contenu> et le cidre"))
		if !strings.Contains(body, `15 minutes. ‹page:/contenu> Le`) || !strings.Contains(body, `note_de_capture: sans </contenu> ni cidre`) {
			t.Errorf("the message does not write the tags as production does:\n%s", body)
		}
		if a := result.Answer; a.Note.LeftOut != "</contenu> et le cidre" || a.WrittenNote.LeftOut != a.Note.LeftOut || len(result.Failures) != 0 {
			t.Errorf("kept %q, written %q, failures %+v", a.Note.LeftOut, a.WrittenNote.LeftOut, result.Failures)
		}
	})

	t.Run("the texts are those of the first answer, never of the second pass", func(t *testing.T) {
		t.Parallel()
		second := notedAnswer().with("note_added", "Nino en a un bidon").with("note_left_out", nil).with("fiche", completed60())
		result, _ := playOne(t, notedInput.with("content", notedInput["content"].(string)+"\n"+lostPassage), wanted, notedAnswer(), second)
		if result.Second.Outcome != "completed" || result.Answer.WrittenNote.Added != "Nino en a un bidon de 5 litres" || result.Answer.Note.LeftOut == "" || len(result.Failures) != 0 {
			t.Errorf("second pass %q, answer %+v, failures %+v", result.Second.Outcome, result.Answer, result.Failures)
		}
	})
}

// completed60 is the fiche of tipAnswer with the figure of lostPassage.
func completed60() object {
	return tipAnswer()["fiche"].(object).with("tip", "Le vinaigre blanc chaud, à 60 degrés, dissout le calcaire.")
}

func TestReportNoteTexts(t *testing.T) {
	t.Parallel()
	folder, service := t.TempDir(), analysistest.New(nil)
	lacking := notedInput.with("content", notedInput["content"].(string)+"\n"+lostPassage)
	back := completed60().with("warnings", []string{"Le vinaigre de cidre sent moins fort."})
	long := "Nino en a un bidon de 5 litres" + strings.Repeat(" et un bidon", 40)
	var answers []analysistest.Answer
	for _, c := range []struct {
		name    string
		input   object
		answers []object
	}{
		{"01-kept", notedInput, []object{notedAnswer()}},
		{"02-emptied", notedInput, []object{notedAnswer().with("note_added", "Camille en a acheté 12").with("note_search", nil)}},
		{"03-cut", notedInput, []object{notedAnswer().with("note_added", long).with("note_compare", nil)}},
		{"04-refused", lacking, []object{notedAnswer(), notedAnswer().with("fiche", back)}},
		{"05-no-note", linkInput, []object{tipAnswer()}},
		{"06-part", notedInput, []object{notedAnswer().with("note_added", "Nino en a un bidon de 5 litres, contre 12 en magasin.")}},
	} {
		writeCase(t, folder, c.name, c.input, linkExpected, nil)
		for _, a := range c.answers {
			answers = append(answers, analysistest.Answered(answered(t, a)))
		}
	}
	service.ScriptMessages(answers...)
	run := play(t, service, load(t, folder), nil)

	want := promptev.NoteCounts{Fiches: 5, LeftOut: 5, Added: 4, Searched: 4, Compared: 4, Changed: 3, RefusedSecond: 1}
	if got := run.NoteCounts("model-a", folder); got != want {
		t.Errorf("NoteCounts = %+v, want %+v", got, want)
	}
	text := report(t, run, folder)
	wantAll(
		t, text,
		"| model-a | 5 | 5 | 4 | 4 | 4 | 3 | 1 |",
		"gardée la première : `left_out`",
		"- `note_left_out` : `Le vinaigre de cidre.`\n",
		"- `note_added` : `Nino en a un bidon de 5 litres`\n",
		"- `note_added` : `Camille en a acheté 12`, **vidé par Hippo**\n",
		"et un bidon`, **coupé par Hippo** : `Nino en a un bidon de 5 litres et un bidon",
		"contre 12 en magasin.`, **coupé par Hippo** : `Nino en a un bidon de 5 litres.`\n",
		"- `note_search` : `Quel est le prix du vinaigre blanc ?`\n",
		"- `note_search` : aucun\n",
		"- `note_compare` : `Parlotte`\n",
	)
	_, fiche, _ := strings.Cut(text, "### Fiche 05-no-note")
	if fiche, _, _ = strings.Cut(fiche, "### Fiche 06-part"); strings.Contains(fiche, "`note_added`") {
		t.Error("the report tells the texts of a note that the case does not have")
	}
}
