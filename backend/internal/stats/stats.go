// Package stats answers the statistics of a user, GET /api/stats (E4-11): the items by
// processing status, the queue of the next nightly batch, the failures, and the AI cost of the
// current Paris month against the monthly budget (RG-81, RG-82).
//
// It holds the rules of the route: the month of now in Paris, read by the same bounds as the
// budget guards (schedule.MonthBounds), and the budget comparison of those guards. It knows
// neither HTTP, nor the image files, nor the AI: depguard rule stats-knows-no-http (stats design
// D1). Reading the statistics sends nothing to the AI and writes nothing.
package stats

import (
	"context"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Store reads a user's counts and spend in one snapshot (*store.Store).
type Store interface {
	Stats(ctx context.Context, userID string, from, to time.Time) (store.Stats, error)
}

// Config are the settings of a Service.
type Config struct {
	// Now is the clock: time.Now in production, a fixed clock in tests.
	Now func() time.Time
	// Location is the zone of the month: Paris (capture.LoadParis).
	Location *time.Location
	// BudgetUSD is MONTHLY_BUDGET_USD, the budget the guards of the analysis compare to.
	BudgetUSD float64
}

// Service reads the statistics of a user.
type Service struct {
	store Store
	cfg   Config
}

// NewService returns the statistics over st.
func NewService(st Store, cfg Config) *Service {
	return &Service{store: st, cfg: cfg}
}

// Stats are the statistics of a user.
type Stats struct {
	// ByStatus is the number of the user's live items at each processing status, private items
	// included; every status is a key.
	ByStatus map[string]int
	// Queue is the number of items the next nightly batch would select, without its cap.
	Queue int
	// Failed is the number of the user's live items in failed (RG-35).
	Failed int
	// MonthCostUSD is the recorded AI cost of the user's current Paris month.
	MonthCostUSD float64
	// BudgetUSD is the monthly budget.
	BudgetUSD float64
	// BudgetReached tells whether no analysis may be sent until the next month (RG-81).
	BudgetReached bool
}

// Read returns the statistics of userID, read in one snapshot (RG-90).
func (s *Service) Read(ctx context.Context, userID string) (Stats, error) {
	from, to := schedule.MonthBounds(s.cfg.Now(), s.cfg.Location)
	read, err := s.store.Stats(ctx, userID, from, to)
	if err != nil {
		return Stats{}, fmt.Errorf("read stats: %w", err)
	}
	return Stats{
		ByStatus:     read.ByStatus,
		Queue:        read.Queue,
		Failed:       read.ByStatus["failed"],
		MonthCostUSD: read.MonthSpend,
		BudgetUSD:    s.cfg.BudgetUSD,
		// The comparison of the nightly guard (analysis.Pass, guard 3 of the pass) and of the
		// guard of an immediate analysis (step 5 of analysis.Pass.Analyze): the flag shown is
		// exactly « no analysis is sent » (RG-81). A budget of 0 is reached at once. stats may
		// not import analysis (depguard stats-knows-no-http), hence this one line twice.
		BudgetReached: read.MonthSpend >= s.cfg.BudgetUSD,
	}, nil
}
