package analysis

import (
	"bytes"
	"cmp"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file searches the web for what the last analysis of a public link left open, and keeps what the AI
// service finds apart from the fiche (E9-12, RG-143, web-supplement design D3, D6, D9). It is the last step
// of a follow-up: the night and « Analyser maintenant » go through it alike. Its queue is a query of the
// store, so that a restart loses nothing. What the capture notes ask leaves first (asked_web.go, RG-158).

const (
	// webWindow is the part of the step in which a search may leave, from its start, and WebSearchTimeout the
	// bound of one: « Analyser maintenant », which waits for the pass, is refused no longer than both.
	webWindow        = 30 * time.Second
	WebSearchTimeout = 60 * time.Second
	// webPause is how long no search leaves after one that says the service searches for none.
	webPause = 6 * time.Hour
	// webItems is the most items a follow-up reads in the queue of a user, with their texts:
	// store.MaxWebSearchesPerDay may leave, the others get their mark or wait for the next follow-up.
	webItems = 2 * store.MaxWebSearchesPerDay
)

// What ends the searches of a follow-up before the end of the queue, beside outcomeStopped and
// outcomeFailed (design D16).
const (
	webNoTime = "no_time"
	webCap    = "cap"
	webBudget = "budget"
	webDaily  = "daily"
	webOutage = "outage"
)

// webOutages are the codes of a search that say the web cannot be searched now, for any item.
var webOutages = []string{"too_many_requests", "unavailable"}

// webNext is what follows an item.
type webNext int

const (
	nextWebItem webNext = iota
	nextWebUser         // the others of this user wait
	endWebStep          // those of every user wait
)

// webLogLine is what the web searches of a user did in a follow-up (design D16): counts, classes, a cost;
// never a title, a question, the words of a search, a sentence, an address nor the name of a site.
type webLogLine struct {
	userID                    string
	start                     time.Time
	calls, searches           int
	supplements               int            // the answers that gave one
	empty, leftOut            int            // those that said nothing, and those whose every sentence was left out
	cut                       int            // those that did not end by themselves: nothing of them is read
	dropped                   map[string]int // the sentences left out, by class
	keptHome                  int            // the titles and lines of a fiche that hold a word of a capture note alone
	unsearched                int            // the items not searched: a recent supplement, a question that repeats the note
	withdrawn                 int            // an item changed before its search left, or before its answer
	asked                     askedCounts    // the requests of the capture notes, whose calls are among calls
	inputTokens, outputTokens int64
	costUSD                   float64
	stoppedBy                 string // what ended them early, "" at the end of the queue
	status                    int
	errorType                 string
	level                     slog.Level
	err                       error // of the store: ids and columns at most
}

// searchWeb searches the web for what waits in the queues of each user, one item after the other. It ends at
// the bound of time, at a stop, or at the first answer that says the web cannot be searched, which pauses
// the searches of every user (webAfter). The caller holds the pass mutex, so that no analysis changes a
// fiche between its reading and its search, and has an Analyzer.
func (p *Pass) searchWeb(ctx context.Context, users []string) {
	started := p.cfg.Now()
	if p.cfg.Web == nil && p.cfg.Asked == nil || started.Before(p.webAfter) {
		return
	}
	work, cancel := context.WithCancel(ctx)
	defer cancel()
	defer context.AfterFunc(p.life, cancel)()
	for _, userID := range users {
		line := &webLogLine{userID: userID, start: p.cfg.Now(), dropped: map[string]int{}, asked: askedCounts{}}
		next := p.searchWebOf(work, line, started.Add(webWindow))
		p.logWeb(ctx, line)
		if next == endWebStep {
			return
		}
	}
}

func (p *Pass) searchWebOf(ctx context.Context, line *webLogLine, end time.Time) webNext {
	if p.cfg.Asked != nil {
		if next := p.searchRequests(ctx, line, end); next != nextWebItem {
			return next
		}
	}
	if p.cfg.Web == nil {
		return nextWebUser
	}
	items, err := p.cfg.Store.ItemsToSearch(ctx, line.userID, webItems)
	if err != nil {
		return p.webFailed(ctx, line, err)
	}
	for _, item := range items {
		if next := p.searchItem(ctx, line, item, end); next != nextWebItem {
			return next
		}
	}
	return nextWebUser
}

// webEnds tells whether no search may leave any more in this step, at a stop or at its bound of time.
func (p *Pass) webEnds(ctx context.Context, line *webLogLine, end time.Time) bool {
	switch {
	case p.stopping(ctx):
		line.stoppedBy = outcomeStopped
	case !p.cfg.Now().Before(end):
		line.stoppedBy = webNoTime
	default:
		return false
	}
	return true
}

// searchItem asks the AI service once what the analysis of item left open, and writes what it answers.
func (p *Pass) searchItem(ctx context.Context, line *webLogLine, item store.WebItem, end time.Time) webNext {
	if p.webEnds(ctx, line, end) {
		return endWebStep
	}
	now := p.cfg.Now()
	if item.SearchedAt != nil && !now.After(item.SearchedAt.Add(store.WebFresh)) {
		return p.notSearched(ctx, line, item)
	}
	request, err := NewWebRequest(p.cfg.Model, *p.cfg.Web, item, now.In(p.cfg.Location))
	if errors.Is(err, ErrQuestionRepeatsNote) {
		return p.notSearched(ctx, line, item)
	}
	if err != nil {
		return p.webFailed(ctx, line, err)
	}

	answer, next, err := p.askWeb(ctx, line, item, nil, request, now)
	switch {
	case errors.Is(err, store.ErrWebOfAnalysis): // it has left the queue
		return nextWebItem
	case errors.Is(err, store.ErrWebOfDay):
		line.stoppedBy = webDaily
		return nextWebUser
	case errors.Is(err, store.ErrWebCap):
		line.stoppedBy = webCap
		return nextWebUser
	case errors.Is(err, store.ErrWebBudget):
		line.stoppedBy = webBudget
		return nextWebUser
	case store.SearchWithdrawn(err):
		line.withdrawn++
		return nextWebItem
	case err != nil:
		return p.webFailed(ctx, line, err)
	case answer == nil: // the item stays in the queue
		return next
	}
	return p.writeFound(ctx, line, item, request.Read(*answer), answer.StopReason)
}

// askWeb sends request, which searches the web about item, for the question of its content or for asked, the
// request of its note. Nothing leaves before ReserveWebSearch has read the item again and reserved the
// highest cost (RG-12, RG-81): err is its refusal, for the caller to judge. Without answer to read, it is
// nil and next is what follows.
func (p *Pass) askWeb(ctx context.Context, line *webLogLine, item store.WebItem, asked *store.AskedRequest, request WebRequest, now time.Time) (answered *Result, next webNext, err error) {
	highest := HighestWebSearchCost(p.cfg.Prices)
	from, to := schedule.MonthBounds(now, p.cfg.Location)
	id, err := p.cfg.Store.ReserveWebSearch(ctx, line.userID, store.NewWebCall{
		ItemID: item.ID, AnalyzedAt: item.AnalyzedAt, Question: item.Question, Note: item.Note, Asked: asked,
		Model: p.cfg.Model, MaxCostUSD: highest, SentAt: now,
	}, store.SpendLimits{From: from, To: to, BudgetUSD: p.cfg.BudgetUSD})
	if err != nil {
		return nil, nextWebItem, err
	}
	line.calls++
	line.costUSD += highest
	line.keptHome += request.KeptHome
	if asked != nil {
		line.asked[askedCalls]++
	}

	calling, cancel := context.WithTimeout(ctx, WebSearchTimeout)
	answer, err := p.cfg.Analyzer.Message(calling, bytes.NewReader(request.Body), int64(len(request.Body)))
	cancel()
	if err != nil {
		return nil, p.webUnanswered(ctx, line, id, highest, err), nil
	}
	line.searches += answer.Usage.WebSearches
	line.inputTokens += answer.Usage.Input
	line.outputTokens += answer.Usage.Output
	if !p.settleWebSearch(ctx, line, id, highest, store.WebUsage{
		Searches: int64(answer.Usage.WebSearches), InputTokens: answer.Usage.Input, OutputTokens: answer.Usage.Output,
		CostUSD: WebSearchCost(answer.Usage, p.cfg.Prices),
	}) {
		return nil, nextWebUser, nil
	}
	if i := slices.IndexFunc(answer.SearchErrors, func(code string) bool { return slices.Contains(webOutages, code) }); i >= 0 {
		return nil, p.webOut(line, answer.SearchErrors[i]), nil
	}
	return &answer, nextWebItem, nil
}

// notSearched ends the search of the analysis of item without any: it leaves the queue.
func (p *Pass) notSearched(ctx context.Context, line *webLogLine, item store.WebItem) webNext {
	if _, err := p.cfg.Store.WriteWebSupplement(ctx, line.userID, store.WebResult{ItemID: item.ID, AnalyzedAt: item.AnalyzedAt}); err != nil {
		return p.webFailed(ctx, line, err)
	}
	line.unsearched++
	return nextWebItem
}

// webUnanswered ends the call id, which got no answer to read, for the reason of err. Only an error status
// of the client and an overload are known to be free; any other call may have been billed, and keeps its
// highest cost. A web turned off for the account is one of these refusals.
func (p *Pass) webUnanswered(ctx context.Context, line *webLogLine, id int64, highest float64, err error) webNext {
	if p.stopping(ctx) {
		line.stoppedBy = outcomeStopped
		return endWebStep
	}
	var (
		rejected *RejectedError
		server   *ServerError
		answered immediateLine
	)
	class := p.noAnswerClass(err, &answered)
	line.status = answered.status
	next := p.webOut(line, cmp.Or(answered.errorType, class))
	if errors.As(err, &rejected) || errors.As(err, &server) && server.Status == statusOverloaded {
		p.settleWebSearch(ctx, line, id, highest, store.WebUsage{})
	}
	return next
}

// webOut pauses the searches of every user, for a reason of the class errorType.
func (p *Pass) webOut(line *webLogLine, errorType string) webNext {
	line.stoppedBy, line.errorType, line.level = webOutage, errorType, slog.LevelWarn
	p.webAfter = p.cfg.Now().Add(webPause)
	return endWebStep
}

// settleWebSearch replaces the highest cost of the call id by the real one, even when the backend stops
// meanwhile. It is false when the store refuses: the searches of the user end there.
func (p *Pass) settleWebSearch(ctx context.Context, line *webLogLine, id int64, highest float64, used store.WebUsage) bool {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	err := p.cfg.Store.SettleWebSearch(wctx, line.userID, id, used)
	if err != nil && !errors.Is(err, store.ErrItemCostNotAdded) {
		p.webFailed(wctx, line, err)
		return false
	}
	line.costUSD += used.CostUSD - highest
	if err != nil { // the month has the cost, the item nothing
		line.level, line.err = slog.LevelError, err
	}
	return true
}

// writeFound writes what the search about item found, even when the backend stops meanwhile: the answer is
// paid for. An item made private, deleted or analysed again since gets nothing (RG-12, RG-143).
func (p *Pass) writeFound(ctx context.Context, line *webLogLine, item store.WebItem, reading WebReading, stopReason string) webNext {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	written, err := p.cfg.Store.WriteWebSupplement(wctx, line.userID, store.WebResult{
		ItemID: item.ID, AnalyzedAt: item.AnalyzedAt, Sentences: reading.Sentences, Model: p.cfg.Model, PromptVersion: p.cfg.Web.Version,
	})
	if err != nil {
		return p.webFailed(wctx, line, err)
	}
	for _, left := range reading.Dropped {
		line.dropped[left.Class]++
	}
	switch {
	case !written:
		line.withdrawn++
	case reading.Cut:
		line.cut++
	case len(reading.Sentences) > 0:
		line.supplements++
	case len(reading.Dropped) > 0:
		line.leftOut++
	default:
		line.empty++
	}
	p.cfg.Logger.LogAttrs(ctx, slog.LevelDebug, "web search", slog.String("user_id", line.userID), slog.String("item_id", item.ID),
		slog.Bool("written", written), slog.Int("sentences", len(reading.Sentences)), slog.Int("dropped", len(reading.Dropped)),
		slog.String("stop_reason", stopReason))
	return nextWebItem
}

// webFailed ends the searches of a user on an error of the store, or on a stop that cut it.
func (p *Pass) webFailed(ctx context.Context, line *webLogLine, err error) webNext {
	if p.stopping(ctx) {
		line.stoppedBy = outcomeStopped
		return endWebStep
	}
	line.stoppedBy, line.level, line.err = outcomeFailed, slog.LevelError, fmt.Errorf("search the web: %w", err)
	return nextWebUser
}

// logWeb writes the line of a user whose items were searched, or that a guard stopped; at debug level when
// it only says that nothing left. What became of a request is never debug.
func (p *Pass) logWeb(ctx context.Context, line *webLogLine) {
	if line.calls == 0 && line.err == nil && len(line.asked) == 0 {
		switch line.stoppedBy {
		case webCap, webBudget, webDaily:
		case "":
			if line.unsearched == 0 && line.withdrawn == 0 {
				return
			}
			line.level = slog.LevelDebug
		default:
			line.level = slog.LevelDebug
		}
	}
	attrs := []slog.Attr{
		slog.String("user_id", line.userID), slog.Int("calls", line.calls), slog.Int("searches", line.searches),
		slog.Int("supplements", line.supplements), slog.Int("empty", line.empty), slog.Int("left_out", line.leftOut),
		slog.Int("cut", line.cut),
	}
	for _, class := range []string{WebForm, WebUncited, WebPage, WebOutside, WebInvented} {
		if n := line.dropped[class]; n > 0 {
			attrs = append(attrs, slog.Int(class, n))
		}
	}
	for _, count := range []struct {
		name string
		n    int
	}{{"kept_home", line.keptHome}, {"not_searched", line.unsearched}, {"withdrawn", line.withdrawn}} {
		if count.n > 0 {
			attrs = append(attrs, slog.Int(count.name, count.n))
		}
	}
	attrs = append(attrs, line.asked.attrs()...)
	if waiting, err := p.cfg.Store.CountItemsToSearch(context.WithoutCancel(ctx), line.userID); err == nil {
		attrs = append(attrs, slog.Int("waiting", waiting))
	}
	attrs = append(attrs, slog.Int64("input_tokens", line.inputTokens), slog.Int64("output_tokens", line.outputTokens),
		slog.Float64("cost_usd", line.costUSD), slog.Int64("duration_ms", p.cfg.Now().Sub(line.start).Milliseconds()))
	if line.stoppedBy != "" {
		attrs = append(attrs, slog.String("stopped_by", line.stoppedBy))
	}
	if line.status != 0 {
		attrs = append(attrs, slog.Int("status", line.status))
	}
	if line.errorType != "" {
		attrs = append(attrs, slog.String("error_type", line.errorType))
	}
	if line.err != nil {
		attrs = append(attrs, slog.String("error", line.err.Error()))
	}
	p.cfg.Logger.LogAttrs(context.WithoutCancel(ctx), line.level, "web supplement", attrs...)
}
