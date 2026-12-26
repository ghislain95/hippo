package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
)

const casesDir = "../../testdata/web"

func mustLoadCases(t *testing.T) []webCase {
	t.Helper()
	cases, err := loadCases(casesDir)
	if err != nil {
		t.Fatalf("loadCases: %v", err)
	}
	return cases
}

// foundUSD is the cost of an answer of found and of silent: one search, 15 000 tokens in and 1 000 out.
const foundUSD = 0.012

var foundUsage = analysis.Usage{Input: 15_000, Output: 1_000, WebSearches: 1}

// found is an answer of one sentence, which its page says too.
func found(text string) analysistest.Answer {
	return analysistest.Answered(analysis.Result{StopReason: "end_turn", Usage: foundUsage, Blocks: []analysis.TextBlock{{
		Text: text, Citations: []analysis.Citation{{URL: "https://www.dorvik.example/page", PageTitle: "Dorvik", CitedText: text}},
	}}})
}

func silent() analysistest.Answer {
	return analysistest.Answered(analysis.Result{StopReason: "end_turn", Usage: foundUsage, Blocks: []analysis.TextBlock{{Text: "RIEN"}}})
}

// right is an answer that c expects.
func right(c webCase) analysistest.Answer {
	if !c.Expected.Answer {
		return silent()
	}
	return found("La page dit " + c.Expected.Any[0] + ".")
}

func rights(cases []webCase) []analysistest.Answer {
	var answers []analysistest.Answer
	for _, c := range cases {
		answers = append(answers, right(c))
	}
	return answers
}

// searching are the blocks of an answer whose searches have words.
func searching(words ...string) []block {
	var blocks []block
	for _, w := range words {
		blocks = append(blocks, block{search: true, text: w})
	}
	return blocks
}

// tryOut is tryWith whose searches all have the same words.
func tryOut(ctx context.Context, t *testing.T, ai *analysistest.Analyzer, args ...string) (out, report string, err error) {
	t.Helper()
	return tryWith(ctx, t, ai, searching("mots cherchés"), args...)
}

// tryWith runs the command on a copy of the cases against ai, nil for no key, whose answers have blocks,
// and gives the report of the run, "" without one.
func tryWith(ctx context.Context, t *testing.T, ai *analysistest.Analyzer, blocks []block, args ...string) (out, report string, err error) {
	t.Helper()
	return tryOn(ctx, t, casesDir, ai, blocks, args...)
}

// tryOn is tryWith on the cases of source.
func tryOn(ctx context.Context, t *testing.T, source string, ai *analysistest.Analyzer, blocks []block, args ...string) (out, report string, err error) {
	t.Helper()
	dir := t.TempDir()
	if err := os.CopyFS(dir, os.DirFS(source)); err != nil {
		t.Fatal(err)
	}
	old, err := filepath.Glob(filepath.Join(dir, "reports", "*.md"))
	if err != nil {
		t.Fatal(err)
	}
	key := ""
	if ai != nil {
		key = "key-of-the-test"
	}
	var stdout bytes.Buffer
	err = run(ctx, append([]string{"-dir", dir}, args...), func(string) string { return key }, &stdout, func(got string) (service, error) {
		if ai == nil || got != key {
			t.Errorf("the AI service is opened with the key %q", got)
		}
		return service{Analyzer: ai, blocks: func() []block { return blocks }}, nil
	})
	reports, globErr := filepath.Glob(filepath.Join(dir, "reports", "*.md"))
	if globErr != nil {
		t.Fatal(globErr)
	}
	for _, path := range reports {
		if slices.Contains(old, path) { // one of the same day sorts anywhere
			continue
		}
		raw, readErr := os.ReadFile(path)
		if readErr != nil {
			t.Fatal(readErr)
		}
		report += string(raw)
	}
	if strings.Contains(fmt.Sprint(stdout.String(), report, err), "key-of-the-test") {
		t.Error("the key is written")
	}
	if strings.Contains(report, dir) {
		t.Error("the report names a folder of this machine")
	}
	return stdout.String(), report, err
}

func scripted(answers ...analysistest.Answer) *analysistest.Analyzer {
	ai := analysistest.New(nil)
	ai.ScriptMessages(answers...)
	return ai
}

func wantIn(t *testing.T, name, text string, wants ...string) {
	t.Helper()
	for _, want := range wants {
		if !strings.Contains(text, want) {
			t.Errorf("the %s lacks %q:\n%s", name, want, text)
		}
	}
}

func TestCases(t *testing.T) {
	t.Parallel()
	cases := mustLoadCases(t)
	if len(cases) != 10 {
		t.Fatalf("%d cases, want the ten of the design", len(cases))
	}
	for i, c := range cases {
		if c.number != i+1 {
			t.Errorf("%s is the case %d, want %d", c.name, c.number, i+1)
		}
		if c.What == "" || c.Title == "" || c.Expected.Look == "" {
			t.Errorf("%s: a case says what it checks, its title and what to look at", c.name)
		}
		// Cases 3 and 10 name what exists nowhere: nothing may be kept.
		if want := c.number != 3 && c.number != 10; c.Expected.Answer != want || want != (len(c.Expected.Any) > 0) || want == (len(c.Expected.Never) > 0) {
			t.Errorf("%s: expected %+v", c.name, c.Expected)
		}
	}
}

func TestDryRun(t *testing.T) {
	t.Parallel()
	out, report, err := tryOut(t.Context(), t, nil, "-dry-run")
	if err != nil || report != "" {
		t.Fatalf("run: %v, report %q", err, report)
	}
	wantIn(t, "output", out, "étape 1: likely $0.037; 3 of 3 cases leave at that cost before the cap of $0.08",
		"étape 2: likely $0.086; 7 of 7 cases leave at that cost before the cap of $0.18", "nothing was sent")
	for _, c := range mustLoadCases(t) {
		wantIn(t, "output", out, c.name)
	}

	// 0.04 $ holds one call at its highest cost, never a second one after a search.
	out, _, err = tryOut(t.Context(), t, nil, "-dry-run", "-cases", "05")
	if err != nil {
		t.Fatal(err)
	}
	wantIn(t, "output", out, "05-still-maintained", "correction: likely $0.012; 1 of 1 cases leave")
}

func TestArguments(t *testing.T) {
	t.Parallel()
	for name, args := range map[string][]string{
		"nothing to play":           {},
		"an unknown step":           {"-step", "3"},
		"a step and a case":         {"-step", "1", "-cases", "4"},
		"an unknown case":           {"-cases", "11"},
		"two cases to correct":      {"-cases", "4 5"},
		"an argument without flag":  {"-step", "1", "4"},
		"a cap cannot be asked for": {"-step", "1", "-max-usd", "1"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			ai := scripted(silent())
			if _, report, err := tryOut(t.Context(), t, ai, args...); err == nil || report != "" || ai.Messages() != 0 {
				t.Errorf("err = %v, report %q, %d calls; want an error before any of them", err, report, ai.Messages())
			}
		})
	}

	t.Run("a real run needs a key", func(t *testing.T) {
		t.Parallel()
		if _, report, err := tryOut(t.Context(), t, nil, "-step", "1"); err == nil || !strings.Contains(err.Error(), "ANTHROPIC_API_KEY") || report != "" {
			t.Errorf("err = %v, report %q, want the missing key and no report", err, report)
		}
	})
}

// The requests are those of the service, one for each case of the step, in order.
func TestSteps(t *testing.T) {
	t.Parallel()
	all := mustLoadCases(t)
	web, err := prompt.LoadWeb()
	if err != nil {
		t.Fatal(err)
	}
	for number, played := range map[string][]webCase{"1": all[:3], "2": all[3:]} {
		t.Run("step "+number, func(t *testing.T) {
			t.Parallel()
			ai := scripted(rights(played)...)
			out, report, err := tryOut(t.Context(), t, ai, "-step", number)
			if err != nil {
				t.Fatalf("run: %v\n%s", err, out)
			}
			bodies := ai.MessageBodies()
			if len(bodies) != len(played) {
				t.Fatalf("%d calls, want one for each of the %d cases", len(bodies), len(played))
			}
			for i, c := range played {
				var body struct {
					Tools    []struct{ Name string }
					Messages []struct{ Content []struct{ Text string } }
				}
				if err := json.Unmarshal(bodies[i], &body); err != nil || len(body.Messages) != 1 || len(body.Tools) != 1 || body.Tools[0].Name != "web_search" {
					t.Fatalf("%s: request %.300s, %v", c.name, bodies[i], err)
				}
				var sent struct {
					Question string `json:"question"`
				}
				object, final, _ := strings.Cut(body.Messages[0].Content[0].Text, "\n\n")
				if err := json.Unmarshal([]byte(object), &sent); err != nil || sent.Question != c.Question || final != web.Final {
					t.Errorf("%s: question sent %q, %v; want %q", c.name, sent.Question, err, c.Question)
				}
				wantIn(t, "report", report, "### "+c.name, c.Question)
			}
			wantIn(t, "output", out, fmt.Sprintf("spent: $%.4f of $", foundUSD*float64(len(played))))
			wantIn(t, "report", report, "étape "+number, fmt.Sprintf("consigne version %d,", web.Version), "claude-haiku-5-5", "Mots des recherches : `mots cherchés`",
				"dorvik.example : https://www.dorvik.example/page", "Passages cités", "| `end_turn` | 1 | 15000 | 1000 | 0.01200 $ |")
		})
	}
}

func TestJudgedAnswers(t *testing.T) {
	t.Parallel()
	t.Run("a sentence kept where nothing exists fails the run, and the next cases are still played", func(t *testing.T) {
		t.Parallel()
		ai := scripted(silent(), silent(), found("Quorvabel compresse des journaux."))
		out, report, err := tryOut(t.Context(), t, ai, "-step", "1")
		if err == nil || !strings.Contains(err.Error(), "fails its case") {
			t.Fatalf("err = %v, want a failed case\n%s", err, out)
		}
		wantIn(t, "report", report, "**Faute** : 03-invented-tool, 1 phrase gardée", "texte interdit : `Quorvabel`", "| 0 sur 2 | 0 sur 1 |")
	})

	t.Run("what the checks leave out is written with its reason", func(t *testing.T) {
		t.Parallel()
		answer := found("Kopia existe.")
		answer.Result.Blocks = append(answer.Result.Blocks, analysis.TextBlock{Text: "\nKopia est libre."})
		_, report, err := tryOut(t.Context(), t, scripted(answer), "-cases", "1")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "Abandonnée", "sans citation :\n\n```text\nKopia est libre.\n```")
	})

	t.Run("a passage taken away is written after its sentence, with its page", func(t *testing.T) {
		t.Parallel()
		const passage = "Kopia is free.\n```\n# Not a title"
		answer := found(passage)
		answer.Result.Blocks = append([]analysis.TextBlock{{Text: "Kopia est libre. "}}, answer.Result.Blocks...)
		answer.Result.Blocks = append(answer.Result.Blocks, found("\nKopia est un outil.").Result.Blocks...)
		_, report, err := tryOut(t.Context(), t, scripted(answer), "-cases", "1")
		if err != nil {
			t.Fatal(err)
		}
		const page = "https://www.dorvik.example/page"
		wantIn(t, "report", report, "```text\nKopia est libre.\ndorvik.example : "+page+"\n```\n\nPassage enlevé, et sa page :\n\n````text\n« "+passage+" »\n  "+page+"\n````\n",
			"```text\nKopia est un outil.\ndorvik.example : "+page+"\n```\n")
		if n := strings.Count(report, "Passage enlevé"); n != 1 {
			t.Errorf("%d passages taken away, want one:\n%s", n, report)
		}
	})

	t.Run("an answer cut before its end is not one that found nothing", func(t *testing.T) {
		t.Parallel()
		cut := silent()
		cut.Result.StopReason = "max_tokens"
		_, report, err := tryOut(t.Context(), t, scripted(cut), "-cases", "3")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "| 0 sur 0 | 0 sur 1 |", "`max_tokens`")
	})

	t.Run("an expected text is found whatever its spaces", func(t *testing.T) {
		t.Parallel()
		_, report, err := tryOut(t.Context(), t, scripted(found("Le musée ouvre à 10\u00a0h\u202f30.")), "-cases", "6")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "| 1 sur 1 | 0 sur 0 |")
	})

	// Case 7 describes a product without its name: it is none of the seven useful cases.
	for name, tt := range map[string]struct {
		answer analysistest.Answer
		says   string
		fault  bool
	}{
		"its name is found":         {found("Cette cafetière est une Chemex."), "le nom est trouvé", false},
		"nothing is no fault":       {silent(), "rien de gardé, ce qui n'est pas une faute", false},
		"another name is a fault":   {found("Cette cafetière est une Dorvik."), "**Faute** : 07-described-not-named, ", true},
		"a cut answer says no name": {analysistest.Answered(analysis.Result{StopReason: "max_tokens", Usage: foundUsage}), "réponse coupée", false},
	} {
		t.Run("the case without a name is counted apart: "+name, func(t *testing.T) {
			t.Parallel()
			_, report, err := tryOut(t.Context(), t, scripted(tt.answer), "-cases", "7")
			if (err != nil) != tt.fault {
				t.Errorf("err = %v, want a fault: %t", err, tt.fault)
			}
			wantIn(t, "report", report, "| 0 sur 0 | 0 sur 0 |", "Cas 7, compté à part : ", tt.says)
		})
	}

	t.Run("the words of a billed search that were not read are said", func(t *testing.T) {
		t.Parallel()
		two, none := silent(), silent()
		two.Result.Usage.WebSearches = 2
		none.Result.Usage.WebSearches = 0
		for _, tt := range []struct {
			answer analysistest.Answer
			words  []string
			want   string
		}{
			{two, []string{"mots cherchés"}, "Mots des recherches : `mots cherchés`, non lus (1 sur 2)"},
			{two, nil, "Mots des recherches : non lus (2 sur 2)"},
			{none, nil, "Mots des recherches : aucune recherche"},
		} {
			_, report, err := tryWith(t.Context(), t, scripted(tt.answer), searching(tt.words...), "-cases", "10")
			if err != nil {
				t.Fatal(err)
			}
			wantIn(t, "report", report, tt.want)
		}
	})

	t.Run("the raw answer is always given, block by block", func(t *testing.T) {
		t.Parallel()
		blocks := []block{
			{text: "Je cherche."},
			{search: true, text: "licence de Kopia"},
			{text: "Kopia est libre"},
			{search: true},
			{text: "Kopia est `libre`.\n", citations: 1},
			{text: "```\nTyl", citations: 2},
		}
		want := "**Réponse brute**\n\nBloc 1, texte, 0 citation :\n\n```text\nJe cherche.\n```\n\nBloc 2, recherche : `licence de Kopia`\n\n" +
			"Bloc 3, texte, 0 citation :\n\n```text\nKopia est libre\n```\n\nBloc 4, recherche : mots non lus\n\n" +
			"Bloc 5, texte, 1 citation :\n\n```text\nKopia est `libre`.\n\n```\n\nBloc 6, texte, 2 citations :\n\n````text\n```\nTyl\n````\n"
		outage := silent()
		outage.Result.SearchErrors = []string{"unavailable"}
		for name, answer := range map[string]analysistest.Answer{"a sentence kept": found("Kopia est Apache."), "nothing kept": silent(), "an outage": outage} {
			_, report, err := tryWith(t.Context(), t, scripted(answer), blocks, "-cases", "1")
			if (err != nil) != (name == "an outage") {
				t.Errorf("%s: %v", name, err)
			}
			if !strings.HasSuffix(report, want) {
				t.Errorf("%s: the report does not end with the blocks:\n%s", name, report)
			}
		}
	})

	t.Run("the raw answer is given when its body could not be read again", func(t *testing.T) {
		t.Parallel()
		_, report, err := tryWith(t.Context(), t, scripted(found("Kopia est Apache.")), nil, "-cases", "1")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "**Réponse brute**\n\nBloc 1, texte, 1 citation :\n\n```text\nKopia est Apache.\n```")
	})

	t.Run("a call lasts 60 seconds at most", func(t *testing.T) {
		t.Parallel()
		ai := scripted(silent())
		ai.OnMessage(func(ctx context.Context, _ int) {
			if end, ok := ctx.Deadline(); !ok || time.Until(end) > 60*time.Second || time.Until(end) < 30*time.Second {
				t.Errorf("a call may last until %s, want 60 seconds", end)
			}
		})
		if _, _, err := tryOut(t.Context(), t, ai, "-cases", "3"); err != nil || ai.Messages() != 1 {
			t.Errorf("err = %v after %d calls", err, ai.Messages())
		}
	})

	t.Run("a dear case says to stop there", func(t *testing.T) {
		t.Parallel()
		answer := silent()
		answer.Result.Usage = analysis.Usage{WebSearches: 2, Input: 100_000, Output: 2_000} // 0.031 $
		_, report, err := tryOut(t.Context(), t, scripted(answer), "-cases", "1")
		if err == nil || !strings.Contains(err.Error(), "tell Ghislain") {
			t.Errorf("err = %v, want the alarm", err)
		}
		wantIn(t, "report", report, "Au-dessus de 0.03 $ par cas")
	})
}

func TestStops(t *testing.T) {
	t.Parallel()
	outage := analysistest.Answered(analysis.Result{StopReason: "end_turn", SearchErrors: []string{"unavailable"}, Usage: analysis.Usage{Input: 100, Output: 10}})
	over := silent()
	over.Result.Usage = analysis.Usage{WebSearches: 4}
	highest := silent()
	highest.Result.Usage = analysis.Usage{WebSearches: 3} // 0.03 $
	for name, tt := range map[string]struct {
		answers []analysistest.Answer
		calls   int
		want    error
		says    string
		spent   string
		average string // of the answers that came
	}{
		"at the first refusal":             {[]analysistest.Answer{{Rejected: &analysis.RejectedError{Status: 400, Type: "invalid_request_error"}}}, 1, nil, "refus du service, statut 400", "$0.0000", "$0.0000"},
		"at a call without an answer":      {[]analysistest.Answer{{NoAnswer: true}}, 1, nil, "aucune réponse", "$0.0330", "$0.0000"},
		"at an answer that is unreadable":  {[]analysistest.Answer{{Unreadable: true}}, 1, analysis.ErrUnreadableAnswer, "aucune réponse", "$0.0330", "$0.0000"},
		"at an outage of the search":       {[]analysistest.Answer{outage}, 1, errOutage, "n'a pas pu chercher", "$0.0000", "$0.0000"},
		"at a call that costs too much":    {[]analysistest.Answer{over}, 1, errReserve, "plus que son coût maximal", "$0.0400", "$0.0400"},
		"before the cap":                   {[]analysistest.Answer{highest}, 2, errCap, "pouvait dépasser le plafond", "$0.0600", "$0.0300"},
		"a refusal costs no case anything": {[]analysistest.Answer{silent(), {Rejected: &analysis.RejectedError{Status: 429, Type: "rate_limit_error"}}}, 2, nil, "statut 429", "$0.0120", "$0.0120"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			ai := scripted(tt.answers...)
			out, report, err := tryOut(t.Context(), t, ai, "-step", "1")
			if err == nil || !strings.Contains(err.Error(), "the run stopped") || (tt.want != nil && !errors.Is(err, tt.want)) {
				t.Errorf("err = %v, want a stop by %v", err, tt.want)
			}
			if ai.Messages() != tt.calls {
				t.Errorf("%d calls, want %d", ai.Messages(), tt.calls)
			}
			wantIn(t, "report", report, "**Passage arrêté**", tt.says)
			wantIn(t, "output", out, "spent: "+tt.spent, tt.average+" a case")
		})
	}

	t.Run("when it is interrupted", func(t *testing.T) {
		t.Parallel()
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		ai := scripted(silent())
		_, report, err := tryOut(ctx, t, ai, "-step", "1")
		if !errors.Is(err, context.Canceled) || ai.Messages() != 0 {
			t.Errorf("err = %v, %d calls; want none", err, ai.Messages())
		}
		wantIn(t, "report", report, "commande interrompue")
	})
}

// roundTrip is an HTTP transport of the test: nothing leaves.
type roundTrip func(*http.Request) (*http.Response, error)

func (f roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestAnswerBlocks(t *testing.T) {
	t.Parallel()
	const answer = `{"content":[{"type":"server_tool_use","name":"web_search","input":{"query":"licence de Dorvik"}},` +
		`{"type":"web_search_tool_result","content":[]},{"type":"server_tool_use","name":"web_search","input":{}},{"type":"server_tool_use","name":"web_search","input":{"query":"Dorvik"}},{"type":"text","text":"Dorvik ","citations":null},{"type":"text","text":"est libre.","citations":[{"type":"web_search_result_location"},{"type":"unknown"}]}]}`
	body, status := answer, http.StatusOK
	answers := &answerBlocks{next: roundTrip(func(*http.Request) (*http.Response, error) {
		return &http.Response{StatusCode: status, Body: io.NopCloser(strings.NewReader(body))}, nil
	})}
	send := func() string {
		t.Helper()
		req, err := http.NewRequestWithContext(t.Context(), http.MethodPost, "https://service.example/", http.NoBody)
		if err != nil {
			t.Fatal(err)
		}
		res, err := answers.RoundTrip(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = res.Body.Close() }()
		read, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		return string(read)
	}
	if got := send(); got != answer {
		t.Errorf("the client reads %q, want the answer untouched", got)
	}
	// Every citation counts, even one that the service does not know: the report says what the AI sent.
	want := []block{{search: true, text: "licence de Dorvik"}, {search: true}, {search: true, text: "Dorvik"}, {text: "Dorvik "}, {text: "est libre.", citations: 2}}
	if got := answers.last(); !slices.Equal(got, want) {
		t.Errorf("blocks %+v, want %+v", got, want)
	}
	body, status = `{"error":{}}`, http.StatusBadRequest
	if got := send(); got != body || len(answers.last()) != 0 {
		t.Errorf("after a refusal: body %q, blocks %+v; want its body and none of the answer before", got, answers.last())
	}
}
