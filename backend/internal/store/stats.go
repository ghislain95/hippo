package store

// The read of GET /api/stats (stats design D3).

import (
	"context"
	"fmt"
	"time"
)

// itemStatuses are the processing statuses of the CHECK of items.status (00002_items.sql).
var itemStatuses = [...]string{"queued", "extracted", "submitted", "analyzed", "failed"}

// Stats are a user's counts and spend, read in one state of the database.
type Stats struct {
	// ByStatus holds the number of the user's live items at each processing status, private
	// items included: every status of the CHECK is a key, 0 when the user has no such item.
	ByStatus map[string]int
	// Queue is the number of items the nightly batch would select, without its cap.
	Queue int
	// MonthSpend is the recorded cost of the user's batches, immediate analyses and calls of the
	// editions created in [from, to), the very sum MonthSpend answers to the budget guards.
	MonthSpend float64
}

// Stats reads the statistics of userID (RG-81, RG-82) in one read-only transaction: the live
// items by processing status, the queue of the nightly batch by the condition AnalysisQueue
// selects by (without its cap), and the month's spend between from and to by the query of
// MonthSpend. Deleted items count nowhere; every count and the spend are userID's only (RG-90).
func (s *Store) Stats(ctx context.Context, userID string, from, to time.Time) (Stats, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return Stats{}, fmt.Errorf("read stats: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	stats, err := itemCounts(ctx, tx, userID)
	if err != nil {
		return Stats{}, fmt.Errorf("read stats: %w", err)
	}
	if stats.MonthSpend, err = monthSpend(ctx, tx, userID, from, to); err != nil {
		return Stats{}, fmt.Errorf("read stats: %w", err)
	}
	return stats, nil
}

// itemCounts counts the live items of userID by status, and those of the nightly queue, in one
// query over the user's index.
func itemCounts(ctx context.Context, db querier, userID string) (Stats, error) {
	stats := Stats{ByStatus: make(map[string]int, len(itemStatuses))}
	for _, status := range itemStatuses {
		stats.ByStatus[status] = 0
	}
	rows, err := db.QueryContext(ctx,
		`SELECT status, COUNT(*), COALESCE(SUM(`+analysisQueueWhere+`), 0)
		 FROM items WHERE user_id = ? AND deleted_at IS NULL
		 GROUP BY status`, userID)
	if err != nil {
		return Stats{}, fmt.Errorf("count items: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var (
			status       string
			count, queue int
		)
		if err := rows.Scan(&status, &count, &queue); err != nil {
			return Stats{}, fmt.Errorf("count items: %w", err)
		}
		if _, known := stats.ByStatus[status]; !known {
			return Stats{}, fmt.Errorf("count items: unknown status %q", status)
		}
		stats.ByStatus[status] = count
		stats.Queue += queue
	}
	if err := rows.Err(); err != nil {
		return Stats{}, fmt.Errorf("count items: %w", err)
	}
	return stats, nil
}
