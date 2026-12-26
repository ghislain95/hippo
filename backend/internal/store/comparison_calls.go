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
// RG-105, RG-144, related-items design D4, D6), those that a capture note asks for too (RG-158, capture-note
// design D18).

// Bounds of the comparisons that no capture note asked for and that may have been billed: those answered and
// those whose answer was lost, not those the service refused, which cost nothing.
const (
	// MaxComparisonsPerDay is the most a user has in 24 hours.
	MaxComparisonsPerDay = 40
	// MaxComparisonsPerAnalysis is the most one analysis of an item brings.
	MaxComparisonsPerAnalysis = 3
)

// MaxCallsPerRequestedPair is the most calls that a request of a capture note has for one fiche to compare,
// whatever became of them, MaxCandidates fiches being compared for one analysis at most.
const MaxCallsPerRequestedPair = 2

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
	// candidate (RelatedCandidates, RequestedFiches). Each names the analysis whose fiche the request holds.
	Item, Other Compared
	Model       string
	MaxCostUSD  float64   // the highest it can cost
	SentAt      time.Time // within the month of the limits
	// Asked is the request of the capture note of Item that the comparison answers, nil for a link.
	Asked *AskedRequest
}

func (c NewComparison) valid(limits SpendLimits) error {
	switch {
	case c.Item.ID == "" || c.Other.ID == "" || c.Item.ID == c.Other.ID || c.Model == "":
		return errors.New("two items and a model are required")
	case c.Asked != nil && !c.Asked.of(RequestCompare, c.Item):
		return errors.New("a request of the item to compare is required")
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
// micro-dollar. A comparison that a capture note asks for is refused once its request waits no more
// (readAsked), but neither for a removed link nor for a pair that waits: the user asks for it. A refusal,
// like any other error, writes nothing: the fiches must not leave.
func (s *Store) ReserveComparison(ctx context.Context, userID string, call NewComparison, limits SpendLimits) (id int64, err error) {
	if err := call.valid(limits); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if err := readToCompare(ctx, tx, userID, call); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	if err := comparisonBounds(ctx, tx, userID, call); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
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
		`INSERT INTO comparison_calls (user_id, item_id, analyzed_at, other_id, model, cost_usd, created_at, asked)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
		userID, call.Item.ID, call.Item.AnalyzedAt.UTC().Format(TimeLayout), call.Other.ID, call.Model, call.MaxCostUSD,
		call.SentAt.UTC().Format(TimeLayout), boolInt(call.Asked != nil)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve comparison: %w", err)
	}
	return id, nil
}

// readToCompare reads both items of call again inside tx, with their pair, or the request that asks for it.
func readToCompare(ctx context.Context, tx *sql.Tx, userID string, call NewComparison) error {
	if call.Asked != nil {
		if _, err := readAsked(ctx, tx, userID, *call.Asked); err != nil {
			return err
		}
		_, err := readCompared(ctx, tx, userID, call.Other)
		return err
	}
	older, newer := call.Item, call.Other
	if older.ID > newer.ID {
		older, newer = newer, older
	}
	_, err := readPair(ctx, tx, userID, older, newer)
	return err
}

// comparisonBounds refuses a call over the bounds of the comparisons of userID, inside tx: those of the day
// and of the analysis, or those of a request alone, which has none of the day (RG-158).
func comparisonBounds(ctx context.Context, tx *sql.Tx, userID string, call NewComparison) error {
	var ofDay, ofAnalysis, requested, ofPair int
	if err := tx.QueryRowContext(ctx,
		`SELECT COUNT(*) FILTER (WHERE asked = 0 AND cost_usd > 0 AND created_at > ?1),
		        COUNT(*) FILTER (WHERE asked = 0 AND cost_usd > 0 AND item_id = ?2 AND analyzed_at = ?3),
		        COUNT(*) FILTER (WHERE asked = 1 AND item_id = ?2 AND analyzed_at = ?3),
		        COUNT(*) FILTER (WHERE asked = 1 AND item_id = ?2 AND analyzed_at = ?3 AND other_id = ?4)
		   FROM comparison_calls WHERE user_id = ?5`,
		call.SentAt.Add(-24*time.Hour).UTC().Format(TimeLayout), call.Item.ID, call.Item.AnalyzedAt.UTC().Format(TimeLayout),
		call.Other.ID, userID).Scan(&ofDay, &ofAnalysis, &requested, &ofPair); err != nil {
		return fmt.Errorf("count the comparisons: %w", err)
	}
	switch {
	case call.Asked != nil && (ofPair >= MaxCallsPerRequestedPair || requested >= MaxCallsPerRequestedPair*MaxCandidates):
		return ErrComparisonsOfAnalysis
	case call.Asked != nil:
		return nil
	case ofDay >= MaxComparisonsPerDay:
		return ErrComparisonsOfDay
	case ofAnalysis >= MaxComparisonsPerAnalysis:
		return ErrComparisonsOfAnalysis
	}
	return nil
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
