package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"
)

// This file guards the comparisons of two fiches by the AI, and counts what they cost (RG-12, RG-81,
// RG-105, RG-144, related-items design D4, D6).

// Bounds of the comparisons that may have been billed: those answered and those whose answer was lost,
// not those the service refused, which cost nothing.
const (
	// MaxComparisonsPerDay is the most a user has in 24 hours.
	MaxComparisonsPerDay = 40
	// MaxComparisonsPerAnalysis is the most one analysis of an item brings.
	MaxComparisonsPerAnalysis = 3
)

var (
	// ErrComparisonsOfDay: the user has had MaxComparisonsPerDay comparisons in the last 24 hours.
	ErrComparisonsOfDay = errors.New("comparisons of the last 24 hours reached")
	// ErrComparisonsOfAnalysis: this analysis of the item has had MaxComparisonsPerAnalysis comparisons.
	ErrComparisonsOfAnalysis = errors.New("comparisons of the analysis reached")
	// ErrComparisonBudget: the comparison could make the month's spend reach the budget (RG-81).
	ErrComparisonBudget = errors.New("monthly budget reached by the comparison")
)

// NewComparison is a comparison of two fiches about to leave.
type NewComparison struct {
	// Item is the item compared, whose analysis asks for the comparison and which pays it; Other is a
	// candidate (RelatedCandidates). Each names the analysis whose fiche the request holds.
	Item, Other Compared
	Model       string
	MaxCostUSD  float64   // the highest it can cost
	SentAt      time.Time // within the month of the limits
}

func (c NewComparison) valid(limits SpendLimits) error {
	switch {
	case c.Item.ID == "" || c.Other.ID == "" || c.Item.ID == c.Other.ID || c.Model == "":
		return errors.New("two items and a model are required")
	case !isCost(c.MaxCostUSD) || c.MaxCostUSD == 0:
		return errors.New("the highest cost must be a positive number")
	case math.IsNaN(limits.BudgetUSD):
		return errors.New("the budget must be a number")
	case c.SentAt.Before(limits.From) || !c.SentAt.Before(limits.To):
		return errors.New("the call is sent outside the month of its limits")
	}
	return nil
}

// ReserveComparison records call for userID with its highest cost, and returns its id: the two fiches
// may then leave, once. It is the last reading of both items before that, in the write transaction that
// lets them leave (RG-12, RG-81, RG-90). It refuses, in this order: with ErrNotFound an item unknown,
// deleted or another user's, with ErrPrivate a private one, with ErrLinkOnly a link-only one, with
// ErrAnalyzedAgain one whose fiche is no longer the one of the request, with ErrLinkRemoved a pair whose
// link the user removed, with ErrPairWaits one that waits for a new analysis, an item having been private
// since it was read; with ErrComparisonsOfDay and ErrComparisonsOfAnalysis a comparison over its
// bounds; with ErrComparisonBudget one that could make the month's spend reach the budget, to the
// micro-dollar. A refusal, like any other error, writes nothing: the fiches must not leave.
func (s *Store) ReserveComparison(ctx context.Context, userID string, call NewComparison, limits SpendLimits) (id int64, err error) {
	if err := call.valid(limits); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	older, newer := call.Item, call.Other
	if older.ID > newer.ID {
		older, newer = newer, older
	}
	if _, err := readPair(ctx, tx, userID, older, newer); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	analysed := call.Item.AnalyzedAt.UTC().Format(TimeLayout)
	var ofDay, ofAnalysis int
	if err := tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FILTER (WHERE created_at > ?), COUNT(*) FILTER (WHERE item_id = ? AND analyzed_at = ?)
		   FROM comparison_calls WHERE user_id = ? AND cost_usd > 0`,
		call.SentAt.Add(-24*time.Hour).UTC().Format(TimeLayout), call.Item.ID, analysed, userID).Scan(&ofDay, &ofAnalysis); err != nil {
		return 0, fmt.Errorf("reserve comparison: count the comparisons: %w", err)
	}
	switch {
	case ofDay >= MaxComparisonsPerDay:
		return 0, fmt.Errorf("reserve comparison: %w", ErrComparisonsOfDay)
	case ofAnalysis >= MaxComparisonsPerAnalysis:
		return 0, fmt.Errorf("reserve comparison: %w", ErrComparisonsOfAnalysis)
	}
	month, err := monthSpend(ctx, tx, userID, limits.From, limits.To)
	if err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	// Rounded to the micro-dollar, not compared as a sum of floats that may miss the budget by a hair.
	if math.Round((month+call.MaxCostUSD)*1e6) >= math.Round(limits.BudgetUSD*1e6) {
		return 0, fmt.Errorf("reserve comparison: %w", ErrComparisonBudget)
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO comparison_calls (user_id, item_id, analyzed_at, other_id, model, cost_usd, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		userID, call.Item.ID, analysed, call.Other.ID, call.Model, call.MaxCostUSD, call.SentAt.UTC().Format(TimeLayout)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	return id, nil
}

// ComparisonUsage is what the answer to a comparison used; its zero value is a refusal of the service,
// which costs nothing.
type ComparisonUsage struct {
	InputTokens, OutputTokens int64
	CostUSD                   float64 // the real one, never more than the highest reserved
}

// SettleComparison replaces the highest cost of the comparison id of userID by the real one, never above
// the highest, then raises the cost of the item compared by it, under a savepoint (RG-105): an item made
// private meanwhile pays it, a deleted one gets nothing (RG-79), and the other item pays nothing. When
// the item alone refuses it, the real cost is committed and the error wraps ErrItemCostNotAdded. Nothing
// settles a comparison that may have been billed without an answer: its highest cost stays. A comparison
// is settled once; a second time, like another user's, is ErrNotFound. What the answer says of the two
// items is written apart, by WriteRelation.
func (s *Store) SettleComparison(ctx context.Context, userID string, id int64, used ComparisonUsage) error {
	if !isCost(used.CostUSD) || used.InputTokens < 0 || used.OutputTokens < 0 {
		return errors.New("settle comparison: the tokens and the cost must be zero or more")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("settle comparison: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var itemID string
	var cost float64
	err = tx.QueryRowContext(ctx,
		`UPDATE comparison_calls SET input_tokens = ?, output_tokens = ?, cost_usd = MIN(?, cost_usd)
		 WHERE id = ? AND user_id = ? AND input_tokens IS NULL
		 RETURNING item_id, cost_usd`, used.InputTokens, used.OutputTokens, used.CostUSD, id, userID).Scan(&itemID, &cost)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("settle comparison %d: %w", id, ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("settle comparison: %w", err)
	}
	refused, err := underSavepoint(ctx, tx, func() error { return addCallCost(ctx, tx, userID, itemID, cost, s.now()) })
	if err != nil {
		return fmt.Errorf("settle comparison: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("settle comparison: %w", err)
	}
	if refused != nil {
		return fmt.Errorf("settle comparison: %w: %w", ErrItemCostNotAdded, refused)
	}
	return nil
}
