// Package newswriting asks the AI to sort and to tell the articles of a morning edition (RG-114 to
// RG-121, ADR-0044). It builds the requests of an edition.Writer from the values the edition gives
// it, records the highest cost of each call before it leaves, sends it once, reads the answer and
// removes from a text what its sources do not support. What enters an edition is decided by
// internal/edition. It reads no row of the database: no item can reach its requests (RG-12).
package newswriting

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Caller sends one Messages API body, once: the Message of an analysis.Analyzer, whose errors it
// has.
type Caller interface {
	Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error)
}

// Ledger records what the calls cost (news-writing design D4). *store.Store is one.
type Ledger interface {
	ReserveEditionCall(ctx context.Context, userID string, call store.NewEditionCall, limits store.EditionLimits) (id int64, err error)
	SettleEditionCall(ctx context.Context, userID string, id int64, tokens store.EditionTokens, costUSD float64) error
	// EditionSends is how many times the step of the edition of date that left the most has left.
	EditionSends(ctx context.Context, userID, date string) (int, error)
}

// Tuning is how the requests ask for their answer. Its zero value is the one of the service; the
// trial compares others.
type Tuning struct {
	// ForceTool makes the model call the tool without any thinking: the API refuses a forced tool
	// with it. By default the tool is offered, and the model thinks before it calls it.
	ForceTool bool
	// Effort of the thinking of both steps, that of each when empty; unused with ForceTool.
	Effort string
	// Strict asks the API to hold the answer to the schema of the tool.
	Strict bool
}

// Removal is a text of the AI that did not pass the checks.
type Removal struct {
	Section string
	Event   int  // its number in the request
	Title   bool // the title of the event, or one of its sentences
	Text    string
	// Reason is the first one found: ReasonForm to ReasonFigure.
	Reason string
}

// The reasons of a Removal, in the order they are looked for.
const (
	ReasonForm         = "form"         // too long, blank, on several lines, with a hidden character
	ReasonLink         = "link"         // an address
	ReasonSource       = "source"       // no article of its event
	ReasonDisagreement = "disagreement" // a disagreement of a next step whose sources are of one media (RG-129)
	ReasonForecast     = "forecast"     // an advice, or a price forecast that may not be told (RG-120)
	ReasonFigure       = "figure"       // a fact that its sources do not hold
)

// SetAside is an article that the AI put aside, for the reason it gave: already_told or
// price_forecast.
type SetAside struct {
	Section, Reason string
	Article         edition.Article
}

// Options configures a Writer. Every field is required but the last ones, from Tuning on.
type Options struct {
	Caller Caller
	Ledger Ledger
	// Invented returns how many facts of text, its figures first, none of sources holds
	// (factcheck.Invented, design D8): a text with one is removed.
	Invented  func(text string, sources ...string) int
	BudgetUSD float64          // MONTHLY_BUDGET_USD (RG-81)
	Location  *time.Location   // Europe/Paris
	Now       func() time.Time // the clock of the maker
	// Logger receives counts, tokens, costs and classes only: never a title, a sentence, an
	// address, nor the name of a media (design D15).
	Logger      *slog.Logger
	Tuning      Tuning
	CallTimeout time.Duration // of one call, 0 for analysis.DirectCallTimeout
	// OnRemoved and OnSetAside, when set, are given what the log only counts, from the answers used.
	// They receive content: they are for the report of the trial (design D14), and the service leaves
	// them nil.
	OnRemoved  func(Removal)
	OnSetAside func(SetAside)
}

// Writer is the edition.Writer of the service.
type Writer struct {
	opts    Options
	prompts prompt.Prompts
}

var _ edition.Writer = (*Writer)(nil)

// New returns a writer configured by opts. An error is one of the build: a missing option or
// unreadable embedded prompts.
func New(opts Options) (*Writer, error) {
	if opts.Caller == nil || opts.Ledger == nil || opts.Invented == nil || opts.Location == nil || opts.Now == nil || opts.Logger == nil {
		return nil, errors.New("news writing: an option is missing")
	}
	prompts, err := prompt.Load()
	if err != nil {
		return nil, fmt.Errorf("news writing: %w", err)
	}
	if opts.CallTimeout == 0 {
		opts.CallTimeout = analysis.DirectCallTimeout
	}
	return &Writer{opts: opts, prompts: prompts}, nil
}

// Sort implements edition.Writer.
func (w *Writer) Sort(ctx context.Context, userID string, req edition.SortRequest) (edition.Sorting, error) {
	c := call{
		userID: userID, date: req.Date, section: req.Section, kind: kindSort,
		step: store.EditionSortGeneral, tool: prompt.SortGeneral, prompt: w.prompts.Sort, maxTokens: maxSortTokens, effort: sortEffort,
	}
	if req.Section == store.SectionTech {
		c.step, c.tool = store.EditionSortTech, prompt.SortTech
	}
	leftOut, err := w.sortBody(&c, req)
	if err != nil {
		return edition.Sorting{}, err
	}
	var (
		sorting edition.Sorting
		reasons []string // of sorting.SetAside
	)
	sentDismissed := map[int]bool{}
	for _, d := range req.Dismissed {
		sentDismissed[d.ID] = true
	}
	err = w.ask(ctx, c, func(answer []byte) ([]Removal, int, error) {
		var err error
		sorting, reasons, err = readSorting(answer, req.Section, sentDismissed)
		marks := 0
		for _, e := range sorting.Events {
			if e.Like.ID != 0 {
				marks++
			}
		}
		return nil, marks, err
	})
	if err != nil {
		return edition.Sorting{}, err
	}
	sorting.LeftOut = leftOut
	if w.opts.OnSetAside != nil {
		for i, id := range sorting.SetAside {
			for _, a := range slices.Concat(req.Groups...) {
				if a.ID == id && !slices.Contains(leftOut, id) {
					w.opts.OnSetAside(SetAside{Section: req.Section, Reason: reasons[i], Article: a})
				}
			}
		}
	}
	return sorting, nil
}

// Write implements edition.Writer.
func (w *Writer) Write(ctx context.Context, userID string, req edition.WriteRequest) ([]edition.Text, error) {
	c := call{
		userID: userID, date: req.Date, section: req.Section, kind: kindWrite,
		step: store.EditionWriteGeneral, tool: prompt.WriteEvents, prompt: w.prompts.Write, maxTokens: maxWriteTokens, effort: writeEffort,
	}
	if req.Section == store.SectionTech {
		c.step = store.EditionWriteTech
	}
	sent, err := w.writeBody(&c, req)
	if err != nil {
		return nil, err
	}
	var texts []edition.Text
	var removed []Removal
	err = w.ask(ctx, c, func(answer []byte) ([]Removal, int, error) {
		written, err := readTexts(answer)
		if err != nil {
			return nil, 0, err
		}
		texts, removed = w.check(written, sent)
		return removed, 0, nil
	})
	if err != nil {
		return nil, err
	}
	if w.opts.OnRemoved != nil {
		for _, r := range removed {
			r.Section = req.Section
			w.opts.OnRemoved(r)
		}
	}
	return texts, nil
}
