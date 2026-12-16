package promptev_test

import (
	"context"
	"errors"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// The tests of the rejected answers asked again (RG-35) and of the links of a fiche (RG-37) in the
// eval set (haiku-5-5 design D11, D12).

// brokenAnswer is out of the schema: 1 000 tokens in, 100 out, 0.0015 $.
func brokenAnswer(t *testing.T) analysistest.Answer {
	t.Helper()
	return analysistest.Answered(answered(t, tipAnswer().with("freshness", "sometimes")))
}

func TestRejectedAnswerOfACase(t *testing.T) {
	t.Parallel()
	t.Run("a case valid at the retry is judged on its final fiche, the rejection shown", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
		cases := lackingCases(t, "01-link")
		run := play(t, service, cases, nil)
		r := run.Results[0]
		if service.Messages() != 3 || r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 || r.Second.Outcome != "completed" {
			t.Fatalf("%d calls, result %+v", service.Messages(), r)
		}
		if r.Rejected.Reason != "schema" || !strings.Contains(string(r.Rejected.RawInput), "sometimes") || strings.Contains(string(r.RawInput), "sometimes") {
			t.Errorf("rejected = %+v, raw input %s; want the first answer, then the second", r.Rejected, r.RawInput)
		}
		if r.Second.Before.Facts != 1 || r.Second.After.Facts != 0 || r.Answer.OutputTokens != 300 {
			t.Errorf("second pass %+v, %d output tokens", r.Second, r.Answer.OutputTokens)
		}
		// 0.0015 $ twice, then 0.0035 $.
		if !near(r.CostUSD, 0.0065) || !near(run.SpentUSD, 0.0065) || r.Usage.Input != 4000 {
			t.Errorf("cost %v, spent %v, usage %+v; want the three calls", r.CostUSD, run.SpentUSD, r.Usage)
		}
		wantAll(t, report(t, run, cases[0].Folder), "| 01-link | 1 | model-a | réussi |", "| complétée | `schema` |",
			"## Réponses rejetées puis redemandées", `"freshness": "sometimes"`)
	})

	t.Run("an answer rejected by the database is asked again", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer().with("category", object{"id": 999}))),
			analysistest.Answered(answered(t, tipAnswer())))
		r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeValid || r.Rejected.Reason != "unknown_category" || r.Second.Outcome != "" {
			t.Errorf("result = %+v", r)
		}
	})

	t.Run("two rejected answers are a blocking failure", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Answered(answered(t, tipAnswer().with("tags", []string{"seul"}))))
		r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeInvalid || r.Reason != "too_few_tags" || len(r.Failures) != 1 || !r.Failures[0].Blocking ||
			r.Rejected.Reason != "schema" || !near(r.CostUSD, 0.003) {
			t.Errorf("result = %+v", r)
		}
	})

	t.Run("a cut answer to the retry is judged as cut", func(t *testing.T) {
		t.Parallel()
		cut := answered(t, tipAnswer())
		cut.StopReason = "max_tokens"
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Answered(cut))
		if r := play(t, service, linkCases(t, "01-link"), nil).Results[0]; r.Outcome != promptev.OutcomeCut || r.Rejected.Reason != "schema" {
			t.Errorf("result = %+v", r)
		}
	})

	t.Run("a retry that does not fit under the cap is not sent, its case not judged, and stops the run", func(t *testing.T) {
		t.Parallel()
		cases := linkCases(t, "01-link", "02-link")
		bound := play(t, analysistest.New(nil), cases[:1], nil).Results[0].BoundUSD
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Answered(answered(t, tipAnswer())))
		cfg := config(t, service)
		cfg.MaxUSD = bound + 0.001 // the first call costs 0.0015
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) || service.Messages() != 1 || len(run.Results) != 1 || len(run.NotPlayed) != 1 {
			t.Fatalf("Play = %v after %d calls: %+v", err, service.Messages(), run)
		}
		if r := run.Results[0]; r.Outcome != promptev.OutcomeNotJudged || len(r.Failures) != 0 || !near(r.CostUSD, 0.0015) || run.SpentUSD > cfg.MaxUSD {
			t.Errorf("result = %+v", r)
		}
		wantAll(t, report(t, run, cases[0].Folder), "**non jugé**", "La nouvelle demande n'a pas pu aller au bout", `"freshness": "sometimes"`)
	})

	t.Run("a second pass after a retry stays under the cap", func(t *testing.T) {
		t.Parallel()
		cases := lackingCases(t, "01-link")
		bound := play(t, analysistest.New(nil), cases, nil).Results[0].BoundUSD
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Answered(answered(t, tipAnswer())), analysistest.Answered(completedAnswer(t)))
		cfg := config(t, service)
		cfg.MaxUSD = bound + 0.0016 // room for the retry, not for a second pass
		run, err := promptev.Play(context.Background(), cfg, cases)
		if !errors.Is(err, promptev.ErrCap) || service.Messages() != 2 || run.Results[0].Outcome != promptev.OutcomeNotJudged || run.SpentUSD > cfg.MaxUSD {
			t.Errorf("Play = %v after %d calls: %+v", err, service.Messages(), run.Results)
		}
	})

	t.Run("a retry without answer leaves the case not judged and the run goes on", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.ServerFailure(529, "overloaded_error"), analysistest.Answered(answered(t, tipAnswer())))
		run := play(t, service, linkCases(t, "01-link", "02-link"), nil)
		if r := run.Results[0]; r.Outcome != promptev.OutcomeNotJudged || r.Reason != "server_error" || r.CostKnown {
			t.Errorf("first = %+v", r)
		}
		if r := run.Results[1]; r.Outcome != promptev.OutcomeValid || r.Rejected.Reason != "" {
			t.Errorf("second = %+v", r)
		}
	})

	t.Run("a retry the service refuses as invalid is a blocking failure", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(brokenAnswer(t), analysistest.Rejected(400, "invalid_request_error"))
		r := play(t, service, linkCases(t, "01-link"), nil).Results[0]
		if r.Outcome != promptev.OutcomeInvalid || r.Reason != "invalid_request_error" || len(r.Failures) != 1 || r.Rejected.Reason != "schema" {
			t.Errorf("result = %+v", r)
		}
	})

	t.Run("a dry run counts the retry of every case in its worst case", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-reel", linkInput.without("content").with("extraction", "fallback"), linkExpected, nil)
		cases := load(t, folder)
		one := play(t, analysistest.New(nil), cases, nil).Results[0] // no answer: one call
		dry := play(t, nil, cases, func(c *promptev.Config) { c.DryRun, c.Analyzer = true, nil }).Results[0]
		if !near(dry.BoundUSD, 2*one.BoundUSD) || !near(dry.LikelyUSD, one.LikelyUSD) {
			t.Errorf("estimate %v at most, likely %v; want twice %v and once %v", dry.BoundUSD, dry.LikelyUSD, one.BoundUSD, one.LikelyUSD)
		}
	})
}

// articleAnswer is a tech_article answer with text and the links to urls.
func articleAnswer(t *testing.T, text string, urls ...string) analysis.Result {
	t.Helper()
	links := []object{}
	for _, u := range urls {
		links = append(links, object{"label": "Lien", "url": u})
	}
	return answered(t, tipAnswer().with("type", object{"key": "tech_article"}).with("fiche", object{
		"template": "tech_article", "tldr": text, "key_changes": []string{}, "details": []object{{"heading": "Partie", "body": "Texte."}},
		"versions": []string{}, "pitfalls": []string{}, "links": links,
	}))
}

func TestLinksOfACase(t *testing.T) {
	t.Parallel()
	articleCases := func(t *testing.T) []promptev.Case {
		t.Helper()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput.with("content", "Le vinaigre blanc. Lire https://docs.example.org/vinaigre."),
			linkExpected.with("types", []string{"tech_article"}), nil)
		return load(t, folder)
	}

	t.Run("a removed link is shown and fails no check", func(t *testing.T) {
		t.Parallel()
		cases := articleCases(t)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(articleAnswer(t, "Le vinaigre blanc.", "https://docs.example.org/vinaigre", "https://inventee.example.net/doc")))
		run := play(t, service, cases, nil)
		r := run.Results[0]
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 || !slices.Equal(r.RemovedLinks, []string{"https://inventee.example.net/doc"}) {
			t.Errorf("result = %+v", r)
		}
		wantAll(t, report(t, run, cases[0].Folder), "## Liens retirés", "`https://inventee.example.net/doc`")
	})

	t.Run("the links removed from the second fiche are shown too", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput.with("content", "Le vinaigre blanc. "+lostPassage),
			linkExpected.with("types", []string{"tech_article"}), nil)
		cases := load(t, folder)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(articleAnswer(t, "Le vinaigre blanc.", "https://une.example.net/a")),
			analysistest.Answered(articleAnswer(t, "Le vinaigre blanc, à 60 degrés.", "https://une.example.net/a", "https://deux.example.net/b")))
		run := play(t, service, cases, nil)
		r := run.Results[0]
		if r.Second.Outcome != "completed" || !slices.Equal(r.RemovedLinks, []string{"https://une.example.net/a", "https://deux.example.net/b"}) {
			t.Errorf("second pass %+v, removed links %q; want those of both fiches, once each", r.Second, r.RemovedLinks)
		}
		wantAll(t, report(t, run, folder), "`https://deux.example.net/b`")
	})

	t.Run("the address of the case without its tracking is none", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput.with("url", "https://example.com/douche?utm_source=ios&igsh=abc"),
			linkExpected.with("types", []string{"tech_article"}), nil)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(articleAnswer(t, "Le vinaigre blanc, voir https://example.com/douche.", "https://example.com/douche")))
		if r := play(t, service, load(t, folder), nil).Results[0]; len(r.Failures) != 0 || len(r.RemovedLinks) != 0 {
			t.Errorf("failures %+v, removed links %q; want none", r.Failures, r.RemovedLinks)
		}
	})

	t.Run("an invented address in a text is a blocking failure", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(articleAnswer(t, "Le vinaigre blanc, voir https://inventee.example.net/doc.")))
		r := play(t, service, articleCases(t), nil).Results[0]
		want := promptev.Failure{Blocking: true, Check: "adresse absente de la source", Text: "https://inventee.example.net/doc"}
		if !slices.Equal(r.Failures, []promptev.Failure{want}) || len(r.RemovedLinks) != 0 {
			t.Errorf("result = %+v, want %+v", r, want)
		}
	})

	t.Run("an address of the input is none", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "01-link", linkInput.with("title", "Vinaigre, sur https://titre.example.org/a").with("user_note", "voir https://note.example.org/b"),
			linkExpected.with("types", []string{"tech_article"}), nil)
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(articleAnswer(t,
			"Le vinaigre blanc : https://example.com/douche, https://titre.example.org/a, https://note.example.org/b.")))
		if r := play(t, service, load(t, folder), nil).Results[0]; len(r.Failures) != 0 {
			t.Errorf("failures = %+v, want none", r.Failures)
		}
	})

	t.Run("the links of an image are not judged", func(t *testing.T) {
		t.Parallel()
		image := promptev.Case{Input: promptev.Input{Kind: "image"}}
		answer := promptev.Answer{Fiche: []byte(`{"template":"note","idea":"Voir https://affiche.example.org."}`)}
		if failures := promptev.CheckLinks(image, answer); len(failures) != 0 {
			t.Errorf("failures = %+v, want none", failures)
		}
	})
}

// TestCommittedLinks checks that the links the committed cases ask for are in their input: Hippo
// would remove the others, and the case could never pass.
func TestCommittedLinks(t *testing.T) {
	t.Parallel()
	for _, c := range load(t, filepath.Join("..", "..", "testdata", "eval")) {
		for _, text := range slices.Concat(c.Expected.MustContain, c.Expected.CodeVerbatim) {
			fiche := object{"text": text}.raw(t)
			if failures := promptev.CheckLinks(c, promptev.Answer{Fiche: fiche}); len(failures) != 0 {
				t.Errorf("%s: %+v", c.Name, failures)
			}
		}
		if len(c.Expected.FicheValues) > 0 {
			fiche := object(c.Expected.FicheValues).raw(t)
			if failures := promptev.CheckLinks(c, promptev.Answer{Fiche: fiche}); len(failures) != 0 {
				t.Errorf("%s: fiche_values: %+v", c.Name, failures)
			}
		}
	}
}
