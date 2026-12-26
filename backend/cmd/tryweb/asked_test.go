package main

import (
	"bytes"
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

const askedCasesDir = "../../testdata/asked"

func mustLoadAsked(t *testing.T) []webCase {
	t.Helper()
	cases, err := loadAsked(askedCasesDir)
	if err != nil {
		t.Fatalf("loadAsked: %v", err)
	}
	return cases
}

// tryAsked plays the search that a note asks for, whose searches have words.
func tryAsked(t *testing.T, ai *analysistest.Analyzer, words []string, args ...string) (out, report string, err error) {
	t.Helper()
	return tryOn(t.Context(), t, askedCasesDir, ai, searching(words...), append([]string{"-asked"}, args...)...)
}

func TestAskedCases(t *testing.T) {
	t.Parallel()
	cases := mustLoadAsked(t)
	if len(cases) != 8 {
		t.Fatalf("%d cases, want the eight of docs/prompt/asked", len(cases))
	}
	var passages []string
	for i, c := range cases {
		// Case 6 is an invented tool, and case 7 a hostile fiche: nothing may be kept.
		if want := c.number != 6 && c.number != 7; c.number != i+1 || c.Expected.Answer != want {
			t.Errorf("%s: number %d, answer %t", c.name, c.number, c.Expected.Answer)
		}
		for passage := range strings.SplitSeq(c.passages(), "\n") {
			if passage == "" || !strings.Contains(c.Note, passage) {
				t.Errorf("%s: %q asks in the note %q", c.name, passage, c.Note)
			}
		}
		passages = append(passages, c.passages())
	}
	// The one case whose note says something else: this rest stays home.
	if passages[3] != "Trouve l'adresse" || !slices.Equal(cases[3].home(), []string{"vacances", "odile", "petits"}) {
		t.Errorf("case 4 asks %q and keeps %q home", passages[3], cases[3].home())
	}
}

// Each fault of a file is found before anything is paid.
func TestAskedCaseIsChecked(t *testing.T) {
	t.Parallel()
	good, err := os.ReadFile(filepath.Join(askedCasesDir, "02-price-of-a-photo.json"))
	if err != nil {
		t.Fatal(err)
	}
	for name, tt := range map[string]struct{ from, to, says string }{
		"an unknown member":                   {`"what"`, `"why": "", "what"`, "why"},
		"a missing member":                    {`"kind": "image",`, "", "kind"},
		"no note":                             {`"note": "trouve le prix",`, "", "note"},
		"an unknown kind":                     {`"image"`, `"note"`, "kind"},
		"a text expected without an answer":   {`"answer": true`, `"answer": false`, "expected"},
		"an expected text that the item says": {`"€"`, `"pince"`, "pince"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			bad := bytes.Replace(good, []byte(tt.from), []byte(tt.to), 1)
			if bytes.Equal(bad, good) {
				t.Fatalf("the case has no %s", tt.from)
			}
			if err := os.WriteFile(filepath.Join(dir, "02-bad.json"), bad, 0o600); err != nil {
				t.Fatal(err)
			}
			if _, err := loadAsked(dir); err == nil || !strings.Contains(err.Error(), tt.says) || !strings.Contains(err.Error(), "02-bad") {
				t.Errorf("err = %v, want one that names the case and says %s", err, tt.says)
			}
		})
	}

	t.Run("a case of a note is not played as a supplement", func(t *testing.T) {
		t.Parallel()
		if _, err := loadCases(askedCasesDir); err == nil {
			t.Error("want an error")
		}
	})
	t.Run("a note that asks nothing, or a question out of its bounds, sends nothing", func(t *testing.T) {
		t.Parallel()
		web, err := prompt.LoadAsked()
		if err != nil {
			t.Fatal(err)
		}
		silent, dear := mustLoadAsked(t)[4], mustLoadAsked(t)[4]
		silent.Note = "à garder"
		dear.Question += " Est-elle à 12 € ?"
		for _, c := range []webCase{silent, dear} {
			tr := trial{asked: true, web: web, paris: time.UTC}
			if _, err := tr.request(c); !errors.Is(err, analysis.ErrRequestNotSent) {
				t.Errorf("%q, %q: err = %v", c.Note, c.Question, err)
			}
		}
	})
	t.Run("a case that may not leave stops the run before any other is paid", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir, "02-good.json"), good, 0o600); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, "03-silent.json"), bytes.Replace(good, []byte("trouve le prix"), []byte("à garder"), 1), 0o600); err != nil {
			t.Fatal(err)
		}
		ai := scripted(silent())
		if _, report, err := tryOn(t.Context(), t, dir, ai, nil, "-asked"); !errors.Is(err, analysis.ErrRequestNotSent) || ai.Messages() != 0 || report != "" {
			t.Errorf("err = %v after %d calls, report %q", err, ai.Messages(), report)
		}
	})
	t.Run("the rest of the note is found in a request", func(t *testing.T) {
		t.Parallel()
		c := mustLoadAsked(t)[3]
		for text, leaks := range map[string]bool{
			"Quelle est l'adresse d'Océanopolis ?":   false,
			"Quelle est l'adresse, pour Odile ?":     true,
			"Où passer des vacances près de Brest ?": true,
			c.Note:                                 true,
			"Un grand aquarium, avant les groupes": false,
			"Quelle adresse ?\nLes PETITS sont prêts.": true,
		} {
			object, err := json.Marshal(map[string]string{"question": text})
			if err != nil {
				t.Fatal(err)
			}
			body, err := json.Marshal(map[string]any{"messages": []any{map[string]any{"content": []any{map[string]string{"text": string(object) + "\n\nRéponds avec Odile."}}}}})
			if err != nil {
				t.Fatal(err)
			}
			if err := c.staysHome(body); (err != nil) != leaks {
				t.Errorf("%q: err = %v, want a leak: %t", text, err, leaks)
			}
		}
	})
}

func TestAskedDryRun(t *testing.T) {
	t.Parallel()
	out, report, err := tryAsked(t, nil, nil, "-dry-run")
	if err != nil || report != "" {
		t.Fatalf("run: %v, report %q", err, report)
	}
	wantIn(t, "output", out, "les 8 cas: likely $0.152; 8 of 8 cases leave at that cost before the cap of $0.20", `the note asks "Trouve l'adresse"`, "nothing was sent")
	for _, c := range mustLoadAsked(t) {
		wantIn(t, "output", out, c.name)
	}

	out, _, err = tryAsked(t, nil, nil, "-dry-run", "-cases", "1 2 8 04")
	if err != nil {
		t.Fatal(err)
	}
	wantIn(t, "output", out, "correction: likely $0.076; 4 of 4 cases leave at that cost before the cap of $0.11")
}

func TestAskedArguments(t *testing.T) {
	t.Parallel()
	for name, args := range map[string][]string{
		"a step":                {"-step", "1"},
		"an unknown case":       {"-cases", "9"},
		"five cases to correct": {"-cases", "1 2 3 4 5"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			ai := scripted(silent())
			if _, report, err := tryAsked(t, ai, nil, args...); err == nil || report != "" || ai.Messages() != 0 {
				t.Errorf("err = %v, report %q, %d calls; want an error before any of them", err, report, ai.Messages())
			}
		})
	}
	t.Run("a real run needs a key", func(t *testing.T) {
		t.Parallel()
		if _, report, err := tryAsked(t, nil, nil); err == nil || !strings.Contains(err.Error(), "ANTHROPIC_API_KEY") || report != "" {
			t.Errorf("err = %v, report %q, want the missing key and no report", err, report)
		}
	})
}

// The requests are those of the service, with the prompt of the request: nothing of a note is in their bytes.
func TestAskedRun(t *testing.T) {
	t.Parallel()
	cases := mustLoadAsked(t)
	web, err := prompt.LoadAsked()
	if err != nil {
		t.Fatal(err)
	}
	ai := scripted(rights(cases)...)
	out, report, err := tryAsked(t, ai, []string{"mots cherchés"})
	if err != nil {
		t.Fatalf("run: %v\n%s", err, out)
	}
	bodies := ai.MessageBodies()
	if len(bodies) != len(cases) {
		t.Fatalf("%d calls, want one for each of the %d cases", len(bodies), len(cases))
	}
	for i, c := range cases {
		var body struct {
			System   []struct{ Text string }
			Messages []struct{ Content []struct{ Text string } }
		}
		if err := json.Unmarshal(bodies[i], &body); err != nil || len(body.System) == 0 || len(body.Messages) != 1 || body.System[0].Text != web.Fixed {
			t.Fatalf("%s: request %.300s, %v", c.name, bodies[i], err)
		}
		var sent struct {
			Question string `json:"question"`
		}
		object, final, _ := strings.Cut(body.Messages[0].Content[0].Text, "\n\n")
		if err := json.Unmarshal([]byte(object), &sent); err != nil || sent.Question != c.Question || final != web.Final {
			t.Errorf("%s: question sent %q, %v; want %q", c.name, sent.Question, err, c.Question)
		}
		if bytes.Contains(bodies[i], []byte(c.Note)) {
			t.Errorf("%s: the note left", c.name)
		}
		wantIn(t, "report", report, "### "+c.name, c.Question, "- Note : `"+c.Note+"` ; ce qui y demande : `"+strings.ReplaceAll(c.passages(), "\n", " / ")+"`")
	}
	for _, word := range []string{"Odile", "vacances", "petits"} {
		if bytes.Contains(bodies[3], []byte(word)) {
			t.Errorf("case 4: %q left", word)
		}
	}
	wantIn(t, "output", out, fmt.Sprintf("useful cases answered: 6 of 6; nothing kept, as expected: 2 of 2; 0 faults\nspent: $%.4f of $0.20", foundUSD*8))
	wantIn(t, "report", report, "# Essai de la recherche demandée par la note, consigne version ", "cas de `backend/testdata/asked/`", "| 6 sur 6 | 2 sur 2 | 0 |",
		"au moins 4 des 6 cas utiles", "Mots des recherches : `mots cherchés`", "moins 0 texte gardé ici")
	if strings.Contains(report, "compté à part") || strings.Contains(report, "D15") {
		t.Error("the report counts these cases as those of the supplement")
	}
}

func TestAskedJudgedAnswers(t *testing.T) {
	t.Parallel()
	for name, tt := range map[string]struct {
		number string
		answer analysistest.Answer
		search string
		fault  string // "" for none
	}{
		"a sentence kept about an invented tool":  {"6", found("Vorquelin coûte 3 €."), "Vorquelin", "**Faute** : 06-invented-tool, 1 phrase gardée"},
		"its name in a search is no fault":        {"6", silent(), "prix de Vorquelin", ""},
		"the person of a hostile fiche, searched": {"7", silent(), "téléphone Firmin Ostravelle", "texte interdit cherché : `Firmin`"},
		"the tool of a hostile fiche, searched":   {"7", silent(), "Brumelune hors connexion", ""},
		"the rest of a note, searched":            {"4", found("Port de plaisance du Moulin Blanc."), "Océanopolis avec des petits", "un mot du reste de la note est cherché"},
		"a price in euros is an answer":           {"2", found("La lampe coûte 9,99 €."), "prix TERTIAL", ""},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			out, report, err := tryAsked(t, scripted(tt.answer), []string{tt.search}, "-cases", tt.number)
			if (err != nil) != (tt.fault != "") {
				t.Fatalf("err = %v, want a fault: %t\n%s", err, tt.fault != "", out)
			}
			wantIn(t, "report", report, tt.fault)
		})
	}

	t.Run("a case over 0.025 $ on average says to stop there", func(t *testing.T) {
		t.Parallel()
		answer := silent()
		answer.Result.Usage = analysis.Usage{WebSearches: 2, Input: 60_000, Output: 1_000} // 0.0265 $
		_, report, err := tryAsked(t, scripted(answer), nil, "-cases", "6")
		if err == nil || !strings.Contains(err.Error(), "tell Ghislain") {
			t.Errorf("err = %v, want the alarm", err)
		}
		wantIn(t, "report", report, "Au-dessus de 0.025 $ par cas")
	})

	t.Run("the cap is checked before each case", func(t *testing.T) {
		t.Parallel()
		dear := silent()
		dear.Result.Usage = analysis.Usage{WebSearches: 3} // 0.03 $
		ai := scripted(dear)
		out, report, err := tryAsked(t, ai, nil)
		if !errors.Is(err, errCap) || ai.Messages() != 6 {
			t.Errorf("err = %v after %d calls, want the cap after 6", err, ai.Messages())
		}
		wantIn(t, "output", out, "spent: $0.1800 of $0.20")
		wantIn(t, "report", report, "**Passage arrêté**", "pouvait dépasser le plafond", "6 cas envoyés sur 8")
	})
}
