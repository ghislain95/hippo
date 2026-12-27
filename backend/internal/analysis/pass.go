package analysis

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// DefaultSendTimeout bounds the send of a batch: 200 MiB at about 3 Mbit/s up (design.md D7).
	DefaultSendTimeout = 10 * time.Minute
	// DefaultListTimeout bounds the list of the reconciliation, retries included: a stalled
	// list must not hold the pass, nor the schedule, which runs it synchronously (design.md D8).
	DefaultListTimeout = 2 * time.Minute
	// writeTimeout bounds the writes that record the outcome of a send, made even when the
	// pass is stopped, so that an accepted batch is recorded (design.md D7).
	writeTimeout = 10 * time.Second
	// matchBefore and matchAfter bound the window in which a listed batch can be the one a
	// pending row sent: the NAS clock may be ahead, and the send lasts up to its timeout
	// (design.md D8).
	matchBefore = 10 * time.Minute
	matchAfter  = 20 * time.Minute
)

// Outcomes of a user's pass and of a reconciliation, logged in the field outcome (design.md
// D3, D8, D17). Only these classes reach a log: never an item content, a body nor an error of
// the AI service.
const (
	outcomeSent          = "sent"
	outcomeNothing       = "nothing_to_send"
	outcomeNoAPIKey      = "no_api_key"
	outcomeCostPending   = "cost_pending"
	outcomeBudget        = "budget_reached"
	outcomeCopier        = "copier_unavailable"
	outcomeStorage       = "storage_unavailable"
	outcomePrivate       = "private_item"
	outcomeLinkOnly      = "link_only_item"
	outcomeRejected      = "rejected"
	outcomeUnknown       = "send_unknown"
	outcomeStopped       = "stopped"
	outcomeFailed        = "failed"
	outcomeAdopted       = "adopted"
	outcomeDoubleSend    = "possible_double_send"
	outcomeListFailed    = "list_failed"
	outcomeIDRecorded    = "anthropic_id_recorded"
	outcomeRecordFailed  = "record_failed"
	outcomeAlreadyClosed = "not_pending"
	outcomePrivateAfter  = "private_after_submit"
)

// PassConfig is what the nightly pass needs.
type PassConfig struct {
	Store *store.Store
	// Analyzer is the AI service; nil when no ANTHROPIC_API_KEY is configured: nothing is sent
	// and nothing is reconciled (RG-81, design.md D3).
	Analyzer Analyzer
	// Model is the configured model (ANALYSIS_MODEL).
	Model string
	// Prompt is the fixed part of the prompt and the classify_item tool (prompt.Load).
	Prompt prompt.Prompt
	// WithoutThinking makes the model answer at once (RequestsConfig.WithoutThinking). Only the eval
	// set sets it, to compare (haiku-5-5 design D14).
	WithoutThinking bool
	// BudgetUSD is MONTHLY_BUDGET_USD: no batch is sent once the month's recorded spend reaches
	// it (RG-81).
	BudgetUSD float64
	// Location is Europe/Paris: the month of the budget is a Paris calendar month.
	Location *time.Location
	// Now is the clock; nil means time.Now.
	Now    func() time.Time
	Assets AssetOpener
	Copier ImageCopier
	Temp   TempFiles
	// Related is the prompt of the comparison of two fiches (prompt.LoadRelated, RG-144); nil compares
	// none, as the eval set, which only analyses.
	Related *prompt.Related
	// Web is the prompt of the web search (prompt.LoadWeb, RG-143); nil searches for nothing, as the eval
	// set.
	Web *prompt.Web
	// Asked is the prompt of the web search that a capture note asks for (prompt.LoadAsked), and Compare that
	// of the comparison it asks for (prompt.LoadCompare, RG-158); nil answers none, as the eval set.
	Asked   *prompt.Web
	Compare *prompt.Compare
	// Reels listens to the voice of the public reels and reads their screen before their analysis
	// (RG-106, RG-107); nil looks at none: no key of the AI service is configured. Its Voice is nil
	// without a key of the transcription service.
	Reels *ReelConfig
	// Logger receives the lines of the pass; nil discards them.
	Logger *slog.Logger
	// BodyLimit bounds the body of a batch; zero or less means MaxBodySize. Tests lower it.
	BodyLimit int64
	// SendTimeout bounds the send of a batch; zero or less means DefaultSendTimeout.
	SendTimeout time.Duration
	// ListTimeout bounds the list of a reconciliation; zero or less means DefaultListTimeout.
	ListTimeout time.Duration
	// Prices are the standard prices of Model (config.Prices), which price the tokens of a
	// batch once its results are read (RG-80, apply-batch-results D12); both must be above zero.
	Prices Prices
	// QueryTimeout bounds the state query of a batch; zero or less means DefaultQueryTimeout.
	QueryTimeout time.Duration
	// ReadTimeout bounds the read of a batch's results; zero or less means DefaultReadTimeout.
	ReadTimeout time.Duration
	// CallTimeout bounds the direct call of an immediate analysis; zero or less means
	// DirectCallTimeout. Tests lower it.
	CallTimeout time.Duration

	// selected, beforeSubmit, afterSubmit and beforeRewrite are test hooks (export_test.go): the first replaces
	// the selection handed to the request building, the second runs between the request
	// building and the submission transaction, the third right after that transaction.
	selected     func(userID string, queue []store.AnalysisQueueItem) []store.AnalysisQueueItem
	beforeSubmit func(ctx context.Context, userID string, ids []string)
	afterSubmit  func(ctx context.Context, userID, batchID string)
	// beforeRewrite runs before each rewrite of the body after items were left out; its error
	// fails the rewrite (test hook).
	beforeRewrite func(ctx context.Context, userID, batchID string) error
	// beforeSend runs between the request building of an immediate analysis, or of a rejected answer
	// asked again, and its last checks (test hook, analyze-and-retry design D12).
	beforeSend func(ctx context.Context, userID, itemID string)
	// beforeSecond runs between the request building of a second pass and its last checks (test
	// hook, haiku-5-5 design D7).
	beforeSecond func(ctx context.Context, userID, itemID string)
}

// Pass is the nightly analysis pass (RG-30 to RG-32, RG-81, design.md D2, D3, D7, D8): for
// each user, it reconciles the batches whose send has an unknown outcome, follows the batches
// in progress (follow.go), checks the guards, selects the waiting items, writes their requests,
// submits them and sends one batch, once; the answers the follow-up rejected are then asked again
// (retry.go) and the items it wrote get their second pass (second_pass.go). Run, Reconcile, Follow and Analyze (immediate.go)
// exclude each other: a reconciliation or a follow-up never settles a batch whose send is in
// flight, and one analysis runs at a time (analyze-and-retry design D2).
type Pass struct {
	cfg PassConfig
	mu  sync.Mutex
	// life is the lifetime of the pass: Abort cancels it, which ends a direct call in flight;
	// closed is set by Close, after which Analyze answers ErrUnavailable (design D9 of
	// analyze-and-retry).
	life   context.Context
	abort  context.CancelFunc
	closed atomic.Bool
	// relatedAfter is when the comparisons may leave again, after a service that answers none; under mu.
	// It lives in memory: a restart tries again, once (related-items design D4).
	relatedAfter time.Time
	// refused are the comparisons refused one after the other since the last one the service accepted,
	// fewer than refusedInARow; under mu, in memory too.
	refused []refusedPair
	// webAfter is when the web searches may leave again, after a service that searches for none; under mu,
	// in memory too (web-supplement design D3).
	webAfter time.Time
	// afterLock runs in Analyze right after the lock is taken (test hook, export_test.go).
	afterLock func()
	// validator checks every response against the bundled schema, compiled once (design D5 of
	// apply-batch-results).
	validator *schema.Validator
}

// NewPass checks cfg and returns the pass. A nil Analyzer is allowed (no API key).
func NewPass(cfg PassConfig) (*Pass, error) {
	switch {
	case cfg.Store == nil || cfg.Location == nil:
		return nil, errors.New("analysis pass: a store and a location are required")
	case cfg.Model == "" || cfg.Prompt.Version < 1 || cfg.Prompt.EnvelopeVersion < 1:
		return nil, errors.New("analysis pass: the model and the prompt are required")
	case cfg.Related != nil && cfg.Related.Version < 1:
		return nil, errors.New("analysis pass: the prompt of the comparison is empty")
	case cfg.Web != nil && cfg.Web.Version < 1:
		return nil, errors.New("analysis pass: the prompt of the web search is empty")
	case cfg.Asked != nil && cfg.Asked.Version < 1:
		return nil, errors.New("analysis pass: the prompt of the requested web search is empty")
	case cfg.Compare != nil && cfg.Compare.Version < 1:
		return nil, errors.New("analysis pass: the prompt of the requested comparison is empty")
	case cfg.Assets == nil || cfg.Copier == nil || cfg.Temp == nil:
		return nil, errors.New("analysis pass: assets, copier and temporary files are required")
	case !(cfg.Prices.InputPerMTok > 0) || !(cfg.Prices.OutputPerMTok > 0):
		// A price of zero would make every batch free and the budget unreachable (RG-81).
		return nil, errors.New("analysis pass: the input and output prices must be above zero")
	}
	if cfg.Reels != nil {
		reels, err := cfg.Reels.withDefaults()
		if err != nil {
			return nil, err
		}
		cfg.Reels = &reels
	}
	validator, err := newValidator()
	if err != nil {
		return nil, err
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.New(slog.DiscardHandler)
	}
	if cfg.SendTimeout <= 0 {
		cfg.SendTimeout = DefaultSendTimeout
	}
	if cfg.ListTimeout <= 0 {
		cfg.ListTimeout = DefaultListTimeout
	}
	if cfg.QueryTimeout <= 0 {
		cfg.QueryTimeout = DefaultQueryTimeout
	}
	if cfg.ReadTimeout <= 0 {
		cfg.ReadTimeout = DefaultReadTimeout
	}
	if cfg.CallTimeout <= 0 {
		cfg.CallTimeout = DirectCallTimeout
	}
	life, abort := context.WithCancel(context.Background())
	return &Pass{cfg: cfg, validator: validator, life: life, abort: abort}, nil
}

// Abort cancels the lifetime of the pass: a direct call in flight ends at once, nothing
// written nor recorded (decision Q7). It may run more than once; the HTTP server runs it when
// its shutdown starts (design D9 of analyze-and-retry).
func (p *Pass) Abort() { p.abort() }

// Close aborts, then waits for a running Analyze, Run, Reconcile or Follow to return, and marks
// the pass closed: a later Analyze answers ErrUnavailable. The store can then be closed: the
// pass writes nothing more through an immediate analysis. It may run more than once.
func (p *Pass) Close() {
	p.abort()
	p.mu.Lock()
	defer p.mu.Unlock()
	p.closed.Store(true)
}

// Run runs the pass for every user, one after the other. A user's failure is logged and does
// not stop the others; Run returns an error only when the users cannot be listed or ctx is
// done.
func (p *Pass) Run(ctx context.Context) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.cfg.Analyzer == nil {
		// Guard 1 (design.md D3): logged once per pass; no reconciliation either.
		p.cfg.Logger.Warn("analysis pass: nothing sent", slog.String("outcome", outcomeNoAPIKey))
		return nil
	}
	users, err := p.cfg.Store.UserIDs(ctx)
	if err != nil {
		return fmt.Errorf("analysis pass: %w", err)
	}
	reels := &reelPass{p: p, night: true}
	var followed []followedItems
	for _, userID := range users {
		if ctx.Err() != nil {
			break
		}
		followed = append(followed, followedItems{userID: userID, items: p.runUser(ctx, userID, reels)})
	}
	// After every send, so that they never delay a batch (RG-35, RG-39, haiku-5-5 design D8, D11).
	p.directCalls(ctx, followed)
	if err := ctx.Err(); err != nil {
		return fmt.Errorf("analysis pass: %w", err)
	}
	return nil
}

// Reconcile reconciles the pending batches of every user (design.md D8), as the backend does
// at start-up. Nothing is done without an Analyzer.
func (p *Pass) Reconcile(ctx context.Context) error {
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.cfg.Analyzer == nil {
		return nil
	}
	users, err := p.cfg.Store.UserIDs(ctx)
	if err != nil {
		return fmt.Errorf("reconcile batches: %w", err)
	}
	for _, userID := range users {
		if err := ctx.Err(); err != nil {
			return fmt.Errorf("reconcile batches: %w", err)
		}
		if err := p.reconcile(ctx, userID); err != nil {
			p.cfg.Logger.Error("reconcile batches", slog.String("user_id", userID), slog.String("error", err.Error()))
		}
	}
	return nil
}

// userPass is the log line of one user's pass (design.md D17): ids, counts, sizes, durations
// and the outcome class only.
type userPass struct {
	userID, outcome           string
	selected, submitted       int
	listened                  int // reels whose voice was listened to
	looked                    int // reels whose screen was read
	imagesWithoutCopy         int
	bodyBytes                 int64
	batchID, anthropicBatchID string
	status                    int    // HTTP status of a refused send or of a server error
	errorType                 string // API error type of that answer
	err                       error  // logged by its class only, see log
	// followed are the items whose fiche the follow-up of the pass wrote, or whose answer it
	// rejected.
	followed []followedItem
	level    slog.Level
}

// runUser runs the pass of userID, writes its log line and returns the items its follow-up wrote or
// rejected.
func (p *Pass) runUser(ctx context.Context, userID string, reels *reelPass) []followedItem {
	start := p.cfg.Now()
	line := &userPass{userID: userID, level: slog.LevelInfo}
	p.sendUser(ctx, line, reels)

	attrs := []slog.Attr{
		slog.String("user_id", userID), slog.String("outcome", line.outcome),
		slog.Int("selected", line.selected), slog.Int("listened", line.listened), slog.Int("looked", line.looked),
		slog.Int("submitted", line.submitted),
		slog.Int("images_without_copy", line.imagesWithoutCopy), slog.Int64("body_bytes", line.bodyBytes),
		slog.Int64("duration_ms", p.cfg.Now().Sub(start).Milliseconds()),
	}
	if waiting, err := p.cfg.Store.WaitingCount(context.WithoutCancel(ctx), userID); err == nil {
		attrs = append(attrs, slog.Int("left_waiting", waiting))
	}
	if line.batchID != "" {
		attrs = append(attrs, slog.String("batch_id", line.batchID))
	}
	if line.anthropicBatchID != "" {
		attrs = append(attrs, slog.String("anthropic_batch_id", line.anthropicBatchID))
	}
	if line.status != 0 {
		attrs = append(attrs, slog.Int("status", line.status), slog.String("error_type", line.errorType))
	}
	if line.err != nil {
		// The errors of the pass name ids at most (requests.go, store); the error of a send
		// that got no answer is the transport's, which the Anthropic client strips of any
		// request detail.
		attrs = append(attrs, slog.String("error", line.err.Error()))
	}
	p.cfg.Logger.LogAttrs(ctx, line.level, "analysis pass", attrs...)
	return line.followed
}

// sendUser runs the guards, the selection, the step of the reels, the request building, the
// submission and the send of userID, filling line.
func (p *Pass) sendUser(ctx context.Context, line *userPass, reels *reelPass) {
	userID := line.userID
	fail := func(outcome string, level slog.Level, err error) {
		line.outcome, line.level, line.err = outcome, level, err
	}

	// Guard 2: reconcile, follow the batches in progress, then no batch without a recorded cost
	// (RG-81, ADR-0021): a batch that ended before the pass is applied before the guard
	// (apply-batch-results design D1).
	if err := p.reconcile(ctx, userID); err != nil {
		p.cfg.Logger.Error("reconcile batches", slog.String("user_id", userID), slog.String("error", err.Error()))
	}
	followed, err := p.followUser(ctx, userID)
	line.followed = followed
	if err != nil && ctx.Err() == nil {
		p.cfg.Logger.Error("follow batches", slog.String("user_id", userID), slog.String("error", err.Error()))
	}
	blocked, err := p.cfg.Store.HasBatchWithoutCost(ctx, userID)
	if err != nil {
		fail(outcomeFailed, slog.LevelError, err)
		return
	}
	if blocked {
		fail(outcomeCostPending, slog.LevelWarn, nil)
		return
	}
	// Guard 3: the spend of the Paris calendar month stays below the budget (RG-81).
	reached, err := p.budgetReached(ctx, userID)
	if err != nil {
		fail(outcomeFailed, slog.LevelError, err)
		return
	}
	if reached {
		fail(outcomeBudget, slog.LevelWarn, nil)
		return
	}

	// Selection: the user's extracted public items, oldest first, 200 at most (RG-12, RG-32).
	queue, err := p.cfg.Store.AnalysisQueue(ctx, userID, MaxBatchItems)
	if err != nil {
		fail(outcomeFailed, slog.LevelError, err)
		return
	}
	if p.cfg.selected != nil {
		queue = p.cfg.selected(userID, queue)
	}
	line.selected = len(queue)
	if len(queue) == 0 {
		line.outcome = outcomeNothing
		return
	}

	// The voice and the screen of the reels, one reel at a time, then the budget again, which they
	// spent (RG-81, RG-106, RG-107). The requests read the transcripts and the screen texts in the store.
	if p.cfg.Reels != nil {
		for _, item := range queue {
			heard, looked := reels.run(ctx, userID, item)
			if heard {
				line.listened++
			}
			if looked {
				line.looked++
			}
		}
		if err := ctx.Err(); err != nil {
			fail(outcomeStopped, slog.LevelWarn, err)
			return
		}
		reached, err := p.budgetReached(ctx, userID)
		if err != nil {
			fail(outcomeFailed, slog.LevelError, err)
			return
		}
		if reached {
			fail(outcomeBudget, slog.LevelWarn, nil)
			return
		}
	}

	notBuilt := func(outcome string, err error) {
		level := slog.LevelError
		if outcome == outcomeStopped {
			level = slog.LevelWarn
		}
		fail(outcome, level, err)
	}
	reqs, outcome, err := p.build(ctx, userID, queue)
	if reqs != nil {
		defer func() { _ = reqs.Close() }() // the data of its unnamed files goes with them
		line.imagesWithoutCopy = reqs.ImagesWithoutCopy()
	}
	if err != nil {
		notBuilt(outcome, err)
		return
	}
	batchID, moved, err := p.submit(ctx, userID, reqs)
	for errors.Is(err, store.ErrTitleWithdrawn) {
		// The requests again, with another référentiel: twice at most, the second one shows no title.
		if err := reqs.Renew(ctx, p.cfg.Store); err != nil {
			notBuilt(buildOutcome(err), err)
			return
		}
		outcome, fillErr := fill(ctx, reqs, queue)
		line.imagesWithoutCopy = reqs.ImagesWithoutCopy()
		if fillErr != nil {
			notBuilt(outcome, fillErr)
			return
		}
		batchID, moved, err = p.submit(ctx, userID, reqs)
	}
	if err != nil {
		fail(outcomeFailed, slog.LevelError, err)
		return
	}
	if len(moved) == 0 {
		line.outcome = outcomeNothing
		return
	}
	line.batchID, line.submitted = batchID, len(moved)
	if p.cfg.afterSubmit != nil {
		p.cfg.afterSubmit(ctx, userID, batchID)
	}
	p.send(ctx, line, reqs, queue, moved)
}

// submit submits the requests of reqs: the last word on privacy, that of the items and that of the
// titles the référentiel shows, re-read under BEGIN IMMEDIATE (RG-12, design.md D7).
func (p *Pass) submit(ctx context.Context, userID string, reqs *Requests) (batchID string, moved []string, err error) {
	ids := reqs.IDs()
	if len(ids) == 0 {
		return "", nil, nil
	}
	if p.cfg.beforeSubmit != nil {
		p.cfg.beforeSubmit(ctx, userID, ids)
	}
	return p.cfg.Store.SubmitBatch(ctx, userID, store.NewBatch{
		Model: p.cfg.Model, PromptVersion: p.cfg.Prompt.Version, EnvelopeVersion: p.cfg.Prompt.EnvelopeVersion,
		ShownItems: reqs.ShownItems(), Notes: reqs.Notes(), Images: reqs.Images(),
	}, ids)
}

// budgetReached tells whether the recorded spend of userID in the current Paris month reached the
// budget: the guard of every send (RG-81).
func (p *Pass) budgetReached(ctx context.Context, userID string) (bool, error) {
	from, to := schedule.MonthBounds(p.cfg.Now(), p.cfg.Location)
	spent, err := p.cfg.Store.MonthSpend(ctx, userID, from, to)
	return spent >= p.cfg.BudgetUSD, err
}

// build writes the requests of queue, in order, until one does not fit. It returns the
// outcome class of an error.
func (p *Pass) build(ctx context.Context, userID string, queue []store.AnalysisQueueItem) (*Requests, string, error) {
	reqs, outcome, err := p.newRequests(ctx, userID, p.cfg.BodyLimit)
	if err != nil {
		return nil, outcome, err
	}
	outcome, err = fill(ctx, reqs, queue)
	return reqs, outcome, err
}

// fill writes in reqs the requests of queue, as build does.
func fill(ctx context.Context, reqs *Requests, queue []store.AnalysisQueueItem) (string, error) {
	for _, item := range queue {
		added, err := reqs.Add(ctx, item)
		switch {
		case errors.Is(err, ErrItemGone):
			continue
		case err != nil:
			return buildOutcome(err), err
		case !added:
			// The body is full: this item and the later ones wait for the next pass (RG-32).
			return "", nil
		}
	}
	return "", nil
}

// newRequests returns the request writer of userID, its body bounded at limit, with the
// référentiel of the user. It returns the outcome class of an error.
func (p *Pass) newRequests(ctx context.Context, userID string, limit int64) (*Requests, string, error) {
	referentiel, err := LoadReferentiel(ctx, p.cfg.Store, userID, true)
	if err != nil {
		return nil, outcomeFailed, err
	}
	reqs, err := NewRequests(RequestsConfig{
		UserID: userID, Model: p.cfg.Model, Prompt: p.cfg.Prompt, Referentiel: referentiel, BodyLimit: limit,
		WithoutThinking: p.cfg.WithoutThinking,
		Contents:        p.cfg.Store, Assets: p.cfg.Assets, Copier: p.cfg.Copier, Temp: p.cfg.Temp, Logger: p.cfg.Logger,
	})
	if err != nil {
		return nil, buildOutcome(err), err
	}
	return reqs, "", nil
}

// buildOutcome is the outcome class of an error of the request building.
func buildOutcome(err error) string {
	switch {
	case errors.Is(err, ErrPrivateItem):
		return outcomePrivate
	case errors.Is(err, ErrLinkOnlyItem):
		return outcomeLinkOnly
	case errors.Is(err, ErrCopierUnavailable):
		return outcomeCopier
	case errors.Is(err, errStorage):
		return outcomeStorage
	case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
		return outcomeStopped
	default:
		return outcomeFailed
	}
}

// send assembles the body of the moved items, sends it once and records the outcome
// (design.md D7). The batch batchID is pending with its items submitted; queue holds them, to write
// their requests again.
func (p *Pass) send(ctx context.Context, line *userPass, reqs *Requests, queue []store.AnalysisQueueItem, moved []string) {
	userID, batchID := line.userID, line.batchID
	// The writes after the transaction happen even when the pass is stopped, bounded.
	record := func() (context.Context, context.CancelFunc) {
		return context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	}
	// putBack records a send that definitely did not happen: the items go back to extracted.
	putBack := func() {
		wctx, cancel := record()
		defer cancel()
		if _, err := p.cfg.Store.FailBatch(wctx, userID, batchID); err != nil {
			p.cfg.Logger.Error("analysis pass: put the items back", slog.String("user_id", userID),
				slog.String("batch_id", batchID), slog.String("error", err.Error()))
		}
	}

	bodyW, bodyR, err := p.cfg.Temp.NewFile()
	if err != nil {
		putBack()
		line.outcome, line.level, line.err = outcomeStorage, slog.LevelError, fmt.Errorf("%w: body file: %w", errStorage, err)
		return
	}
	defer closeFiles(bodyW, bodyR)
	size, err := reqs.WriteBody(bodyW, moved)
	if err != nil {
		putBack()
		line.outcome, line.level, line.err = outcomeStorage, slog.LevelError, err
		return
	}
	line.bodyBytes = size

	// Last check before the send: an item checked Privé since the submission is left out of
	// the batch, back to extracted, and so is an item deleted since then, which only loses its
	// batch (RG-79, edit-and-delete design D7); the body is assembled again from the remaining ids, so
	// that item_count is the number of requests sent; the others go the same night. Repeated
	// until a round leaves nothing out, so that an item checked Privé during a rewrite is left
	// out too: the window left is the upload itself. When none is left, nothing is sent (RG-12,
	// RG-14, design.md D7, D11).
	// The loop ends: each round that goes on either leaves out at least one item of a batch of at
	// most 200, a batch left empty being failed, or takes every title out of the référentiel, which
	// happens once.
	for {
		dropped, remaining, err := p.cfg.Store.DropPrivateFromBatch(ctx, userID, batchID)
		if err != nil {
			putBack()
			line.outcome, line.level, line.err = outcomeFailed, slog.LevelError, err
			if ctx.Err() != nil {
				line.outcome, line.level = outcomeStopped, slog.LevelWarn
			}
			return
		}
		if len(dropped) == 0 {
			// The titles the référentiel shows, whose items may have become private since the submission
			// too: the requests are written again without any title, so never larger, and the loop reads
			// the items once more (RG-12, analysis-prompt-13 design D2).
			withdrawn, err := p.cfg.Store.TitleWithdrawn(ctx, userID, reqs.ShownItems())
			if err == nil && !withdrawn {
				break
			}
			if err == nil {
				size, err = p.withoutTitles(ctx, reqs, queue, remaining, bodyW)
			}
			if err != nil {
				putBack()
				line.outcome, line.level, line.err = buildOutcome(err), slog.LevelError, err
				if ctx.Err() != nil {
					line.outcome, line.level = outcomeStopped, slog.LevelWarn
				}
				return
			}
			line.bodyBytes = size
			continue
		}
		p.cfg.Logger.Warn("analysis pass: items made private or deleted before the send left out",
			slog.String("user_id", userID), slog.String("batch_id", batchID), slog.String("outcome", outcomePrivateAfter),
			slog.Int("removed", len(dropped)), slog.Int("remaining", len(remaining)))
		line.submitted = len(remaining)
		if len(remaining) == 0 {
			// The batch is failed by the same transaction: nothing is sent.
			line.outcome, line.level, line.bodyBytes = outcomePrivateAfter, slog.LevelWarn, 0
			return
		}
		if p.cfg.beforeRewrite != nil {
			err = p.cfg.beforeRewrite(ctx, userID, batchID)
		}
		if err == nil {
			size, err = rewriteBody(reqs, bodyW, remaining)
		}
		if err != nil {
			putBack()
			line.outcome, line.level, line.err = outcomeStorage, slog.LevelError, err
			return
		}
		line.bodyBytes = size
	}

	// A pass stopped before the send sends nothing: the items go back rather than wait for a
	// reconciliation that would report a possible double send.
	if err := ctx.Err(); err != nil {
		putBack()
		line.outcome, line.level, line.err = outcomeStopped, slog.LevelWarn, err
		return
	}

	sendCtx, cancel := context.WithTimeout(ctx, p.cfg.SendTimeout)
	ref, err := p.cfg.Analyzer.CreateBatch(sendCtx, io.NewSectionReader(bodyR, 0, size), size)
	cancel()
	var (
		rejected *RejectedError
		server   *ServerError
	)
	switch {
	case err == nil:
		line.anthropicBatchID = ref.ID
		wctx, cancel := record()
		defer cancel()
		if err := p.cfg.Store.MarkBatchSent(wctx, userID, batchID, ref.ID); err != nil {
			// The batch stays pending: the reconciliation settles it (design.md D7).
			line.outcome, line.level, line.err = outcomeRecordFailed, slog.LevelError, err
			if errors.Is(err, store.ErrAnthropicBatchIDRecorded) {
				line.outcome = outcomeIDRecorded
			}
			return
		}
		line.outcome = outcomeSent
	case errors.As(err, &rejected) || errors.Is(err, ErrRejected):
		putBack()
		line.outcome, line.level = outcomeRejected, slog.LevelError
		if rejected != nil {
			line.status, line.errorType = rejected.Status, rejected.Type
		}
	default:
		// Unknown outcome (no answer, or a server error status): the batch stays pending with
		// its items submitted, and is reconciled at the next start or pass (design.md D8).
		line.outcome, line.level, line.err = outcomeUnknown, slog.LevelWarn, err
		if errors.As(err, &server) {
			line.status, line.errorType = server.Status, server.Type
		}
	}
}

// withoutTitles writes again the requests of the items ids of queue with a référentiel that shows no
// title, then the body in w. An item deleted meanwhile has no request: the next read of the batch
// leaves it out.
func (p *Pass) withoutTitles(ctx context.Context, reqs *Requests, queue []store.AnalysisQueueItem, ids []string, w *os.File) (int64, error) {
	if err := reqs.renew(ctx, p.cfg.Store, false); err != nil {
		return 0, err
	}
	kept := slices.DeleteFunc(slices.Clone(queue), func(item store.AnalysisQueueItem) bool { return !slices.Contains(ids, item.ID) })
	if _, err := fill(ctx, reqs, kept); err != nil {
		return 0, err
	}
	return rewriteBody(reqs, w, reqs.IDs())
}

// rewriteBody empties the body file w and writes in it the body of ids, from the segments.
func rewriteBody(reqs *Requests, w *os.File, ids []string) (int64, error) {
	if err := emptyFile(w); err != nil {
		return 0, err
	}
	return reqs.WriteBody(w, ids)
}

// emptyFile empties the body file w, which is written again from its start.
func emptyFile(w *os.File) error {
	if err := w.Truncate(0); err != nil {
		return fmt.Errorf("%w: truncate body: %w", errStorage, pathless(err))
	}
	if _, err := w.Seek(0, io.SeekStart); err != nil {
		return fmt.Errorf("%w: rewind body: %w", errStorage, pathless(err))
	}
	return nil
}

// closeFiles closes the two ends of an unnamed temporary file; its data goes with them.
func closeFiles(files ...*os.File) {
	for _, f := range files {
		_ = f.Close() // nothing to flush: the data is dropped
	}
}

// reconcile matches the pending batches of userID with the batches the key holds (design.md
// D8): a pending batch adopts its single candidate, otherwise its items go back to extracted
// and a possible double send is logged. When the list fails, the batches stay pending, and
// the guard then blocks the user.
func (p *Pass) reconcile(ctx context.Context, userID string) error {
	pending, err := p.cfg.Store.PendingBatches(ctx, userID)
	if err != nil {
		return err
	}
	if len(pending) == 0 {
		return nil
	}
	listCtx, cancelList := context.WithTimeout(ctx, p.cfg.ListTimeout)
	listed, err := p.cfg.Analyzer.ListBatches(listCtx, pending[0].CreatedAt.Add(-matchBefore))
	cancelList()
	if err != nil {
		for _, b := range pending {
			p.cfg.Logger.Warn("reconcile batch", slog.String("user_id", userID), slog.String("batch_id", b.ID),
				slog.String("outcome", outcomeListFailed))
		}
		return nil
	}
	all, err := p.cfg.Store.Batches(ctx, userID)
	if err != nil {
		return err
	}
	recorded := map[string]bool{}
	for _, b := range all {
		if b.AnthropicBatchID != nil {
			recorded[*b.AnthropicBatchID] = true
		}
	}
	counts := map[string]int{}
	for _, b := range pending {
		counts[b.ID] = b.ItemCount
	}
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	for _, m := range matchPending(pending, listed, recorded) {
		attrs := []slog.Attr{
			slog.String("user_id", userID), slog.String("batch_id", m.BatchID), slog.Int("item_count", counts[m.BatchID]),
		}
		if m.AnthropicID != "" {
			attrs = append(attrs, slog.String("anthropic_batch_id", m.AnthropicID))
			err := p.cfg.Store.MarkBatchSent(wctx, userID, m.BatchID, m.AnthropicID)
			if err == nil {
				p.cfg.Logger.LogAttrs(ctx, slog.LevelInfo, "reconcile batch", append(attrs, slog.String("outcome", outcomeAdopted))...)
				continue
			}
			if !errors.Is(err, store.ErrAnthropicBatchIDRecorded) {
				outcome := outcomeRecordFailed
				if errors.Is(err, store.ErrNotFound) {
					outcome = outcomeAlreadyClosed
				}
				p.cfg.Logger.LogAttrs(ctx, slog.LevelError, "reconcile batch",
					append(attrs, slog.String("outcome", outcome), slog.String("error", err.Error()))...)
				continue
			}
			// The candidate is another row's (another user's on the same key): this batch has
			// no candidate of its own. Left pending, it would block the user for good.
		}
		reverted, err := p.cfg.Store.FailBatch(wctx, userID, m.BatchID)
		if err != nil {
			outcome := outcomeRecordFailed
			if errors.Is(err, store.ErrNotFound) {
				outcome = outcomeAlreadyClosed
			}
			p.cfg.Logger.LogAttrs(ctx, slog.LevelError, "reconcile batch",
				append(attrs, slog.String("outcome", outcome), slog.String("error", err.Error()))...)
			continue
		}
		p.cfg.Logger.LogAttrs(ctx, slog.LevelWarn, "reconcile batch",
			append(attrs, slog.String("outcome", outcomeDoubleSend), slog.Int("items_put_back", reverted))...)
	}
	return nil
}

// match is the decision of the reconciliation for one pending batch: the Anthropic batch it
// adopts, or none (AnthropicID empty: its items go back to extracted).
type match struct {
	BatchID     string
	AnthropicID string
}

// matchPending decides, for each pending batch, oldest first, which listed batch it sent
// (design.md D8): the candidates are created within [created_at − 10 min, created_at + 20 min],
// hold as many requests as the batch holds items, and are not recorded yet. Exactly one
// candidate is adopted and leaves the pool; none, or more than one, adopts nothing.
func matchPending(pending []store.Batch, listed []BatchInfo, recorded map[string]bool) []match {
	taken := make(map[string]bool, len(recorded))
	for id, ok := range recorded {
		taken[id] = ok
	}
	decisions := make([]match, 0, len(pending))
	for _, row := range pending {
		from, to := row.CreatedAt.Add(-matchBefore), row.CreatedAt.Add(matchAfter)
		var candidates []string
		for _, b := range listed {
			if taken[b.ID] || b.RequestCount != row.ItemCount || b.CreatedAt.Before(from) || b.CreatedAt.After(to) {
				continue
			}
			candidates = append(candidates, b.ID)
		}
		decision := match{BatchID: row.ID}
		if len(candidates) == 1 {
			decision.AnthropicID = candidates[0]
			taken[candidates[0]] = true
		}
		decisions = append(decisions, decision)
	}
	return decisions
}
