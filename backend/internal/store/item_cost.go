package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"
)

// This file counts what each item has cost (RG-105, analysis-cost design D1 to D3): a running total
// raised by the six writers of a billed answer, the settlement of a line of a batch,
// RecordAnalysisCall, SettleTranscription, SettleScreenCall, SettleComparison and SettleWebSearch. The
// month's spend never reads it (monthSpend).

// ErrItemCostNotAdded: RecordAnalysisCall, SettleTranscription, SettleScreenCall, SettleComparison or
// SettleWebSearch recorded the call, which counts in the month's spend, but its item refused the cost.
var ErrItemCostNotAdded = errors.New("cost not added to the item")

// microUSD is costUSD in whole millionths of a dollar, to the nearest: whole numbers add up without
// drift.
func microUSD(costUSD float64) int64 { return int64(math.Round(costUSD * 1e6)) }

// raiseItemCost adds costUSD to the cost of the live item itemID of userID inside tx, and tells
// whether it did: not for a cost of zero, nor for a deleted, unknown or another user's item. It
// draws no sequence: the caller writes the item with a new one in the same transaction.
func raiseItemCost(ctx context.Context, tx *sql.Tx, userID, itemID string, costUSD float64) (bool, error) {
	cost := microUSD(costUSD)
	if cost == 0 {
		return false, nil
	}
	result, err := tx.ExecContext(ctx,
		`UPDATE items SET analysis_cost_micro_usd = COALESCE(analysis_cost_micro_usd, 0) + ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, cost, userID, itemID)
	if err != nil {
		return false, fmt.Errorf("raise the cost of item %s: %w", itemID, err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("raise the cost of item %s: %w", itemID, err)
	}
	return n == 1, nil
}

// addCallCost adds the cost of a direct call to its item inside tx, with a new revision: a dropped
// second pass writes nothing else of the item, and the app would keep the old figure (design D4).
func addCallCost(ctx context.Context, tx *sql.Tx, userID, itemID string, costUSD float64, now time.Time) error {
	raised, err := raiseItemCost(ctx, tx, userID, itemID, costUSD)
	if err != nil || !raised {
		return err
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
		now.UTC().Format(TimeLayout), seq, userID, itemID); err != nil {
		return fmt.Errorf("raise the cost of item %s: %w", itemID, err)
	}
	return nil
}

// underSavepoint runs write inside tx and undoes it alone when it fails: refused is its error, and
// tx goes on. err tells that the savepoint itself failed, and tx with it.
func underSavepoint(ctx context.Context, tx *sql.Tx, write func() error) (refused, err error) {
	if _, err := tx.ExecContext(ctx, `SAVEPOINT item_part`); err != nil {
		return nil, fmt.Errorf("open savepoint: %w", err)
	}
	if refused = write(); refused != nil {
		if _, err := tx.ExecContext(ctx, `ROLLBACK TO item_part`); err != nil {
			return refused, fmt.Errorf("roll back to savepoint: %w", errors.Join(err, refused))
		}
	}
	if _, err := tx.ExecContext(ctx, `RELEASE item_part`); err != nil {
		return refused, fmt.Errorf("release savepoint: %w", err)
	}
	return refused, nil
}
