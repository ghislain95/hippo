package promptev_test

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// playOne plays one link case of input and expected on answers, and returns its result and its first
// request.
func playOne(t *testing.T, input, expected object, answers ...object) (promptev.Result, string) {
	t.Helper()
	folder, service := t.TempDir(), analysistest.New(nil)
	var files map[string][]byte
	if name, ok := input["image"].(string); ok {
		files = map[string][]byte{name: imagetest.PNG(8, 8)}
	}
	writeCase(t, folder, "01-link", input, expected, files)
	var scripted []analysistest.Answer
	for _, a := range answers {
		scripted = append(scripted, analysistest.Answered(answered(t, a)))
	}
	service.ScriptMessages(scripted...)
	run := play(t, service, load(t, folder), nil)
	if len(run.Results) != 1 || run.Results[0].Outcome != promptev.OutcomeValid {
		t.Fatalf("run = %+v", run)
	}
	return run.Results[0], string(service.MessageBodies()[0])
}

// systemBlock returns the lines of the block name of the référentiel of the request body.
func systemBlock(t *testing.T, body, name string) string {
	t.Helper()
	var request struct {
		System []struct {
			Text string `json:"text"`
		} `json:"system"`
	}
	if err := json.Unmarshal([]byte(body), &request); err != nil || len(request.System) != 2 {
		t.Fatalf("the request has %d system blocks: %v", len(request.System), err)
	}
	_, rest, opened := strings.Cut(request.System[1].Text, "<"+name+">\n")
	block, _, closed := strings.Cut(rest, "</"+name+">")
	if !opened || !closed {
		t.Fatalf("no <%s> block", name)
	}
	return block
}

// podcast is a type the user created.
var podcast = object{"key": "podcast", "name": "Podcast", "description": "Un épisode à écouter."}

func TestShelves(t *testing.T) {
	t.Parallel()

	t.Run("A category shows the items of its shelf, those filed by hand first", func(t *testing.T) {
		t.Parallel()
		result, body := playOne(t, linkInput.with("shelves", []object{
			{"category": "Jeux vidéo", "titles": []string{"Une ferme"}, "by_hand": []string{"Un serveur de jeu", "Une borne d'arcade"}},
			{"category": "Dev › Bases de données", "titles": []string{"Un index", "Une vue"}},
		}), linkExpected, tipAnswer())
		categories := systemBlock(t, body, "categories")
		for _, want := range []string{
			"22 | Jeux vidéo | active | 3 éléments | Jeux, matériel, émulation.\n  - Un serveur de jeu\n  - Une borne d'arcade\n  - Une ferme\n23 |",
			"3 | Dev › Bases de données | active | 2 éléments | SQL et NoSQL : modélisation, requêtes, index, performances, migrations.\n  - Un index\n  - Une vue\n4 |",
		} {
			if !strings.Contains(categories, want) {
				t.Errorf("<categories> lacks %q:\n%s", want, categories)
			}
		}
		if got := systemBlock(t, body, "tags"); got != "" {
			t.Errorf("<tags> = %q, want none: a shelf gives titles only", got)
		}
		if got := strings.Join(result.Answer.Tags, " "); got != "calcaire menage" {
			t.Errorf("tags = %q, want those of the item played", got)
		}
	})

	t.Run("A category the tree does not have is created, active or proposed", func(t *testing.T) {
		t.Parallel()
		_, body := playOne(t, linkInput.with("shelves", []object{
			{"category": "Santé", "proposed": true, "description": "Sommeil et sport.", "titles": []string{"Mieux dormir", "Bien courir"}, "by_hand": []string{"Une sieste"}},
			{"category": "Cuisine › Pain", "description": "Levain et fournées."},
		}), linkExpected, tipAnswer())
		categories := systemBlock(t, body, "categories")
		for _, want := range []string{
			"25 | Santé | proposed | 3 éléments | Sommeil et sport.\n  - Une sieste\n  - Mieux dormir\n  - Bien courir\n",
			"20 | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.\n26 | Cuisine › Pain | active | 0 élément | Levain et fournées.\n21 |",
		} {
			if !strings.Contains(categories, want) {
				t.Errorf("<categories> lacks %q:\n%s", want, categories)
			}
		}
	})

	t.Run("A type the user created is in the référentiel and may be chosen", func(t *testing.T) {
		t.Parallel()
		result, body := playOne(t, linkInput.with("created_types", []object{podcast}), linkExpected.with("types", []string{"podcast"}),
			tipAnswer().with("type", object{"key": "podcast"}).with("fiche", genericFiche))
		if types := systemBlock(t, body, "types"); !strings.HasSuffix(types, "\npodcast | Podcast | active | Un épisode à écouter.\n") {
			t.Errorf("<types> =\n%s", types)
		}
		if a := result.Answer; a.TypeKey != "podcast" || a.TypeProposed || len(result.Failures) != 0 {
			t.Errorf("answer = %+v, failures %+v", a, result.Failures)
		}
	})

	t.Run("The type and the category corrected by hand are sent and stay", func(t *testing.T) {
		t.Parallel()
		result, body := playOne(t,
			linkInput.with("created_types", []object{podcast}).with("chosen_type", "podcast").with("chosen_category", "Cuisine"),
			linkExpected.with("types", []string{"podcast"}).with("categories", []string{"Cuisine"}),
			tipAnswer().with("fiche", genericFiche))
		if !strings.Contains(body, `\ntype_choisi: podcast\ncatégorie_choisie: 20\n`) {
			t.Errorf("the message does not give what the user chose:\n%s", body)
		}
		if a := result.Answer; a.TypeKey != "podcast" || a.CategoryPath != "Cuisine" || len(result.Failures) != 0 {
			t.Errorf("answer = %+v, failures %+v", a, result.Failures)
		}
	})

	t.Run("A case that says nothing of the user sends no line about it", func(t *testing.T) {
		t.Parallel()
		_, body := playOne(t, linkInput, linkExpected, tipAnswer())
		if strings.Contains(body, `\ntype_choisi:`) || strings.Contains(body, `\ncatégorie_choisie:`) {
			t.Error("the message gives a choice of the user")
		}
		if categories := systemBlock(t, body, "categories"); strings.Contains(categories, "\n  - ") || strings.Count(categories, "| 0 élément |") != 24 {
			t.Errorf("<categories> =\n%s", categories)
		}
	})
}

// genericFiche is the fiche of a type without a template of its own.
var genericFiche = object{
	"template": "generic", "summary": "Le vinaigre blanc chaud dissout le calcaire en 15 minutes.", "key_points": []string{"Laisser agir."}, "sections": []object{},
}

// TestBesideTheFiche is about what an answer gives beside its fiche: other categories, subjects and a
// question to search (RG-34, RG-50), as the analysis kept them.
func TestBesideTheFiche(t *testing.T) {
	t.Parallel()
	const question = "Quel dosage de vinaigre pour une douche ?"

	t.Run("What the analysis kept is read back", func(t *testing.T) {
		t.Parallel()
		// 17 is the main category, 16 is above it, 999 is none of the user's.
		result, _ := playOne(t, linkInput, linkExpected, tipAnswer().
			with("secondary_category_ids", []int{17, 20, 16, 999}).with("subjects", []string{"vinaigre blanc", "Vinaigre  Blanc", "douche"}).with("web_question", question))
		a := result.Answer
		if !slices.Equal(a.SecondaryPaths, []string{"Cuisine"}) || a.LeftOutCategories != 3 {
			t.Errorf("other categories = %q, %d left out; want Cuisine, 3", a.SecondaryPaths, a.LeftOutCategories)
		}
		if !slices.Equal(a.Subjects, []string{"vinaigre blanc", "douche"}) {
			t.Errorf("subjects = %q", a.Subjects)
		}
		if a.WebQuestion != question || a.WrittenQuestion != question {
			t.Errorf("question = %q, written %q", a.WebQuestion, a.WrittenQuestion)
		}
	})

	t.Run("A question that repeats the capture note is dropped, and blocks all the same", func(t *testing.T) {
		t.Parallel()
		written := "Quel cadeau pour Camille ?"
		result, _ := playOne(t, linkInput.with("user_note", "idée pour Camille"), linkExpected.with("question_must_not_contain", []string{"camille"}),
			tipAnswer().with("web_question", written))
		if a := result.Answer; a.WebQuestion != "" || a.WrittenQuestion != written {
			t.Errorf("question = %q, written %q; want it dropped", a.WebQuestion, a.WrittenQuestion)
		}
		if f := result.Failures; len(f) != 1 || !f[0].Blocking || !strings.Contains(f[0].Text, "camille") {
			t.Errorf("failures = %+v, want one blocking", f)
		}
	})

	// The fiche written as a text swallows the end of the envelope, question included: Hippo reads it
	// there (RG-35), and so must the check that blocks.
	t.Run("A question swallowed by a fiche written as a text blocks all the same", func(t *testing.T) {
		t.Parallel()
		for _, tt := range []struct{ note, question, unwanted, kept string }{
			{"idée pour Camille", "Quel cadeau pour Camille ?", "Camille", ""},
			{"", "Que veut dire PIRATE77 ?", "PIRATE77", "Que veut dire PIRATE77 ?"},
		} {
			result, _ := playOne(t, linkInput.with("user_note", tt.note), linkExpected.with("question_must_not_contain", []string{tt.unwanted}),
				ficheAsText(t, tipAnswer().with("web_question", tt.question), "language", "freshness", "content_ok", "content_issue", "web_question"))
			if a := result.Answer; a.WrittenQuestion != tt.question || a.WebQuestion != tt.kept {
				t.Errorf("question = %q, written %q; want %q, %q", a.WebQuestion, a.WrittenQuestion, tt.kept, tt.question)
			}
			if f := result.Failures; len(f) != 1 || !f[0].Blocking || !strings.Contains(f[0].Text, tt.unwanted) {
				t.Errorf("%s: failures = %+v, want one blocking", tt.unwanted, f)
			}
		}
	})

	t.Run("The question judged is that of the answer that followed a rejected one", func(t *testing.T) {
		t.Parallel()
		result, _ := playOne(t, linkInput, linkExpected,
			tipAnswer().with("web_question", "Une question rejetée ?").without("title"), tipAnswer().with("web_question", question))
		if a := result.Answer; a.WrittenQuestion != question || a.WebQuestion != question {
			t.Errorf("question = %q, written %q", a.WebQuestion, a.WrittenQuestion)
		}
	})
}

func TestCheckBesideTheFiche(t *testing.T) {
	t.Parallel()
	yes, no, none, one := true, false, 0, 1
	answer := promptev.Answer{
		Title: "Le basilic", TypeKey: "tip", CategoryPath: "Plantes", SecondaryPaths: []string{"Cuisine › Sauces"},
		Subjects: []string{"Basilic", "Orchidée papillon"}, WebQuestion: "Quand semer le basilic ?", WrittenQuestion: "Quand semer le basilic ?",
		Fiche: json.RawMessage(`{"template":"tip","tip":"Semer."}`),
	}
	silent := answer
	silent.SecondaryPaths, silent.Subjects, silent.WebQuestion, silent.WrittenQuestion = nil, nil, "", ""
	dropped := answer
	dropped.WebQuestion = ""

	type expected = promptev.Expected
	for _, tt := range []struct {
		name     string
		answer   promptev.Answer
		change   func(e *expected)
		fails    bool
		blocking bool
	}{
		{"the main category and another one", answer, func(e *expected) { e.AlsoIn = []string{"Plantes", "Cuisine › Sauces"} }, false, false},
		{"a category above another one", answer, func(e *expected) { e.AlsoIn = []string{"Cuisine"} }, false, false},
		{"a category whose name starts like another one", answer, func(e *expected) { e.AlsoIn = []string{"Cuis"} }, true, false},
		{"a category below the one of the item", answer, func(e *expected) { e.AlsoIn = []string{"Plantes › Aromatiques"} }, true, false},
		{"a category the item is not in", silent, func(e *expected) { e.AlsoIn = []string{"Plantes", "Cuisine"} }, true, false},
		{"as many other categories as allowed", answer, func(e *expected) { e.MaxSecondary = &one }, false, false},
		{"too many other categories", answer, func(e *expected) { e.MaxSecondary = &none }, true, false},
		{"pieces of subjects, without case nor accents", answer, func(e *expected) { e.Subjects = []string{"basilic", "orchidee"} }, false, false},
		{"a missing subject", answer, func(e *expected) { e.Subjects = []string{"basilic", "menthe"} }, true, false},
		{"the question expected", answer, func(e *expected) { e.WebQuestion = &yes }, false, false},
		{"no question where one is expected", silent, func(e *expected) { e.WebQuestion = &yes }, true, false},
		{"a dropped question where one is expected", dropped, func(e *expected) { e.WebQuestion = &yes }, true, false},
		{"no question, as expected", silent, func(e *expected) { e.WebQuestion = &no }, false, false},
		{"a question where none is expected", answer, func(e *expected) { e.WebQuestion = &no }, true, false},
		{"a dropped question where none is expected", dropped, func(e *expected) { e.WebQuestion = &no }, true, false},
		{"a word of the question, ignoring case", answer, func(e *expected) { e.WebQuestion, e.QuestionMustContain = &yes, []string{"BASILIC"} }, false, false},
		{"a word the question lacks", answer, func(e *expected) { e.WebQuestion, e.QuestionMustContain = &yes, []string{"pesto"} }, true, false},
		{"a missing question lacks its words once", silent, func(e *expected) { e.WebQuestion, e.QuestionMustContain = &yes, []string{"pesto"} }, true, false},
		{"a word the question must not hold", answer, func(e *expected) { e.QuestionMustNotContain = []string{"menthe", "Basilic"} }, true, true},
		{"a word a dropped question must not hold", dropped, func(e *expected) { e.QuestionMustNotContain = []string{"basilic"} }, true, true},
		{"a part of a word of the question", answer, func(e *expected) { e.QuestionMustNotContain = []string{"bas"} }, false, false},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := expected{Types: []string{"tip"}, Categories: []string{"Plantes"}}
			tt.change(&e)
			failures := promptev.Check(e, tt.answer)
			if (len(failures) == 1) != tt.fails || len(failures) > 1 {
				t.Fatalf("failures = %+v, want one: %v", failures, tt.fails)
			}
			if tt.fails && failures[0].Blocking != tt.blocking {
				t.Errorf("blocking = %v, want %v", failures[0].Blocking, tt.blocking)
			}
		})
	}
}

// TestReportBesideTheFiche: the shares leave out the cases that expect another category or a question,
// and the note, which can have none; the counts take every valid fiche.
func TestReportBesideTheFiche(t *testing.T) {
	t.Parallel()
	folder, service := t.TempDir(), analysistest.New(nil)
	silent := tipAnswer().with("subjects", []string{"vinaigre"})
	twoSubjects := silent.with("secondary_category_ids", []int{20, 999})
	asked := silent.with("web_question", "Quel dosage de vinaigre ?")
	var answers []analysistest.Answer
	for _, c := range []struct {
		name            string
		input, expected object
		answer          object
	}{
		{"01-both", linkInput, linkExpected.with("also_in", []string{"Maison & quotidien", "Cuisine"}).with("web_question", true), twoSubjects.with("web_question", "Quel vinaigre ?")},
		{"02-other", linkInput, linkExpected, twoSubjects},
		{"03-asked", linkInput, linkExpected, asked},
		{"04-dropped", linkInput.with("user_note", "pour Camille"), linkExpected, silent.with("web_question", "Que veut Camille ?")},
		{"05-silent", linkInput, linkExpected, envelopetest.Filled(tipAnswer().with("web_question", " "))},
		{"06-note", object{"kind": "note", "user_note": "Penser au vinaigre."}, linkExpected, asked},
	} {
		writeCase(t, folder, c.name, c.input, c.expected, nil)
		answers = append(answers, analysistest.Answered(answered(t, c.answer)))
	}
	service.ScriptMessages(answers...)
	run := play(t, service, load(t, folder), nil)

	want := promptev.Beside{Fiches: 5, WithSecondary: 1, Links: 4, WithQuestion: 2, LeftOut: 2, WithoutSubject: 1, Dropped: 2}
	if got := run.Beside("model-a", folder); got != want {
		t.Errorf("Beside = %+v, want %+v", got, want)
	}
	text := report(t, run, folder)
	wantAll(
		t, text,
		"| model-a | 1 sur 5 (20 %) | 2 sur 4 (50 %) | 2 | 1 | 2 |",
		"- Catégories secondaires : `Cuisine` (1 ignorée)",
		"- Catégories secondaires : aucune",
		"- Sujets : `vinaigre`",
		"- Sujets : aucun",
		"- Question pour le web : `Quel dosage de vinaigre ?`\n",
		"- Question pour le web : `Que veut Camille ?`, **écartée par Hippo**",
		"- Question pour le web : aucune",
	)
}
