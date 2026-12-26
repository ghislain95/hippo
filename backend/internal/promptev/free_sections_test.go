package promptev_test

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// The tests of what the eval set checks of the free sections (RG-103; free-sections design D9).

// section is a free section named heading.
func section(heading, body string) object { return object{"heading": heading, "body": body} }

func TestMaxExtraSections(t *testing.T) {
	t.Parallel()
	one, two := []object{section("Accord", "Un vin blanc.")}, []object{section("Accord", "Un vin blanc."), section("Variante", "Du fromage.")}
	tests := []struct {
		name     string
		max      any // of the expectations; nil: the member absent
		sections []object
		fails    bool
	}{
		{"no bound, two sections", nil, two, false},
		{"none allowed, none", 0, nil, false},
		{"none allowed, one", 0, one, true},
		{"one allowed, none", 1, nil, false},
		{"one allowed, one", 1, one, false},
		{"one allowed, two", 1, two, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			// Through Load, so that 0 is told from an absent member.
			folder := t.TempDir()
			expected := linkExpected.without("must_contain")
			if tt.max != nil {
				expected = expected.with("max_extra_sections", tt.max)
			}
			writeCase(t, folder, "01-tip", linkInput, expected, nil)
			fiche := object{"template": "tip", "tip": "Le vinaigre."}
			if tt.sections != nil {
				fiche = fiche.with("extra_sections", tt.sections)
			}
			failures := promptev.Check(load(t, folder)[0].Expected, promptev.Answer{
				TypeKey: "tip", CategoryPath: "Maison & quotidien › Ménage", Fiche: fiche.raw(t), ContentOK: true, Freshness: "timeless",
			})
			if !tt.fails && len(failures) != 0 {
				t.Errorf("failures = %+v, want none", failures)
			}
			if tt.fails && (len(failures) != 1 || !failures[0].Blocking) {
				t.Errorf("failures = %+v, want one blocking", failures)
			}
		})
	}

	t.Run("the sections of a generic fiche are not free sections", func(t *testing.T) {
		t.Parallel()
		none := 0
		failures := promptev.Check(promptev.Expected{Types: []string{"tip"}, MayProposeType: true, Categories: []string{"Dev"}, MaxExtraSections: &none},
			promptev.Answer{
				TypeKey: "event", TypeProposed: true, CategoryPath: "Dev",
				Fiche: json.RawMessage(`{"template":"generic","summary":"s","sections":[{"heading":"h","body":"b"}],"key_points":[]}`),
			})
		if len(failures) != 0 {
			t.Errorf("failures = %+v, want none", failures)
		}
	})
}

// TestMaxMissingFacts judges the fiche kept, after its second pass.
func TestMaxMissingFacts(t *testing.T) {
	t.Parallel()
	first := func(t *testing.T) analysistest.Answer { return analysistest.Answered(answered(t, tipAnswer())) }
	tests := []struct {
		name  string
		max   any
		again func(t *testing.T) analysistest.Answer
		fails bool
	}{
		{"no bound, a fact still missing", nil, first, false},
		{"none allowed, one still missing", 0, first, true},
		{"one allowed, one still missing", 1, first, false},
		{"none allowed, the second pass adds it", 0, func(t *testing.T) analysistest.Answer { return analysistest.Answered(completedAnswer(t)) }, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			folder := t.TempDir()
			expected := linkExpected.without("must_contain")
			if tt.max != nil {
				expected = expected.with("max_missing_facts", tt.max)
			}
			writeCase(t, folder, "01-link", linkInput.with("content", linkInput["content"].(string)+" "+lostPassage), expected, nil)
			service := analysistest.New(nil)
			service.ScriptMessages(first(t), tt.again(t))
			r := play(t, service, load(t, folder), nil).Results[0]
			if r.Outcome != promptev.OutcomeValid {
				t.Fatalf("result = %+v", r)
			}
			if !tt.fails && len(r.Failures) != 0 {
				t.Errorf("failures = %+v, want none", r.Failures)
			}
			if tt.fails && (len(r.Failures) != 1 || !r.Failures[0].Blocking || !strings.Contains(r.Failures[0].Text, "1")) {
				t.Errorf("failures = %+v, want one blocking with the number of facts", r.Failures)
			}
		})
	}
}

// TestUnknownFacts: the report gives what a fiche says and its case does not, for its reader; it fails
// no check.
func TestUnknownFacts(t *testing.T) {
	t.Parallel()
	fiche := tipAnswer()["fiche"].(object)
	told := fiche.with("extra_sections", []object{section("Réglage", "Régler `douche.max-temp` sur 70 degrés, 15 minutes.")})

	t.Run("the numbers and the code-like words that the case does not hold are given", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link")
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("fiche", told))))
		run := play(t, service, cases, nil)
		if r := run.Results[0]; len(r.Failures) != 0 || strings.Join(r.UnknownFacts, " ") != "douche.max-temp 70" {
			t.Errorf("failures %+v, unknown facts %q; want none, douche.max-temp and 70", r.Failures, r.UnknownFacts)
		}
		wantAll(t, report(t, run, cases[0].Folder), "- Chiffres et mots de code absents de la source, à vérifier : `douche.max-temp`, `70`")
	})

	t.Run("a fact of the title or the address of the case is known", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput.with("url", "https://example.com/douche/70").with("title", "Régler douche.max-temp"), linkExpected, nil)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("fiche", told))))
		run := play(t, service, load(t, folder), nil)
		if r := run.Results[0]; len(r.UnknownFacts) != 0 {
			t.Errorf("unknown facts %q, want none", r.UnknownFacts)
		}
		wantAll(t, report(t, run, folder), "- Chiffres et mots de code absents de la source, à vérifier : aucun")
	})

	// What the note alone says goes to note_added, not to the fiche (RG-155).
	t.Run("a number that only the capture note says is given, an address of it is not invented", func(t *testing.T) {
		t.Parallel()
		cited := fiche.with("extra_sections", []object{section("Réglage", "Régler sur 70 degrés, voir https://fictor.example/douche.")})
		result, _ := playOne(t, linkInput.with("user_note", "Pas plus de 70 degrés, voir https://fictor.example/douche"), linkExpected, tipAnswer().with("fiche", cited))
		if len(result.Failures) != 0 || !slices.Contains(result.UnknownFacts, "70") {
			t.Errorf("failures %+v, unknown facts %q; want no failure, and 70", result.Failures, result.UnknownFacts)
		}
	})

	t.Run("an image has no text to compare with", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-image", object{"kind": "image", "image": "photo.png"}, linkExpected, map[string][]byte{"photo.png": imagetest.PNG(8, 8)})
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("fiche", told))))
		run := play(t, service, load(t, folder), nil)
		if r := run.Results[0]; r.Outcome != promptev.OutcomeValid || len(r.UnknownFacts) != 0 {
			t.Errorf("result = %+v, want a valid one without unknown facts", r)
		}
		if strings.Contains(report(t, run, folder), "absents de la source") {
			t.Error("the report compares an image with its source")
		}
	})
}
