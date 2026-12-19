package newswriting

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// CapUSD is what the editions of a month cost at most (RG-121).
	CapUSD = 1.50
	// maxSends is how many times a request that may have been billed leaves in a day (RG-121).
	maxSends = 3
	// maxForms is how many times a request is asked when its answers are unusable.
	maxForms = 2
	// longPrompt is the number of input tokens over which every token is dearer.
	longPrompt = 100_000
	// boundBytesPerToken gives the highest cost of a body: a token of our requests, JSON in French and
	// in English, is a little under 3 bytes. It is a wide margin, not a proof: a text of rare signs may
	// have more tokens. The real cost replaces it once the answer came.
	boundBytesPerToken = 2
	// settleTimeout bounds what the ledger is asked after a call, even when the try is over.
	settleTimeout = 10 * time.Second
)

// The standard prices of the model (ADR-0043), in US dollars per million tokens, and those of a
// long prompt.
var (
	prices     = analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50}
	longPrices = analysis.Prices{InputPerMTok: 0.50, OutputPerMTok: 2.50}
)

// Kinds and outcomes of a call, in its log line (design D15).
const (
	kindSort  = "sort"
	kindWrite = "write"

	outcomeOK      = "ok"
	outcomeInvalid = "invalid" // an answer came, not the expected call
	outcomeCut     = "cut"     // an answer came, stopped by its output cap
	outcomeSilent  = "silent"  // no answer: it may have been billed
	outcomeRefused = "refused" // by the service (4xx): it costs nothing
	outcomeCap     = "cap"
	outcomeBudget  = "budget"
	outcomeSends   = "sends"
)

// call is one request of an edition, ready to leave.
type call struct {
	userID, date, section, kind string
	step                        string // in edition_calls
	tool                        string
	prompt                      prompt.Prompt
	maxTokens                   int64
	effort                      string // of the thinking
	body                        []byte
	sent, leftOut               int // articles sent; articles, or texts and summaries of a writing, left out
	dismissed                   int // dismissed events sent in a sorting (dismiss-learns design D11)
}

// line is what the log tells of one send.
type line struct {
	outcome   string
	status    int
	errorType string
	tokens    store.EditionTokens
	costUSD   float64
	removed   []Removal
	// close is the number of events of a sorting marked as like a dismissed event of its request, the
	// marks dropped by the reading aside: the edition keeps those that would have entered.
	close int
}

// ask sends c and gives the input of its tool call to read, which refuses it with errForm, and
// returns what it removed and the events it read as like a dismissed event. An unusable answer is
// asked again once, at once. The error is edition.ErrNoText or ErrSilent, or the one of a ledger that
// fails.
func (w *Writer) ask(ctx context.Context, c call, read func(answer []byte) ([]Removal, int, error)) error {
	for range maxForms {
		if ctx.Err() != nil {
			return w.silence(ctx, c) // nothing is reserved for nothing
		}
		start := w.opts.Now()
		l, err := w.send(ctx, c, read)
		if err != nil {
			return fmt.Errorf("%s: %w", c.step, err)
		}
		w.log(ctx, c, l, w.opts.Now().Sub(start))
		switch l.outcome {
		case outcomeOK:
			return nil
		case outcomeSilent, outcomeRefused:
			return w.silence(ctx, c)
		case outcomeInvalid, outcomeCut:
			continue
		}
		return fmt.Errorf("%s: %w", c.step, edition.ErrNoText)
	}
	return fmt.Errorf("%s: %d unusable answers: %w", c.step, maxForms, edition.ErrNoText)
}

// silence is the error of c, which got no answer: ErrSilent when another try may ask for everything
// again, ErrNoText when a request of this edition has no send left that day. That try would then lose
// what the AI gave to this one (RG-121).
func (w *Writer) silence(ctx context.Context, c call) error {
	readCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), settleTimeout)
	defer cancel()
	sent, err := w.opts.Ledger.EditionSends(readCtx, c.userID, c.date)
	switch {
	case err != nil:
		return fmt.Errorf("%s: %w", c.step, err)
	case sent >= maxSends:
		return fmt.Errorf("%s: silent, and no other try can ask for everything again: %w", c.step, edition.ErrNoText)
	}
	return fmt.Errorf("%s: %w", c.step, edition.ErrSilent)
}

// send reserves the highest cost of c, sends it once and records its real cost. The error is the
// one of a ledger that could not reserve: nothing left.
func (w *Writer) send(ctx context.Context, c call, read func(answer []byte) ([]Removal, int, error)) (line, error) {
	now, highest := w.opts.Now(), HighestCost(len(c.body), c.maxTokens)
	from, to := schedule.MonthBounds(now, w.opts.Location)
	id, err := w.opts.Ledger.ReserveEditionCall(ctx, c.userID,
		store.NewEditionCall{Date: c.date, Step: c.step, MaxCostUSD: highest, SentAt: now},
		store.EditionLimits{From: from, To: to, Sends: maxSends, CapUSD: CapUSD, BudgetUSD: w.opts.BudgetUSD})
	switch {
	case errors.Is(err, store.ErrEditionSends):
		return line{outcome: outcomeSends}, nil
	case errors.Is(err, store.ErrEditionCap):
		return line{outcome: outcomeCap}, nil
	case errors.Is(err, store.ErrEditionBudget):
		return line{outcome: outcomeBudget}, nil
	case err != nil:
		return line{}, err
	}

	callCtx, cancel := context.WithTimeout(ctx, w.opts.CallTimeout)
	answer, err := w.opts.Caller.Message(callCtx, bytes.NewReader(c.body), int64(len(c.body)))
	cancel()
	if err != nil {
		l := unanswered(err, highest)
		if l.outcome == outcomeRefused {
			w.settle(ctx, c, id, l)
		}
		return l, nil
	}
	l := line{outcome: outcomeInvalid, tokens: tokensOf(answer.Usage), costUSD: highest}
	if cost, known := AnswerCost(answer.Usage); known {
		l.costUSD = cost
		w.settle(ctx, c, id, l)
	}
	if answer.StopReason == "max_tokens" {
		l.outcome = outcomeCut
	}
	if answer.StopReason == "tool_use" && len(answer.ToolCalls) == 1 && answer.ToolCalls[0].Name == c.tool {
		if l.removed, l.close, err = read(answer.ToolCalls[0].Input); err == nil {
			l.outcome = outcomeOK
		}
	}
	return l, nil
}

// unanswered is the line of a call that ended with err. What may have been billed keeps the highest
// cost: only a refusal of the service is known to cost nothing.
func unanswered(err error, highest float64) line {
	var (
		rejected *analysis.RejectedError
		server   *analysis.ServerError
	)
	switch {
	case errors.As(err, &rejected):
		return line{outcome: outcomeRefused, status: rejected.Status, errorType: rejected.Type}
	case errors.As(err, &server):
		return line{outcome: outcomeSilent, status: server.Status, errorType: server.Type, costUSD: highest}
	case errors.Is(err, analysis.ErrUnreadableAnswer):
		return line{outcome: outcomeInvalid, costUSD: highest}
	}
	return line{outcome: outcomeSilent, costUSD: highest}
}

// settle records the real cost of the call id, even when the try or the service ends meanwhile: an
// answer received is billed. A failure leaves the highest cost counted.
func (w *Writer) settle(ctx context.Context, c call, id int64, l line) {
	settleCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), settleTimeout)
	defer cancel()
	if err := w.opts.Ledger.SettleEditionCall(settleCtx, c.userID, id, l.tokens, l.costUSD); err != nil {
		w.opts.Logger.ErrorContext(ctx, "news edition call not settled", slog.String("section", c.section), slog.String("kind", c.kind),
			slog.String("error", err.Error()))
	}
}

// HighestCost is what a request whose body has size bytes, and whose answer has maxTokens at most,
// is counted before it leaves: a token for 2 bytes, and the whole output. The service reserves it;
// the trial writes it in its ledger.
func HighestCost(size int, maxTokens int64) float64 {
	input := (int64(size) + boundBytesPerToken - 1) / boundBytesPerToken
	return costOf(analysis.Usage{Input: input, Output: maxTokens})
}

// HighestWritingCost is HighestCost for the longest writing that may leave.
func HighestWritingCost() float64 { return HighestCost(maxBody, maxWriteTokens) }

// AnswerCost is the real cost of an answer that used u. It is known when the answer gives its tokens,
// in and out: without them, it is not zero, and the highest one stays counted.
func AnswerCost(u analysis.Usage) (usd float64, known bool) {
	tokens := tokensOf(u)
	return costOf(u), tokens.Input > 0 && tokens.Output > 0
}

// costOf is the cost of the tokens u of a direct call.
func costOf(u analysis.Usage) float64 {
	if tokensOf(u).Input > longPrompt {
		return analysis.CallCost(u, longPrices)
	}
	return analysis.CallCost(u, prices)
}

// tokensOf are the tokens of u, those of the prompt cache included, which the requests do not ask
// for.
func tokensOf(u analysis.Usage) store.EditionTokens {
	return store.EditionTokens{Input: u.Input + u.CacheWrite5m + u.CacheWrite1h + u.CacheRead, Output: u.Output}
}

func (w *Writer) log(ctx context.Context, c call, l line, duration time.Duration) {
	fields := []slog.Attr{
		slog.String("section", c.section), slog.String("kind", c.kind), slog.String("outcome", l.outcome),
		slog.Int("status", l.status), slog.String("error_type", l.errorType),
		slog.String("model", model), slog.Int("prompt_version", c.prompt.Version),
		slog.Int("sent", c.sent), slog.Int("left_out", c.leftOut),
		slog.Int64("input_tokens", l.tokens.Input), slog.Int64("output_tokens", l.tokens.Output), slog.Float64("cost_usd", l.costUSD),
		slog.Duration("duration", duration),
	}
	if c.kind == kindSort {
		// Counts only: never a title of a dismissed or close event, nor a topic (dismiss-learns design D11).
		fields = append(fields, slog.Int("dismissed", c.dismissed), slog.Int("close", l.close))
	}
	if c.kind == kindWrite {
		titles, sentences := 0, map[string]int{} // by reason
		for _, r := range l.removed {
			if r.Title {
				titles++
			} else {
				sentences[r.Reason]++
			}
		}
		for _, reason := range []string{ReasonForm, ReasonSource, ReasonFigure, ReasonLink, ReasonForecast, ReasonDisagreement} {
			fields = append(fields, slog.Int("removed_"+reason, sentences[reason]))
		}
		fields = append(fields, slog.Int("removed_titles", titles))
	}
	level := slog.LevelInfo
	if l.outcome != outcomeOK {
		level = slog.LevelWarn
	}
	w.opts.Logger.LogAttrs(ctx, level, "news edition call", fields...)
}
