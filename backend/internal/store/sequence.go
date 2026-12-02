package store

import (
	"context"
	"database/sql"
	"fmt"
)

// nextChangeSeq advances the database-wide modification sequence and returns its new value
// (ADR-0035). It is the only writer of sync_sequence: every write of a synced row (items, and
// later categories, content types and tags) calls it inside its own transaction, so that the
// value is rolled back with a failed write. Writers are serialised by BEGIN IMMEDIATE, so two
// writes never get the same value.
func nextChangeSeq(ctx context.Context, tx *sql.Tx) (int64, error) {
	var value int64
	if err := tx.QueryRowContext(ctx,
		`UPDATE sync_sequence SET value = value + 1 WHERE id = 1 RETURNING value`).Scan(&value); err != nil {
		return 0, fmt.Errorf("advance change sequence: %w", err)
	}
	return value, nil
}

// raisePurgeHorizon raises the purge horizon of the sync to seq, the highest change_seq of the
// tombstones purged in tx, and never lowers it (edit-and-delete design D8). It leaves the
// sequence itself alone: a purge writes no synced row.
func raisePurgeHorizon(ctx context.Context, tx *sql.Tx, seq int64) error {
	if _, err := tx.ExecContext(ctx,
		`UPDATE sync_sequence SET purged_through = MAX(purged_through, ?) WHERE id = 1`, seq); err != nil {
		return fmt.Errorf("raise the purge horizon: %w", err)
	}
	return nil
}
