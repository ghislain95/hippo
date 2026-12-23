package analysis_test

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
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

// The comparisons of the follow-up (related-items tasks 6.2 to 6.4), one subtest per scenario, named
// after it. What may leave of a private item is TestPrivateItemIsNeverCompared (internal/httpapi). Every
// name, figure and text is invented.

// relateEnv is an env whose follow-ups compare the fiches, with one pass, as between two restarts.
type relateEnv struct {
	*resultsEnv
	pass *analysis.Pass
}

func newRelateEnv(t *testing.T, configure ...func(*analysis.PassConfig)) *relateEnv {
	t.Helper()
	e := &relateEnv{resultsEnv: newResultsEnv(t)}
	related, err := prompt.LoadRelated()
	if err != nil {
		t.Fatal(err)
	}
	e.cfg.Related = &related
	for _, c := range configure {
		c(&e.cfg)
	}
	e.restart(t)
	return e
}

// restart gives e the pass of a backend that starts again.
func (e *relateEnv) restart(t *testing.T) {
	t.Helper()
	e.pass = newFollowPass(t, e.cfg)
}

// analyse writes, a minute later, an analysis of the item id of userID: a tip that says text, about
// subjects.
func (e *relateEnv) analyse(t *testing.T, userID, id, title, text string, subjects ...string) {
	t.Helper()
	e.clock.Advance(time.Minute)
	fiche, err := json.Marshal(map[string]any{"template": "tip", "tip": text, "steps": []string{}, "materials": []string{}, "warnings": []string{}})
	if err != nil {
		t.Fatal(err)
	}
	written, err := e.st.WriteCallAnalysis(t.Context(), userID, id, store.Provenance{Model: testModel, PromptVersion: 13, EnvelopeVersion: 2}, store.Analysis{
		Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: e.categoryID(t, userID, "Dev")},
		Tags: []string{"essai", "fictif"}, Title: title, FicheJSON: fiche, SearchText: text, Language: "fr", Freshness: "timeless",
		ContentOK: true, SchemaVersion: 1, Subjects: subjects,
	})
	if err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
	}
}

// waiting captures a link of the user, a minute later: it waits for its analysis.
func (e *relateEnv) waiting(t *testing.T, userID string) string {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.link(t, userID, fmt.Sprintf("https://example.com/%d", e.clock.Now().UnixNano()), nil, full)
}

// analysed captures and analyses a link of the user.
func (e *relateEnv) analysed(t *testing.T, title, text string, subjects ...string) string {
	t.Helper()
	id := e.waiting(t, e.userID)
	e.analyse(t, e.userID, id, title, text, subjects...)
	return id
}

// pair is two analysed items about the same thing, the one captured first first.
func (e *relateEnv) pair(t *testing.T, subject string) (older, newer string) {
	t.Helper()
	return e.analysed(t, "Installer "+subject, "On installe "+subject+".", subject),
		e.analysed(t, subject+" sur un NAS", subject+" 9.2 coûte 12 € par mois.", subject)
}

// hub is an item to compare with one item for each of subjects, which share none.
func (e *relateEnv) hub(t *testing.T, subjects ...string) (id string, others []string) {
	t.Helper()
	for _, subject := range subjects {
		others = append(others, e.analysed(t, "Installer "+subject, "On installe "+subject+".", subject))
	}
	e.followed(t, time.Minute, e.ai.Messages())
	return e.analysed(t, "Un comparatif", "Il coûte 12 € par mois.", subjects...), others
}

// followed follows the analyses after later, and checks how many calls the service has had since the
// start.
func (e *relateEnv) followed(t *testing.T, later time.Duration, calls int) {
	t.Helper()
	e.clock.Advance(later)
	if err := e.pass.Follow(context.Background()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
	if got := e.ai.Messages(); got != calls {
		t.Fatalf("%d calls, want %d", got, calls)
	}
}

func (e *relateEnv) wantLinks(t *testing.T, id string, want ...store.RelatedItem) {
	t.Helper()
	if got := e.item(t, e.userID, id).Related; !slices.Equal(got, want) {
		t.Errorf("links of %s = %+v, want %+v", id, got, want)
	}
}

// wantLinked checks that older and newer are linked by adds alone, each on its side.
func (e *relateEnv) wantLinked(t *testing.T, older, newer, adds string) {
	t.Helper()
	e.wantLinks(t, older, store.RelatedItem{ItemID: newer, Relation: store.CompletedBy, Adds: adds})
	e.wantLinks(t, newer, store.RelatedItem{ItemID: older, Relation: store.Completes, Adds: adds})
}

func (e *relateEnv) calls(t *testing.T) []storetest.ComparisonCall {
	t.Helper()
	return storetest.ComparisonCalls(t, e.path, e.userID)
}

func (e *relateEnv) monthSpend(t *testing.T) float64 {
	t.Helper()
	from, to := schedule.MonthBounds(e.clock.Now(), e.cfg.Location)
	spent, err := e.st.MonthSpend(t.Context(), e.userID, from, to)
	if err != nil {
		t.Fatal(err)
	}
	return spent
}

func (e *relateEnv) wantWaiting(t *testing.T, want int) {
	t.Helper()
	if got, err := e.st.CountItemsToRelate(t.Context(), e.userID); err != nil || got != want {
		t.Errorf("%d items wait for their comparisons, %v; want %d", got, err, want)
	}
}

// comparedAs is the answer of a comparison, for 3,000 input and 100 output tokens.
func comparedAs(t *testing.T, same bool, adds string) analysistest.Answer {
	t.Helper()
	facts := []map[string]string{}
	if same {
		facts = append(facts, map[string]string{"fact": "un ajout", "older": "", "status": "absent"})
	}
	input, err := json.Marshal(map[string]any{"same_subject": same, "compared": facts, "adds": adds})
	if err != nil {
		t.Fatal(err)
	}
	return analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: prompt.RelateFiches, Input: input}},
		Usage: analysis.Usage{Input: 3000, Output: 100},
	})
}

const adds = "Donne le prix, 12 € par mois."

// comparedFiches reads the two titles of the nth call.
func (e *relateEnv) comparedTitles(t *testing.T, n int) (older, newer string) {
	t.Helper()
	var body struct {
		Messages []struct {
			Content []struct{ Text string } `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(e.ai.MessageBodies()[n], &body); err != nil {
		t.Fatal(err)
	}
	var fiches struct {
		Older struct{ Titre, Texte string } `json:"ancienne"`
		Newer struct{ Titre, Texte string } `json:"nouvelle"`
	}
	if err := json.Unmarshal([]byte(body.Messages[0].Content[0].Text), &fiches); err != nil {
		t.Fatal(err)
	}
	return fiches.Older.Titre, fiches.Newer.Titre
}

func TestComparisonsFollowTheAnalyses(t *testing.T) {
	t.Parallel()

	t.Run("A night is compared at the follow-up that applies it", func(t *testing.T) {
		e := newRelateEnv(t)
		older := e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		e.followed(t, time.Minute, 0)
		newer := e.waiting(t, e.userID)
		b := e.sent(t, e.userID, e.newBatch(), newer)
		e.ended(b, valid(t, newer, tipInput(e.categoryID(t, e.userID, "Dev")).with("subjects", []any{"Orane"})))
		e.ai.ScriptMessages(comparedAs(t, true, "Donne une astuce."))
		e.followed(t, time.Hour, 1)
		e.wantLinked(t, older, newer, "Donne une astuce.")
	})

	t.Run("an answer asked again is compared at the same follow-up", func(t *testing.T) {
		e := newRelateEnv(t)
		older := e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		e.followed(t, time.Minute, 0)
		newer := e.waiting(t, e.userID)
		b := e.sent(t, e.userID, e.newBatch(), newer)
		in := tipInput(e.categoryID(t, e.userID, "Dev")).with("subjects", []any{"Orane"})
		e.ended(b, valid(t, newer, in.without("title")))
		e.ai.ScriptMessages(analysistest.Answered(succeeded(newer, in.call(t))), comparedAs(t, true, "Donne une astuce."))
		e.followed(t, time.Hour, 2)
		e.wantLinked(t, older, newer, "Donne une astuce.")
	})

	t.Run("a follow-up whose batch took its first minute leaves the comparisons to the next one", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		e.followed(t, time.Minute, 0)
		newer := e.waiting(t, e.userID)
		b := e.sent(t, e.userID, e.newBatch(), newer)
		e.ended(b, valid(t, newer, tipInput(e.categoryID(t, e.userID, "Dev")).with("subjects", []any{"Orane"})))
		e.ai.OnLine(func(context.Context, int) { e.clock.Advance(time.Minute) })
		e.followed(t, time.Hour, 0)
		e.followed(t, analysis.FollowInterval, 1)
	})

	t.Run("An immediate analysis does not wait for its links", func(t *testing.T) {
		e := newRelateEnv(t)
		older := e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		newer := e.waiting(t, e.userID)
		call := tipInput(e.categoryID(t, e.userID, "Dev")).with("subjects", []any{"Orane"}).call(t)
		e.ai.ScriptMessages(analysistest.Answered(succeeded(newer, call)), comparedAs(t, true, "Donne une astuce."))
		item, err := e.pass.Analyze(t.Context(), e.userID, newer)
		if err != nil || item.Status != "analyzed" || len(item.Related) != 0 || e.ai.Messages() != 1 {
			t.Fatalf("Analyze = %s, %+v, %v after %d calls; want its fiche alone", item.Status, item.Related, err, e.ai.Messages())
		}
		e.followed(t, analysis.FollowInterval, 2)
		e.wantLinked(t, older, newer, "Donne une astuce.")
	})

	t.Run("the pass of the night compares nothing", func(t *testing.T) {
		e := newRelateEnv(t)
		e.pair(t, "Orane")
		if err := e.pass.Run(t.Context()); err != nil {
			t.Fatal(err)
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d comparisons in the pass of the night, want none", e.ai.Messages())
		}
	})

	t.Run("What passes the daily bound waits for the next day", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		e.hub(t, "Orane", "Tyl", "Dorvik")
		for range store.MaxComparisonsPerDay - 1 {
			storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now().Add(-time.Hour), 0.0001)
		}
		e.followed(t, time.Minute, 1)
		e.wantWaiting(t, 1)
		e.followed(t, time.Hour, 1)
		e.followed(t, 24*time.Hour, 3)
		e.wantWaiting(t, 0)
	})

	t.Run("A follow-up starts no comparison after its first minute", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		for i := range 10 {
			e.pair(t, fmt.Sprintf("Orane%c", 'a'+i))
		}
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.clock.Advance(15 * time.Second)
			if end, ok := ctx.Deadline(); !ok || time.Until(end) > 20*time.Second {
				t.Errorf("a comparison may last until %s, want 20 seconds at most", end)
			}
		})
		for _, calls := range []int{4, 8, 10, 10} {
			e.followed(t, analysis.FollowInterval, calls)
		}
		e.wantWaiting(t, 0)
	})

	t.Run("A restart loses no comparison", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.restart(t)
		e.followed(t, time.Minute, 1)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("Four candidates give three comparisons", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		for i := range 4 {
			e.analysed(t, fmt.Sprintf("Orane %d", i), "Un texte.", "Orane")
			e.followed(t, time.Minute, i*(i+1)/2)
		}
		before := e.ai.Messages()
		e.analysed(t, "Orane, la suite", "Un texte.", "Orane")
		e.followed(t, time.Minute, before+3)
		e.followed(t, time.Minute, before+3)
		for i, want := range []string{"Orane 3", "Orane 2", "Orane 1"} {
			if older, _ := e.comparedTitles(t, before+i); older != want {
				t.Errorf("comparison %d is with %q, want %q", i, older, want)
			}
		}
	})

	t.Run("the item analysed last is compared first", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		e.pair(t, "Orane")
		e.pair(t, "Tyl")
		e.followed(t, time.Minute, 2)
		if older, _ := e.comparedTitles(t, 0); older != "Installer Tyl" {
			t.Errorf("the first comparison is with %q, want the pair analysed last", older)
		}
	})

	t.Run("Another user's item with the same subject is not a candidate", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		other := e.user(t, "other")
		e.analyse(t, other, e.waiting(t, other), "Installer Orane", "On installe Orane.", "Orane")
		e.analysed(t, "Orane sur un NAS", "Il coûte 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 0)
	})

	t.Run("a candidate made private leaves its place to the next one", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		_, others := e.hub(t, "Orane", "Tyl", "Dorvik")
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				if _, err := e.st.SetPrivate(context.Background(), e.userID, others[1], true); err != nil {
					t.Error(err)
				}
			}
		})
		e.followed(t, time.Minute, 2)
		e.wantWaiting(t, 0)
	})

	t.Run("the budget of a user does not stop another one", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		other := e.user(t, "other")
		e.pair(t, "Orane")
		for _, title := range []string{"Installer Tyl", "Tyl sur un NAS"} {
			e.analyse(t, other, e.waiting(t, other), title, "Un texte.", "Tyl")
		}
		storetest.InsertComparisonCall(t, e.path, min(e.userID, other), e.clock.Now(), e.cfg.BudgetUSD)
		e.followed(t, time.Minute, 1)
	})

	t.Run("A long older fiche is not compared", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		older := e.analysed(t, "Installer Orane", strings.Repeat("On installe Orane. ", 900), "Orane")
		newer := e.analysed(t, "Orane sur un NAS", "Il coûte 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 0)
		e.wantWaiting(t, 0)
		pairs := storetest.Relations(t, e.path, e.userID)
		if len(pairs) != 1 || pairs[0].OlderID != older || pairs[0].NewerID != newer || pairs[0].State != store.RelationNone || len(e.calls(t)) != 0 {
			t.Errorf("pairs %+v after %d calls, want one without link nor call", pairs, len(e.calls(t)))
		}
		// The other way round, the long one is cut.
		e.analysed(t, "Orane, le guide", strings.Repeat("On installe Orane. ", 900), "Orane")
		e.followed(t, time.Minute, 1)
	})

	t.Run("without the prompt of the comparison, nothing is compared", func(t *testing.T) {
		e := newRelateEnv(t, func(cfg *analysis.PassConfig) { cfg.Related = nil })
		e.pair(t, "Orane")
		e.followed(t, time.Minute, 0)
	})
}

func TestServiceThatDoesNotCompare(t *testing.T) {
	t.Parallel()

	t.Run("The first comparison without answer stops the others", func(t *testing.T) {
		e := newRelateEnv(t)
		one, two := e.pair(t, "Orane")
		three, four := e.pair(t, "Tyl")
		e.followed(t, time.Minute, 1)
		e.followed(t, time.Hour, 1)
		for _, id := range []string{one, two, three, four} {
			if item := e.item(t, e.userID, id); item.Status != "analyzed" || item.FicheJSON == nil {
				t.Errorf("item %s: %s without its fiche", id, item.Status)
			}
		}
	})

	t.Run("the pause holds for every user", func(t *testing.T) {
		e := newRelateEnv(t)
		other := e.user(t, "other")
		e.pair(t, "Orane")
		for _, title := range []string{"Installer Tyl", "Tyl sur un NAS"} {
			e.analyse(t, other, e.waiting(t, other), title, "Un texte.", "Tyl")
		}
		e.followed(t, time.Minute, 1)
		e.followed(t, time.Hour, 1)
	})

	t.Run("The comparisons start again after the pause", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true}, comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.followed(t, 6*time.Hour-time.Second, 1)
		e.followed(t, time.Second, 2)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("a restart tries again at once", func(t *testing.T) {
		e := newRelateEnv(t)
		e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.restart(t)
		e.followed(t, time.Minute, 2)
		e.followed(t, time.Minute, 2)
	})

	t.Run("Three lost answers end the comparison of an item", func(t *testing.T) {
		e := newRelateEnv(t)
		e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		e.followed(t, time.Minute, 0)
		e.analysed(t, "Orane sur un NAS", "Il coûte 12 € par mois.", "Orane")
		for _, calls := range []int{1, 2, 3, 3} {
			e.followed(t, 6*time.Hour, calls)
		}
		e.wantWaiting(t, 0)
	})

	// Two pairs wait: a class that holds for the next requests stops after one call.
	for name, c := range map[string]struct {
		answer analysistest.Answer
		calls  int
		free   bool
	}{
		"a key refused":            {analysistest.Rejected(401, "authentication_error"), 1, true},
		"no credit":                {analysistest.Rejected(402, "billing_error"), 1, true},
		"a key without permission": {analysistest.Rejected(403, "permission_error"), 1, true},
		"an unknown model":         {analysistest.Rejected(404, "not_found_error"), 1, true},
		"a rate limit":             {analysistest.Rejected(429, "rate_limit_error"), 1, true},
		"a spend limit": {analysistest.Answer{Rejected: &analysis.RejectedError{
			Status: 400, Type: "invalid_request_error", Billing: true,
		}}, 1, true},
		"an overload":          {analysistest.ServerFailure(529, "overloaded_error"), 1, true},
		"a server error":       {analysistest.ServerFailure(500, "api_error"), 1, false},
		"no answer":            {analysistest.Answer{NoAnswer: true}, 1, false},
		"an unreadable answer": {analysistest.Answer{Unreadable: true}, 2, false},
	} {
		t.Run(name, func(t *testing.T) {
			e := newRelateEnv(t)
			e.ai.ScriptMessages(c.answer)
			e.pair(t, "Orane")
			e.pair(t, "Tyl")
			e.followed(t, time.Minute, c.calls)
			e.followed(t, time.Hour, c.calls)
			for _, call := range e.calls(t) {
				if (call.CostUSD == 0) != c.free {
					t.Errorf("cost %v, want free %t", call.CostUSD, c.free)
				}
			}
			pairs := storetest.Relations(t, e.path, e.userID)
			if c.calls == 1 && len(pairs) != 0 || c.calls == 2 && (len(pairs) != 2 || pairs[0].State != store.RelationNone) {
				t.Errorf("pairs %+v after %d calls", pairs, c.calls)
			}
			want := 0 // of a pair, the second item finds it judged and leaves the queue
			if c.calls == 1 {
				want = 4
			}
			e.wantWaiting(t, want)
		})
	}

	refused := analysistest.Rejected(400, "invalid_request_error")

	t.Run("Three refusals in a row pause the comparisons and leave their pairs to compare", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(refused, refused, refused, comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		for _, subject := range []string{"Tyl", "Dorvik", "Pelm"} {
			e.pair(t, subject)
		}
		e.logs.Reset()
		e.followed(t, time.Minute, 3)
		if pairs := storetest.Relations(t, e.path, e.userID); len(pairs) != 0 {
			t.Errorf("pairs %+v, want every one still to compare", pairs)
		}
		e.wantWaiting(t, 8)
		line := e.logLines(t)[0]
		for name, want := range map[string]any{
			"msg": "related items", "level": "WARN", "stopped_by": "rejected", "status": 400.0, "error_type": "invalid_request_error",
			"refused": 3.0, "dropped": 0.0, "cost_usd": 0.0,
		} {
			if line[name] != want {
				t.Errorf("%s = %v, want %v", name, line[name], want)
			}
		}
		e.followed(t, 6*time.Hour-2*time.Minute, 3)
		e.followed(t, 2*time.Minute, 7)
		e.wantLinked(t, older, newer, adds)
		e.wantWaiting(t, 0)
	})

	t.Run("refusals one follow-up after the other are in a row too", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(refused)
		e.pair(t, "Orane")
		for _, calls := range []int{1, 2, 3, 3} { // a pair leaves once in a follow-up, from one of its items
			e.followed(t, 15*time.Minute, calls)
			e.wantWaiting(t, 2)
		}
	})

	t.Run("A request that the service refuses alone leaves its pair without link", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(refused, refused, comparedAs(t, false, ""), refused, refused, comparedAs(t, false, ""))
		for _, subject := range []string{"Orane", "Tyl", "Dorvik", "Pelm", "Vessil", "Quorne"} {
			e.pair(t, subject)
		}
		e.followed(t, time.Minute, 6)
		if pairs := storetest.Relations(t, e.path, e.userID); len(pairs) != 6 || slices.ContainsFunc(pairs, func(r storetest.Relation) bool { return r.State != store.RelationNone }) {
			t.Errorf("pairs %+v, want six without link", pairs)
		}
		e.followed(t, time.Minute, 6)
		e.wantWaiting(t, 0)
	})

	t.Run("a pair refused, then compared, is linked", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(refused, comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.followed(t, 15*time.Minute, 2)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("an answer to another user tells whose refusals were their own", func(t *testing.T) {
		e := newRelateEnv(t)
		other := e.user(t, "other")
		e.ai.ScriptMessages(refused, analysistest.Answer{Unreadable: true})
		e.pair(t, "Orane")
		for _, title := range []string{"Installer Tyl", "Tyl sur un NAS"} {
			e.analyse(t, other, e.waiting(t, other), title, "Un texte.", "Tyl")
		}
		e.followed(t, time.Minute, 2)
		for _, userID := range []string{e.userID, other} {
			if pairs := storetest.Relations(t, e.path, userID); len(pairs) != 1 || pairs[0].State != store.RelationNone {
				t.Errorf("pairs of %s: %+v, want one without link", userID, pairs)
			}
		}
	})

	t.Run("a stop during a comparison keeps its highest cost and its place", func(t *testing.T) {
		e := newRelateEnv(t)
		started, release := e.ai.HoldMessages()
		e.pair(t, "Orane")
		ctx, stop := context.WithCancel(t.Context())
		done := make(chan error, 1)
		go func() { done <- e.pass.Follow(ctx) }()
		<-started
		stop()
		if err := <-done; !errors.Is(err, context.Canceled) {
			t.Fatalf("Follow = %v, want it stopped", err)
		}
		if calls := e.calls(t); len(calls) != 1 || calls[0].InputTokens != nil || calls[0].CostUSD == 0 {
			t.Errorf("calls %+v, want one at its highest cost", calls)
		}
		e.wantWaiting(t, 2)
		release()
		e.followed(t, time.Minute, 2) // a stop is no answer of the service: no pause
	})

	t.Run("an answer that came is written although the backend stops", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.pass.Abort()
			<-ctx.Done()
			if !errors.Is(ctx.Err(), context.Canceled) {
				t.Error("Abort does not reach a comparison in flight")
			}
		})
		e.followed(t, time.Minute, 1)
		e.wantLinked(t, older, newer, adds)
		if calls := e.calls(t); len(calls) != 1 || calls[0].InputTokens == nil {
			t.Errorf("calls %+v, want one at its real cost", calls)
		}
	})
}

func TestComparisonBudget(t *testing.T) {
	t.Parallel()
	cheap := func(cfg *analysis.PassConfig) { cfg.Prices = analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50} }

	t.Run("A comparison that could reach the budget does not leave", func(t *testing.T) {
		e := newRelateEnv(t, cheap)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		// The highest cost of these two fiches is over 0.0003 dollar.
		storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now(), e.cfg.BudgetUSD-0.0003)
		e.followed(t, time.Minute, 0)
		e.wantWaiting(t, 2)
		e.clock.Set(time.Date(2027, 2, 1, 0, 0, 0, 0, e.cfg.Location))
		e.followed(t, time.Minute, 1)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("A comparison that costs more than its reserve is said, in figures", func(t *testing.T) {
		e := newRelateEnv(t, cheap)
		dear := comparedAs(t, true, adds)
		dear.Result.Usage.Input = 50_000
		e.ai.ScriptMessages(dear, comparedAs(t, false, ""))
		e.pair(t, "Orane")
		e.pair(t, "Tyl")
		e.logs.Reset()
		e.followed(t, time.Minute, 2)
		lines := slices.DeleteFunc(e.logLines(t), func(line map[string]any) bool { return line["msg"] != "comparison over its reserve" })
		if len(lines) != 1 {
			t.Fatalf("%d lines, want one:\n%s", len(lines), e.logs)
		}
		size := float64(len(e.ai.MessageBodies()[0]))
		line := lines[0]
		if line["level"] != "WARN" || line["input_tokens"] != 50_000.0 || line["output_tokens"] != 100.0 || line["body_bytes"] != size || line["cost_usd"] != 0.00505 {
			t.Errorf("line %+v, want a warning with 50 000 and 100 tokens for %v bytes", line, size)
		}
		if reserved, ok := line["reserved_usd"].(float64); !ok || reserved <= 0 || reserved > 0.0015 {
			t.Errorf("reserved_usd = %v, want what was reserved", line["reserved_usd"])
		}
		for name := range line {
			if !slices.Contains([]string{"time", "level", "msg", "user_id", "input_tokens", "output_tokens", "body_bytes", "cost_usd", "reserved_usd"}, name) {
				t.Errorf("the line holds %s", name)
			}
		}
	})

	t.Run("A comparison counts at its real cost", func(t *testing.T) {
		e := newRelateEnv(t, cheap)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		spent, before, other := e.monthSpend(t), e.item(t, e.userID, newer).AnalysisCostMicroUSD, e.item(t, e.userID, older).AnalysisCostMicroUSD
		e.followed(t, time.Minute, 1)
		if got := e.monthSpend(t) - spent; got < 0.00035-1e-12 || got > 0.00035+1e-12 {
			t.Errorf("the month rises by %v, want 0.00035", got)
		}
		cost := func(n *int64) int64 {
			if n == nil {
				return 0
			}
			return *n
		}
		if got := cost(e.item(t, e.userID, newer).AnalysisCostMicroUSD) - cost(before); got != 350 {
			t.Errorf("the item analysed last costs %d millionths more, want 350", got)
		}
		if got := cost(e.item(t, e.userID, older).AnalysisCostMicroUSD); got != cost(other) {
			t.Errorf("the other item costs %d, want %d as before", got, cost(other))
		}
	})

	t.Run("A comparison without answer keeps its highest cost", func(t *testing.T) {
		e := newRelateEnv(t, cheap)
		_, newer := e.pair(t, "Orane")
		spent, before := e.monthSpend(t), e.item(t, e.userID, newer).AnalysisCostMicroUSD
		e.followed(t, time.Minute, 1)
		calls := e.calls(t)
		if len(calls) != 1 || calls[0].CostUSD < 0.0003 || e.monthSpend(t)-spent != calls[0].CostUSD {
			t.Errorf("the month rises by %v, calls %+v; want the highest cost", e.monthSpend(t)-spent, calls)
		}
		if after := e.item(t, e.userID, newer).AnalysisCostMicroUSD; (after == nil) != (before == nil) || after != nil && *after != *before {
			t.Error("the cost of the item changed")
		}
	})

	t.Run("A comparison the service refuses costs nothing", func(t *testing.T) {
		e := newRelateEnv(t, cheap)
		e.ai.ScriptMessages(analysistest.ServerFailure(529, "overloaded_error"))
		e.pair(t, "Orane")
		spent := e.monthSpend(t)
		e.followed(t, time.Minute, 1)
		if got := e.monthSpend(t); got != spent {
			t.Errorf("the month is at %v, want %v", got, spent)
		}
	})
}

func TestALinkIsOneSentence(t *testing.T) {
	t.Parallel()

	t.Run("The sentence says what the newer item brings", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, adds))
		e.clock.Set(time.Date(2027, 3, 12, 9, 0, 0, 0, time.UTC))
		march := e.analysed(t, "Installer Orane", "On installe Orane.", "Orane")
		e.clock.Set(time.Date(2027, 12, 3, 9, 0, 0, 0, time.UTC))
		december := e.analysed(t, "Orane sur un NAS", "Il coûte 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 1)
		if older, newer := e.comparedTitles(t, 0); older != "Installer Orane" || newer != "Orane sur un NAS" {
			t.Errorf("compared %q as the older one with %q", older, newer)
		}
		e.wantLinked(t, march, december, adds)
	})

	t.Run("Analysing the older item again keeps the direction", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""), comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.analyse(t, e.userID, older, "Installer Orane, revu", "On installe Orane.", "Orane")
		e.followed(t, time.Minute, 2)
		if one, two := e.comparedTitles(t, 1); one != "Installer Orane, revu" || two != "Orane sur un NAS" {
			t.Errorf("compared %q as the older one with %q", one, two)
		}
		e.wantLinked(t, older, newer, adds)
	})

	known := comparedAs(t, true, adds)
	known.Result.ToolCalls[0].Input = json.RawMessage(`{"same_subject":true,"compared":[{"fact":"12 € par mois","older":"12 € par mois","status":"same"}],"adds":"` + adds + `"}`)
	for scenario, answer := range map[string]analysistest.Answer{
		"A sentence without a new fact behind it drops the link": known,
		"Two fiches on different things are not linked":          comparedAs(t, false, ""),
		"A newer fiche that brings nothing more is not linked":   comparedAs(t, true, ""),
		"A figure of the older fiche alone drops the link":       comparedAs(t, true, "Annonce la version 7.4."),
	} {
		t.Run(scenario, func(t *testing.T) {
			e := newRelateEnv(t)
			e.ai.ScriptMessages(answer)
			older := e.analysed(t, "Installer Orane", "On installe Orane 7.4.", "Orane")
			newer := e.analysed(t, "Orane sur un NAS", "Il coûte 12 € par mois.", "Orane")
			e.followed(t, time.Minute, 1)
			e.followed(t, time.Minute, 1)
			e.wantLinks(t, older)
			e.wantLinks(t, newer)
		})
	}

	t.Run("A comparison without link does not bring the older item", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""))
		older, newer := e.pair(t, "Orane")
		one, two := e.item(t, e.userID, older), e.item(t, e.userID, newer)
		e.followed(t, time.Minute, 1)
		if after := e.item(t, e.userID, older); after.ChangeSeq != one.ChangeSeq {
			t.Error("the older item comes in the next sync")
		}
		if after := e.item(t, e.userID, newer); after.ChangeSeq == two.ChangeSeq {
			t.Error("the item analysed last does not come with its new cost")
		}
	})

	t.Run("an answer cut by its cap costs its tokens and is not asked again", func(t *testing.T) {
		e := newRelateEnv(t)
		cut := comparedAs(t, true, adds)
		cut.Result.StopReason = "max_tokens"
		e.ai.ScriptMessages(cut)
		older, _ := e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.followed(t, 24*time.Hour, 1)
		e.wantLinks(t, older)
		if calls := e.calls(t); len(calls) != 1 || calls[0].CostUSD != 0.0035 {
			t.Errorf("calls %+v, want one at its real cost", calls)
		}
	})

	t.Run("The times of a recipe leave with their names", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, true, "Donne le temps de cuisson, 55 min."))
		recipe := func(cook string) string {
			id := e.waiting(t, e.userID)
			written, err := e.st.WriteCallAnalysis(t.Context(), e.userID, id, store.Provenance{Model: testModel, PromptVersion: 13, EnvelopeVersion: 2}, store.Analysis{
				Type: store.TypeChoice{Key: "recipe"}, Template: "recipe", Category: store.CategoryChoice{ID: e.categoryID(t, e.userID, "Dev")},
				Tags: []string{"essai", "fictif"}, Title: "Cake au panais", SearchText: "Cuire.", Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 2,
				Subjects: []string{"cake au panais"}, FicheJSON: json.RawMessage(`{"template":"recipe","servings":"6 personnes","prep_minutes":20,"cook_minutes":` + cook + `,"ingredients":[{"name":"panais","quantity":null}],"steps":["Cuire."],"tips":[]}`),
			})
			if err != nil || written.Settlement != store.SettledAnalyzed {
				t.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
			}
			return id
		}
		older, newer := recipe("null"), recipe("55")
		e.followed(t, time.Minute, 1)
		if body := string(e.ai.MessageBodies()[0]); strings.Count(body, "Préparation : 20 min") != 2 || strings.Count(body, "Cuisson : 55 min") != 1 {
			t.Error("the times of the two recipes did not leave with their names")
		}
		e.wantLinked(t, older, newer, "Donne le temps de cuisson, 55 min.")
	})
}

func TestWhatChangesALink(t *testing.T) {
	t.Parallel()
	linked := func(t *testing.T, answers ...analysistest.Answer) (e *relateEnv, older, newer string) {
		t.Helper()
		e = newRelateEnv(t)
		e.ai.ScriptMessages(append([]analysistest.Answer{comparedAs(t, true, adds)}, answers...)...)
		older, newer = e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.wantLinked(t, older, newer, adds)
		return e, older, newer
	}

	t.Run("A link stays after a new analysis", func(t *testing.T) {
		e, older, newer := linked(t)
		e.analyse(t, e.userID, newer, "Orane, encore", "Compter 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 1)
		e.analyse(t, e.userID, older, "Installer Orane", "Un autre texte.", "Orane")
		e.followed(t, time.Minute, 1)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("A sentence that no longer holds is written again", func(t *testing.T) {
		e, older, newer := linked(t, comparedAs(t, true, "Annonce la gratuité d'Orane."))
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinked(t, older, newer, "Annonce la gratuité d'Orane.")
	})

	t.Run("a sentence that no longer holds goes with an answer that makes no link", func(t *testing.T) {
		e, older, newer := linked(t, comparedAs(t, false, ""))
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinks(t, older)
		e.wantLinks(t, newer)
	})

	t.Run("a sentence that no longer holds goes without a comparison when the subject is lost", func(t *testing.T) {
		e, older, newer := linked(t)
		e.analyse(t, e.userID, newer, "Tout autre chose", "Un texte gratuit.")
		e.followed(t, time.Minute, 1)
		e.wantLinks(t, older)
		e.wantLinks(t, newer)
		e.wantWaiting(t, 0)
	})

	t.Run("A pair without link is compared again after a new analysis", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(comparedAs(t, false, ""), comparedAs(t, true, adds))
		older, newer := e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		e.analyse(t, e.userID, newer, "Orane, encore", "Compter 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("An item public again is linked at the next analysis", func(t *testing.T) {
		e, older, newer := linked(t)
		for _, private := range []bool{true, false} {
			if _, err := e.st.SetPrivate(t.Context(), e.userID, older, private); err != nil {
				t.Fatal(err)
			}
		}
		e.followed(t, time.Minute, 1)
		e.wantLinks(t, older)
		e.analyse(t, e.userID, newer, "Orane, encore", "Compter 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinked(t, older, newer, adds)
	})

	t.Run("An item deleted during its comparison gets no link", func(t *testing.T) {
		for name, deleted := range map[string]int{"the older one": 0, "the newer one": 1} {
			t.Run(name, func(t *testing.T) {
				e := newRelateEnv(t)
				e.ai.ScriptMessages(comparedAs(t, true, adds))
				older, newer := e.pair(t, "Orane")
				ids := []string{older, newer}
				e.ai.OnMessage(func(context.Context, int) {
					if _, err := e.st.DeleteItem(context.Background(), e.userID, ids[deleted]); err != nil {
						t.Error(err)
					}
				})
				spent := e.monthSpend(t)
				e.followed(t, time.Minute, 1)
				e.wantLinks(t, ids[1-deleted])
				if pairs := storetest.Relations(t, e.path, e.userID); len(pairs) != 0 {
					t.Errorf("pairs %+v, want none", pairs)
				}
				if got := e.monthSpend(t) - spent; got != 0.0035 {
					t.Errorf("the month rises by %v, want the real cost", got)
				}
			})
		}
	})

	t.Run("A removed link never comes back", func(t *testing.T) {
		e, older, newer := linked(t)
		if err := e.st.RemoveRelation(t.Context(), e.userID, older, newer); err != nil {
			t.Fatal(err)
		}
		e.analyse(t, e.userID, older, "Installer Orane", "Un autre texte.", "Orane")
		e.followed(t, time.Minute, 1)
		e.analyse(t, e.userID, newer, "Orane, encore", "Compter 12 € par mois.", "Orane")
		e.followed(t, time.Minute, 1)
		e.wantLinks(t, older)
		e.wantLinks(t, newer)
	})

	// The app shows a link until its next sync, whatever undid it on the server meanwhile.
	neverAgain := func(t *testing.T, e *relateEnv, older, newer string) {
		t.Helper()
		if err := e.st.RemoveRelation(t.Context(), e.userID, older, newer); err != nil {
			t.Fatalf("RemoveRelation of a link already undone = %v, want it removed for good", err)
		}
		calls := e.ai.Messages()
		for _, id := range []string{older, newer} {
			e.analyse(t, e.userID, id, "Orane, encore", "Compter 12 € par mois.", "Orane")
			e.followed(t, time.Minute, calls)
		}
		e.wantLinks(t, older)
		e.wantLinks(t, newer)
	}

	t.Run("A link that a new analysis had undone is still removed for good", func(t *testing.T) {
		e, older, newer := linked(t, comparedAs(t, false, ""), comparedAs(t, true, adds))
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinks(t, older)
		neverAgain(t, e, older, newer)
	})

	t.Run("A link that the privacy of an item had undone is still removed for good", func(t *testing.T) {
		e, older, newer := linked(t)
		for _, private := range []bool{true, false} {
			if _, err := e.st.SetPrivate(t.Context(), e.userID, older, private); err != nil {
				t.Fatal(err)
			}
		}
		neverAgain(t, e, older, newer)
	})

	t.Run("A link removed while the pair is compared again stays removed", func(t *testing.T) {
		e, older, newer := linked(t, comparedAs(t, true, "Annonce la gratuité d'Orane."))
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.ai.OnMessage(func(context.Context, int) {
			if err := e.st.RemoveRelation(context.Background(), e.userID, older, newer); err != nil {
				t.Errorf("RemoveRelation of the link still shown: %v", err)
			}
		})
		e.followed(t, time.Minute, 2)
		e.wantLinks(t, older)
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinks(t, older)
	})

	t.Run("A link that no longer holds stays until the answer", func(t *testing.T) {
		e, older, newer := linked(t, analysistest.Answer{NoAnswer: true}, comparedAs(t, true, "Annonce la gratuité d'Orane."))
		e.analyse(t, e.userID, newer, "Orane, encore", "Orane est gratuit.", "Orane")
		e.followed(t, time.Minute, 2)
		e.wantLinked(t, older, newer, adds)
		e.followed(t, 6*time.Hour, 3)
		e.wantLinked(t, older, newer, "Annonce la gratuité d'Orane.")
	})
}

func TestRelatedItemsLog(t *testing.T) {
	t.Parallel()
	related := func(e *relateEnv) []map[string]any {
		return slices.DeleteFunc(e.logLines(t), func(line map[string]any) bool { return line["msg"] != "related items" })
	}
	verbose := func(e *relateEnv) {
		e.cfg.Logger = slog.New(slog.NewJSONHandler(e.logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	}

	t.Run("A follow-up logs figures only", func(t *testing.T) {
		e := newRelateEnv(t)
		verbose(e)
		e.restart(t)
		e.ai.ScriptMessages(comparedAs(t, true, "Donne le prix du pangolin, 12 € par mois."), comparedAs(t, false, "Rien du wombat."), comparedAs(t, true, "Donne le prix, 15 € par mois."))
		id, _ := e.hub(t, "Orane", "Tyl", "Dorvik")
		e.logs.Reset()
		e.followed(t, time.Minute, 3)
		lines := related(e)
		if len(lines) != 1 {
			t.Fatalf("%d lines, want one:\n%s", len(lines), e.logs)
		}
		for name, want := range map[string]any{
			"level": "INFO", "user_id": e.userID, "comparisons": 3.0, "links": 1.0, "without_link": 1.0, "dropped": 1.0, "invented": 1.0,
			"waiting": 0.0, "input_tokens": 9000.0, "output_tokens": 300.0, "duration_ms": 0.0,
		} {
			if got := lines[0][name]; got != want {
				t.Errorf("%s = %v, want %v", name, got, want)
			}
		}
		// A sum of floats: each reserve is added, then replaced by the real cost.
		if got, ok := lines[0]["cost_usd"].(float64); !ok || math.Abs(got-0.0105) > 1e-9 {
			t.Errorf("cost_usd = %v, want 0.0105", lines[0]["cost_usd"])
		}
		if _, ok := lines[0]["stopped_by"]; ok {
			t.Errorf("stopped by %v, want the end of the queue", lines[0]["stopped_by"])
		}
		logged := strings.ToLower(e.logs.String())
		for _, word := range []string{"orane", "tyl", "dorvik", "pangolin", "wombat", "comparatif", "installe", "12 €", "15 €", "ajout"} {
			if strings.Contains(logged, word) {
				t.Errorf("a line holds %q:\n%s", word, e.logs)
			}
		}
		if raw, err := json.Marshal(lines[0]); err != nil || strings.Contains(string(raw), id) {
			t.Error("the line names an item: its id is for the debug level")
		}
	})

	t.Run("a follow-up that compares nothing logs nothing", func(t *testing.T) {
		e := newRelateEnv(t)
		e.analysed(t, "Orane sur un NAS", "Un texte.", "Orane")
		e.followed(t, time.Minute, 0)
		if lines := related(e); len(lines) != 0 {
			t.Errorf("lines %v, want none", lines)
		}
	})

	t.Run("what stops the comparisons is named", func(t *testing.T) {
		e := newRelateEnv(t)
		e.ai.ScriptMessages(analysistest.Rejected(429, "rate_limit_error"))
		e.pair(t, "Orane")
		e.followed(t, time.Minute, 1)
		lines := related(e)
		if len(lines) != 1 || lines[0]["level"] != "WARN" || lines[0]["stopped_by"] != "rejected" || lines[0]["status"] != 429.0 ||
			lines[0]["error_type"] != "rate_limit_error" || lines[0]["waiting"] != 2.0 || lines[0]["cost_usd"] != 0.0 {
			t.Errorf("lines %v", lines)
		}
	})

	t.Run("a budget reached is told at debug level only", func(t *testing.T) {
		e := newRelateEnv(t, func(cfg *analysis.PassConfig) { cfg.BudgetUSD = 0.0001 })
		verbose(e)
		e.restart(t)
		e.pair(t, "Orane")
		e.followed(t, time.Minute, 0)
		if lines := related(e); len(lines) != 1 || lines[0]["level"] != "DEBUG" || lines[0]["stopped_by"] != "budget_reached" {
			t.Errorf("lines %v", lines)
		}
	})
}
