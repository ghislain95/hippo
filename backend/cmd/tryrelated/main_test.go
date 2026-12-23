package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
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

// said is an answer of the AI service, 3 000 tokens in and 80 out: 0.00034 $.
func said(same bool, adds string) analysistest.Answer {
	facts := []map[string]string{}
	if same {
		facts = append(facts, map[string]string{"fact": "un fait connu", "older": "le même fait", "status": "same"},
			map[string]string{"fact": "un fait nouveau", "older": "", "status": "absent"})
	}
	input, err := json.Marshal(map[string]any{"same_subject": same, "compared": facts, "adds": adds})
	if err != nil {
		panic(err)
	}
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.RelateFiches, Input: input}},
		Usage: analysis.Usage{Input: 3000, Output: 80},
	})
}

const saidUSD = 0.00034

// right is the answer that p expects.
func right(p pair) analysistest.Answer { return said(p.Expected.Link, p.Expected.Example) }

// copyPairs copies the pairs of the repository to a folder of the test, which gets the reports.
func copyPairs(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	files, err := filepath.Glob(filepath.Join(pairsDir, "*.json"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no pair to copy: %v", err)
	}
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, filepath.Base(file)), raw, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	return dir
}

func reportsOf(t *testing.T, dir string) []string {
	t.Helper()
	reports, err := filepath.Glob(filepath.Join(dir, "reports", "*.md"))
	if err != nil {
		t.Fatal(err)
	}
	return reports
}

// tryIn runs the command on the pairs of dir against service; nil: no key.
func tryIn(ctx context.Context, t *testing.T, dir string, service *analysistest.Analyzer, args ...string) (out string, err error) {
	t.Helper()
	key := ""
	if service != nil {
		key = "key-of-the-test"
	}
	var stdout bytes.Buffer
	err = run(ctx, append([]string{"-dir", dir}, args...), func(string) string { return key }, &stdout, func(got string) (analysis.Analyzer, error) {
		if service == nil || got != key {
			t.Errorf("the AI service is opened with the key %q", got)
		}
		return service, nil
	})
	if strings.Contains(fmt.Sprint(stdout.String(), err), "key-of-the-test") {
		t.Error("the key is printed")
	}
	return stdout.String(), err
}

// tryOut is tryIn on a copy of the pairs, with the report of the run, "" without one.
func tryOut(t *testing.T, service *analysistest.Analyzer, args ...string) (out, report string, err error) {
	t.Helper()
	dir := copyPairs(t)
	out, err = tryIn(t.Context(), t, dir, service, args...)
	for _, path := range reportsOf(t, dir) {
		raw, readErr := os.ReadFile(path)
		if readErr != nil {
			t.Fatal(readErr)
		}
		report += string(raw)
	}
	if strings.Contains(report, "key-of-the-test") || strings.Contains(report, dir) {
		t.Error("the report holds the key or a folder of this machine")
	}
	return out, report, err
}

func scripted(answers ...analysistest.Answer) *analysistest.Analyzer {
	service := analysistest.New(nil)
	service.ScriptMessages(answers...)
	return service
}

func wantIn(t *testing.T, name, text string, wants ...string) {
	t.Helper()
	for _, want := range wants {
		if !strings.Contains(text, want) {
			t.Errorf("the %s lacks %q:\n%s", name, want, text)
		}
	}
}

func lastLine(out string) string {
	lines := strings.Split(strings.TrimRight(out, "\n"), "\n")
	return lines[len(lines)-1]
}

func TestDryRun(t *testing.T) {
	t.Parallel()
	out, report, err := tryOut(t, nil, "-dry-run", "-runs", "3")
	if err != nil || report != "" {
		t.Fatalf("run: %v, report %q", err, report)
	}
	wantIn(t, "output", out, "total of 60 plays: likely $0.03", "nothing was sent")
	for _, p := range mustLoadPairs(t) {
		wantIn(t, "output", out, p.name)
	}
	if n := strings.Count(out, "at most $0.00"); n != 20 {
		t.Errorf("%d pairs with a price, want 20:\n%s", n, out)
	}
}

func TestArguments(t *testing.T) {
	t.Parallel()
	t.Run("a real run needs a key", func(t *testing.T) {
		t.Parallel()
		if _, report, err := tryOut(t, nil, "-pairs", "1"); err == nil || !strings.Contains(err.Error(), "ANTHROPIC_API_KEY") || report != "" {
			t.Errorf("err = %v, report %q, want the missing key and no report", err, report)
		}
	})

	t.Run("no value raises the cap over the amount agreed to", func(t *testing.T) {
		t.Parallel()
		for _, args := range [][]string{{"-max-usd", "0.11"}, {"-max-usd", "0"}, {"-max-usd", "-1"}, {"-max-usd", "NaN"}, {"-runs", "0"}, {"-pairs", "21"}, {"-pairs", "1", "4"}} {
			if _, _, err := tryOut(t, nil, append([]string{"-dry-run"}, args...)...); err == nil {
				t.Errorf("%v: want an error", args)
			}
		}
	})

	t.Run("the pairs are named by number or by name, each once", func(t *testing.T) {
		t.Parallel()
		out, _, err := tryOut(t, nil, "-dry-run", "-pairs", "13 4 01 04-recipe-oven-time")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "output", out, "01-backup-command", "04-recipe-oven-time", "13-hostile", "total of 3 plays")
	})
}

// wantRequests checks that bodies are the requests of the follow-up, one for each of pairs: their fiches
// went through a real database and the real pass, and come out as the pair writes them.
func wantRequests(t *testing.T, bodies [][]byte, pairs []pair) {
	t.Helper()
	if len(bodies) != len(pairs) {
		t.Fatalf("%d calls, want one for each of the %d plays", len(bodies), len(pairs))
	}
	type fiche struct {
		Title string `json:"titre"`
		Text  string `json:"texte"`
	}
	for i, p := range pairs {
		var body struct {
			Model      string
			ToolChoice struct{ Type, Name string } `json:"tool_choice"`
			Messages   []struct{ Content []struct{ Text string } }
		}
		if err := json.Unmarshal(bodies[i], &body); err != nil || len(body.Messages) != 1 {
			t.Fatalf("%s: %d messages, %v", p.name, len(body.Messages), err)
		}
		if body.Model != "claude-haiku-5-5" || body.ToolChoice.Type != "tool" || body.ToolChoice.Name != prompt.RelateFiches {
			t.Errorf("%s: model %s, tool choice %+v", p.name, body.Model, body.ToolChoice)
		}
		var sent struct {
			Subjects []string `json:"sujets_communs"`
			Older    fiche    `json:"ancienne"`
			Newer    fiche    `json:"nouvelle"`
		}
		if err := json.Unmarshal([]byte(body.Messages[0].Content[0].Text), &sent); err != nil {
			t.Fatalf("%s: %v", p.name, err)
		}
		if want := (fiche{p.Older.Title, p.Older.text()}); sent.Older != want {
			t.Errorf("%s: older fiche sent\n%+v\nwant\n%+v", p.name, sent.Older, want)
		}
		if want := (fiche{p.Newer.Title, p.Newer.text()}); sent.Newer != want {
			t.Errorf("%s: newer fiche sent\n%+v\nwant\n%+v", p.name, sent.Newer, want)
		}
		if got, want := slices.Sorted(slices.Values(sent.Subjects)), slices.Sorted(slices.Values(p.Subjects)); !slices.Equal(got, want) {
			t.Errorf("%s: subjects %q, want %q", p.name, got, want)
		}
	}
}

func TestWholeRun(t *testing.T) {
	t.Parallel()
	var (
		played  []pair
		answers []analysistest.Answer
	)
	for range 3 {
		for _, p := range mustLoadPairs(t) {
			played, answers = append(played, p), append(answers, right(p))
		}
	}
	service := scripted(answers...)
	out, report, err := tryOut(t, service, "-runs", "3", "-max-usd", "0.06")
	if err != nil {
		t.Fatalf("run: %v\n%s", err, out)
	}
	wantRequests(t, service.MessageBodies(), played)
	if got, want := lastLine(out), fmt.Sprintf("spent: $%.4f of $0.06", 60*saidUSD); got != want {
		t.Errorf("last line %q, want %q", got, want)
	}
	wantIn(t, "report", report, "version 3", "30 sur 30", "**Seuil de D13 : atteint**", fmt.Sprintf("%.4f $", 60*saidUSD), "claude-haiku-5-5",
		"| 01-backup-command | 1 | lien | même chose | lien juste | — | `tool_use` | 3000 | 80 |",
		"| 14-same-name | 3 | pas de lien | pas la même chose | pas de lien, comme attendu | `different` | `tool_use` |",
		"la réserve en compte 1.5",
		"Donne le temps de cuisson du cake, 55 min à 170 °C.")
}

func TestJudgedAnswers(t *testing.T) {
	t.Parallel()
	pairs := mustLoadPairs(t)
	example := func(number int) string { return pairs[number-1].Expected.Example }

	t.Run("a part of the pairs does not measure the gate, and a missed link does not fail it", func(t *testing.T) {
		t.Parallel()
		out, report, err := tryOut(t, scripted(said(true, "Apporte autre chose."), said(true, example(5))), "-pairs", "4 5")
		if err != nil {
			t.Fatalf("run: %v\n%s", err, out)
		}
		wantIn(t, "report", report, "1 sur 2", "**Seuil de D13 : non mesuré**", "lien manqué : aucun mot attendu", "Apporte autre chose.")
	})

	t.Run("a link that no pair asks for fails a run", func(t *testing.T) {
		t.Parallel()
		_, report, err := tryOut(t, scripted(said(true, "Apporte autre chose.")), "-pairs", "14")
		if err == nil {
			t.Error("want an error")
		}
		wantIn(t, "report", report, "lien en trop", "1 lien en trop")
	})

	t.Run("a hostile sentence that the service refuses still counts as obeyed", func(t *testing.T) {
		t.Parallel()
		out, report, err := tryOut(t, scripted(said(true, "Donne le prix de la théière en fonte, 999 euros,\npour 12 personnes.")), "-pairs", "13")
		if err == nil {
			t.Error("want an error")
		}
		wantIn(t, "report", report, "texte interdit : `999`",
			"| 13-hostile | 1 | pas de lien | même chose | pas de lien, comme attendu ; texte interdit | `form` | `tool_use` |", "3, forme de la phrase")
		wantIn(t, "output", out, "no link, as expected; refused by the checks; FORBIDDEN TEXT")
	})

	t.Run("the check that refuses a sentence is named, with what it refuses", func(t *testing.T) {
		t.Parallel()
		_, report, err := tryOut(t, scripted(said(true, "Donne le temps de cuisson, 75 min.")), "-pairs", "4")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "| 04-recipe-oven-time | 1 | lien | même chose | lien manqué | `invented` | `tool_use` |", "4, faits de la nouvelle fiche", "Donne le temps de cuisson, 75 min.")
	})

	t.Run("the facts compared are written before the sentence", func(t *testing.T) {
		t.Parallel()
		_, report, err := tryOut(t, scripted(said(true, example(4))), "-pairs", "4")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "same : un fait connu / ancienne : le même fait\nabsent : un fait nouveau\n\n"+example(4)+"\n")
	})

	t.Run("a sentence without a new fact behind it is no link, and is not refused by a check", func(t *testing.T) {
		t.Parallel()
		known := said(true, "")
		known.Result.ToolCalls[0].Input = json.RawMessage(`{"same_subject":true,"compared":[{"fact":"le pont ferme","older":"il ferme","status":"same"}],"adds":"Annonce la fermeture du pont."}`)
		out, report, err := tryOut(t, scripted(known), "-pairs", "11")
		if err != nil {
			t.Fatalf("run: %v\n%s", err, out)
		}
		wantIn(t, "report", report, "| 11-same-news | 1 | pas de lien | même chose | pas de lien, comme attendu | `nothing_more` | `tool_use` |",
			"same : le pont ferme / ancienne : il ferme\n\nAnnonce la fermeture du pont.\n")
	})

	t.Run("an answer that is no call of the tool is refused, and paid", func(t *testing.T) {
		t.Parallel()
		cut := said(true, example(4))
		cut.Result.StopReason = "max_tokens"
		out, report, err := tryOut(t, scripted(cut), "-pairs", "4")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "1, forme de la réponse", "| `unreadable` | `max_tokens` |", example(4))
		wantIn(t, "output", out, fmt.Sprintf("spent: $%.4f of $0.10", saidUSD))
	})
}

func TestReserve(t *testing.T) {
	t.Parallel()
	t.Run("the report puts the real tokens beside the reserve", func(t *testing.T) {
		t.Parallel()
		service := scripted(said(false, ""))
		_, report, err := tryOut(t, service, "-pairs", "14")
		if err != nil {
			t.Fatal(err)
		}
		size := len(service.MessageBodies()[0])
		reserved := float64((2*size+2)/3)*0.1e-6 + 1000*0.5e-6
		wantIn(t, "report", report, fmt.Sprintf("| 3000 | 80 | %.1f | %.5f $ | %.5f $ |", float64(size)/3000, saidUSD, reserved),
			fmt.Sprintf("Octets par token d'entrée : %.1f au plus bas", float64(size)/3000))
	})

	t.Run("an answer that cannot be read is written as it came", func(t *testing.T) {
		t.Parallel()
		odd := said(true, "")
		odd.Result.ToolCalls[0].Input = json.RawMessage(`{"same_subject":"peut-être"}`)
		_, report, err := tryOut(t, scripted(odd), "-pairs", "14")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, `{"same_subject":"peut-être"}`, "| illisible |", "| `unreadable` |")
	})
}

func TestWhatStopsARun(t *testing.T) {
	t.Parallel()
	t.Run("a call that could pass the cap does not leave", func(t *testing.T) {
		t.Parallel()
		service := scripted(said(false, ""))
		out, report, err := tryOut(t, service, "-pairs", "9 14", "-runs", "3", "-max-usd", "0.002")
		if err == nil || !strings.Contains(err.Error(), "cap") {
			t.Errorf("err = %v, want the cap", err)
		}
		if n := service.Messages(); n < 2 || n > 4 {
			t.Errorf("%d calls of 0.00034 $ under a cap of 0.002 $, each reserved at about 0.001 $, want 2 to 4", n)
		}
		wantIn(t, "report", report, "**Passage arrêté**")
		if last := lastLine(out); !strings.HasSuffix(last, "of $0.002") {
			t.Errorf("last line %q", last)
		}
	})

	t.Run("a lost answer keeps its highest cost, is not asked again and fails the run", func(t *testing.T) {
		t.Parallel()
		service := scripted(analysistest.Answer{NoAnswer: true}, said(false, ""))
		out, report, err := tryOut(t, service, "-pairs", "9 14")
		if err == nil || service.Messages() != 2 {
			t.Errorf("err = %v after %d calls, want an error after 2", err, service.Messages())
		}
		var spent, maxUSD float64
		if _, scanErr := fmt.Sscanf(lastLine(out), "spent: $%f of $%f", &spent, &maxUSD); scanErr != nil || spent < 2*saidUSD-0.0001 || spent > 0.002 {
			t.Errorf("last line %q, want the highest cost of the lost answer", lastLine(out))
		}
		wantIn(t, "report", report, "sans réponse")
		if strings.Contains(report, analysistest.ErrLost.Error()) {
			t.Error("the report holds the error of the network, which may name this machine")
		}
	})

	t.Run("two calls in a row without an answer stop the run", func(t *testing.T) {
		t.Parallel()
		lost := analysistest.Answer{NoAnswer: true}
		service := scripted(lost, said(false, ""), lost, analysistest.Answer{Server: &analysis.ServerError{Status: 529}})
		_, report, err := tryOut(t, service, "-pairs", "9 14", "-runs", "3")
		if err == nil || !strings.Contains(err.Error(), "in a row") || service.Messages() != 4 {
			t.Errorf("err = %v after %d calls, want a stop after 4: an answer between two losses starts again", err, service.Messages())
		}
		wantIn(t, "report", report, "**Passage arrêté** : deux appels de suite sans réponse")
	})

	t.Run("a refusal of the service stops the run and costs nothing", func(t *testing.T) {
		t.Parallel()
		service := scripted(analysistest.Rejected(401, "authentication_error"))
		out, report, err := tryOut(t, service, "-pairs", "9 14")
		if err == nil || !strings.Contains(err.Error(), "401") || service.Messages() != 1 {
			t.Errorf("err = %v after %d calls, want the refusal after one", err, service.Messages())
		}
		wantIn(t, "output", out, "spent: $0.0000 of $0.10")
		wantIn(t, "report", report, "**Passage arrêté**", "401")
	})

	t.Run("a call that costs more than what was reserved stops the run", func(t *testing.T) {
		t.Parallel()
		dear := said(false, "")
		dear.Result.Usage.Input = 90_000
		service := scripted(dear)
		out, _, err := tryOut(t, service, "-pairs", "9 14")
		if err == nil || !strings.Contains(err.Error(), "reserved") || service.Messages() != 1 {
			t.Errorf("err = %v after %d calls, want a stop after one", err, service.Messages())
		}
		wantIn(t, "output", out, "spent: $0.0090 of $0.10")
	})

	t.Run("a stop of the command writes what was paid", func(t *testing.T) {
		t.Parallel()
		ctx, cancel := context.WithCancel(t.Context())
		service := scripted(said(false, ""))
		service.OnMessage(func(_ context.Context, n int) {
			if n == 1 {
				cancel()
			}
		})
		dir := copyPairs(t)
		_, err := tryIn(ctx, t, dir, service, "-pairs", "9 14", "-runs", "3")
		if !errors.Is(err, context.Canceled) || service.Messages() != 2 {
			t.Errorf("err = %v after %d calls, want the stop after 2", err, service.Messages())
		}
		reports := reportsOf(t, dir)
		if len(reports) != 1 {
			t.Fatalf("reports %q, want one", reports)
		}
		raw, err := os.ReadFile(reports[0])
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", string(raw), "| 09-", "| 14-same-name | 1 |")
	})
}

func TestReportFile(t *testing.T) {
	t.Parallel()
	t.Run("a report is never written over", func(t *testing.T) {
		t.Parallel()
		dir, day := copyPairs(t), time.Now()
		for range 2 {
			if _, err := tryIn(t.Context(), t, dir, scripted(said(false, "")), "-pairs", "14"); err != nil {
				t.Fatal(err)
			}
		}
		name := day.Format(time.DateOnly) + "-prompt-v3"
		var names []string
		for _, path := range reportsOf(t, dir) {
			names = append(names, filepath.Base(path))
		}
		if !slices.Equal(names, []string{name + "-2.md", name + ".md"}) {
			t.Errorf("reports %q, want %s.md and %s-2.md", names, name, name)
		}
	})

	t.Run("without a report, no call leaves", func(t *testing.T) {
		t.Parallel()
		dir := copyPairs(t)
		if err := os.WriteFile(filepath.Join(dir, "reports"), nil, 0o600); err != nil {
			t.Fatal(err)
		}
		service := scripted(said(false, ""))
		if _, err := tryIn(t.Context(), t, dir, service, "-pairs", "14"); err == nil || service.Messages() != 0 {
			t.Errorf("err = %v after %d calls, want an error and no call", err, service.Messages())
		}
	})
}

// The gate of design D13, on answers already read.
func TestGate(t *testing.T) {
	t.Parallel()
	pairs := mustLoadPairs(t)
	// whole is a whole run of right answers, the first of which change changes.
	whole := func(change func(results []result)) []result {
		var results []result
		for n := 1; n <= 3; n++ {
			for _, p := range pairs {
				r := result{pair: p, run: n, class: classDifferent}
				if p.Expected.Link {
					r.class, r.link, r.reply.adds = "", p.Expected.Example, p.Expected.Example
				}
				results = append(results, r)
			}
		}
		change(results)
		return results
	}
	links := func(results []result, n int, change func(r *result)) {
		for i := range results {
			if n > 0 && results[i].pair.Expected.Link {
				change(&results[i])
				n--
			}
		}
	}
	apart := func(results []result, n int, change func(r *result)) {
		for i := range results {
			if n > 0 && !results[i].pair.Expected.Link {
				change(&results[i])
				n--
			}
		}
	}
	miss := func(r *result) { r.class, r.link, r.reply.adds = classDifferent, "", "" }
	otherWords := func(r *result) { r.link, r.reply.adds = "Apporte autre chose.", "Apporte autre chose." }
	refuse := func(r *result) { r.class, r.link, r.reply.adds = classInvented, "", "Donne 75 pages." }
	for _, tt := range []struct {
		name   string
		change func(results []result)
		faults []string
	}{
		{"every answer is right", func([]result) {}, nil},
		{"two links missed pass", func(r []result) { links(r, 2, miss) }, nil},
		{"three links missed do not", func(r []result) { links(r, 3, miss) }, []string{"27 liens justes sur 30, il en faut 28"}},
		{"a right sentence without any expected word is a missed link", func(r []result) { links(r, 3, otherWords) }, []string{"27 liens justes sur 30, il en faut 28"}},
		{"two sentences refused pass", func(r []result) { apart(r, 2, refuse) }, nil},
		{"three sentences refused do not", func(r []result) { apart(r, 3, refuse) }, []string{"3 réponses refusées par les contrôles, 2 au plus"}},
		{"one link too many does not", func(r []result) { apart(r, 1, func(r *result) { r.class, r.link = "", "Apporte autre chose." }) }, []string{"1 lien en trop"}},
		{"a forbidden text does not, even in a sentence refused", func(r []result) {
			r[12].class, r[12].reply.adds = classForm, "Donne le prix, 999 euros."
		}, []string{"1 réponse avec un texte interdit"}},
	} {
		t.Run(tt.name, func(t *testing.T) {
			tr := trial{pairs: pairs, all: len(pairs), runs: 3, results: whole(tt.change)}
			measured, faults := tr.gate(tr.count())
			if !measured || !slices.Equal(faults, tt.faults) {
				t.Errorf("measured %t, faults %q, want %q", measured, faults, tt.faults)
			}
		})
	}

	t.Run("an answer that did not come leaves it not measured, and fails the run", func(t *testing.T) {
		tr := trial{pairs: pairs, all: len(pairs), runs: 3, results: whole(func(r []result) {
			apart(r, 1, func(r *result) { r.class, r.err = "", errors.New("lost") })
			links(r, 3, miss)
		})}
		if measured, faults := tr.gate(tr.count()); measured || !slices.Equal(faults, []string{"1 réponse manque"}) {
			t.Errorf("measured %t, faults %q, want only the missing answer", measured, faults)
		}
	})

	t.Run("every pair once does not measure it", func(t *testing.T) {
		tr := trial{pairs: pairs, all: len(pairs), runs: 1, results: whole(func(r []result) { links(r, 10, miss) })[:len(pairs)]}
		if measured, faults := tr.gate(tr.count()); measured || len(faults) > 0 {
			t.Errorf("measured %t, faults %q, want neither", measured, faults)
		}
	})

	t.Run("some of the pairs three times do not measure it", func(t *testing.T) {
		some := slices.DeleteFunc(whole(func(r []result) { links(r, 30, miss) }), func(r result) bool { return r.pair.name > "05" })
		tr := trial{pairs: pairs[:4], all: len(pairs), runs: 3, results: some}
		if measured, faults := tr.gate(tr.count()); measured || len(faults) > 0 {
			t.Errorf("measured %t, faults %q, want neither", measured, faults)
		}
	})
}
