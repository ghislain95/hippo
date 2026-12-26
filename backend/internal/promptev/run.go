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
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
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
	OutcomeValid    Outcome = "valid"
	OutcomeInvalid  Outcome = "invalid"
	OutcomeCut      Outcome = "cut"
	OutcomeRefused  Outcome = "refused"
	OutcomeNoAnswer Outcome = "no_answer"
	// OutcomeNotJudged is a case whose rejected answer was to be asked again, or whose second pass was
	// needed, and that got no answer, or did not fit under the cap: what it has is not what the
	// analysis would have kept, so no check is made on it (haiku-5-5 design D9, D11).
	OutcomeNotJudged Outcome = "not_judged"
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
	// WithoutThinking makes the models answer at once, to compare with the service, which lets them
	// think first (haiku-5-5 design D14).
	WithoutThinking bool
	// MaxUSD is the most the run may spend, above zero.
	MaxUSD float64
	// DryRun builds and prices every request, whatever the cap, and sends nothing.
	DryRun bool
	// Runs is how many times each case is played on each model, each time on a new database; zero
	// means once.
	Runs int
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
	case c.Runs < 0:
		return errors.New("the number of runs must be at least one")
	}
	return nil
}

// play is one case to play on one model, in the run of rank Run, from 1.
type play struct {
	Case  Case
	Model string
	Run   int
}

// Second is the check of the first fiche of a case against its source, and its second pass (RG-39).
type Second struct {
	// Outcome is the class the analysis logs, « completed » when the second fiche was kept, empty
	// when no second pass was needed.
	Outcome string
	// Before and After are what the first fiche and the fiche judged lack of the source.
	Before, After factcheck.Missing
}

// Rejected is an answer that the analysis rejected and asked again at once (RG-35).
type Rejected struct {
	// Reason is the class of the rejection, as the analysis logs it, empty when no answer was asked
	// again.
	Reason string
	// RawInput is the input of its tool call, as the model wrote it.
	RawInput json.RawMessage
}

// Result is what a case gave on a model.
type Result struct {
	Case    Case
	Model   string
	Run     int // from 1
	Outcome Outcome
	// Reason is the class of an invalid answer or of a missing one, as the analysis logs it.
	Reason string
	// Answer is set for a valid answer.
	Answer Answer
	// RejectedAnswers counts the answers that the analysis rejected, a refusal of the model and the
	// answer of a second pass included, a cut one left out.
	RejectedAnswers int
	// FichesAsText counts the answers whose fiche came as a text instead of an object, those that
	// Hippo reads all the same and those it rejects (RG-35), the answer of a second pass included.
	FichesAsText int
	// Rejected is set when the first answer was rejected and asked again, whatever the next one gave.
	Rejected Rejected
	// RemovedLinks are the links that the analysis removed from the fiches it stored, since the case
	// does not hold them (RG-37).
	RemovedLinks []string
	// UnknownFacts are the numbers and the code-like words of the fiche judged that the case does not
	// hold: what its reader looks at, no failure. An image has no text to compare with.
	UnknownFacts []string
	// Second is set for a case that has a text to check, once its first fiche was written.
	Second Second
	// RawInput is the input of the tool call of the answer judged, before its second pass, as the
	// model wrote it: the first one, or the one that followed a rejected answer.
	RawInput json.RawMessage
	Failures []Failure
	// Usage are the tokens of every call of the case.
	Usage analysis.Usage
	// Durations are those of the calls, in their order.
	Durations []time.Duration
	// CostUSD is what the calls count for; CostKnown is false when it holds the bound of a call
	// without answer that may have been billed.
	CostUSD   float64
	CostKnown bool
	// BoundUSD and LikelyUSD are the estimates made before each call; on a dry run, they count a
	// second pass for every case with a text to check, and BoundUSD a rejected answer for each case.
	BoundUSD, LikelyUSD float64
}

// Run is what a run played.
type Run struct {
	Models        []Model
	Runs          int
	PromptVersion int
	// WithoutThinking is that of the Config.
	WithoutThinking bool
	MaxUSD          float64
	Results         []Result
	// NotPlayed are the cases left when the run stopped, for the reason Stopped.
	NotPlayed []play
	Stopped   error
	SpentUSD  float64
}

// Play plays every case on every model, Runs times, one call at a time: a run of every case after
// the other, all the models of a case in a row, so that a stop leaves whole runs and compared
// models. It stops, with an error, before a call that could
// pass the cap, when ctx ends (the call in flight is cut), when the service refuses the key or does
// not know the model, or when a case fails on this machine; the Run then holds what was played,
// every paid answer included, and what was not.
func Play(ctx context.Context, cfg Config, cases []Case) (Run, error) {
	run := Run{Models: cfg.Models, Runs: max(cfg.Runs, 1), PromptVersion: cfg.Prompt.Version, WithoutThinking: cfg.WithoutThinking, MaxUSD: cfg.MaxUSD}
	if err := cfg.Validate(); err != nil {
		return run, err
	}
	paris, err := capture.LoadParis()
	if err != nil {
		return run, err
	}
	var plays []play
	models := map[string]Model{}
	for n := range run.Runs {
		for _, c := range cases {
			for _, model := range cfg.Models {
				models[model.Name] = model
				plays = append(plays, play{Case: c, Model: model.Name, Run: n + 1})
			}
		}
	}
	for _, next := range plays {
		if run.Stopped == nil {
			run.Stopped = ctx.Err()
		}
		if run.Stopped != nil {
			run.NotPlayed = append(run.NotPlayed, next)
			continue
		}
		result, err := playCase(ctx, cfg, paris, next.Case, models[next.Model], cfg.MaxUSD-run.SpentUSD)
		result.Run = next.Run
		run.SpentUSD += result.CostUSD
		if err != nil {
			run.Stopped = fmt.Errorf("case %s on %s: %w", next.Case.Name, next.Model, err)
		}
		if result.Outcome == "" {
			run.NotPlayed = append(run.NotPlayed, next)
			continue
		}
		run.Results = append(run.Results, result)
		if cfg.Progress != nil {
			cfg.Progress(result)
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
	tree, err := c.Tree()
	if err != nil {
		return Result{}, err
	}
	e, err := newEnvironment(ctx, tree)
	if err != nil {
		return Result{}, err
	}
	defer func() { err = errors.Join(err, e.close()) }()
	service := capture.NewService(e.store, noExtraction{}, paris, slog.New(slog.DiscardHandler))
	if err := e.own(ctx, service, c, cfg.Prompt); err != nil {
		return Result{}, err
	}
	itemID, err := e.capture(ctx, service, c)
	if err != nil {
		return Result{}, err
	}
	if err := e.choose(ctx, itemID, c); err != nil {
		return Result{}, err
	}

	source := sourceOf(c)
	m := &meter{Analyzer: cfg.Analyzer, model: model, leftUSD: leftUSD, dryRun: cfg.DryRun, sourceBytes: int64(len(source.Source) + len(source.Spoken) + len(source.Screen))}
	if c.Input.Image != "" {
		m.images = 1
	}
	classes := &logClasses{}
	pass, err := analysis.NewPass(analysis.PassConfig{
		Store: e.store, Analyzer: m, Model: model.Name, Prompt: cfg.Prompt, WithoutThinking: cfg.WithoutThinking, BudgetUSD: cfg.MaxUSD, Prices: model.Prices,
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

	// The calls in their order: the first one, the one that asked its rejected answer again, then the
	// second pass.
	first, answered, second := m.callAt(0), m.callAt(0), m.callAt(1)
	line := classes.first
	result = Result{Case: c, Model: model.Name, BoundUSD: m.boundUSD, LikelyUSD: m.likelyUSD, Usage: m.usage(), Durations: m.durations()}
	result.CostUSD, result.CostKnown = m.costUSD()
	if retried := classes.retry.outcome != ""; retried && first.answer != nil {
		result.Rejected = Rejected{Reason: classes.first.reason, RawInput: first.rawInput()}
		answered, second, line = m.callAt(1), m.callAt(2), classes.retry
	}
	result.RawInput = answered.rawInput()
	result.RejectedAnswers, result.FichesAsText = classes.rejected(), m.fichesAsText()
	switch {
	case errors.Is(first.err, errDryRun):
		result.Outcome = OutcomeEstimated
		return result, nil
	case first.err != nil && !first.sent:
		return result, first.err
	case stopsRun(first.err) != nil:
		return result, stopsRun(first.err)
	case err != nil && first.sent && first.answer == nil:
		result.Outcome, result.Reason = OutcomeNoAnswer, classes.first.String()
		return result, nil
	case err != nil:
		if first.answer != nil {
			result.Outcome, result.Reason = OutcomeNoAnswer, reasonHarness
		}
		return result, err
	case result.Rejected.Reason != "" && line.outcome != "errored" && line.lacksAnswer(answered):
		// A request refused as invalid is judged below, as a first one is.
		return result, result.notJudged(line, answered)
	case item.Status == "analyzed":
		result.Second.Outcome = classes.second.outcome
		if classes.second.outcome != "" && classes.second.lacksAnswer(second) {
			return result, result.notJudged(classes.second, second)
		}
		// Read even when ctx ended meanwhile: the answer is paid.
		if result.Answer, err = e.answer(context.WithoutCancel(ctx), item); err == nil {
			inputs := []json.RawMessage{result.RawInput}
			if classes.second.outcome == secondCompleted {
				inputs = append(inputs, second.rawInput())
			}
			var answers []written
			if answers, err = readWritten(inputs); err == nil {
				// The second pass replaces the fiche only: the question and the texts of the note are those of the
				// answer before it.
				result.Answer.LeftOutCategories, result.Answer.WrittenQuestion = line.leftOut, answers[0].question
				result.Answer.WrittenNote = answers[0].note
				fiches := make([]json.RawMessage, len(answers))
				for i, w := range answers {
					fiches[i] = w.fiche
				}
				fiches, result.RemovedLinks, err = withoutUnknownLinks(c, fiches)
				if err == nil {
					// As the analysis does: the first fiche is checked once its unknown links are gone.
					err = result.Second.check(source, fiches[0], result.Answer)
				}
			}
		}
		if err == nil {
			result.Answer.Note.Search, result.Answer.Note.Compare, err = c.keptRequests(result.Answer)
		}
		if err == nil && c.Input.Kind != capture.KindImage {
			result.UnknownFacts, err = factcheck.UnknownFacts(inputItem(c), result.Answer.Fiche)
		}
		if err != nil {
			result.Outcome, result.Reason, result.Answer = OutcomeNoAnswer, reasonHarness, Answer{}
			return result, err
		}
		result.Outcome = OutcomeValid
		result.Answer.OutputTokens = answered.answer.Usage.Output
		if classes.second.outcome == secondCompleted {
			result.Answer.OutputTokens = second.answer.Usage.Output
		}
		result.Failures = slices.Concat(Check(c.Expected, result.Answer), CheckMissing(c.Expected, result.Second.After), CheckLinks(c, result.Answer),
			CheckScreenLinks(c, result.RemovedLinks))
		return result, nil
	}

	// The analysis rejected the answer, or the service the request.
	result.Outcome, result.Reason = OutcomeInvalid, line.reason
	check := "réponse invalide"
	switch {
	case answered.answer == nil || result.Reason == "" && answered.answer.StopReason != "max_tokens":
		result.Reason = line.errorType
	case answered.answer.StopReason == "max_tokens":
		result.Outcome, check = OutcomeCut, "réponse coupée au plafond de sortie"
	case answered.answer.StopReason == "refusal":
		result.Outcome, check = OutcomeRefused, "réponse refusée par le modèle"
	}
	result.Failures = []Failure{{Blocking: true, Check: check, Text: result.Reason}}
	return result, nil
}

// notJudged sets the outcome of a case whose call c, of the log line line, gave nothing to judge,
// and returns why the run stops, nil when it goes on.
func (r *Result) notJudged(line lineClasses, c call) error {
	r.Outcome, r.Reason = OutcomeNotJudged, line.outcome
	if c.err != nil && !c.sent {
		return c.err // the cap
	}
	return stopsRun(c.err)
}

// written is what a valid answer says, read as the analysis reads it: the tags of the message put back,
// then repaired (RG-35). A fiche
// written as a text is then an object, the members of the answer that this text went on with are back
// in their place, and an empty string is an unknown address, not a link.
type written struct {
	fiche json.RawMessage
	// question is the one to search, before Hippo keeps it or not; empty for none.
	question string
	note     NoteTexts // as the AI wrote them
}

// readWritten reads inputs, the raw inputs of the tool calls of valid answers. Nothing that judges an
// answer reads its raw input.
func readWritten(inputs []json.RawMessage) ([]written, error) {
	validator, err := schema.Compile()
	if err != nil {
		return nil, err
	}
	all := make([]written, len(inputs))
	for i, raw := range inputs {
		repaired, err := validator.Repair(analysis.RestoredAnswer(raw), factcheck.Repeats)
		if err != nil {
			return nil, err
		}
		var answer struct {
			Fiche       json.RawMessage `json:"fiche"`
			WebQuestion *string         `json:"web_question"`
			LeftOut     *string         `json:"note_left_out"`
			Added       *string         `json:"note_added"`
			Search      *string         `json:"note_search"`
			Compare     *string         `json:"note_compare"`
		}
		if err := json.Unmarshal(repaired.Answer, &answer); err != nil {
			return nil, errors.New("an answer cannot be read back")
		}
		all[i].fiche = answer.Fiche
		if answer.WebQuestion != nil {
			all[i].question = strings.TrimSpace(*answer.WebQuestion)
		}
		all[i].note = NoteTexts{LeftOut: said(answer.LeftOut), Added: said(answer.Added), Search: said(answer.Search), Compare: said(answer.Compare)}
	}
	return all, nil
}

// withoutUnknownLinks returns fiches as the analysis stores them, without the links that it finds
// nowhere in c, and the addresses of these links.
func withoutUnknownLinks(c Case, fiches []json.RawMessage) (kept []json.RawMessage, removed []string, err error) {
	if c.Input.Kind == capture.KindImage {
		return fiches, nil, nil
	}
	validator, err := schema.Compile()
	if err != nil {
		return nil, nil, err
	}
	links := factcheck.LinksOf(sourceOf(c))
	for _, fiche := range fiches {
		clean, _, err := validator.RemoveLinks(fiche, func(address string) bool {
			known := links.Has(address)
			if !known && !slices.Contains(removed, address) {
				removed = append(removed, address)
			}
			return known
		})
		if err != nil {
			return nil, nil, err
		}
		kept = append(kept, clean)
	}
	return kept, removed, nil
}

// stopsRun returns why a call the service refused would be refused for every next one too, nil when
// it would not.
func stopsRun(err error) error {
	var rejected *analysis.RejectedError
	switch {
	case !errors.As(err, &rejected):
		return nil
	case rejected.Billing || rejected.Status == 401 || rejected.Status == 403:
		return fmt.Errorf("%w: status %d", ErrAccess, rejected.Status)
	case rejected.Status == 404:
		return ErrUnknownModel
	}
	return nil
}

// Outcomes that the analysis logs: a second fiche that replaced the first, one refused because it brought
// back what the capture note left out, and a rejected answer.
const (
	secondCompleted = "completed"
	secondLeftOut   = "left_out"
	outcomeRejected = "invalid"
)

// sourceOf returns the texts the fiche of c is checked against: what is written, what the voice of a
// reel says, and what is written on its screen, never what its pictures show (RG-39, RG-107); with
// them, the address of a link and its capture note, which tell the links it may cite. An image has none.
func sourceOf(c Case) factcheck.Item {
	switch c.Input.Kind {
	case capture.KindLink:
		return factcheck.Item{Source: c.Input.Content, Spoken: c.Input.Transcript, Screen: c.Input.ScreenText, URL: c.Input.URL, Note: c.Input.UserNote}
	case capture.KindNote:
		return factcheck.Item{Source: c.Input.UserNote}
	}
	return factcheck.Item{}
}

// check fills what the first fiche and the fiche kept lack of source.
func (s *Second) check(source factcheck.Item, first json.RawMessage, kept Answer) error {
	if !source.HasText() {
		return nil
	}
	item := source
	item.Title = kept.Title
	var err error
	if s.Before, err = factcheck.Check(item, first); err != nil {
		return err
	}
	s.After, err = factcheck.Check(item, kept.Fiche)
	return err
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

// newEnvironment creates the environment of a case whose user starts with tree.
func newEnvironment(ctx context.Context, tree []store.StartingCategory) (*environment, error) {
	dir, err := os.MkdirTemp("", "hippo-evalprompt-")
	if err != nil {
		return nil, fmt.Errorf("create the data directory: %w", err)
	}
	e := &environment{dir: dir}
	if err := e.open(ctx, tree); err != nil {
		return nil, errors.Join(err, e.close())
	}
	return e, nil
}

func (e *environment) open(ctx context.Context, tree []store.StartingCategory) (err error) {
	if e.store, err = store.Open(ctx, filepath.Join(e.dir, "hippo.db")); err != nil {
		return err
	}
	if e.assets, err = assetfs.Open(filepath.Join(e.dir, "assets")); err != nil {
		return err
	}
	if e.temp, _, err = extraction.OpenTempDir(filepath.Join(e.dir, "tmp")); err != nil {
		return err
	}
	// No API, so no token to hash.
	e.userID, err = e.store.CreateUserWithTree(ctx, "owner", "evalprompt", tree)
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
func (e *environment) capture(ctx context.Context, service *capture.Service, c Case) (string, error) {
	in := c.Input
	written := store.Extraction{Mode: "none"}
	var (
		captured capture.Result
		err      error
	)
	switch in.Kind {
	case capture.KindLink:
		captured, err = service.Capture(ctx, e.userID, capture.Request{URL: &in.URL, UserNote: optional(in.UserNote)})
		if err == nil && in.Image != "" {
			err = e.sharePreview(ctx, service, captured.Item.ID, c)
		}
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
	if err := e.extracted(ctx, captured.Item.ID, written); err != nil {
		return "", err
	}
	if in.Transcript != "" {
		if err := e.hear(ctx, captured.Item.ID, in.Transcript); err != nil {
			return "", err
		}
	}
	if in.ScreenText != "" || in.ScreenShown != "" {
		if err := e.look(ctx, captured.Item.ID, in.ScreenText, in.ScreenShown); err != nil {
			return "", err
		}
	}
	return captured.Item.ID, nil
}

// extracted writes the extraction of the item itemID.
func (e *environment) extracted(ctx context.Context, itemID string, written store.Extraction) error {
	if ok, err := e.store.WriteExtraction(ctx, e.userID, itemID, written); err != nil {
		return err
	} else if !ok {
		return errors.New("the extraction was not written")
	}
	return nil
}

// evalSetModel is the model that a screen text of a case, and the items its user already has, are said
// to come from: no model wrote them, the case gives them frozen.
const evalSetModel = "eval-set"

// look writes written and shown as the screen read of the reel itemID, as the reading of production
// does, at no cost: the eval set sends no picture, and its budget is the one of the answers (RG-107).
func (e *environment) look(ctx context.Context, itemID, written, shown string) error {
	prompts, err := prompt.LoadScreen()
	if err != nil {
		return err
	}
	if ok, err := e.store.WriteScreenOutcome(ctx, e.userID, itemID, store.Seen{
		Outcome: store.ScreenRead, Text: written, Shown: shown, Model: evalSetModel, PromptVersion: prompts.Version,
	}); err != nil {
		return err
	} else if !ok {
		return errors.New("the screen text was not written")
	}
	return nil
}

// hear writes transcript as the one of the reel itemID, as the listening of production does, at no
// cost: the eval set sends no sound, and its budget is the one of the answers.
func (e *environment) hear(ctx context.Context, itemID, transcript string) error {
	now := time.Now()
	call, err := e.store.ReserveTranscription(ctx, e.userID, store.NewTranscription{
		ItemID: itemID, Model: analysis.TranscriptionModel, MaxCostUSD: math.SmallestNonzeroFloat64, SentAt: now,
	}, store.SpendLimits{From: now, To: now.Add(time.Hour), BudgetUSD: math.MaxFloat64})
	if err != nil {
		return err
	}
	return e.store.SettleTranscription(ctx, e.userID, call, store.Heard{Outcome: store.VoiceRead, Transcript: transcript})
}

// upload writes the image of c to a temporary file of the assets directory, as a request does.
func (e *environment) upload(c Case) (*assetfs.Upload, error) {
	content, err := os.ReadFile(c.file(c.Input.Image))
	if err != nil {
		return nil, fmt.Errorf("read the image: %w", err)
	}
	upload, err := e.assets.CreateTemp()
	if err != nil {
		return nil, err
	}
	if _, err := upload.Write(content); err != nil {
		return nil, errors.Join(err, upload.Remove())
	}
	return upload, nil
}

// sharePreview sends the image of c as the preview of its post, the item itemID (RG-154).
func (e *environment) sharePreview(ctx context.Context, service *capture.Service, itemID string, c Case) error {
	upload, err := e.upload(c)
	if err != nil {
		return err
	}
	return service.AddSharePreview(ctx, e.userID, itemID, upload)
}

func (e *environment) captureImage(ctx context.Context, service *capture.Service, c Case) (capture.Result, error) {
	upload, err := e.upload(c)
	if err != nil {
		return capture.Result{}, err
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
	for _, id := range item.SecondaryCategoryIDs {
		a.SecondaryPaths = append(a.SecondaryPaths, CategoryPaths(categories)[id])
	}
	tags, err := e.store.ListTags(ctx, e.userID)
	if err != nil {
		return Answer{}, err
	}
	for _, tag := range tags {
		if slices.Contains(item.TagIDs, tag.ID) {
			a.Tags = append(a.Tags, tag.Name)
		}
	}
	slices.Sort(a.Tags)
	subjects, question, err := e.store.SubjectsAndQuestion(ctx, e.userID, item.ID)
	if err != nil {
		return Answer{}, err
	}
	a.Subjects = subjects
	if question != nil {
		a.WebQuestion = *question
	}
	a.Note = NoteTexts{LeftOut: said(item.NoteLeftOut), Added: said(item.NoteAdded)}
	return a, nil
}

// pathSeparator joins the names of the path of a category, as in the référentiel.
const pathSeparator = " › "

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
			path = parent.Name + pathSeparator + path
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

// lineClasses are the classes of one log line of the analysis.
type lineClasses struct {
	outcome, reason, errorType string
	leftOut                    int // other categories of the answer that did not suit (RG-50)
}

// String is the outcome class, with the error type of the service when it gave one.
func (l lineClasses) String() string {
	if l.errorType == "" {
		return l.outcome
	}
	return l.outcome + " (" + l.errorType + ")"
}

// lacksAnswer tells whether the call c, which follows a first one and is logged by l, gave nothing to
// judge: no answer, or one that could not be written.
func (l lineClasses) lacksAnswer(c call) bool { return c.answer == nil || l.outcome == "failed" }

// logClasses is the log handler of a pass: it keeps the classes of the lines of the immediate
// analysis, of the call that asks a rejected answer again and of the second pass, the only place
// where the reason of a rejected answer is given, and writes nothing. The outcome of a call that was
// not needed is empty.
type logClasses struct {
	first, retry, second lineClasses
}

// rejected counts the lines of a rejected answer. One whose write failed is logged alike, with the
// error type of the store: the answer was good.
func (l *logClasses) rejected() int {
	n := 0
	for _, line := range []lineClasses{l.first, l.retry, l.second} {
		if line.outcome == outcomeRejected && line.errorType == "" {
			n++
		}
	}
	return n
}

// Enabled implements slog.Handler.
func (l *logClasses) Enabled(context.Context, slog.Level) bool { return true }

// Handle implements slog.Handler. The pass of one case logs from one goroutine.
func (l *logClasses) Handle(_ context.Context, r slog.Record) error {
	line := map[string]*lineClasses{"immediate analysis": &l.first, "analysis retry": &l.retry, "second pass": &l.second}[r.Message]
	if line == nil {
		return nil
	}
	r.Attrs(func(a slog.Attr) bool {
		switch a.Key {
		case "outcome":
			line.outcome = a.Value.String()
		case "reason":
			line.reason = a.Value.String()
		case "error_type":
			line.errorType = a.Value.String()
		case "left_out_categories":
			line.leftOut = int(a.Value.Int64())
		}
		return true
	})
	return nil
}

// WithAttrs implements slog.Handler.
func (l *logClasses) WithAttrs([]slog.Attr) slog.Handler { return l }

// WithGroup implements slog.Handler.
func (l *logClasses) WithGroup(string) slog.Handler { return l }
