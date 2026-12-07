package httpapi

import (
	"context"
	"errors"
	"fmt"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/stats"
)

// GetStats answers the statistics of the authenticated user, GET /api/stats (E4-11): the items
// by processing status, the queue, the failures and the cost of the month against the budget.
// The rules belong to internal/stats and the store; the handler maps the result.
func (h *handlers) GetStats(ctx context.Context, _ GetStatsRequestObject) (GetStatsResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("stats: no authenticated user")
	}
	s, err := h.stats.Read(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("stats: %w", err)
	}
	return GetStats200JSONResponse(statsOf(s)), nil
}

// statsOf maps the statistics to the Stats of the contract.
func statsOf(s stats.Stats) Stats {
	mapped := Stats{
		FailedCount:      s.Failed,
		QueueSize:        s.Queue,
		MonthCostUsd:     s.MonthCostUSD,
		MonthlyBudgetUsd: s.BudgetUSD,
		BudgetReached:    s.BudgetReached,
	}
	mapped.ItemsByStatus.Queued = s.ByStatus["queued"]
	mapped.ItemsByStatus.Extracted = s.ByStatus["extracted"]
	mapped.ItemsByStatus.Submitted = s.ByStatus["submitted"]
	mapped.ItemsByStatus.Analyzed = s.ByStatus["analyzed"]
	mapped.ItemsByStatus.Failed = s.ByStatus["failed"]
	return mapped
}
