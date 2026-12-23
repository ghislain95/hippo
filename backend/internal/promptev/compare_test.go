package promptev_test

import (
	"context"
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// The tests of what lets two reports compare, and of the eval set with thinking (haiku-5-5 design
// D13, D14).

func TestThinking(t *testing.T) {
	t.Parallel()

	t.Run("the requests let the model think, as in production, unless told not to", func(t *testing.T) {
		t.Parallel()
		for _, on := range []bool{false, true} {
			service := analysistest.New(nil)
			service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
			run := play(t, service, linkCases(t, "01-link"), func(c *promptev.Config) { c.WithoutThinking = !on })
			var body struct {
				MaxTokens  int               `json:"max_tokens"`
				ToolChoice map[string]string `json:"tool_choice"`
				Thinking   map[string]string `json:"thinking"`
			}
			if err := json.Unmarshal(service.MessageBodies()[0], &body); err != nil {
				t.Fatal(err)
			}
			wantCap, wantChoice, wantThinking := 6000, "tool", ""
			if on {
				wantCap, wantChoice, wantThinking = 12000, "auto", "adaptive"
			}
			if run.WithoutThinking == on || body.MaxTokens != wantCap || body.ToolChoice["type"] != wantChoice || body.Thinking["type"] != wantThinking {
				t.Errorf("thinking %t: run %t, request %+v", on, !run.WithoutThinking, body)
			}
		}
	})

	t.Run("an answer without a tool call is rejected and asked again", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(analysis.Result{StopReason: "end_turn", Usage: analysis.Usage{Input: 1000, Output: 100}}),
			analysistest.Answered(answered(t, tipAnswer())))
		r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeValid || r.Rejected.Reason != "stop_reason" || r.RejectedAnswers != 1 {
			t.Errorf("result = %+v", r)
		}
	})

	t.Run("the estimate counts the room to think", func(t *testing.T) {
		t.Parallel()
		dry := func(on bool) promptev.Result {
			return play(t, nil, linkCases(t, "01-link"), func(c *promptev.Config) { c.Analyzer, c.DryRun, c.WithoutThinking = nil, true, !on }).Results[0]
		}
		without, with := dry(false), dry(true)
		// Three calls at most: 6 000 tokens more each, at 5 $ per million, and as much in the fiche the
		// second one may carry, written to the cache at 1.25 $.
		if more := with.BoundUSD - without.BoundUSD; more < 0.09 || more > 0.11 {
			t.Errorf("at most %v with thinking, %v without", with.BoundUSD, without.BoundUSD)
		}
		if with.LikelyUSD <= without.LikelyUSD {
			t.Errorf("likely %v with thinking, %v without", with.LikelyUSD, without.LikelyUSD)
		}
	})

	t.Run("the report says it, in its name too", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		file, err := promptev.CreateReport(folder, reportDay, 5, true)
		if err != nil {
			t.Fatal(err)
		}
		if err := file.Close(); err != nil {
			t.Fatal(err)
		}
		if got := filepath.Base(file.Name()); got != "2026-12-15-prompt-v5-no-thinking.md" {
			t.Errorf("report = %s", got)
		}
		wantAll(t, report(t, promptev.Run{Runs: 1}, folder), "Réflexion avant la réponse : oui")
		wantAll(t, report(t, promptev.Run{Runs: 1, WithoutThinking: true}, folder), "Réflexion avant la réponse : non")
	})
}

func TestDurations(t *testing.T) {
	t.Parallel()
	service := analysistest.New(nil)
	service.OnMessage(func(context.Context, int) { time.Sleep(20 * time.Millisecond) })
	service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
	r := play(t, service, lackingCases(t, "01-link"), nil).Results[0]
	if len(r.Durations) != 2 || r.Durations[0] < 20*time.Millisecond || r.Durations[1] < 20*time.Millisecond {
		t.Errorf("durations = %v, want those of both calls", r.Durations)
	}
}

// TestEmptyLink: an answer under the wire schema writes an unknown address as an empty string, which is no link.
func TestEmptyLink(t *testing.T) {
	t.Parallel()
	folder := t.TempDir()
	writeCase(t, folder, "01-link", linkInput, linkExpected.with("types", []string{"resource"}), nil)
	service := analysistest.New(nil)
	service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("type", object{"key": "resource"}).with("fiche", object{
		"template": "resource", "name": "Vinaigre", "what_it_is": "Le vinaigre blanc.", "use_cases": []string{"Détartrer."},
		"when_to_use": "", "url": "", "pricing": "", "alternatives": []string{},
	}))))
	if r := play(t, service, load(t, folder), nil).Results[0]; r.Outcome != promptev.OutcomeValid || len(r.RemovedLinks) != 0 {
		t.Errorf("result %+v, want a valid one and no removed link", r)
	}
}

func TestRejectedAnswersAreCounted(t *testing.T) {
	t.Parallel()
	valid := func() analysistest.Answer { return analysistest.Answered(answered(t, tipAnswer())) }
	for _, tc := range []struct {
		name    string
		answers []analysistest.Answer
		want    int
	}{
		{"none", []analysistest.Answer{valid(), analysistest.Answered(completedAnswer(t))}, 0},
		{"the first", []analysistest.Answer{brokenAnswer(t), valid(), analysistest.Answered(completedAnswer(t))}, 1},
		{"both", []analysistest.Answer{brokenAnswer(t), brokenAnswer(t)}, 2},
		{"the one of the second pass", []analysistest.Answer{valid(), brokenAnswer(t)}, 1},
		{"not a refused request", []analysistest.Answer{analysistest.Rejected(400, "invalid_request_error")}, 0},
	} {
		service := analysistest.New(nil)
		service.ScriptMessages(tc.answers...)
		if r := play(t, service, lackingCases(t, "01-link"), nil).Results[0]; r.RejectedAnswers != tc.want {
			t.Errorf("%s: %d rejected answers, want %d: %+v", tc.name, r.RejectedAnswers, tc.want, r)
		}
	}
}

// TestFichesWrittenAsText: every answer whose fiche came as a text counts, read all the same or
// rejected (RG-35): it tells that the schema is too hard for the model.
func TestFichesWrittenAsText(t *testing.T) {
	t.Parallel()
	valid := func() analysistest.Answer { return analysistest.Answered(answered(t, tipAnswer())) }
	asText := func() analysistest.Answer { return analysistest.Answered(answered(t, ficheAsText(t, tipAnswer()))) }
	unread := func() analysistest.Answer {
		return analysistest.Answered(answered(t, tipAnswer().with("fiche", "Le vinaigre dissout le calcaire.")))
	}
	for _, tc := range []struct {
		name           string
		answers        []analysistest.Answer
		want, rejected int
	}{
		{"none", []analysistest.Answer{valid(), valid()}, 0, 0},
		{"one that Hippo reads", []analysistest.Answer{asText(), valid()}, 1, 0},
		{"one that Hippo rejects, then one that it reads", []analysistest.Answer{unread(), asText(), valid()}, 2, 1},
		{"both rejected", []analysistest.Answer{unread(), unread()}, 2, 2},
		{"the one of the second pass", []analysistest.Answer{valid(), asText()}, 1, 0},
		{"an answer without a call", []analysistest.Answer{analysistest.Answered(analysis.Result{StopReason: "end_turn"}), valid(), valid()}, 0, 1},
	} {
		service := analysistest.New(nil)
		service.ScriptMessages(tc.answers...)
		if r := play(t, service, lackingCases(t, "01-link"), nil).Results[0]; r.FichesAsText != tc.want || r.RejectedAnswers != tc.rejected {
			t.Errorf("%s: %d fiches as text, %d rejected answers, want %d, %d: %+v", tc.name, r.FichesAsText, r.RejectedAnswers, tc.want, tc.rejected, r)
		}
	}
}

func TestComparison(t *testing.T) {
	t.Parallel()
	c := linkCases(t, "01-link")[0]
	result := func(run, before, after int, template string, change func(*promptev.Result)) promptev.Result {
		r := promptev.Result{
			Case: c, Model: "model-a", Run: run, Outcome: promptev.OutcomeValid, CostKnown: true, CostUSD: 0.001,
			Answer:    promptev.Answer{Fiche: []byte(`{"template":"` + template + `"}`)},
			Second:    promptev.Second{Before: factcheck.Missing{Facts: before}, After: factcheck.Missing{Facts: after}},
			Durations: []time.Duration{12300 * time.Millisecond},
		}
		if change != nil {
			change(&r)
		}
		return r
	}
	run := promptev.Run{Models: []promptev.Model{modelA}, Runs: 2, Results: []promptev.Result{
		result(1, 4, 1, "tech_article", func(r *promptev.Result) {
			r.Second.Outcome, r.RejectedAnswers, r.FichesAsText = "completed", 1, 1
			r.Durations = append(r.Durations, 20*time.Second)
		}),
		result(1, 17, 17, "resource", func(r *promptev.Result) {
			r.Failures = promptev.Check(c.Expected, r.Answer)
		}),
		result(2, 2, 2, "tip", nil),
		result(2, 0, 0, "tip", func(r *promptev.Result) {
			r.Outcome, r.RejectedAnswers, r.FichesAsText, r.Answer = promptev.OutcomeInvalid, 2, 2, promptev.Answer{}
		}),
	}}

	want := promptev.Comparison{
		Plays: 4, Valid: 3, RejectedAnswers: 3, FichesAsText: 3, MissingBefore: 23, MissingAfter: 20, UnexpectedTypes: 1, UnexpectedCategories: 1,
		SecondPasses: 1, Completed: 1, Calls: 5, Duration: 69200 * time.Millisecond, Longest: 20 * time.Second,
	}
	got := run.Comparison("model-a", 0, c.Folder)
	if !near(got.CostUSD, 0.004) {
		t.Errorf("cost = %v", got.CostUSD)
	}
	if got.CostUSD = 0; got != want {
		t.Errorf("Comparison = %+v\nwant %+v", got, want)
	}
	if other := run.Comparison("model-b", 0, c.Folder); other != (promptev.Comparison{}) {
		t.Errorf("Comparison of another model = %+v", other)
	}

	text := report(t, run, c.Folder)
	wantAll(
		t, text, "## Comparaison", "| Réponses rejetées | Fiches écrites en texte | Faits manquants |",
		"| model-a | 1 | 2 sur 2 | 1 | 1 | 21 → 18 | 1 | 1 | 1, dont 1 complétée | 44,6 s | 20,0 s | 0,0020 $ |",
		"| model-a | 2 | 1 sur 2 | 2 | 2 | 2 → 2 | 0 | 0 | 0, dont 0 complétée | 24,6 s | 12,3 s | 0,0020 $ |",
		"| model-a | tous | 3 sur 4 | 3 | 3 | 23 → 20 | 1 | 1 | 1, dont 1 complétée | 69,2 s | 20,0 s | 0,0040 $ |",
		"| 12,3 s + 20,0 s |", // each call of a case
	)
	if strings.Contains(text, "hors `resource`") {
		t.Error("the report says that the facts of a resource are left out")
	}
	if strings.Index(text, "## Comparaison") > strings.Index(text, "## Cas") {
		t.Error("the totals come after the cases")
	}
	run.Runs = 1
	if text := report(t, run, c.Folder); strings.Contains(text, "| model-a | 1 | 2 sur 2 |") {
		t.Error("a single run has two lines")
	}
}
