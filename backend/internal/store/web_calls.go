package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"
)

// This file guards the web searches about an item, and counts what they cost (RG-12, RG-81, RG-105,
// RG-143, web-supplement design D6, D7), those that a capture note asks for too (RG-158, capture-note design
// D18). Its bounds and its caps are constants: no caller can pass others.
const (
	// MaxWebSearchesPerDay is the most a user has in 24 hours, among those that may have been billed and that
	// no capture note asked for.
	MaxWebSearchesPerDay = 10
	// MaxWebSearchesPerAnalysis is the most one analysis of an item brings, whatever became of them: a
	// request always refused does not block the queue. The search that its note asks for has as many of its own.
	MaxWebSearchesPerAnalysis = 2
	// MaxWebSpendUSD is what the web searches of a user may cost in a month, requested ones included.
	MaxWebSpendUSD = 3.0
	// KeptForAnalysesUSD is the end of the monthly budget that no web search may touch: a capture is
	// still analysed once the web has stopped.
	KeptForAnalysesUSD = 1.0
)

var (
	// ErrWebAsksOther: the question or the capture note is no longer the one the request was built from.
	ErrWebAsksOther = errors.New("question or capture note changed since the web search was prepared")
	// ErrWebOfDay: the user has had MaxWebSearchesPerDay web searches in the last 24 hours.
	ErrWebOfDay = errors.New("web searches of the last 24 hours reached")
	// ErrWebOfAnalysis: this analysis of the item has had MaxWebSearchesPerAnalysis web searches.
	ErrWebOfAnalysis = errors.New("web searches of the analysis reached")
	// ErrWebCap: the web searches of the month could cost more than MaxWebSpendUSD with this one.
	ErrWebCap = errors.New("monthly cap of the web searches reached")
	// ErrWebBudget: the month's spend could reach the end of the budget kept for the analyses (RG-81).
	ErrWebBudget = errors.New("monthly budget reached by the web search")
)

// NewWebCall is a web search about to leave.
type NewWebCall struct {
	ItemID     string
	AnalyzedAt time.Time // the analysis whose question and fiche the request holds
	Question   string
	Note       *string // the capture note the request was checked against, nil without one
	Model      string
	MaxCostUSD float64   // the highest it can cost, its searches included
	SentAt     time.Time // within the month of the limits
	// Asked is the request of the capture note that the search answers, nil for a question of the content.
	Asked *AskedRequest
}

func (c NewWebCall) valid(limits SpendLimits) error {
	switch {
	case c.ItemID == "" || c.AnalyzedAt.IsZero() || c.Question == "" || c.Model == "":
		return errors.New("an item, its analysis, its question and a model are required")
	case c.Asked != nil && !c.Asked.of(RequestWeb, Compared{ID: c.ItemID, AnalyzedAt: c.AnalyzedAt}):
		return errors.New("a request of the item to search the web is required")
	case !isCost(c.MaxCostUSD) || c.MaxCostUSD == 0:
		return errors.New("the highest cost must be a positive number")
	case math.IsNaN(limits.BudgetUSD):
		return errors.New("the budget must be a number")
	case c.SentAt.Before(limits.From) || !c.SentAt.Before(limits.To):
		return errors.New("the call is sent outside the month of its limits")
	}
	return nil
}

// ReserveWebSearch records call for userID with its highest cost, and returns its id: the title, the
// question and the fiche of the item may then leave, once. It is the last reading of the item before
// that, in the write transaction that lets them leave (RG-12, RG-81, RG-90). It refuses, in this order:
// what readSearched refuses, or readAsked for a search that a capture note asks for; with ErrWebAsksOther
// an item whose question or capture note changed since the request was built, which was checked against
// that note (RG-92); with ErrWebOfDay and
// ErrWebOfAnalysis a search over its bounds; with ErrWebCap one that could make the web searches of the
// month pass MaxWebSpendUSD; with ErrWebBudget one that could bring the month's spend to
// KeptForAnalysesUSD of the budget, to the micro-dollar. A refusal, like any other error, writes
// nothing: nothing must leave.
func (s *Store) ReserveWebSearch(ctx context.Context, userID string, call NewWebCall, limits SpendLimits) (id int64, err error) {
	if err := call.valid(limits); err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if err := readToSearch(ctx, tx, userID, call); err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	if err := webLimits(ctx, tx, userID, call, limits); err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO web_calls (user_id, item_id, analyzed_at, model, cost_usd, created_at, asked) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		userID, call.ItemID, call.AnalyzedAt.UTC().Format(TimeLayout), call.Model, call.MaxCostUSD, call.SentAt.UTC().Format(TimeLayout),
		boolInt(call.Asked != nil)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve web search: %w", err)
	}
	return id, nil
}

// readToSearch reads again inside tx what call asks about, and the note that it was checked against.
func readToSearch(ctx context.Context, tx *sql.Tx, userID string, call NewWebCall) error {
	if call.Asked != nil {
		note, err := readAsked(ctx, tx, userID, *call.Asked)
		if err == nil && !sameNote(note, call.Note) {
			return ErrWebAsksOther
		}
		return err
	}
	now, err := readSearched(ctx, tx, userID, call.ItemID, call.AnalyzedAt)
	if err == nil && (now.question == nil || *now.question != call.Question || !sameNote(now.note, call.Note)) {
		return ErrWebAsksOther
	}
	return err
}

func sameNote(one, other *string) bool {
	if one == nil || other == nil {
		return one == other
	}
	return *one == *other
}

// webLimits refuses a call over the bounds, the cap or the budget of the web searches of userID, inside
// tx. A request has its own bound and none of the day (RG-158); the cap and the budget are those of every
// call. The sums are rounded to the micro-dollar, not compared as floats that may miss a limit by a hair.
func webLimits(ctx context.Context, tx *sql.Tx, userID string, call NewWebCall, limits SpendLimits) error {
	var (
		ofDay, ofAnalysis int
		web               float64
	)
	if err := tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FILTER (WHERE created_at > ?1 AND cost_usd > 0 AND asked = 0),
		        COUNT(*) FILTER (WHERE item_id = ?2 AND analyzed_at = ?3 AND asked = ?7),
		        COALESCE(SUM(cost_usd) FILTER (WHERE created_at >= ?4 AND created_at < ?5), 0)
		   FROM web_calls WHERE user_id = ?6`,
		call.SentAt.Add(-24*time.Hour).UTC().Format(TimeLayout), call.ItemID, call.AnalyzedAt.UTC().Format(TimeLayout),
		limits.From.UTC().Format(TimeLayout), limits.To.UTC().Format(TimeLayout), userID, boolInt(call.Asked != nil)).
		Scan(&ofDay, &ofAnalysis, &web); err != nil {
		return fmt.Errorf("count the web searches: %w", err)
	}
	month, err := monthSpend(ctx, tx, userID, limits.From, limits.To)
	if err != nil {
		return err
	}
	switch {
	case call.Asked == nil && ofDay >= MaxWebSearchesPerDay:
		return ErrWebOfDay
	case ofAnalysis >= MaxWebSearchesPerAnalysis:
		return ErrWebOfAnalysis
	case math.Round((web+call.MaxCostUSD)*1e6) > math.Round(MaxWebSpendUSD*1e6):
		return ErrWebCap
	case math.Round((month+call.MaxCostUSD)*1e6) >= math.Round((limits.BudgetUSD-KeptForAnalysesUSD)*1e6):
		return ErrWebBudget
	}
	return nil
}

// WebUsage is what the answer to a web search used; its zero value is a refusal of the service, which
// costs nothing.
type WebUsage struct {
	Searches, InputTokens, OutputTokens int64
	CostUSD                             float64 // the real one, even above the highest reserved
}

// SettleWebSearch replaces the highest cost of the web search id of userID by the real one, even a higher
// one: the service bounds no input token, and money spent is never counted for less (RG-81). It then
// raises the cost of the item by it, under a savepoint (RG-105): an item made private meanwhile pays it,
// a deleted one gets nothing (RG-79). When the item alone refuses it, the real cost is committed and the
// error wraps ErrItemCostNotAdded. Nothing settles a search without an answer: its highest cost stays. A
// search is settled once; a second time, like another user's, is ErrNotFound. What the answer says is
// written apart, by WriteWebSupplement.
func (s *Store) SettleWebSearch(ctx context.Context, userID string, id int64, used WebUsage) error {
	if !isCost(used.CostUSD) || used.Searches < 0 || used.InputTokens < 0 || used.OutputTokens < 0 {
		return errors.New("settle web search: the searches, the tokens and the cost must be zero or more")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("settle web search: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var itemID string
	err = tx.QueryRowContext(ctx,
		`UPDATE web_calls SET searches = ?, input_tokens = ?, output_tokens = ?, cost_usd = ?
		 WHERE id = ? AND user_id = ? AND input_tokens IS NULL
		 RETURNING item_id`, used.Searches, used.InputTokens, used.OutputTokens, used.CostUSD, id, userID).Scan(&itemID)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("settle web search %d: %w", id, ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("settle web search: %w", err)
	}
	refused, err := underSavepoint(ctx, tx, func() error { return addCallCost(ctx, tx, userID, itemID, used.CostUSD, s.now()) })
	if err != nil {
		return fmt.Errorf("settle web search: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("settle web search: %w", err)
	}
	if refused != nil {
		return fmt.Errorf("settle web search: %w: %w", ErrItemCostNotAdded, refused)
	}
	return nil
}
