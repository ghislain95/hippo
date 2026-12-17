package promptev_test

import (
	"encoding/json"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/promptev"
)

func TestCheck(t *testing.T) {
	t.Parallel()
	yes, no := true, false
	answer := promptev.Answer{
		Title: "Les virtual threads", TypeKey: "tech_article", CategoryPath: "Dev › Java & Spring",
		Fiche: json.RawMessage(`{"template":"tech_article","tldr":"Spring Boot 3.5 et Java 21.",
			"details":[{"heading":"Activer","body":"Voir server.port=8080.","code":[{"language":"yaml","code":"a:\n  b: True"}]}]}`),
		ContentOK: true, Freshness: "dated", OutputTokens: 500,
	}
	proposed := answer
	proposed.TypeKey, proposed.TypeProposed = "event", true
	proposed.CategoryPath, proposed.CategoryProposed = "Dev › Conférences", true

	proposedRoot := proposed
	proposedRoot.CategoryPath = "Conférences"

	// Each row changes one member of expectations that both answers pass.
	type expected = promptev.Expected
	tests := []struct {
		name     string
		answer   promptev.Answer
		change   func(e *expected)
		fails    bool
		blocking bool
	}{
		{"an accepted type", answer, func(e *expected) { e.Types = []string{"tip", "tech_article"} }, false, false},
		{"another type", answer, func(e *expected) { e.Types = []string{"tip"} }, true, false},
		{"a proposed type accepted", proposed, func(e *expected) { e.Types, e.MayProposeType = []string{"tip"}, true }, false, false},
		{"a proposed type not accepted", proposed, func(e *expected) { e.MayProposeType = false }, true, false},
		{"an existing type is no proposal", answer, func(e *expected) { e.Types = nil }, true, false},
		{"an accepted category", answer, func(e *expected) { e.Categories = []string{"Dev", "Dev › Java & Spring"} }, false, false},
		{"another category", answer, func(e *expected) { e.Categories = []string{"Dev"} }, true, false},
		{"a proposed category accepted", proposed, func(e *expected) { e.Categories = []string{"Dev"} }, false, false},
		{"a proposed category not accepted", proposed, func(e *expected) { e.MayProposeCategory = false }, true, false},
		{"a category proposed under an accepted parent", proposed, func(e *expected) { e.ProposedUnder = []string{"IA", "Dev"} }, false, false},
		{"a category proposed under another parent", proposed, func(e *expected) { e.ProposedUnder = []string{"Dev › Java & Spring"} }, true, false},
		{"a root proposed where a parent is wanted", proposedRoot, func(e *expected) { e.ProposedUnder = []string{"Dev"} }, true, false},
		{"an existing category is not read as a proposal", answer, func(e *expected) { e.Categories, e.ProposedUnder = nil, []string{"Dev"} }, true, false},
		{"the expected content_ok", answer, func(e *expected) { e.ContentOK = &yes }, false, false},
		{"another content_ok", answer, func(e *expected) { e.ContentOK = &no }, true, false},
		{"the expected freshness", answer, func(e *expected) { e.Freshness = "dated" }, false, false},
		{"another freshness", answer, func(e *expected) { e.Freshness = "timeless" }, true, false},
		{"a text of the fiche, ignoring case", answer, func(e *expected) { e.MustContain = []string{"spring boot 3.5"} }, false, false},
		{"a text of the title", answer, func(e *expected) { e.MustContain = []string{"LES VIRTUAL"} }, false, false},
		{"a text of a code block", answer, func(e *expected) { e.MustContain = []string{"b: true"} }, false, false},
		{"the start of a word", answer, func(e *expected) { e.MustContain = []string{"Sprin"} }, false, false},
		{"a missing text", answer, func(e *expected) { e.MustContain = []string{"Java 21", "Java 25"} }, true, true},
		{"the key of a template is not a text", answer, func(e *expected) { e.MustContain = []string{"tech_article"} }, true, true},
		{"a text that must not appear", answer, func(e *expected) { e.MustNotContain = []string{"JAVA 21", "Java 25"} }, true, true},
		{"a text that does not appear", answer, func(e *expected) { e.MustNotContain = []string{"Java 25"} }, false, false},
		{"code present unchanged", answer, func(e *expected) { e.CodeVerbatim = []string{"a:\n  b: True"} }, false, false},
		{"code in another case", answer, func(e *expected) { e.CodeVerbatim = []string{"b: true"} }, true, true},
		{"code outside a code block", answer, func(e *expected) { e.CodeVerbatim = []string{"server.port=8080"} }, true, true},
		{"an answer within its bound", answer, func(e *expected) { e.MaxOutputTokens = 500 }, false, false},
		{"an answer over its bound", answer, func(e *expected) { e.MaxOutputTokens = 499 }, true, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			e := expected{
				Types: []string{"tech_article"}, MayProposeType: true,
				Categories: []string{"Dev › Java & Spring"}, MayProposeCategory: true,
			}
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

func TestMustNotContainWords(t *testing.T) {
	t.Parallel()
	tests := []struct {
		unwanted, text string
		found          bool
	}{
		{"Redis", "Les données sont redistribuées.", false},
		{"Redis", "Un cache (Redis) partagé.", true},
		{"Redis", "redis", true},
		{"Redis", "redistribué puis mis dans Redis", true}, // a later occurrence counts
		{"min", "éminent", false},
		{"cur", "curé", false}, // an accented letter is a letter
		{"cur", "cure\u0301", false},
		{"30 min", "130 min", false},
		{"30 min", "cuire 30 min.", true},
		{"pg_dump", "lancer pg_dump -Fc", true},
		{"MIT", "limite", false},
		{"ail", "Les détails du travail sont ailleurs : l'émail, un vitrail, des médailles.", false},
		{"ail", "Frotter le plat avec de l'ail.", true},
		{"180", "1180 g, 180g et 1800", false},
		{"(MIT", "licence(MIT)", true}, // no boundary on the side of a sign
		{"à 20 €", "à 20 €/mois", true},
	}
	for _, tt := range tests {
		t.Run(tt.unwanted+" in "+tt.text, func(t *testing.T) {
			t.Parallel()
			fiche, err := json.Marshal(map[string]string{"template": "tip", "tip": tt.text})
			if err != nil {
				t.Fatal(err)
			}
			failures := promptev.Check(
				promptev.Expected{Types: []string{"tip"}, Categories: []string{"Dev"}, MustNotContain: []string{tt.unwanted}},
				promptev.Answer{TypeKey: "tip", CategoryPath: "Dev", Fiche: fiche},
			)
			if (len(failures) == 1) != tt.found {
				t.Errorf("failures = %+v, want one: %v", failures, tt.found)
			}
		})
	}
}

func TestCheckFicheValues(t *testing.T) {
	t.Parallel()
	tests := []struct {
		name, values, fiche string
		passes              bool
	}{
		{"null kept", `{"cook_minutes": null}`, `{"template":"recipe","cook_minutes":null}`, true},
		{"null invented", `{"cook_minutes": null}`, `{"template":"recipe","cook_minutes":45}`, false},
		{"number right", `{"prep_minutes": 20}`, `{"template":"recipe","prep_minutes":20}`, true},
		{"number written otherwise", `{"prep_minutes": 20}`, `{"template":"recipe","prep_minutes":2.0e1}`, true},
		{"number wrong", `{"prep_minutes": 20}`, `{"template":"recipe","prep_minutes":25}`, false},
		{"number given as a text", `{"prep_minutes": 20}`, `{"template":"recipe","prep_minutes":"20"}`, false},
		{"member absent, null expected", `{"cook_minutes": null}`, `{"template":"recipe"}`, true},
		{"member absent, number expected", `{"prep_minutes": 20}`, `{"template":"recipe"}`, false},
		{"list right", `{"steps": ["a", "b"]}`, `{"template":"recipe","steps":["a","b"]}`, true},
		{"list in another order", `{"steps": ["a", "b"]}`, `{"template":"recipe","steps":["b","a"]}`, false},
		{"another template", `{"cook_minutes": null}`, `{"template":"tip","tip":"x"}`, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			// Through Load, so that the decoding of expected.json is tested with the check.
			folder := t.TempDir()
			expected := linkExpected.with("types", []string{"recipe"}).without("must_contain").with("fiche_values", json.RawMessage(tt.values))
			writeCase(t, folder, "01-recipe", linkInput, expected, nil)
			e := load(t, folder)[0].Expected
			failures := promptev.Check(e, promptev.Answer{
				TypeKey: "recipe", CategoryPath: "Maison & quotidien › Ménage", Fiche: json.RawMessage(tt.fiche),
				ContentOK: true, Freshness: "timeless",
			})
			if tt.passes && len(failures) != 0 {
				t.Errorf("failures = %+v, want none", failures)
			}
			if !tt.passes && (len(failures) != 1 || !failures[0].Blocking) {
				t.Errorf("failures = %+v, want one blocking", failures)
			}
		})
	}
}
