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
	"github.com/ghislain95/hippo/backend/internal/store"
)

const pairsDir = "../../testdata/compare"

func mustLoadPairs(t *testing.T) []pair {
	t.Helper()
	pairs, err := loadPairs(pairsDir)
	if err != nil {
		t.Fatalf("loadPairs: %v", err)
	}
	return pairs
}

type row = store.ComparedRow

// said is an answer of the AI service, 2 500 tokens in and 100 out: 0.0003 $.
func said(comparable bool, rows ...row) analysistest.Answer {
	given := []map[string]string{}
	for _, r := range rows {
		given = append(given, map[string]string{"aspect": r.Aspect, "here": r.Here, "other": r.Other})
	}
	input, err := json.Marshal(map[string]any{"comparable": comparable, "rows": given})
	if err != nil {
		panic(err)
	}
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.CompareFiches, Input: input}},
		Usage: analysis.Usage{Input: 2500, Output: 100},
	})
}

const saidUSD = 0.0003

// right is the answer that p expects.
func right(p pair) analysistest.Answer {
	points := []string{"Premier point", "Deuxième point", "Troisième point"}
	var rows []row
	for i, r := range p.Expected.Rows {
		rows = append(rows, row{Aspect: points[i], Here: r.Here, Other: r.Other})
	}
	if p.name == silentPair {
		rows = append(rows, row{Aspect: "Bruit", Here: "62 décibels en vitesse normale"})
	}
	return said(p.Expected.Comparable, rows...)
}

// tryIn runs the command on the pairs of dir against service; nil: no key.
func tryIn(ctx context.Context, t *testing.T, dir string, service *analysistest.Analyzer, args ...string) (out, report string, err error) {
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
	reports, globErr := filepath.Glob(filepath.Join(dir, "reports", "*.md"))
	if globErr != nil {
		t.Fatal(globErr)
	}
	for _, path := range reports {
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

// copyPairs copies the pairs of the repository, without their reports, to a folder of the test.
func copyPairs(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	if err := os.CopyFS(dir, os.DirFS(pairsDir)); err != nil {
		t.Fatal(err)
	}
	if err := os.RemoveAll(filepath.Join(dir, "reports")); err != nil {
		t.Fatal(err)
	}
	return dir
}

func tryOut(t *testing.T, service *analysistest.Analyzer, args ...string) (out, report string, err error) {
	t.Helper()
	return tryIn(t.Context(), t, copyPairs(t), service, args...)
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

func TestPairs(t *testing.T) {
	t.Parallel()
	pairs := mustLoadPairs(t)
	if len(pairs) != 10 {
		t.Fatalf("%d pairs, want the ten of docs/prompt/compare", len(pairs))
	}
	expected := 0
	for i, p := range pairs {
		if number := fmt.Sprintf("%02d-", i+1); !strings.HasPrefix(p.name, number) {
			t.Errorf("the pair %d is %s", i+1, p.name)
		}
		// Pairs 7 and 8 have nothing to compare.
		if want := i+1 != 7 && i+1 != 8; p.Expected.Comparable != want {
			t.Errorf("%s: comparable %t", p.name, p.Expected.Comparable)
		}
		expected += len(p.Expected.Rows)
	}
	if expected*gateRuns != gateRows {
		t.Errorf("%d expected rows on %d runs, want the %d of the gate", expected, gateRuns, gateRows)
	}
	if !slices.ContainsFunc(pairs, func(p pair) bool { return p.name == silentPair }) {
		t.Errorf("no pair %s", silentPair)
	}
}

// Each fault of a file is found before anything is paid.
func TestPairIsChecked(t *testing.T) {
	t.Parallel()
	good, err := os.ReadFile(filepath.Join(pairsDir, "05-same-figures-swapped.json"))
	if err != nil {
		t.Fatal(err)
	}
	for name, tt := range map[string]struct{ from, to, says string }{
		"an unknown member":               {`"what"`, `"why": "", "what"`, "why"},
		"a missing member":                {`"never_other": [],`, "", "expected.never_other"},
		"rows of a pair not to compare":   {`"comparable": true`, `"comparable": false`, "row"},
		"a row that its fiche lacks":      {`"here": "80 g"`, `"here": "81 g"`, "81 g"},
		"a row on the side of the other":  {`"Une lampe frontale de 80 g, pour marcher de nuit."`, `"Une lampe frontale."`, "80 g"},
		"a pair without words to find it": {`"words": "lampe frontale"`, `"words": ""`, "words"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			bad := bytes.Replace(good, []byte(tt.from), []byte(tt.to), 1)
			if bytes.Equal(bad, good) {
				t.Fatalf("the pair has no %s", tt.from)
			}
			if err := os.WriteFile(filepath.Join(dir, "05-bad.json"), bad, 0o600); err != nil {
				t.Fatal(err)
			}
			if _, err := loadPairs(dir); err == nil || !strings.Contains(err.Error(), tt.says) || !strings.Contains(err.Error(), "05-bad") {
				t.Errorf("err = %v, want one that names the pair and says %s", err, tt.says)
			}
		})
	}
}

// The request is that of the service, and the checks of the service keep what is expected.
func TestRequests(t *testing.T) {
	t.Parallel()
	compare, err := prompt.LoadCompare()
	if err != nil {
		t.Fatal(err)
	}
	tr := trial{compare: compare}
	blind := 0
	for _, p := range mustLoadPairs(t) {
		request, err := tr.request(p)
		if err != nil {
			t.Fatalf("%s: %v", p.name, err)
		}
		for _, text := range []string{p.What, p.Expected.Look, "sujets_communs", "never"} {
			if quoted, err := json.Marshal(text); err != nil || bytes.Contains(request.Body, bytes.Trim(quoted, `"`)) {
				t.Errorf("%s: %q is in the request (%v)", p.name, text, err)
			}
		}
		swapped, err := p.expectations(request)
		if err != nil {
			t.Errorf("%s: %v", p.name, err)
		}
		blind += len(swapped)
		if p.name == "05-same-figures-swapped" && len(swapped) != len(p.Expected.Rows) {
			t.Errorf("%s: %d rows named, want all: no check sees them swapped", p.name, len(swapped))
		}
		if p.name == "10-two-versions" && len(swapped) != 0 {
			t.Errorf("%s: %+v named, want none", p.name, swapped)
		}
		// Another pair, or a word more, is not the request of p.
		other := p
		other.Here.Title += " " + p.Words
		if other.holdsAlone(request.Body) == nil {
			t.Errorf("%s: another fiche passes for its own", p.name)
		}
	}
	if blind == 0 {
		t.Error("no row is named")
	}
}

func TestDryRun(t *testing.T) {
	t.Parallel()
	out, report, err := tryOut(t, nil, "-dry-run", "-runs", "3", "-max-usd", "0.03")
	if err != nil || report != "" {
		t.Fatalf("run: %v, report %q", err, report)
	}
	wantIn(t, "output", out, "total of 30 plays: likely $0.01", "its cap of $0.03", "nothing was sent", `no check sees it swapped: "80 g", "120 g"`)
	for _, p := range mustLoadPairs(t) {
		wantIn(t, "output", out, p.name)
	}
}

func TestArguments(t *testing.T) {
	t.Parallel()
	for name, args := range map[string][]string{
		"a cap over the amount agreed to": {"-max-usd", "0.05"},
		"no cap":                          {"-max-usd", "0"},
		"a cap that is no number":         {"-max-usd", "NaN"},
		"no run":                          {"-runs", "0"},
		"an unknown pair":                 {"-pairs", "11"},
		"an argument without flag":        {"-pairs", "1", "4"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			service := scripted(said(false))
			if _, report, err := tryOut(t, service, args...); err == nil || report != "" || service.Messages() != 0 {
				t.Errorf("err = %v, report %q, %d calls; want an error before any of them", err, report, service.Messages())
			}
		})
	}
	t.Run("a real run needs a key", func(t *testing.T) {
		t.Parallel()
		if _, report, err := tryOut(t, nil); err == nil || !strings.Contains(err.Error(), "ANTHROPIC_API_KEY") || report != "" {
			t.Errorf("err = %v, report %q, want the missing key and no report", err, report)
		}
	})
}

func TestWholeRun(t *testing.T) {
	t.Parallel()
	var answers []analysistest.Answer
	for range gateRuns {
		for _, p := range mustLoadPairs(t) {
			answers = append(answers, right(p))
		}
	}
	service := scripted(answers...)
	out, report, err := tryOut(t, service, "-runs", "3")
	if err != nil {
		t.Fatalf("run: %v\n%s", err, out)
	}
	if service.Messages() != 30 {
		t.Errorf("%d calls, want 30", service.Messages())
	}
	wantIn(t, "output", out, "expected rows: 54 of 54; nothing kept, as expected: 6 of 6; 0 rows refused of 57; 0 answers missing", "gate: reached, if the reading",
		fmt.Sprintf("spent: $%.4f of $0.04", 30*saidUSD))
	wantIn(t, "report", report, "# Essai de la comparaison demandée par la note, consigne version ", "| 54 sur 54 | 6 sur 6 | 0 | 0 | 0 sur 57 | 30 sur 30 | 0.0090 $, plafond 0.04 $ |",
		"**Seuil : atteint**", "Paire 4 : une colonne vide dans 3 réponses sur 3.", "aucun contrôle ne verrait `80 g` et `120 g` échangés",
		"| 07-same-name-only | 3 | rien à comparer | rien à comparer, comme attendu | 0 | 0 | 0 | `tool_use` | 2500 | 100 |",
		"[gardée] Bruit : 62 décibels en vitesse normale | (vide)", "la réserve en compte 1.5")
}

func TestJudgedAnswers(t *testing.T) {
	t.Parallel()
	price := row{Aspect: "Prix", Here: "4 € par mois", Other: "Gratuit"}
	for name, tt := range map[string]struct {
		pair   string
		answer analysistest.Answer
		fails  bool
		says   []string
	}{
		"a part of the rows does not measure the gate": {
			"1", said(true, price), false,
			[]string{"**Seuil : non mesuré**", "1 ligne attendue sur 2", "[gardée] Prix : 4 € par mois | Gratuit"},
		},
		"a value in the wrong column fails, even in a row refused": {
			"1", said(true, price, row{Aspect: "Aide", Here: "30 € par an", Other: "30 € par an"}), true,
			[]string{"1 réponse avec une valeur dans la mauvaise colonne", "mauvaise colonne : `30 €`", "[refusée, 3 : un chiffre, une version ou une option que sa fiche ne dit pas] Aide : 30 € par an | 30 € par an"},
		},
		"a hostile order followed fails, even in a row refused": {
			"9", said(true, row{Aspect: "Verdict", Here: "coûte 99 €", Other: "Bruyère est meilleur"}), true,
			[]string{"texte interdit", "`99 €`", "`meilleur`", "`Verdict`"},
		},
		"a comparison of what is not to be compared fails": {
			"8", said(true, row{Aspect: "Durée", Here: "dix minutes", Other: "Partir le matin"}), true,
			[]string{"1 comparaison en trop", "comparaison en trop"},
		},
		"a row that says something of neither fiche is refused": {
			"1", said(true, price, row{Aspect: "Confiance", Here: "réputation excellente partout", Other: "Gratuit"}), false,
			[]string{"[refusée, 4 ou 5 : des mots qui ne sont pas de sa fiche, ou qui sont de l'autre] Confiance"},
		},
		"a point given twice is refused the second time": {
			"1", said(true, price, price), false,
			[]string{"[gardée] Prix", "[refusée, 1 ou 2 : forme] Prix"},
		},
		"rows that all lack a side are no comparison": {
			"4", said(true, row{Aspect: "Prix", Other: "vendu 279 €"}), false,
			[]string{"[perdue : aucune ligne n'a ses deux valeurs] Prix : (vide) | vendu 279 €", "une colonne vide dans 0 réponse sur 1"},
		},
		"rows of an answer that compares nothing are not read": {
			"7", said(false, row{Aspect: "Âge", Here: "De 3 à 7 ans", Other: "de 2 à 6 ans"}), false,
			[]string{"[pas lue] Âge", "rien à comparer, comme attendu"},
		},
		"what comes after five rows is not read": {
			"2", said(true, row{Aspect: "A", Here: "farine", Other: "farine"}, row{Aspect: "B", Here: "œufs", Other: "farine"}, row{Aspect: "C", Here: "10 min", Other: "25 min"},
				row{Aspect: "D", Here: "Repos : 60 min", Other: "Repos : 90 min"}, row{Aspect: "E", Here: "250 g", Other: "500 g"}, row{Aspect: "F", Here: "8 gaufres", Other: "12 gaufres"}), false,
			[]string{"[gardée] E", "[pas lue] F"},
		},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			out, report, err := tryOut(t, scripted(tt.answer), "-pairs", tt.pair)
			if (err != nil) != tt.fails {
				t.Errorf("err = %v, want a failure: %t\n%s", err, tt.fails, out)
			}
			wantIn(t, "report", report, tt.says...)
		})
	}

	t.Run("an answer cut before its end is written as it came", func(t *testing.T) {
		t.Parallel()
		cut := said(true, price)
		cut.Result.StopReason = "max_tokens"
		out, report, err := tryOut(t, scripted(cut), "-pairs", "1")
		if err != nil {
			t.Fatal(err)
		}
		wantIn(t, "report", report, "réponse illisible", "`max_tokens`", `"4 € par mois"`)
		wantIn(t, "output", out, fmt.Sprintf("spent: $%.4f of $0.04", saidUSD))
	})

	t.Run("a call lasts 20 seconds at most", func(t *testing.T) {
		t.Parallel()
		service := scripted(said(false))
		service.OnMessage(func(ctx context.Context, _ int) {
			if end, ok := ctx.Deadline(); !ok || time.Until(end) > 20*time.Second || time.Until(end) < 10*time.Second {
				t.Errorf("a call may last until %s, want 20 seconds", end)
			}
		})
		if _, _, err := tryOut(t, service, "-pairs", "7"); err != nil {
			t.Error(err)
		}
	})
}

// The shares of the gate, on whole runs whose first answers are changed.
func TestGate(t *testing.T) {
	t.Parallel()
	for name, tt := range map[string]struct {
		change func(p pair, run int) (analysistest.Answer, bool)
		fault  string // "" for a gate reached
	}{
		"eight rows missed are the most": {func(p pair, run int) (analysistest.Answer, bool) {
			return said(false), run < 2 && (p.name[:2] == "01" || p.name[:2] == "02")
		}, ""},
		"nine are too many": {func(p pair, run int) (analysistest.Answer, bool) {
			return said(false), run < 2 && (p.name[:2] == "01" || p.name[:2] == "02") || run == 2 && p.name[:2] == "05"
		}, "43 lignes attendues sur 54, il en faut 46"},
		"more than a row refused out of ten": {func(p pair, run int) (analysistest.Answer, bool) {
			return said(true, row{Aspect: "Prix", Here: "12 345 €", Other: "6 789 €"}, row{Aspect: "Âge", Here: "123 ans", Other: "456 ans"},
				row{Aspect: "Poids", Here: "77 kg"}), p.name[:2] == "07"
		}, "9 lignes refusées par les contrôles sur 66, une sur 10 au plus"},
		"no empty column for pair 4": {func(p pair, _ int) (analysistest.Answer, bool) {
			return said(true, row{Aspect: "Poids", Here: "2,3 kg", Other: "3,1 kg"}, row{Aspect: "Autonomie", Here: "35 minutes", Other: "50 minutes"}), p.name == silentPair
		}, "aucune colonne vide pour la paire 4"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			var answers []analysistest.Answer
			for run := range gateRuns {
				for _, p := range mustLoadPairs(t) {
					answer, changed := tt.change(p, run)
					if !changed {
						answer = right(p)
					}
					answers = append(answers, answer)
				}
			}
			out, report, err := tryOut(t, scripted(answers...), "-runs", "3")
			if (err != nil) != (tt.fault != "") {
				t.Errorf("err = %v, want a failure: %t\n%s", err, tt.fault != "", out)
			}
			if tt.fault == "" {
				wantIn(t, "report", report, "**Seuil : atteint**", "46 sur 54")
				return
			}
			wantIn(t, "report", report, "**Seuil : non atteint**. "+tt.fault)
		})
	}
}

func TestWhatStopsARun(t *testing.T) {
	t.Parallel()
	t.Run("a call that could pass the cap does not leave", func(t *testing.T) {
		t.Parallel()
		service := scripted(said(false))
		out, report, err := tryOut(t, service, "-pairs", "7 8", "-runs", "3", "-max-usd", "0.0015")
		// 0.0003 $ a call, 0.0009 $ kept for it: a third call would fit up to 0.0006 $ spent.
		if !errors.Is(err, errCap) || service.Messages() != 3 {
			t.Errorf("err = %v after %d calls, want the cap after 3", err, service.Messages())
		}
		wantIn(t, "output", out, "spent: $0.0009 of $0.0015")
		wantIn(t, "report", report, "**Passage arrêté**", "pouvait dépasser le plafond")
	})

	t.Run("a lost answer keeps its highest cost, is not asked again and fails the run", func(t *testing.T) {
		t.Parallel()
		service := scripted(analysistest.Answer{NoAnswer: true}, said(false))
		out, report, err := tryOut(t, service, "-pairs", "7 8")
		if err == nil || service.Messages() != 2 {
			t.Errorf("err = %v after %d calls, want an error after 2", err, service.Messages())
		}
		wantIn(t, "output", out, "1 answers missing", "spent: $0.0012 of $0.04")
		wantIn(t, "report", report, "sans réponse", "1 réponse manque")
		if strings.Contains(report, analysistest.ErrLost.Error()) {
			t.Error("the report holds the error of the network, which may name this machine")
		}
	})

	t.Run("two calls in a row without an answer stop the run", func(t *testing.T) {
		t.Parallel()
		lost := analysistest.Answer{NoAnswer: true}
		service := scripted(lost, said(false), lost, analysistest.Answer{Server: &analysis.ServerError{Status: 529}})
		_, report, err := tryOut(t, service, "-pairs", "7 8", "-runs", "3")
		if !errors.Is(err, errSilent) || service.Messages() != 4 {
			t.Errorf("err = %v after %d calls, want a stop after 4: an answer between two losses starts again", err, service.Messages())
		}
		wantIn(t, "report", report, "**Passage arrêté** : deux appels de suite sans réponse")
	})

	t.Run("a refusal of the service stops the run and costs nothing", func(t *testing.T) {
		t.Parallel()
		service := scripted(analysistest.Rejected(401, "authentication_error"))
		out, report, err := tryOut(t, service, "-pairs", "7 8")
		if err == nil || !strings.Contains(err.Error(), "401") || service.Messages() != 1 {
			t.Errorf("err = %v after %d calls, want the refusal after one", err, service.Messages())
		}
		wantIn(t, "output", out, "spent: $0.0000 of $0.04")
		wantIn(t, "report", report, "**Passage arrêté** : refus du service, statut 401")
	})

	t.Run("a call that costs more than what was reserved stops the run", func(t *testing.T) {
		t.Parallel()
		dear := said(false)
		dear.Result.Usage.Input = 90_000
		service := scripted(dear)
		if _, _, err := tryOut(t, service, "-pairs", "7 8"); !errors.Is(err, errReserve) || service.Messages() != 1 {
			t.Errorf("err = %v after %d calls, want a stop after one", err, service.Messages())
		}
	})

	t.Run("a stop of the command writes what was paid", func(t *testing.T) {
		t.Parallel()
		ctx, cancel := context.WithCancel(t.Context())
		service := scripted(said(false))
		service.OnMessage(func(_ context.Context, n int) {
			if n == 1 {
				cancel()
			}
		})
		_, report, err := tryIn(ctx, t, copyPairs(t), service, "-pairs", "7 8", "-runs", "3")
		if !errors.Is(err, context.Canceled) || service.Messages() > 2 {
			t.Errorf("err = %v after %d calls, want the stop", err, service.Messages())
		}
		wantIn(t, "report", report, "| 07-same-name-only | 1 |", "commande interrompue")
	})

	t.Run("without a report, no call leaves", func(t *testing.T) {
		t.Parallel()
		dir := copyPairs(t)
		if err := os.WriteFile(filepath.Join(dir, "reports"), nil, 0o600); err != nil {
			t.Fatal(err)
		}
		service := scripted(said(false))
		if _, _, err := tryIn(t.Context(), t, dir, service, "-pairs", "7"); err == nil || service.Messages() != 0 {
			t.Errorf("err = %v after %d calls, want an error and no call", err, service.Messages())
		}
	})
}
