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

// The web searches of the follow-up (web-supplement tasks 5.2 to 5.4), one subtest per scenario, named
// after it. What may leave of a private item is TestPrivateItemIsNeverSearched (internal/httpapi), and how
// an answer is read TestWebAnswer. Every name, figure, page and text is invented.

// webEnv is an env whose follow-ups search the web, with one pass, as between two restarts.
type webEnv struct {
	*resultsEnv
	pass *analysis.Pass
}

const licenceQuestion = "Quelle est la licence d'Orane ?"

func newWebEnv(t *testing.T, configure ...func(*analysis.PassConfig)) *webEnv {
	t.Helper()
	e := &webEnv{resultsEnv: newResultsEnv(t)}
	e.cfg.Web, e.cfg.BudgetUSD, e.cfg.Prices = &webPrompt, 7, analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50}
	for _, c := range configure {
		c(&e.cfg)
	}
	e.restart(t)
	return e
}

// newFindingEnv is a webEnv whose every search finds « Orane est libre. », until another script.
func newFindingEnv(t *testing.T, configure ...func(*analysis.PassConfig)) *webEnv {
	t.Helper()
	e := newWebEnv(t, configure...)
	e.ai.ScriptMessages(answered("Orane est libre."))
	return e
}

// restart gives e the pass of a backend that starts again.
func (e *webEnv) restart(t *testing.T) {
	t.Helper()
	e.pass = newFollowPass(t, e.cfg)
}

// answered is an answer whose sentences each cite licencePage, for one search, 15 000 input and 1 200
// output tokens: 0.0121 dollar.
func answered(sentences ...string) analysistest.Answer {
	var blocks []analysis.TextBlock
	for _, sentence := range sentences {
		blocks = append(blocks, citing(sentence+"\n", sentence, licencePage))
	}
	return analysistest.Answered(found(blocks...))
}

// silent is the answer of a search that found nothing.
func silent() analysistest.Answer { return analysistest.Answered(found(plain("RIEN"))) }

// analyse writes, a minute later, an analysis of the item id of userID that leaves question, "" for none.
func (e *webEnv) analyse(t *testing.T, userID, id, question string) {
	t.Helper()
	e.clock.Advance(time.Minute)
	const text = "Orane sauvegarde un NAS."
	fiche, err := json.Marshal(map[string]any{"template": "tip", "tip": text, "steps": []string{}, "materials": []string{}, "warnings": []string{}})
	if err != nil {
		t.Fatal(err)
	}
	a := store.Analysis{
		Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: e.categoryID(t, userID, "Dev")},
		Tags: []string{"essai", "fictif"}, Title: "Installer Orane", FicheJSON: fiche, SearchText: text, Language: "fr", Freshness: "timeless",
		ContentOK: true, SchemaVersion: 1,
	}
	if question != "" {
		a.WebQuestion = &question
	}
	written, err := e.st.WriteCallAnalysis(t.Context(), userID, id, store.Provenance{Model: testModel, PromptVersion: 13, EnvelopeVersion: 2}, a)
	if err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
	}
}

// waiting captures a link of the user, a minute later: it waits for its analysis.
func (e *webEnv) waiting(t *testing.T, userID string) string {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.link(t, userID, fmt.Sprintf("https://example.com/%d", e.clock.Now().UnixNano()), nil, full)
}

// asking are n links of the user analysed one after the other, each with a question.
func (e *webEnv) asking(t *testing.T, n int) []string {
	t.Helper()
	ids := make([]string, n)
	for i := range ids {
		ids[i] = e.waiting(t, e.userID)
		e.analyse(t, e.userID, ids[i], licenceQuestion)
	}
	return ids
}

// followed follows the analyses after later, and checks how many calls the service has had since the
// start.
func (e *webEnv) followed(t *testing.T, later time.Duration, calls int) {
	t.Helper()
	e.clock.Advance(later)
	if err := e.pass.Follow(context.Background()); err != nil {
		t.Fatalf("Follow: %v", err)
	}
	if got := e.ai.Messages(); got != calls {
		t.Fatalf("%d calls, want %d\n%s", got, calls, e.logs)
	}
}

func (e *webEnv) wantSupplement(t *testing.T, id string, sentences ...string) *store.WebSupplement {
	t.Helper()
	item := e.item(t, e.userID, id)
	var got []string
	if item.WebSupplement != nil {
		for _, sentence := range item.WebSupplement.Sentences {
			got = append(got, sentence.Text)
		}
	}
	if !slices.Equal(got, sentences) {
		t.Errorf("supplement of %s = %q, want %q", id, got, sentences)
	}
	if item.Status != "analyzed" || item.FicheJSON == nil || item.Attempts != 0 {
		t.Errorf("item %s is %s after %d attempts, want its fiche", id, item.Status, item.Attempts)
	}
	return item.WebSupplement
}

func (e *webEnv) wantWaiting(t *testing.T, want int) {
	t.Helper()
	if got, err := e.st.CountItemsToSearch(t.Context(), e.userID); err != nil || got != want {
		t.Errorf("%d items wait for their web search, %v; want %d", got, err, want)
	}
}

// wantCosts checks what each web search of the user is counted for.
func (e *webEnv) wantCosts(t *testing.T, costs ...float64) {
	t.Helper()
	var got []float64
	for _, call := range storetest.WebCalls(t, e.path, e.userID) {
		got = append(got, call.CostUSD)
	}
	if !slices.EqualFunc(got, costs, func(a, b float64) bool { return math.Abs(a-b) < 1e-9 }) {
		t.Errorf("web searches cost %v, want %v", got, costs)
	}
}

// webLine is the only line « web supplement » of the logs since their last reset.
func (e *webEnv) webLine(t *testing.T) map[string]any {
	t.Helper()
	lines := slices.DeleteFunc(e.logLines(t), func(line map[string]any) bool { return line["msg"] != "web supplement" })
	if len(lines) != 1 {
		t.Fatalf("%d lines « web supplement », want one:\n%s", len(lines), e.logs)
	}
	return lines[0]
}

func wantMembers(t *testing.T, line, want map[string]any) {
	t.Helper()
	for name, value := range want {
		if line[name] != value {
			t.Errorf("%s = %v, want %v", name, line[name], value)
		}
	}
}

func TestWebSearchFollowsTheAnalysis(t *testing.T) {
	t.Parallel()

	t.Run("A link with a question gets its supplement", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.asking(t, 1)[0]
		before := e.item(t, e.userID, id)
		e.followed(t, time.Minute, 1)
		got := e.wantSupplement(t, id, "Orane est libre.")
		if got == nil || !got.SearchedAt.Equal(e.clock.Now()) ||
			!slices.Equal(got.Sentences[0].Sources, []store.WebSource{{Site: "orane.example", URL: licencePage}}) {
			t.Errorf("supplement %+v, want the page, dated of the search", got)
		}
		if after := e.item(t, e.userID, id); string(after.FicheJSON) != string(before.FicheJSON) || !after.AnalyzedAt.Equal(*before.AnalyzedAt) || after.Title != before.Title {
			t.Error("the search rewrote its item")
		}
		if columns := storetest.Web(t, e.path, e.userID, id); columns.Model != testModel || columns.PromptVersion != int64(webPrompt.Version) {
			t.Errorf("columns %+v, want the model and the version of the prompt", columns)
		}
		// 22 December in the tests of the request: here, the day of the clock, in Paris.
		if _, message := asked(t, analysis.WebRequest{Body: e.ai.MessageBodies()[0]}); message["question"] != licenceQuestion || message["date"] == "" {
			t.Errorf("message %v", message)
		}
	})

	t.Run("A night and an immediate analysis are searched alike", func(t *testing.T) {
		e := newWebEnv(t)
		in := tipInput(e.categoryID(t, e.userID, "Dev")).with("web_question", licenceQuestion)
		night := e.waiting(t, e.userID)
		b := e.sent(t, e.userID, e.newBatch(), night)
		e.ended(b, valid(t, night, in))
		now := e.waiting(t, e.userID)
		e.ai.ScriptMessages(analysistest.Answered(succeeded(now, in.call(t))), answered("Orane est libre."))
		item, err := e.pass.Analyze(t.Context(), e.userID, now)
		if err != nil || item.Status != "analyzed" || item.WebSupplement != nil || e.ai.Messages() != 1 {
			t.Fatalf("Analyze = %s, %+v, %v after %d calls; want its fiche alone", item.Status, item.WebSupplement, err, e.ai.Messages())
		}
		e.followed(t, time.Hour, 3)
		e.wantSupplement(t, night, "Orane est libre.")
		e.wantSupplement(t, now, "Orane est libre.")
	})

	t.Run("An item without question is not searched", func(t *testing.T) {
		e := newFindingEnv(t)
		e.analyse(t, e.userID, e.waiting(t, e.userID), "")
		e.followed(t, time.Minute, 0)
	})

	t.Run("One analysis is searched once", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(silent())
		id := e.asking(t, 1)[0]
		before := e.item(t, e.userID, id).ChangeSeq
		e.followed(t, time.Minute, 1)
		e.followed(t, time.Hour, 1)
		e.wantSupplement(t, id)
		if got := e.item(t, e.userID, id).ChangeSeq; got != before+1 { // the cost of the item, which it answers
			t.Errorf("change_seq %d, want %d: a search that found nothing brings its cost alone", got, before+1)
		}
	})

	t.Run("the pass of the night searches nothing", func(t *testing.T) {
		e := newFindingEnv(t)
		e.asking(t, 1)
		if err := e.pass.Run(t.Context()); err != nil {
			t.Fatal(err)
		}
		if e.ai.Messages() != 0 {
			t.Errorf("%d web searches in the pass of the night, want none", e.ai.Messages())
		}
	})

	t.Run("the searches come after the comparisons", func(t *testing.T) {
		related, err := prompt.LoadRelated()
		if err != nil {
			t.Fatal(err)
		}
		e := newWebEnv(t, func(cfg *analysis.PassConfig) { cfg.Related = &related })
		none := comparedAs(t, false, "")
		e.ai.ScriptMessages(none, none, none, answered("Orane est libre."))
		compared := &relateEnv{resultsEnv: e.resultsEnv, pass: e.pass}
		searched := e.asking(t, 1)[0] // its title names Orane: three pairs in all
		compared.pair(t, "Orane")
		e.followed(t, time.Minute, 4)
		e.wantSupplement(t, searched, "Orane est libre.")
	})

	t.Run("without the prompt of the search, nothing is searched", func(t *testing.T) {
		e := newFindingEnv(t, func(cfg *analysis.PassConfig) { cfg.Web = nil })
		e.asking(t, 1)
		e.followed(t, time.Minute, 0)
	})

	t.Run("a prompt without version is refused at the start", func(t *testing.T) {
		e := newFindingEnv(t)
		e.cfg.Web = &prompt.Web{Fixed: "x"}
		if _, err := analysis.NewPass(e.cfg); err == nil {
			t.Error("NewPass accepts an empty prompt")
		}
	})

	for name, answer := range map[string]analysis.Result{
		"it found nothing":      found(plain("RIEN")),
		"no citation":           found(plain("Orane est libre.")),
		"cut by its output cap": {Kind: analysis.ResultSucceeded, StopReason: "max_tokens", Blocks: found(citing("Orane est libre.", "x", licencePage)).Blocks},
		"a refusal":             {Kind: analysis.ResultSucceeded, StopReason: "refusal"},
		"a pause":               {Kind: analysis.ResultSucceeded, StopReason: "pause_turn", Blocks: found(citing("Orane est libre.", "x", licencePage)).Blocks},
		"too many searches":     {Kind: analysis.ResultSucceeded, StopReason: "end_turn", SearchErrors: []string{"max_uses_exceeded"}},
	} {
		t.Run("An answer that gives nothing shows nothing: "+name, func(t *testing.T) {
			e := newWebEnv(t)
			answer.Usage = analysis.Usage{Input: 15_000, Output: 1_200, WebSearches: 1}
			e.ai.ScriptMessages(analysistest.Answered(answer))
			id := e.asking(t, 1)[0]
			e.followed(t, time.Minute, 1)
			e.followed(t, 7*time.Hour, 1)
			e.wantSupplement(t, id)
			e.wantCosts(t, 0.0121)
			e.wantWaiting(t, 0)
		})
	}
}

func TestWebSearchesAFewAtATime(t *testing.T) {
	t.Parallel()

	t.Run("What passes the daily bound waits", func(t *testing.T) {
		e := newFindingEnv(t)
		ids := e.asking(t, 2)
		for range store.MaxWebSearchesPerDay - 1 {
			storetest.InsertWebCall(t, e.path, e.userID, "01JD0000000000000000000000", e.clock.Now().Add(-time.Hour), 0.01)
		}
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		e.wantSupplement(t, ids[0])
		e.wantSupplement(t, ids[1], "Orane est libre.")
		wantMembers(t, e.webLine(t), map[string]any{"level": "INFO", "calls": 1.0, "waiting": 1.0, "stopped_by": "daily"})
		e.followed(t, time.Hour, 1)
		e.followed(t, 24*time.Hour, 2)
		e.wantSupplement(t, ids[0], "Orane est libre.")
	})

	t.Run("A step starts no search after its first 30 seconds", func(t *testing.T) {
		e := newFindingEnv(t)
		e.asking(t, 5)
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.clock.Advance(20 * time.Second)
			if end, ok := ctx.Deadline(); !ok || time.Until(end) > 60*time.Second || time.Until(end) < 30*time.Second {
				t.Errorf("a search may last until %s, want 60 seconds", end)
			}
		})
		for _, calls := range []int{2, 4, 5, 5} {
			e.followed(t, analysis.FollowInterval, calls)
		}
		e.wantWaiting(t, 0)
	})

	t.Run("the 30 seconds are those of the step, whatever the batches took", func(t *testing.T) {
		e := newFindingEnv(t)
		e.asking(t, 1)
		item := e.waiting(t, e.userID)
		b := e.sent(t, e.userID, e.newBatch(), item)
		e.ended(b, valid(t, item, tipInput(e.categoryID(t, e.userID, "Dev"))))
		e.ai.OnLine(func(context.Context, int) { e.clock.Advance(5 * time.Minute) })
		e.followed(t, time.Minute, 1)
	})

	t.Run("A restart loses no search", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.asking(t, 1)[0]
		e.restart(t)
		e.followed(t, time.Minute, 1)
		e.wantSupplement(t, id, "Orane est libre.")
	})

	t.Run("Two lost answers end the search of an item", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true})
		id := e.asking(t, 1)[0]
		for _, calls := range []int{1, 2, 2} {
			e.followed(t, 6*time.Hour, calls)
		}
		e.wantSupplement(t, id)
		e.wantCosts(t, 0.033, 0.033)
		e.wantWaiting(t, 0)
	})

	t.Run("the guard of a user stops only their searches", func(t *testing.T) {
		for guard, stopUser := range map[string]func(e *webEnv, id string){
			"daily": func(e *webEnv, id string) {
				for range store.MaxWebSearchesPerDay {
					storetest.InsertWebCall(t, e.path, e.userID, "01JD0000000000000000000000", e.clock.Now().Add(-time.Hour), 0.01)
				}
			},
			"cap": func(e *webEnv, id string) {
				storetest.InsertWebCall(t, e.path, e.userID, id, e.clock.Now().Add(-25*time.Hour), store.MaxWebSpendUSD)
			},
			"budget": func(e *webEnv, _ string) {
				storetest.InsertComparisonCall(t, e.path, e.userID, e.clock.Now().Add(-25*time.Hour), 5.99)
			},
		} {
			t.Run(guard, func(t *testing.T) {
				e := newFindingEnv(t)
				other := e.user(t, "other")
				if users, err := e.st.UserIDs(t.Context()); err != nil || !slices.Equal(users, []string{e.userID, other}) {
					t.Fatalf("users %v, %v; want the one that is stopped first", users, err)
				}
				id := e.asking(t, 1)[0]
				theirs := e.waiting(t, other)
				e.analyse(t, other, theirs, licenceQuestion)
				stopUser(e, id)
				e.followed(t, time.Minute, 1)
				e.wantSupplement(t, id)
				if item := e.item(t, other, theirs); item.WebSupplement == nil {
					t.Errorf("the guard %s of one user stops the other:\n%s", guard, e.logs)
				}
			})
		}
	})

	t.Run("an item withdrawn before its search does not stop the others", func(t *testing.T) {
		e := newFindingEnv(t)
		ids := e.asking(t, 3)
		e.ai.OnMessage(func(ctx context.Context, n int) {
			if n > 1 {
				return
			}
			if _, err := e.st.SetPrivate(ctx, e.userID, ids[1], true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		e.logs.Reset()
		e.followed(t, time.Minute, 2)
		e.wantSupplement(t, ids[2], "Orane est libre.")
		e.wantSupplement(t, ids[1])
		e.wantSupplement(t, ids[0], "Orane est libre.")
		wantMembers(t, e.webLine(t), map[string]any{"calls": 2.0, "supplements": 2.0, "withdrawn": 1.0, "waiting": 0.0})
	})

	t.Run("each user has their own guards", func(t *testing.T) {
		for guard, spend := range map[string]float64{"cap": store.MaxWebSpendUSD, "budget": 0} {
			t.Run(guard, func(t *testing.T) {
				e := newFindingEnv(t)
				other := e.user(t, "other")
				id := e.asking(t, 1)[0]
				theirs := e.waiting(t, other)
				e.analyse(t, other, theirs, licenceQuestion)
				if guard == "cap" {
					storetest.InsertWebCall(t, e.path, other, theirs, e.clock.Now().Add(-25*time.Hour), spend)
				} else {
					storetest.InsertComparisonCall(t, e.path, other, e.clock.Now().Add(-25*time.Hour), 5.99)
				}
				e.logs.Reset()
				e.followed(t, time.Minute, 1)
				e.wantSupplement(t, id, "Orane est libre.")
				lines := e.logLines(t)
				if !slices.ContainsFunc(lines, func(line map[string]any) bool {
					return line["msg"] == "web supplement" && line["user_id"] == other && line["stopped_by"] == guard && line["level"] == "INFO" &&
						line["calls"] == 0.0 && line["waiting"] == 1.0
				}) {
					t.Errorf("no line says that the guard %s stopped the other user:\n%s", guard, e.logs)
				}
			})
		}
	})
}

func TestWebSearchThatFails(t *testing.T) {
	t.Parallel()
	unavailable := analysistest.Answered(analysis.Result{
		Kind: analysis.ResultSucceeded, StopReason: "end_turn", SearchErrors: []string{"unavailable"}, Usage: analysis.Usage{Input: 3_000, Output: 100},
	})

	t.Run("An outage stops the other searches", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true})
		ids := e.asking(t, 2)
		e.followed(t, time.Minute, 1)
		e.followed(t, time.Hour, 1)
		for _, id := range ids {
			e.wantSupplement(t, id)
		}
		e.wantWaiting(t, 2)
	})

	t.Run("The web turned off for the account stops the searches", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(analysistest.Rejected(400, "invalid_request_error"))
		e.asking(t, 2)
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		wantMembers(t, e.webLine(t), map[string]any{
			"level": "WARN", "calls": 1.0, "searches": 0.0, "cost_usd": 0.0, "stopped_by": "outage", "status": 400.0, "error_type": "invalid_request_error",
		})
		e.followed(t, 50*time.Minute, 1)
		e.wantCosts(t, 0)
	})

	t.Run("A search tool out of order is tried again later", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(unavailable, answered("Orane est libre."))
		id := e.asking(t, 1)[0]
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		wantMembers(t, e.webLine(t), map[string]any{"level": "WARN", "calls": 1.0, "waiting": 1.0, "stopped_by": "outage", "error_type": "unavailable"})
		e.wantSupplement(t, id)
		e.followed(t, 6*time.Hour-time.Second, 1)
		e.followed(t, time.Second, 2)
		e.wantSupplement(t, id, "Orane est libre.")
		e.wantCosts(t, 0.00035, 0.0121)
	})

	t.Run("An outage of the web does not stop the analyses", func(t *testing.T) {
		e := newWebEnv(t)
		item := e.waiting(t, e.userID)
		call := tipInput(e.categoryID(t, e.userID, "Dev")).call(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true}, analysistest.Answered(succeeded(item, call)))
		e.asking(t, 1)
		e.followed(t, time.Minute, 1)
		if got, err := e.pass.Analyze(t.Context(), e.userID, item); err != nil || got.Status != "analyzed" {
			t.Errorf("Analyze = %s, %v; want the item analysed", got.Status, err)
		}
	})

	t.Run("the pause holds for every user, and a restart tries again", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(analysistest.Answer{NoAnswer: true})
		other := e.user(t, "other")
		e.asking(t, 1)
		e.analyse(t, other, e.waiting(t, other), licenceQuestion)
		e.followed(t, time.Minute, 1)
		e.followed(t, time.Hour, 1)
		e.restart(t)
		e.followed(t, time.Minute, 2)
	})

	for name, c := range map[string]struct {
		answer analysistest.Answer
		cost   float64
	}{
		"a rate limit":              {analysistest.Rejected(429, "rate_limit_error"), 0},
		"an overload":               {analysistest.ServerFailure(529, "overloaded_error"), 0},
		"a server error":            {analysistest.ServerFailure(500, "api_error"), 0.033},
		"an unreadable answer":      {analysistest.Answer{Unreadable: true}, 0.033},
		"too many searches at once": {analysistest.Answered(analysis.Result{StopReason: "end_turn", SearchErrors: []string{"query_too_long", "too_many_requests"}}), 0},
	} {
		t.Run(name+" pauses the searches", func(t *testing.T) {
			e := newWebEnv(t)
			e.ai.ScriptMessages(c.answer)
			e.asking(t, 2)
			e.followed(t, time.Minute, 1)
			e.followed(t, time.Hour, 1)
			e.wantCosts(t, c.cost)
			e.wantWaiting(t, 2)
		})
	}

	t.Run("a stop during a search keeps its highest cost, and is no outage", func(t *testing.T) {
		e := newFindingEnv(t)
		started, release := e.ai.HoldMessages()
		id := e.asking(t, 1)[0]
		ctx, stop := context.WithCancel(t.Context())
		done := make(chan error, 1)
		go func() { done <- e.pass.Follow(ctx) }()
		<-started
		stop()
		if err := <-done; !errors.Is(err, context.Canceled) {
			t.Fatalf("Follow = %v, want it stopped", err)
		}
		e.wantCosts(t, 0.033)
		release()
		e.followed(t, time.Minute, 2)
		e.wantSupplement(t, id, "Orane est libre.")
	})

	t.Run("an answer that came is written although the backend stops", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.asking(t, 2)[1]
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.pass.Abort()
			<-ctx.Done()
			if !errors.Is(ctx.Err(), context.Canceled) {
				t.Error("Abort does not reach a search in flight")
			}
		})
		e.followed(t, time.Minute, 1)
		e.wantSupplement(t, id, "Orane est libre.")
		e.wantCosts(t, 0.0121)
	})
}

func TestWhatChangesASupplement(t *testing.T) {
	t.Parallel()
	const day = 24 * time.Hour

	// supplemented is a link that has a supplement of the age age.
	supplemented := func(t *testing.T, e *webEnv, age time.Duration) (id string, before *store.WebSupplement) {
		t.Helper()
		id = e.asking(t, 1)[0]
		e.followed(t, time.Minute, 1)
		before = e.wantSupplement(t, id, "Orane est libre.")
		e.clock.Advance(age)
		return id, before
	}
	same := func(t *testing.T, got, want *store.WebSupplement) {
		t.Helper()
		if got == nil || !got.SearchedAt.Equal(want.SearchedAt) {
			t.Errorf("supplement %+v, want the one of %s", got, want.SearchedAt)
		}
	}

	t.Run("A recent supplement is kept without a search", func(t *testing.T) {
		e := newFindingEnv(t)
		id, before := supplemented(t, e, 10*day)
		e.analyse(t, e.userID, id, licenceQuestion)
		e.followed(t, time.Minute, 1)
		same(t, e.wantSupplement(t, id, "Orane est libre."), before)
		e.wantWaiting(t, 0)
		e.followed(t, 30*day, 1) // nothing refreshes by itself
	})

	t.Run("An old supplement is replaced", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(answered("Orane est libre."), answered("Orane a changé de licence."))
		id, before := supplemented(t, e, 31*day)
		e.analyse(t, e.userID, id, licenceQuestion)
		same(t, e.wantSupplement(t, id, "Orane est libre."), before)
		e.followed(t, time.Minute, 2)
		if after := e.wantSupplement(t, id, "Orane a changé de licence."); after == nil || !after.SearchedAt.Equal(e.clock.Now()) {
			t.Errorf("supplement %+v, want its new date", after)
		}
	})

	t.Run("An old supplement stays when nothing is found", func(t *testing.T) {
		e := newWebEnv(t)
		e.ai.ScriptMessages(answered("Orane est libre."), silent())
		id, before := supplemented(t, e, 31*day)
		e.analyse(t, e.userID, id, licenceQuestion)
		e.followed(t, time.Minute, 2)
		same(t, e.wantSupplement(t, id, "Orane est libre."), before)
		e.wantWaiting(t, 0)
	})

	t.Run("A new analysis without question keeps the supplement", func(t *testing.T) {
		e := newFindingEnv(t)
		id, before := supplemented(t, e, 31*day)
		e.analyse(t, e.userID, id, "")
		e.followed(t, time.Minute, 1)
		same(t, e.wantSupplement(t, id, "Orane est libre."), before)
	})

	t.Run("A removed supplement never comes back", func(t *testing.T) {
		e := newFindingEnv(t)
		id, _ := supplemented(t, e, 31*day)
		if err := e.st.RemoveWebSupplement(t.Context(), e.userID, id); err != nil {
			t.Fatal(err)
		}
		e.analyse(t, e.userID, id, licenceQuestion)
		e.followed(t, time.Minute, 1)
		e.wantSupplement(t, id)
	})

	t.Run("A supplement removed during a search stays removed", func(t *testing.T) {
		e := newFindingEnv(t)
		id, _ := supplemented(t, e, 31*day)
		e.analyse(t, e.userID, id, licenceQuestion)
		e.ai.OnMessage(func(context.Context, int) {
			if err := e.st.RemoveWebSupplement(context.Background(), e.userID, id); err != nil {
				t.Error(err)
			}
		})
		e.followed(t, time.Minute, 2)
		e.wantSupplement(t, id)
	})

	t.Run("An item deleted during its search gets nothing", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.asking(t, 1)[0]
		e.ai.OnMessage(func(context.Context, int) {
			if _, err := e.st.DeleteItem(context.Background(), e.userID, id); err != nil {
				t.Error(err)
			}
		})
		from, to := schedule.MonthBounds(e.clock.Now(), e.cfg.Location)
		e.followed(t, time.Minute, 1)
		if columns := storetest.Web(t, e.path, e.userID, id); columns != (storetest.WebColumns{}) {
			t.Errorf("columns %+v, want nothing of the answer", columns)
		}
		if spent, err := e.st.MonthSpend(t.Context(), e.userID, from, to); err != nil || math.Abs(spent-0.0121) > 1e-9 {
			t.Errorf("the month is at %v, %v; want the search counted", spent, err)
		}
	})

	t.Run("an item analysed again during its search is searched for its new question", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.asking(t, 1)[0]
		e.ai.OnMessage(func(_ context.Context, n int) {
			if n == 0 {
				e.analyse(t, e.userID, id, "Orane est-il encore maintenu ?")
			}
		})
		e.followed(t, time.Minute, 1)
		e.wantSupplement(t, id)
		e.followed(t, time.Minute, 2)
		e.wantSupplement(t, id, "Orane est libre.")
	})

	t.Run("A question that repeats the note is not searched", func(t *testing.T) {
		e := newFindingEnv(t)
		id := e.waiting(t, e.userID)
		e.analyse(t, e.userID, id, "Où trouver Orane pour Zorglub ?")
		storetest.SetCaptureNote(t, e.path, e.userID, id, "Pour Zorglub")
		e.followed(t, time.Minute, 0)
		e.wantWaiting(t, 0)
		e.wantCosts(t)
	})
}

func TestWebSupplementLogs(t *testing.T) {
	t.Parallel()
	// verbose is a web env whose logs hold the debug level too.
	verbose := func(t *testing.T) *webEnv {
		t.Helper()
		e := newWebEnv(t)
		e.cfg.Logger = slog.New(slog.NewJSONHandler(e.logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
		e.restart(t)
		return e
	}

	t.Run("A follow-up logs figures only", func(t *testing.T) {
		e := verbose(t)
		e.ai.ScriptMessages(
			analysistest.Answered(found(citing("Orane est libre, dit le pangolin.\n", "tatoupassage", licencePage), plain("Un wombat le dit."))),
			silent(),
			analysistest.Answered(found(citing("Orane coûte 15 €.\n", "12 €", licencePage), citing("Voir https://quokka.example/x", "x", licencePage))),
		)
		ids := e.asking(t, 3)
		storetest.SetCaptureNote(t, e.path, e.userID, ids[0], "Le dugong, budget nas 40")
		e.logs.Reset()
		e.followed(t, time.Minute, 3)
		line := e.webLine(t)
		wantMembers(t, line, map[string]any{
			"level": "INFO", "user_id": e.userID, "calls": 3.0, "searches": 3.0, "supplements": 1.0, "empty": 1.0, "left_out": 1.0,
			"uncited": 1.0, "invented": 1.0, "form": 1.0, "kept_home": 1.0, "waiting": 0.0, "input_tokens": 45_000.0, "output_tokens": 3_600.0, "duration_ms": 0.0,
		})
		if got, ok := line["cost_usd"].(float64); !ok || math.Abs(got-3*0.0121) > 1e-9 {
			t.Errorf("cost_usd = %v, want 0.0363", line["cost_usd"])
		}
		if _, ok := line["stopped_by"]; ok {
			t.Errorf("stopped by %v, want the end of the queue", line["stopped_by"])
		}
		logged := strings.ToLower(e.logs.String())
		for _, word := range []string{"orane", "licence", "sauvegarde", "pangolin", "wombat", "tatou", "quokka", "dugong", ".example", "15 €", "https"} {
			if strings.Contains(logged, word) {
				t.Errorf("a line holds %q:\n%s", word, e.logs)
			}
		}
		if raw, err := json.Marshal(line); err != nil || strings.Contains(string(raw), ids[0]) {
			t.Error("the line names an item: its id is for the debug level")
		}
	})

	t.Run("an answer that did not end by itself is counted apart", func(t *testing.T) {
		e := verbose(t)
		var answers []analysistest.Answer
		for _, stop := range []string{"max_tokens", "refusal", "pause_turn"} {
			answer := found(citing("Orane est libre.", "x", licencePage))
			answer.StopReason = stop
			answers = append(answers, analysistest.Answered(answer))
		}
		e.ai.ScriptMessages(append(answers, silent())...)
		e.asking(t, 4)
		e.logs.Reset()
		e.followed(t, time.Minute, 4)
		wantMembers(t, e.webLine(t), map[string]any{"level": "INFO", "calls": 4.0, "cut": 3.0, "empty": 1.0, "left_out": 0.0, "waiting": 0.0})
		for _, stop := range []string{"max_tokens", "refusal", "pause_turn", "end_turn"} {
			if !strings.Contains(e.logs.String(), `"stop_reason":"`+stop+`"`) {
				t.Errorf("no line at debug level says %s:\n%s", stop, e.logs)
			}
		}
	})

	t.Run("a follow-up without anything to search says nothing", func(t *testing.T) {
		e := verbose(t)
		e.analyse(t, e.userID, e.waiting(t, e.userID), "")
		e.logs.Reset()
		e.followed(t, time.Minute, 0)
		if strings.Contains(e.logs.String(), "web supplement") {
			t.Errorf("logs:\n%s", e.logs)
		}
	})

	t.Run("items not searched are said at debug level", func(t *testing.T) {
		e := verbose(t)
		id := e.asking(t, 1)[0]
		storetest.SetCaptureNote(t, e.path, e.userID, id, "Une licence")
		e.logs.Reset()
		e.followed(t, time.Minute, 0)
		wantMembers(t, e.webLine(t), map[string]any{"level": "DEBUG", "calls": 0.0, "not_searched": 1.0})
	})

	t.Run("an error of the store ends the searches of the user, and names no content", func(t *testing.T) {
		e := verbose(t)
		e.ai.ScriptMessages(answered("Orane est libre."))
		e.asking(t, 2)
		allow := storetest.RefuseWebSupplements(t, e.path)
		e.logs.Reset()
		e.followed(t, time.Minute, 1)
		wantMembers(t, e.webLine(t), map[string]any{"level": "ERROR", "calls": 1.0, "supplements": 0.0, "waiting": 2.0, "stopped_by": "failed"})
		if logged := strings.ToLower(e.logs.String()); strings.Contains(logged, "orane") || strings.Contains(logged, "licence") {
			t.Errorf("logs:\n%s", e.logs)
		}
		e.wantCosts(t, 0.0121)
		allow()
		e.followed(t, time.Minute, 3) // an error of the store is no outage: no pause
		e.wantWaiting(t, 0)
	})
}
