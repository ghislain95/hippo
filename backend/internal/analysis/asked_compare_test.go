package analysis_test

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The requested comparisons of the follow-up (capture-note tasks 12.1, 12.4 and 12.5), one subtest per
// scenario of note-requests and related-items, named after it. What may leave of a private item is
// TestPrivateItemIsNeverComparedOnRequest (internal/httpapi). Every name, figure and text is invented.

// tableAnswer is the answer of a requested comparison, for 3,000 input and 100 output tokens.
func tableAnswer(t *testing.T, comparable bool, rows ...[3]string) analysistest.Answer {
	t.Helper()
	said := make([]map[string]string, len(rows))
	for i, row := range rows {
		said[i] = map[string]string{"aspect": row[0], "here": row[1], "other": row[2]}
	}
	input, err := json.Marshal(map[string]any{"comparable": comparable, "rows": said})
	if err != nil {
		t.Fatal(err)
	}
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.CompareFiches, Input: input}},
		Usage: analysis.Usage{Input: 3000, Output: 100},
	})
}

func tableOf(t *testing.T, rows ...[3]string) analysistest.Answer {
	t.Helper()
	return tableAnswer(t, true, rows...)
}

// analysedFiche is an analysed link without note whose fiche says text, about subjects.
func (e *askingEnv) analysedFiche(t *testing.T, title, text string, subjects ...string) string {
	t.Helper()
	e.clock.Advance(time.Minute)
	id := e.link(t, e.userID, fmt.Sprintf("https://example.com/%d", e.clock.Now().UnixNano()), nil, source(fictorPage))
	names := make([]any, len(subjects))
	for i, name := range subjects {
		names[i] = name
	}
	e.analysed(t, id, e.tip(t, title, text).with("subjects", names))
	return id
}

// compares is a link on Fictor whose note asks to compare with names, its fiche saying text.
func (e *askingEnv) compares(t *testing.T, names, text string) string {
	t.Helper()
	id := e.noted(t, "Compare avec "+names+".")
	e.analysed(t, id, e.tip(t, "Fictor", text).requesting("", names))
	return id
}

// fichesSent are the two titles of the nth call.
func (e *askingEnv) fichesSent(t *testing.T, n int) (here, other string) {
	t.Helper()
	var body struct {
		Messages []struct{ Content []struct{ Text string } }
	}
	if err := json.Unmarshal(e.ai.MessageBodies()[n], &body); err != nil {
		t.Fatal(err)
	}
	var fiches struct{ Ici, Autre struct{ Titre string } }
	if err := json.Unmarshal([]byte(body.Messages[0].Content[0].Text), &fiches); err != nil {
		t.Fatal(err)
	}
	return fiches.Ici.Titre, fiches.Autre.Titre
}

func (e *askingEnv) wantTableCosts(t *testing.T, want ...float64) {
	t.Helper()
	var got []float64
	for _, call := range storetest.ComparisonCalls(t, e.path, e.userID) {
		if call.Asked {
			got = append(got, call.CostUSD)
		}
	}
	if !slices.EqualFunc(got, want, func(a, b float64) bool { return math.Abs(a-b) < 1e-9 }) {
		t.Errorf("requested comparisons cost %v, want %v", got, want)
	}
}

// relatedLine is the only line « related items » of the logs since their last reset.
func (e *askingEnv) relatedLine(t *testing.T) map[string]any {
	t.Helper()
	lines := slices.DeleteFunc(e.logLines(t), func(line map[string]any) bool { return line["msg"] != "related items" })
	if len(lines) != 1 {
		t.Fatalf("%d lines « related items », want one:\n%s", len(lines), e.logs)
	}
	return lines[0]
}

const (
	fictorText   = "Fictor compile les gros projets. Il coûte 12 € par mois. Il pèse 40 Mo."
	parlotteText = "Parlotte discute avec les clients. Il coûte 8 € par mois. Il pèse 90 Mo. Sa licence libre rassure."
	compareCost  = 0.00035
)

// sizes is a row that both texts say.
var sizes = [3]string{"Taille", "40 Mo", "90 Mo"}

func TestRequestedComparison(t *testing.T) {
	t.Parallel()

	t.Run("A fiche is found by its subject, its title or its text", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(tableOf(t, [3]string{"Taille", "40 Mo", "90 Mo"}))
		e.analysedFiche(t, "Discuter", "On y trouve Parlotte. Il pèse 90 Mo.")
		e.analysedFiche(t, "Parlotte en bref", "Il pèse 90 Mo.")
		e.analysedFiche(t, "Un salon", "Il pèse 90 Mo.", "Parlotte")
		id := e.compares(t, "parlotte", fictorText)
		e.followed(t, time.Minute, 3)
		const rows = ": Taille | 40 Mo | 90 Mo"
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Un salon"+rows, "Parlotte en bref"+rows, "Discuter"+rows)
		if here, other := e.fichesSent(t, 0); here != "Fictor" || other != "Un salon" {
			t.Errorf("compared %q with %q, want the item that asks on its side", here, other)
		}
		e.wantTableCosts(t, compareCost, compareCost, compareCost)
		e.followed(t, time.Hour, 3)
	})

	t.Run("Each name gets its fiche", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(tableOf(t, sizes))
		e.analysedFiche(t, "Trivio", "Il pèse 90 Mo.")
		for i := range 3 {
			e.analysedFiche(t, "Parlotte "+string(rune('A'+i)), "Il pèse 90 Mo.")
		}
		id := e.compares(t, "Parlotte, Trivio", fictorText)
		e.followed(t, time.Minute, 3)
		const rows = ": Taille | 40 Mo | 90 Mo"
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte C"+rows, "Trivio"+rows, "Parlotte B"+rows)
	})

	t.Run("Without any fiche nothing is sent", func(t *testing.T) {
		e := newAskingEnv(t)
		private := e.analysedFiche(t, "Parlotte", parlotteText, "Parlotte")
		if _, err := e.st.SetPrivate(t.Context(), e.userID, private, true); err != nil {
			t.Fatal(err)
		}
		other := e.user(t, "other")
		(&relateEnv{resultsEnv: e.resultsEnv, pass: e.pass}).analyse(t, other, e.waiting(t, other), "Parlotte", parlotteText, "Parlotte")
		id := e.compares(t, "Parlotte", fictorText)
		e.followed(t, time.Minute, 0)
		e.wantRequest(t, id, store.RequestCompare, store.RequestNoFiche)
	})

	t.Run("A pair whose link was removed is compared on request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(tableOf(t, sizes))
		other := e.analysedFiche(t, "Parlotte", parlotteText)
		id := e.compares(t, "Parlotte", fictorText)
		storetest.Relate(t, e.st, e.userID, id, other, "Discute avec les clients.")
		if err := e.st.RemoveRelation(t.Context(), e.userID, id, other); err != nil {
			t.Fatal(err)
		}
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
		if links := e.item(t, e.userID, id).Related; len(links) != 0 {
			t.Errorf("links %+v, want none", links)
		}
	})

	t.Run("A fiche too long is not compared", func(t *testing.T) {
		for name, tt := range map[string]struct {
			length int // of the fiche of Parlotte, its title included
			calls  int
			state  string
		}{"16 000 characters": {16_000, 1, store.RequestAnswered}, "16 001 characters": {16_001, 0, store.RequestNothing}} {
			t.Run(name, func(t *testing.T) {
				e := newAskingEnv(t)
				e.ai.ScriptMessages(tableOf(t, sizes))
				text := "Il pèse 90 Mo. "
				text += strings.Repeat("é", tt.length-len("Parlotte")-len([]rune(text)))
				e.analysedFiche(t, "Parlotte", text)
				id := e.compares(t, "Parlotte", fictorText)
				e.followed(t, time.Minute, tt.calls)
				var want []string
				if tt.calls > 0 {
					want = []string{"Parlotte: Taille | 40 Mo | 90 Mo"}
				}
				e.wantRequest(t, id, store.RequestCompare, tt.state, want...)
			})
		}
	})

	t.Run("A requested comparison leaves the links to the others", func(t *testing.T) {
		related, err := prompt.LoadRelated()
		if err != nil {
			t.Fatal(err)
		}
		e := newAskingEnv(t, func(cfg *analysis.PassConfig) { cfg.Related = &related })
		none := comparedAs(t, false, "")
		e.ai.ScriptMessages(none, none, none, tableOf(t, sizes), comparedAs(t, true, "Pèse 40 Mo."))
		e.analysedFiche(t, "Parlotte", parlotteText)
		var others []string
		for i := range 3 {
			others = append(others, e.analysedFiche(t, "Atelier "+string(rune('A'+i)), "On compile.", "Atelier"))
		}
		e.followed(t, time.Minute, 3) // the three are compared together
		id := e.noted(t, "Compare avec Parlotte.")
		e.analysed(t, id, e.tip(t, "Fictor", fictorText).requesting("", "Parlotte").with("subjects", []any{"Atelier"}))
		e.followed(t, time.Minute, 7)
		if _, other := e.fichesSent(t, 3); other != "Parlotte" {
			t.Errorf("the first comparison is with %q, want the requested one", other)
		}
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
		var linked []string
		for _, link := range e.item(t, e.userID, id).Related {
			linked = append(linked, link.ItemID)
		}
		slices.Sort(linked)
		slices.Sort(others)
		if !slices.Equal(linked, others) {
			t.Errorf("linked to %q, want the three others %q alone", linked, others)
		}
	})
}

func TestComparisonIsATableCheckedSideBySide(t *testing.T) {
	t.Parallel()

	// compared is a request to compare fictor with parlotte, that answers.
	compared := func(t *testing.T, fictor, parlotte string, answers ...analysistest.Answer) (*askingEnv, string) {
		t.Helper()
		e := newAskingEnv(t)
		e.ai.ScriptMessages(answers...)
		e.analysedFiche(t, "Parlotte", parlotte)
		id := e.compares(t, "Parlotte", fictor)
		e.followed(t, time.Minute, 1)
		return e, id
	}

	t.Run("The rows of a comparison are kept", func(t *testing.T) {
		e, id := compared(t, "Il coûte 12 € par mois. Il pèse 40 Mo.", "Il pèse 90 Mo.",
			tableOf(t, sizes, [3]string{"Prix", "12 € par mois", ""}))
		r := e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo; Prix | 12 € par mois | ")
		if r.Answer == nil || r.Answer.Asked != "Parlotte" || !r.Answer.AnsweredAt.Equal(e.clock.Now()) {
			t.Errorf("answer %+v, want what it answers and its date", r.Answer)
		}
	})

	t.Run("A figure given to the wrong fiche drops its row", func(t *testing.T) {
		e, id := compared(t, "Il coûte 12 € par mois. Il pèse 40 Mo.", "Il coûte 8 € par mois. Il pèse 90 Mo.",
			tableOf(t, [3]string{"Prix", "8 € par mois", "12 € par mois"}, sizes))
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
	})

	t.Run("Words given to the wrong fiche drop their row", func(t *testing.T) {
		e, id := compared(t, fictorText, parlotteText, tableOf(t, [3]string{"Licence", "licence libre", ""}, sizes))
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
	})

	t.Run("A value worded alike on both sides drops its row when it is swapped", func(t *testing.T) {
		const (
			here  = "Hébergement en Suisse. Sous licence propriétaire. Marche hors connexion. Il pèse 40 Mo."
			other = "Hébergement en Irlande. Sous licence libre. Exige une connexion permanente. Il pèse 90 Mo."
		)
		for point, values := range map[string][2]string{
			"Hébergement": {"en Suisse", "en Irlande"},
			"Pays":        {"Hébergement en Suisse", "Hébergement en Irlande"},
			"Licence":     {"licence propriétaire", "licence libre"},
			"Hors ligne":  {"marche hors connexion", "exige une connexion"},
			"Connexion":   {"marche hors connexion", "exige une connexion permanente"},
		} {
			e, id := compared(t, here, other, tableOf(t, [3]string{point, values[1], values[0]}, sizes))
			e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
			e, id = compared(t, here, other, tableOf(t, [3]string{point, values[0], values[1]}))
			e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: "+point+" | "+values[0]+" | "+values[1])
		}
	})

	t.Run("A denial given to a fiche that denies nothing drops its row", func(t *testing.T) {
		const denies, says = "Il ne chiffre pas les notes. Il pèse 40 Mo.", "Il chiffre les notes. Il pèse 90 Mo."
		e, id := compared(t, denies, says, tableOf(t, [3]string{"Chiffrement", "chiffre les notes", "ne chiffre pas les notes"}, sizes))
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
		e, id = compared(t, denies, says, tableOf(t, [3]string{"Chiffrement", "ne chiffre pas les notes", "chiffre les notes"}))
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Chiffrement | ne chiffre pas les notes | chiffre les notes")
	})

	t.Run("Two fiches with nothing to compare", func(t *testing.T) {
		for name, answer := range map[string]analysistest.Answer{
			"not comparable":            tableAnswer(t, false, sizes),
			"no row":                    tableOf(t),
			"rows that have one side":   tableOf(t, [3]string{"Taille", "40 Mo", ""}, [3]string{"Prix", "", "8 € par mois"}),
			"an answer out of its form": analysistest.Answered(analysis.Result{StopReason: "end_turn", Usage: analysis.Usage{Input: 3000, Output: 100}}),
			"an unreadable answer":      {Unreadable: true},
		} {
			t.Run(name, func(t *testing.T) {
				e, id := compared(t, fictorText, parlotteText, answer)
				e.wantRequest(t, id, store.RequestCompare, store.RequestNothing)
				e.followed(t, 7*time.Hour, 1)
			})
		}
	})
}

func TestRequestedComparisonWithoutAnswer(t *testing.T) {
	t.Parallel()

	// waiting is a request to compare with n fiches on Parlotte.
	waiting := func(t *testing.T, n int, answers ...analysistest.Answer) (e *askingEnv, id string, others []string) {
		t.Helper()
		e = newAskingEnv(t)
		e.ai.ScriptMessages(answers...)
		for i := range n {
			others = append(others, e.analysedFiche(t, "Parlotte "+string(rune('A'+i)), parlotteText))
		}
		return e, e.compares(t, "Parlotte", fictorText), others
	}

	t.Run("two lost answers end a request to compare", func(t *testing.T) {
		e, id, _ := waiting(t, 1, analysistest.Answer{NoAnswer: true})
		for _, calls := range []int{1, 2, 2} {
			e.wantRequest(t, id, store.RequestCompare, store.RequestWaiting)
			e.followed(t, 6*time.Hour, calls)
		}
		e.wantRequest(t, id, store.RequestCompare, store.RequestNotSent)
	})

	t.Run("an outage writes what was compared before it, and pauses the others", func(t *testing.T) {
		e, id, _ := waiting(t, 2, tableOf(t, sizes), analysistest.Answer{NoAnswer: true}, tableOf(t, sizes))
		second := e.compares(t, "Parlotte", fictorText)
		e.logs.Reset()
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte B: Taille | 40 Mo | 90 Mo")
		e.wantRequest(t, second, store.RequestCompare, store.RequestWaiting)
		wantMembers(t, e.relatedLine(t), map[string]any{"level": "WARN", "requests_answered": 1.0, "requests_calls": 2.0, "stopped_by": "no_answer"})
		e.followed(t, 6*time.Hour-time.Second, 2)
		e.followed(t, time.Second, 4)
		e.wantRequest(t, second, store.RequestCompare, store.RequestAnswered, "Parlotte B: Taille | 40 Mo | 90 Mo", "Parlotte A: Taille | 40 Mo | 90 Mo")
	})

	t.Run("a comparison that the service refuses alone leaves the others", func(t *testing.T) {
		refused := analysistest.Rejected(400, "invalid_request_error")
		e, id, _ := waiting(t, 2, refused, tableOf(t, sizes))
		e.logs.Reset()
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte A: Taille | 40 Mo | 90 Mo")
		wantMembers(t, e.relatedLine(t), map[string]any{"level": "INFO", "requests_refused": 1.0})
		e.wantTableCosts(t, 0, compareCost)

		e, id, _ = waiting(t, 1, refused)
		for _, calls := range []int{1, 2, 2} {
			e.wantRequest(t, id, store.RequestCompare, store.RequestWaiting)
			e.followed(t, analysis.FollowInterval, calls)
		}
		e.wantRequest(t, id, store.RequestCompare, store.RequestNotSent)
	})

	t.Run("A comparison that has started is finished", func(t *testing.T) {
		e, id, _ := waiting(t, 3, tableOf(t, sizes))
		second := e.compares(t, "Parlotte", fictorText)
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				e.clock.Advance(time.Minute)
			}
		})
		e.logs.Reset()
		e.followed(t, time.Minute, 3)
		three := []string{"Parlotte C: Taille | 40 Mo | 90 Mo", "Parlotte B: Taille | 40 Mo | 90 Mo", "Parlotte A: Taille | 40 Mo | 90 Mo"}
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, three...)
		e.wantRequest(t, second, store.RequestCompare, store.RequestWaiting)
		wantMembers(t, e.relatedLine(t), map[string]any{"requests_calls": 3.0, "requests_answered": 1.0, "stopped_by": "no_time"})
		e.followed(t, time.Minute, 6)
		e.wantRequest(t, second, store.RequestCompare, store.RequestAnswered, three...)
	})

	t.Run("a stop between two pairs asks the whole request again", func(t *testing.T) {
		e, id, _ := waiting(t, 2, tableOf(t, sizes))
		ctx, stop := context.WithCancel(context.Background())
		defer stop()
		e.ai.OnMessage(func(context.Context, int) { stop() })
		e.clock.Advance(time.Minute)
		_ = e.pass.Follow(ctx)
		if e.ai.Messages() != 1 {
			t.Errorf("%d calls, want none after the stop", e.ai.Messages())
		}
		e.wantRequest(t, id, store.RequestCompare, store.RequestWaiting)
	})

	t.Run("a fiche analysed again during its comparison is asked again", func(t *testing.T) {
		e, id, others := waiting(t, 1, tableOf(t, sizes), tableOf(t, [3]string{"Taille", "40 Mo", "95 Mo"}))
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				// An analysis takes the lock of the pass: only another process could write here.
				e.clock.Advance(time.Second)
				a := store.Analysis{
					Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: e.categoryID(t, e.userID, "Dev")},
					Tags: []string{"essai", "fictif"}, Title: "Parlotte A", FicheJSON: json.RawMessage(`{"template":"tip","tip":"Il pèse 95 Mo.","steps":[],"materials":[],"warnings":[]}`),
					SearchText: "Il pèse 95 Mo.", Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
				}
				if _, err := e.st.WriteCallAnalysis(context.Background(), e.userID, others[0], store.Provenance{Model: testModel, PromptVersion: 14, EnvelopeVersion: 3}, a); err != nil {
					t.Error(err)
				}
			}
		})
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestCompare, store.RequestWaiting)
		e.followed(t, time.Minute, 2)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte A: Taille | 40 Mo | 95 Mo")
	})
}

func TestMoneyOfTheRequestedComparisons(t *testing.T) {
	t.Parallel()

	t.Run("The budget postpones a requested comparison", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(tableOf(t, sizes))
		e.analysedFiche(t, "Parlotte", parlotteText)
		id := e.compares(t, "Parlotte", fictorText)
		storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now(), e.cfg.BudgetUSD-0.0003)
		e.logs.Reset()
		e.followed(t, time.Minute, 0)
		e.wantRequest(t, id, store.RequestCompare, store.RequestPostponed)
		wantMembers(t, e.relatedLine(t), map[string]any{"level": "INFO", "comparisons": 0.0, "requests_postponed": 1.0, "requests_calls": nil})
		_, next := schedule.MonthBounds(e.clock.Now(), e.cfg.Location)
		e.clock.Set(next)
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
	})

	t.Run("forty comparisons of the day do not stop a request", func(t *testing.T) {
		e := newAskingEnv(t)
		e.ai.ScriptMessages(tableOf(t, sizes))
		e.analysedFiche(t, "Parlotte", parlotteText)
		id := e.compares(t, "Parlotte", fictorText)
		for range store.MaxComparisonsPerDay {
			storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now().Add(-time.Hour), 0.0001)
		}
		e.followed(t, time.Minute, 1)
		e.wantRequest(t, id, store.RequestCompare, store.RequestAnswered, "Parlotte: Taille | 40 Mo | 90 Mo")
	})

	t.Run("A request raises the cost of its item only", func(t *testing.T) {
		e := newAskingEnv(t)
		answer := tableOf(t, sizes)
		answer.Result.Usage = analysis.Usage{Input: 5000, Output: 1000} // 0.001 $
		e.ai.ScriptMessages(answer)
		other := e.analysedFiche(t, "Parlotte", parlotteText)
		id := e.compares(t, "Parlotte", fictorText+strings.Repeat(" Il compile.", 500)) // its reserve holds the answer
		month := (&relateEnv{resultsEnv: e.resultsEnv, pass: e.pass}).monthSpend
		cost := func(id string) int64 {
			if micro := e.item(t, e.userID, id).AnalysisCostMicroUSD; micro != nil {
				return *micro
			}
			return 0
		}
		spent, here, there := month(t), cost(id), cost(other)
		e.followed(t, time.Minute, 1)
		if got := month(t) - spent; math.Abs(got-0.001) > 1e-9 {
			t.Errorf("the month rises by %v, want 0.001", got)
		}
		if got := [2]int64{cost(id) - here, cost(other) - there}; got != [2]int64{1000, 0} {
			t.Errorf("the costs of the two items rise by %v millionths, want those of the one that asks", got)
		}
	})
}
