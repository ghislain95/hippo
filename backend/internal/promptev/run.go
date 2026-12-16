package promptev

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"os"
	"path/filepath"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Why a run stops before its end.
var (
	// ErrCap: the next call could take the run over its spending cap (design D4).
	ErrCap = errors.New("the next call could pass the spending cap")
	// ErrAccess: the service refuses the key or the account, as it would for every other call.
	ErrAccess = errors.New("the AI service refuses the key or the account")
	// ErrUnknownModel: the service does not know the model, as it would not for the next cases.
	ErrUnknownModel = errors.New("the AI service does not know the model")
)

// Outcome is what one case gave on one model.
type Outcome string

// Outcomes. Invalid, cut and refused answers fail the first check of the eval set. A call without
// answer says nothing of the prompt: it fails no check, and is to be played again.
const (
	OutcomeValid     Outcome = "valid"
	OutcomeInvalid   Outcome = "invalid"
	OutcomeCut       Outcome = "cut"
	OutcomeRefused   Outcome = "refused"
	OutcomeNoAnswer  Outcome = "no_answer"
	OutcomeEstimated Outcome = "estimated" // a dry run: nothing sent
)

// reasonHarness is the reason of a paid answer that the harness failed to write or to read back.
const reasonHarness = "harness"

// Config is how to play the cases.
type Config struct {
	// Analyzer is the AI service; a dry run needs none.
	Analyzer analysis.Analyzer
	Models   []Model
	Prompt   prompt.Prompt
	// MaxUSD is the most the run may spend, above zero.
	MaxUSD float64
	// DryRun builds and prices every request, whatever the cap, and sends nothing.
	DryRun bool
	// CopierCommand runs the child that copies an image: [executable, "copy-image"].
	CopierCommand []string
	// Progress, when set, receives each result as soon as it is known.
	Progress func(Result)
}

// Validate refuses a configuration that cannot play any case, before anything is written or paid.
func (c Config) Validate() error {
	switch {
	case !(c.MaxUSD > 0) || math.IsInf(c.MaxUSD, 0): // NaN is not above zero either
		return errors.New("the spending cap must be a number of dollars above zero")
	case c.Analyzer == nil && !c.DryRun:
		return errors.New("a real run needs the AI service")
	case len(c.Models) == 0:
		return errors.New("no model to play")
	}
	return nil
}

// play is one case to play on one model.
type play struct {
	Case  Case
	Model string
}

// Result is what a case gave on a model.
type Result struct {
	Case    Case
	Model   string
	Outcome Outcome
	// Reason is the class of an invalid answer or of a missing one, as the analysis logs it.
	Reason string
	// Answer is set for a valid answer.
	Answer Answer
	// RawInput is the input of the tool call of an answer, as the model wrote it.
	RawInput json.RawMessage
	Failures []Failure
	Usage    analysis.Usage
	// CostUSD is what the call counts for; CostKnown is false when it is its bound, for a call
	// without answer that may have been billed.
	CostUSD   float64
	CostKnown bool
	// BoundUSD and LikelyUSD are the estimates made before the call.
	BoundUSD, LikelyUSD float64
}

// Run is what a run played.
type Run struct {
	Models        []Model
	PromptVersion int
	MaxUSD        float64
	Results       []Result
	// NotPlayed are the cases left when the run stopped, for the reason Stopped.
	NotPlayed []play
	Stopped   error
	SpentUSD  float64
}

// Play plays every case on every model, one call at a time, all the models of a case in a row so
// that a run cut short still compares them. It stops, with an error, before a call that could
// pass the cap, when ctx ends (the call in flight is cut), when the service refuses the key or does
// not know the model, or when a case fails on this machine; the Run then holds what was played,
// every paid answer included, and what was not.
func Play(ctx context.Context, cfg Config, cases []Case) (Run, error) {
	run := Run{Models: cfg.Models, PromptVersion: cfg.Prompt.Version, MaxUSD: cfg.MaxUSD}
	if err := cfg.Validate(); err != nil {
		return run, err
	}
	paris, err := capture.LoadParis()
	if err != nil {
		return run, err
	}
	for _, c := range cases {
		for _, model := range cfg.Models {
			if run.Stopped == nil {
				run.Stopped = ctx.Err()
			}
			if run.Stopped != nil {
				run.NotPlayed = append(run.NotPlayed, play{Case: c, Model: model.Name})
				continue
			}
			result, err := playCase(ctx, cfg, paris, c, model, cfg.MaxUSD-run.SpentUSD)
			run.SpentUSD += result.CostUSD
			if err != nil {
				run.Stopped = fmt.Errorf("case %s on %s: %w", c.Name, model.Name, err)
			}
			if result.Outcome == "" {
				run.NotPlayed = append(run.NotPlayed, play{Case: c, Model: model.Name})
				continue
			}
			run.Results = append(run.Results, result)
			if cfg.Progress != nil {
				cfg.Progress(result)
			}
		}
	}
	if run.Stopped == nil {
		run.Stopped = ctx.Err() // the last call was cut
	}
	return run, run.Stopped
}

// playCase plays c on model through the immediate analysis of production, on a new database of
// its own (design D1), with leftUSD to spend at most. An error stops the run; the result holds an
// outcome all the same when the answer was paid.
func playCase(ctx context.Context, cfg Config, paris *time.Location, c Case, model Model, leftUSD float64) (result Result, err error) {
	e, err := newEnvironment(ctx)
	if err != nil {
		return Result{}, err
	}
	defer func() { err = errors.Join(err, e.close()) }()
	itemID, err := e.capture(ctx, paris, c)
	if err != nil {
		return Result{}, err
	}

	m := &meter{Analyzer: cfg.Analyzer, model: model, leftUSD: leftUSD, dryRun: cfg.DryRun}
	if c.Input.Kind == capture.KindImage {
		m.images = 1
	}
	classes := &logClasses{}
	pass, err := analysis.NewPass(analysis.PassConfig{
		Store: e.store, Analyzer: m, Model: model.Name, Prompt: cfg.Prompt, BudgetUSD: cfg.MaxUSD, Prices: model.Prices,
		Location: paris, Assets: e.assets, Temp: e.temp, Logger: slog.New(classes),
		Copier: imagecopy.NewCopier(cfg.CopierCommand, imagecopy.DefaultLimits()),
	})
	if err != nil {
		return Result{}, err
	}
	defer pass.Close()
	// Analyze does not end with ctx, since a call may be billed: Abort cuts it.
	defer context.AfterFunc(ctx, pass.Abort)()
	item, err := pass.Analyze(ctx, e.userID, itemID)

	result = Result{Case: c, Model: model.Name, BoundUSD: m.boundUSD, LikelyUSD: m.likelyUSD}
	result.CostUSD, result.CostKnown = m.costUSD()
	if m.answer != nil {
		result.Usage = m.answer.Usage
		if len(m.answer.ToolCalls) > 0 {
			result.RawInput = m.answer.ToolCalls[0].Input
		}
	}
	var rejected *analysis.RejectedError
	switch {
	case errors.Is(m.err, errDryRun):
		result.Outcome = OutcomeEstimated
		return result, nil
	case m.err != nil && !m.sent:
		return result, m.err
	case errors.As(m.err, &rejected) && (rejected.Billing || rejected.Status == 401 || rejected.Status == 403):
		return result, fmt.Errorf("%w: status %d", ErrAccess, rejected.Status)
	case errors.As(m.err, &rejected) && rejected.Status == 404:
		return result, ErrUnknownModel
	case err != nil && m.sent && m.answer == nil:
		result.Outcome, result.Reason = OutcomeNoAnswer, classes.String()
		return result, nil
	case err != nil:
		if m.answer != nil {
			result.Outcome, result.Reason = OutcomeNoAnswer, reasonHarness
		}
		return result, err
	case item.Status == "analyzed":
		// Read even when ctx ended meanwhile: the answer is paid.
		if result.Answer, err = e.answer(context.WithoutCancel(ctx), item); err != nil {
			result.Outcome, result.Reason = OutcomeNoAnswer, reasonHarness
			return result, err
		}
		result.Outcome = OutcomeValid
		result.Answer.OutputTokens = result.Usage.Output
		result.Failures = Check(c.Expected, result.Answer)
		return result, nil
	}

	// The analysis rejected the answer, or the service the request.
	result.Outcome, result.Reason = OutcomeInvalid, classes.reason
	check := "réponse invalide"
	switch {
	case m.answer == nil || result.Reason == "" && m.answer.StopReason != "max_tokens":
		result.Reason = classes.errorType
	case m.answer.StopReason == "max_tokens":
		result.Outcome, check = OutcomeCut, "réponse coupée au plafond de sortie"
	case m.answer.StopReason == "refusal":
		result.Outcome, check = OutcomeRefused, "réponse refusée par le modèle"
	}
	result.Failures = []Failure{{Blocking: true, Check: check, Text: result.Reason}}
	return result, nil
}

// environment is the temporary data directory of one case: a real database with its migrations,
// its user, types and starting categories, the images and the temporary files.
type environment struct {
	dir    string
	store  *store.Store
	assets *assetfs.Dir
	temp   *extraction.TempDir
	userID string
}

func newEnvironment(ctx context.Context) (*environment, error) {
	dir, err := os.MkdirTemp("", "hippo-evalprompt-")
	if err != nil {
		return nil, fmt.Errorf("create the data directory: %w", err)
	}
	e := &environment{dir: dir}
	if err := e.open(ctx); err != nil {
		return nil, errors.Join(err, e.close())
	}
	return e, nil
}

func (e *environment) open(ctx context.Context) (err error) {
	if e.store, err = store.Open(ctx, filepath.Join(e.dir, "hippo.db")); err != nil {
		return err
	}
	if e.assets, err = assetfs.Open(filepath.Join(e.dir, "assets")); err != nil {
		return err
	}
	if e.temp, _, err = extraction.OpenTempDir(filepath.Join(e.dir, "tmp")); err != nil {
		return err
	}
	// The former starting tree, frozen: the requests keep their bytes, and the paths the cases
	// expect stay true, whatever tree a new user gets (category-icons design D5). No API, so no
	// token to hash.
	e.userID, err = e.store.CreateUserWithTree(ctx, "owner", "evalprompt", store.FormerStartingTree)
	return err
}

// close closes and removes everything: a case may hold personal content.
func (e *environment) close() error {
	var errs []error
	if e.temp != nil {
		errs = append(errs, e.temp.Close())
	}
	if e.assets != nil {
		errs = append(errs, e.assets.Close())
	}
	if e.store != nil {
		errs = append(errs, e.store.Close())
	}
	return errors.Join(append(errs, os.RemoveAll(e.dir))...)
}

// capture stores the item of c as the capture does, then its frozen extraction, and returns its id.
func (e *environment) capture(ctx context.Context, paris *time.Location, c Case) (string, error) {
	in := c.Input
	service := capture.NewService(e.store, noExtraction{}, paris, slog.New(slog.DiscardHandler))
	written := store.Extraction{Mode: "none"}
	var (
		captured capture.Result
		err      error
	)
	switch in.Kind {
	case capture.KindLink:
		captured, err = service.Capture(ctx, e.userID, capture.Request{URL: &in.URL, UserNote: optional(in.UserNote)})
		written = store.Extraction{
			Mode: in.Extraction, Title: optional(in.Title), SiteName: optional(in.SiteName),
			ContentText: optional(in.Content), ContentTruncated: in.Truncated,
		}
	case capture.KindNote:
		captured, err = service.Capture(ctx, e.userID, capture.Request{Note: &in.UserNote})
	case capture.KindImage:
		captured, err = e.captureImage(ctx, service, c)
	default:
		err = fmt.Errorf("unknown kind %q", in.Kind) // Load accepts no other
	}
	if err != nil {
		return "", err
	}
	if ok, err := e.store.WriteExtraction(ctx, e.userID, captured.Item.ID, written); err != nil {
		return "", err
	} else if !ok {
		return "", errors.New("the extraction was not written")
	}
	return captured.Item.ID, nil
}

func (e *environment) captureImage(ctx context.Context, service *capture.Service, c Case) (capture.Result, error) {
	content, err := os.ReadFile(c.file(c.Input.Image))
	if err != nil {
		return capture.Result{}, fmt.Errorf("read the image: %w", err)
	}
	upload, err := e.assets.CreateTemp()
	if err != nil {
		return capture.Result{}, err
	}
	if _, err := upload.Write(content); err != nil {
		return capture.Result{}, errors.Join(err, upload.Remove())
	}
	return service.CaptureImage(ctx, e.userID, capture.ImageRequest{Image: upload, UserNote: optional(c.Input.UserNote)})
}

// answer reads back what the analysis wrote on item.
func (e *environment) answer(ctx context.Context, item store.Item) (Answer, error) {
	a := Answer{Title: item.Title, Fiche: item.FicheJSON}
	if item.ContentOK != nil {
		a.ContentOK = *item.ContentOK
	}
	if item.ContentIssue != nil {
		a.ContentIssue = *item.ContentIssue
	}
	if item.Freshness != nil {
		a.Freshness = *item.Freshness
	}
	if item.TypeKey != nil {
		a.TypeKey = *item.TypeKey
	}
	types, err := e.store.ContentTypes(ctx)
	if err != nil {
		return Answer{}, err
	}
	a.TypeProposed = slices.ContainsFunc(types, func(t store.ContentType) bool { return t.Key == a.TypeKey && t.Status == "proposed" })
	categories, err := e.store.Categories(ctx, e.userID)
	if err != nil {
		return Answer{}, err
	}
	if item.CategoryID != nil {
		a.CategoryPath = CategoryPaths(categories)[*item.CategoryID]
		a.CategoryProposed = slices.ContainsFunc(categories, func(c store.Category) bool { return c.ID == *item.CategoryID && c.Status == "proposed" })
	}
	tags, err := e.store.ListTags(ctx, e.userID)
	if err != nil {
		return Answer{}, err
	}
	for _, tag := range tags { // the item is alone in its database: every tag is its own
		a.Tags = append(a.Tags, tag.Name)
	}
	slices.Sort(a.Tags)
	return a, nil
}

// CategoryPaths returns the path of each category by its id, as the référentiel writes it: every
// name from the root down, at any depth, joined by « › ». A category already in the path ends it,
// so that a loop does too.
func CategoryPaths(categories []store.Category) map[int64]string {
	byID := map[int64]store.Category{}
	for _, c := range categories {
		byID[c.ID] = c
	}
	paths := map[int64]string{}
	for _, c := range categories {
		path, seen := c.Name, map[int64]bool{c.ID: true}
		for above := c.ParentID; above != nil && !seen[*above]; {
			parent, ok := byID[*above]
			if !ok {
				break
			}
			seen[parent.ID] = true
			path = parent.Name + " › " + path
			above = parent.ParentID
		}
		paths[c.ID] = path
	}
	return paths
}

// optional is nil for an empty text, as the store keeps an absent one.
func optional(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

// noExtraction is the extraction a capture wakes: the one of a case is already frozen.
type noExtraction struct{}

// Wake implements capture.Waker.
func (noExtraction) Wake() {}

// logClasses is the log handler of a pass: it keeps the classes of the line of the immediate
// analysis, the only place where the reason of a rejected answer is given, and writes nothing.
type logClasses struct {
	outcome, reason, errorType string
}

// String is the outcome class, with the error type of the service when it gave one.
func (l *logClasses) String() string {
	if l.errorType == "" {
		return l.outcome
	}
	return l.outcome + " (" + l.errorType + ")"
}

// Enabled implements slog.Handler.
func (l *logClasses) Enabled(context.Context, slog.Level) bool { return true }

// Handle implements slog.Handler. The pass of one case logs from one goroutine.
func (l *logClasses) Handle(_ context.Context, r slog.Record) error {
	if r.Message != "immediate analysis" {
		return nil
	}
	r.Attrs(func(a slog.Attr) bool {
		switch a.Key {
		case "outcome":
			l.outcome = a.Value.String()
		case "reason":
			l.reason = a.Value.String()
		case "error_type":
			l.errorType = a.Value.String()
		}
		return true
	})
	return nil
}

// WithAttrs implements slog.Handler.
func (l *logClasses) WithAttrs([]slog.Attr) slog.Handler { return l }

// WithGroup implements slog.Handler.
func (l *logClasses) WithGroup(string) slog.Handler { return l }
