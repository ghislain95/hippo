package newswriting_test

import (
	"errors"
	"math"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios on what the calls cost and how many leave (RG-80, RG-81, RG-121, design D4).

// near tells whether two costs are the same, to a billionth of a dollar.
func near(a, b float64) bool { return math.Abs(a-b) < 1e-9 }

// highest is the highest cost of a request of size bytes that may answer maxTokens.
func highest(size int, maxTokens int64) float64 {
	return (float64((size+1)/2)*0.10 + float64(maxTokens)*0.50) / 1e6
}

// monthCost is what GET /api/stats answers for the month of the clock.
func (e *env) monthCost() float64 {
	e.t.Helper()
	from, to := schedule.MonthBounds(e.clock.Now(), e.zone())
	stats, err := e.st.Stats(e.t.Context(), e.userID, from, to)
	if err != nil {
		e.t.Fatal(err)
	}
	return stats.MonthSpend
}

// TestCosts follows « The editions cost one dollar a month at most ».
func TestCosts(t *testing.T) {
	t.Parallel()
	// wantWithoutAI checks that the edition of aDay was made without any request.
	wantWithoutAI := func(t *testing.T, e *env, outcome string) {
		t.Helper()
		made := e.today()
		if n := len(e.ai.requests("")); n != 0 || len(made.Stories) != 2 {
			t.Errorf("%d requests and %d events, want none and the two groups of titles", n, len(made.Stories))
		}
		for _, s := range made.Stories {
			wantPlain(t, s)
		}
		wantStrings(t, "outcomes", e.outcomes(), "sort general "+outcome, "sort tech "+outcome)
	}

	t.Run("Each call records its tokens and its cost", func(t *testing.T) {
		e := aDay(t, fiveAM)
		tokens := map[string][2]int{
			"sort general": {60_000, 2000}, "sort tech": {41_000, 1000}, "write general": {8000, 2500}, "write tech": {31_000, 3000},
		}
		for step, n := range tokens {
			e.ai.on(step, usualWith(n[0], n[1]))
		}
		e.today()
		calls := e.calls()
		if len(calls) != 4 {
			t.Fatalf("%d calls, want 4", len(calls))
		}
		total := 0.0
		for i, want := range []struct {
			step   string
			tokens store.EditionTokens
			cost   float64
		}{
			{"sort_general", store.EditionTokens{Input: 60_000, Output: 2000}, 0.0070},
			{"sort_tech", store.EditionTokens{Input: 41_000, Output: 1000}, 0.0046},
			{"write_general", store.EditionTokens{Input: 8000, Output: 2500}, 0.00205},
			{"write_tech", store.EditionTokens{Input: 31_000, Output: 3000}, 0.0046},
		} {
			c := calls[i]
			if c.Step != want.step || c.Date != "2026-12-16" || c.Tokens == nil || *c.Tokens != want.tokens || !near(c.CostUSD, want.cost) {
				t.Errorf("call %d: %+v (%+v), want %+v", i, c, c.Tokens, want)
			}
			total += want.cost
		}
		if got := e.monthCost(); !near(got, total) {
			t.Errorf("the month costs %v, want %v", got, total)
		}
	})

	t.Run("A call without an answer keeps its highest cost", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", cutReply)
		if made := e.make(); len(made) != 0 {
			t.Errorf("editions %+v, want none", made)
		}
		calls, received := e.calls(), e.ai.requests("")
		if len(calls) != 1 || len(received) != 1 {
			t.Fatalf("%d calls recorded for %d requests, want one each: a request is never sent again by the client", len(calls), len(received))
		}
		if want := highest(len(received[0].raw), 24_000); calls[0].Tokens != nil || !near(calls[0].CostUSD, want) || !near(e.monthCost(), want) {
			t.Errorf("call %+v, month %v; want the highest cost %v", calls[0], e.monthCost(), want)
		}
	})

	t.Run("A refused call costs nothing", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", status(http.StatusTooManyRequests, "rate_limit_error"))
		e.make()
		calls := e.calls()
		if len(calls) != 1 || calls[0].CostUSD != 0 || calls[0].Tokens == nil || *calls[0].Tokens != (store.EditionTokens{}) {
			t.Errorf("calls %+v, want one that cost nothing", calls)
		}
		if l := e.lines("news edition call")[0]; l["outcome"] != "refused" || l["status"] != 429.0 || l["error_type"] != "rate_limit_error" || l["level"] != "WARN" {
			t.Errorf("log line %v, want the refusal", l)
		}
	})

	t.Run("The cap of the editions is never passed", func(t *testing.T) {
		e := aDay(t, fiveAM)
		storetest.AddEditionCall(t, e.st, e.userID, e.paris("2026-12-10 05:00"), 1.499)
		wantWithoutAI(t, e, "cap")
	})

	t.Run("the AI tells the edition until the cap of 1.50 $ is near", func(t *testing.T) {
		e := aDay(t, fiveAM)
		storetest.AddEditionCall(t, e.st, e.userID, e.paris("2026-12-10 05:00"), 1.47)
		e.today()
		if n := len(e.ai.requests("")); n != 4 {
			t.Errorf("%d requests, want the 4 of a day", n)
		}
	})

	t.Run("The monthly budget stops the editions too", func(t *testing.T) {
		e := aDay(t, fiveAM)
		storetest.InsertBatch(t, e.path, e.userID, storetest.Batch{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7G11", Status: "ended", CreatedAt: e.paris("2026-12-10 02:30"), ItemCount: 1, CostUSD: new(4.999),
		})
		wantWithoutAI(t, e, "budget")
	})

	t.Run("A new month starts again from zero", func(t *testing.T) {
		e := newEnv(t, "2027-02-01 05:00", marais, dune)
		e.announce(marais, e.entry(barrage, "", "2027-02-01 04:00"))
		e.announce(dune, e.entry(barrageToo, "", "2027-02-01 04:00"))
		storetest.AddEditionCall(t, e.st, e.userID, e.paris("2027-01-31 23:30"), 1.50) // still January in Paris
		if made := e.today(); len(made.Stories) != 1 || len(made.Stories[0].Sentences) != 1 {
			t.Errorf("edition %+v, want it told", made)
		}
	})

	t.Run("the month of the cap starts at midnight in Paris", func(t *testing.T) {
		e := newEnv(t, "2027-02-01 05:00", marais, dune)
		e.announce(marais, e.entry(barrage, "", "2027-02-01 04:00"))
		e.announce(dune, e.entry(barrageToo, "", "2027-02-01 04:00"))
		storetest.AddEditionCall(t, e.st, e.userID, e.paris("2027-02-01 00:30"), 1.50) // still January in UTC
		wantPlain(t, e.today().Stories[0])
		if n := len(e.ai.requests("")); n != 0 {
			t.Errorf("%d requests, want none", n)
		}
	})

	t.Run("An answer without its tokens keeps its highest cost", func(t *testing.T) {
		for what, usage := range map[string]string{
			"no usage": `{}`, "no input": `{"output_tokens":10}`, "no output": `{"input_tokens":1000}`,
		} {
			e := newEnv(t, fiveAM)
			e.ai.on("sort general", body(`{"type":"message","stop_reason":"tool_use","content":[{"type":"tool_use","name":"sort_general","input":{"events":[],"set_aside":[]}}],"usage":`+usage+`}`))
			writer := e.writerWith(e.st)
			for i := range 4 {
				if _, err := writer.Sort(t.Context(), e.userID, oneArticle()); (err == nil) != (i < 3) {
					t.Errorf("%s: sorting %d: %v, want the answer used 3 times, then no send left", what, i+1, err)
				}
			}
			want := highest(len(e.ai.requests("")[0].raw), 24_000)
			for _, c := range e.calls() {
				if c.Tokens != nil || !near(c.CostUSD, want) {
					t.Errorf("%s: call %+v (%+v), want the highest cost %v kept", what, c, c.Tokens, want)
				}
			}
			if l := e.lines("news edition call")[0]; l["outcome"] != "ok" || !near(l["cost_usd"].(float64), want) {
				t.Errorf("%s: log line %v, want the cost that is counted", what, l)
			}
		}
	})

	t.Run("an answer of more than 100,000 tokens is settled at the higher prices", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", func(rw http.ResponseWriter, r *http.Request, req request) {
			body(answerJSON(req.Tools[0].Name, object{"events": []object{}, "set_aside": []object{}}, "tool_use", 100_001, 1000))(rw, r, req)
		})
		e.today()
		if c := e.calls()[0]; !near(c.CostUSD, (100_001*0.50+1000*2.50)/1e6) {
			t.Errorf("call %+v, want the prices of a long prompt", c)
		}
	})

	t.Run("the cost of an answer received is recorded even when the service stops", func(t *testing.T) {
		e := aDay(t, fiveAM)
		l := &stoppingLedger{Store: e.st}
		writer := e.writerWith(l)
		ctx, cancel := contextOf(t)
		l.stop = cancel
		if _, err := writer.Sort(ctx, e.userID, oneArticle()); err != nil {
			t.Errorf("Sort: %v", err)
		}
		if c := e.calls(); len(c) != 1 || c[0].Tokens == nil || c[0].Tokens.Input != inputTokens {
			t.Errorf("calls %+v, want the tokens of the answer", c)
		}
		if l.left > 10*time.Second || l.left <= 0 {
			t.Errorf("the settlement had %v, want 10 seconds at most", l.left)
		}
	})

	t.Run("a call has 3 minutes, unless the trial says otherwise", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		for timeout, want := range map[time.Duration]time.Duration{0: 3 * time.Minute, time.Minute: time.Minute} {
			e.timeout = timeout
			c := &timedCaller{}
			if _, err := e.writerOf(c, e.st).Sort(t.Context(), e.userID, oneArticle()); !errors.Is(err, edition.ErrSilent) {
				t.Errorf("Sort: %v, want ErrSilent", err)
			}
			if c.left > want || c.left < want-10*time.Second {
				t.Errorf("the call had %v, want %v", c.left, want)
			}
		}
	})

	t.Run("a silence when the sends cannot be counted is the error of the database", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		_, err := e.writerOf(&timedCaller{}, &blindLedger{Store: e.st}).Sort(t.Context(), e.userID, oneArticle())
		if err == nil || errors.Is(err, edition.ErrSilent) || errors.Is(err, edition.ErrNoText) || !strings.Contains(err.Error(), "disk") {
			t.Errorf("Sort: %v, want the one of the database", err)
		}
	})

	t.Run("the end of the time is no silence to wait for once a request has no send left", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		writer := e.writerOf(&timedCaller{}, e.st)
		for i, want := range []error{edition.ErrSilent, edition.ErrSilent, edition.ErrNoText} {
			if _, err := writer.Sort(t.Context(), e.userID, oneArticle()); !errors.Is(err, want) {
				t.Errorf("silence %d: %v, want %v", i+1, err, want)
			}
		}
		ctx, cancel := contextOf(t)
		cancel()
		if _, err := writer.Write(ctx, e.userID, oneEvent(store.SectionTech)); !errors.Is(err, edition.ErrNoText) {
			t.Errorf("Write once the time is over: %v, want ErrNoText", err)
		}
		if c := e.calls(); len(c) != 3 {
			t.Errorf("%d calls, want 3", len(c))
		}
	})

	t.Run("the highest cost counts a token for 2 bytes and the whole answer", func(t *testing.T) {
		for _, c := range []struct {
			size int
			max  int64
			want float64
		}{{180_000, 16_000, 0.017}, {180_000, 24_000, 0.021}, {1, 0, 0.0000001}, {300_000, 1000, 0.0775}} {
			if got := newswriting.HighestCost(c.size, c.max); !near(got, c.want) {
				t.Errorf("HighestCost(%d, %d) = %v, want %v", c.size, c.max, got, c.want)
			}
		}
	})

	t.Run("nothing is reserved once the time of the try is over", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		ctx, cancel := contextOf(t)
		cancel()
		if _, err := e.writerWith(e.st).Sort(ctx, e.userID, oneArticle()); !errors.Is(err, edition.ErrSilent) {
			t.Errorf("Sort: %v, want ErrSilent", err)
		}
		if c, l := e.calls(), e.lines("news edition call"); len(c) != 0 || len(l) != 0 {
			t.Errorf("calls %+v and log lines %v, want none", c, l)
		}
	})

	t.Run("tokens of a cache, which no request asks for, would count all the same", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		e.ai.on("sort general", body(`{"type":"message","stop_reason":"tool_use","content":[{"type":"tool_use","name":"sort_general","input":{"events":[],"set_aside":[]}}],`+
			`"usage":{"input_tokens":1000,"output_tokens":10,"cache_creation_input_tokens":200,"cache_read_input_tokens":30}}`))
		if _, err := e.writerWith(e.st).Sort(t.Context(), e.userID, oneArticle()); err != nil {
			t.Fatal(err)
		}
		if c := e.calls()[0]; *c.Tokens != (store.EditionTokens{Input: 1230, Output: 10}) {
			t.Errorf("tokens %+v, want every one of the input", *c.Tokens)
		}
	})

	t.Run("a cost that cannot be recorded is logged, and the answer is used", func(t *testing.T) {
		e := aDay(t, fiveAM)
		writer := e.writerWith(&failingLedger{Store: e.st})
		ctx, _ := contextOf(t)
		if _, err := writer.Sort(ctx, e.userID, oneArticle()); err != nil {
			t.Errorf("Sort: %v", err)
		}
		if lines := e.lines("news edition call not settled"); len(lines) != 1 || lines[0]["level"] != "ERROR" {
			t.Errorf("log lines %v, want one error", lines)
		}
		if c := e.calls(); len(c) != 1 || c[0].Tokens != nil || c[0].CostUSD == 0 {
			t.Errorf("calls %+v, want the highest cost kept", c)
		}
	})
}

// TestUnusableAnswers follows « An unusable form of answer is asked again once ».
func TestUnusableAnswers(t *testing.T) {
	t.Parallel()
	unusable := input(object{"events": []object{}}) // a sorting without set_aside; for a writing, see below

	t.Run("A second answer is used", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", inTurn(unusable, sorting(func(r request) []object {
			return []object{judged("major", r.ids(barrage, barrageToo))}
		})))
		made := e.today()
		received := e.ai.requests("sort general")
		if len(received) != 2 || string(received[0].raw) != string(received[1].raw) {
			t.Fatalf("%d requests, want the same one twice", len(received))
		}
		if got := made.Stories[0].Importance; got != "major" {
			t.Errorf("importance %q, want the one of the second answer", got)
		}
		wantStrings(t, "outcomes", e.outcomes(), "sort general invalid", "sort general ok", "sort tech ok", "write general ok", "write tech ok")
		if calls := e.calls(); len(calls) != 5 || calls[0].Tokens == nil || calls[0].CostUSD == 0 {
			t.Errorf("calls %+v, want the unusable answer billed too", calls)
		}
	})

	t.Run("A section that cannot be sorted is made without the AI", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.announce(octet, e.entry(noyau, "", four))
		e.ai.on("sort tech", unusable)
		made := e.today()
		if n := len(e.ai.requests("sort tech")); n != 2 {
			t.Errorf("%d requests, want 2", n)
		}
		wantStrings(t, "tech watch", titles(made, store.SectionTech), compilateur, noyau)
		for _, s := range made.Stories {
			if s.Section == store.SectionGeneral {
				wantStrings(t, "general news", texts(s), "Phrase rédigée.")
				continue
			}
			wantPlain(t, s)
			if s.Topic != "" {
				t.Errorf("topic %q, want none", s.Topic)
			}
		}
		if n := len(e.ai.requests("write tech")); n != 0 {
			t.Errorf("%d writings of the tech watch, want none", n)
		}
	})

	t.Run("A section that cannot be written keeps its events", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("write general", input(object{"events": []object{{"event": 1, "title": "Sans phrases"}}}))
		made := e.today()
		if n := len(e.ai.requests("write general")); n != 2 {
			t.Errorf("%d requests, want 2", n)
		}
		s := made.Stories[0]
		wantStrings(t, "general news", titles(made, store.SectionGeneral), barrage+" | "+barrageToo)
		wantPlain(t, s)
		if s.Importance != "notable" || s.Articles[0].URL == "" {
			t.Errorf("event %+v, want its importance and its links", s)
		}
		wantStrings(t, "tech watch", texts(made.Stories[1]), "Phrase rédigée.")
	})

	t.Run("every answer that is not one whole call of the tool is unusable", func(t *testing.T) {
		empty := object{"events": []object{}, "set_aside": []object{}}
		for what, answer := range map[string]reply{
			"cut by its length":     body(answerJSON("sort_general", empty, "max_tokens", 1, 1)),
			"another tool":          body(answerJSON("write_events", empty, "tool_use", 1, 1)),
			"no call":               body(`{"type":"message","stop_reason":"end_turn","content":[{"type":"text","text":"Voici."}],"usage":{"input_tokens":1,"output_tokens":1}}`),
			"two calls":             body(`{"type":"message","stop_reason":"tool_use","content":[{"type":"tool_use","name":"sort_general","input":{"events":[],"set_aside":[]}},{"type":"tool_use","name":"sort_general","input":{"events":[],"set_aside":[]}}],"usage":{"input_tokens":1,"output_tokens":1}}`),
			"what is not a message": body(`<html></html>`),
		} {
			e := aDay(t, fiveAM)
			e.ai.on("sort general", answer)
			made := e.today()
			if n := len(e.ai.requests("sort general")); n != 2 {
				t.Errorf("%s: %d requests, want 2", what, n)
			}
			outcome := "sort general invalid"
			if what == "cut by its length" {
				outcome = "sort general cut" // its remedy is another: a higher cap, or less thinking
			}
			if got := e.outcomes()[:2]; got[0] != outcome || got[1] != got[0] || made.Stories[0].Importance != "" {
				t.Errorf("%s: outcomes %v, importance %q", what, got, made.Stories[0].Importance)
			}
		}
	})
}
