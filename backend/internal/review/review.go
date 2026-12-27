// Package review is the domain of the review: what the AI filed since the user's last review,
// and the completion that records the date up to which the user has seen the analysed items
// (RG-70, RG-71, RG-73; morning-review design D2, D4, D5) and answers the hundredth item to celebrate
// (RG-153; hundredth-item design D1). The store reads and writes; the rules of the dates and of the
// hundreds are here. It knows neither HTTP nor the AI (RG-12, depguard rule review-knows-no-http).
//
// No error of this package holds the content of an item or of a proposal.
package review

import (
	"context"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Store is what the review reads and writes (internal/store).
type Store interface {
	ReadReview(ctx context.Context, userID string) (store.ReviewData, error)
	UpdateLastReview(ctx context.Context, userID string, next func(current *time.Time, now time.Time) time.Time,
		celebrate func(last *store.Celebration, filed int) store.Celebration) (time.Time, store.Celebration, error)
}

// Service reads and completes the reviews of a user.
type Service struct {
	store Store
}

// NewService returns the review service on st.
func NewService(st Store) *Service {
	return &Service{store: st}
}

// ValidationError is a completion outside the contract (→ 400). It names the member and the rule,
// never the value.
type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason)
}

// Review is what a user has to review.
type Review struct {
	store.ReviewData
	// ReviewedUntil is the date to complete this review with, nil when nothing was ever analysed
	// nor reviewed.
	ReviewedUntil *time.Time
}

// Read returns the review of userID, read in one state of the database.
func (s *Service) Read(ctx context.Context, userID string) (Review, error) {
	data, err := s.store.ReadReview(ctx, userID)
	if err != nil {
		return Review{}, fmt.Errorf("review: %w", err)
	}
	return Review{ReviewData: data, ReviewedUntil: reviewedUntil(data)}, nil
}

// reviewedUntil is the later of the greatest analysis date listed and the review date, nil when
// neither exists (RG-71). The analysis dates of a user strictly increase, so every item analysed
// after the read is later than it.
func reviewedUntil(data store.ReviewData) *time.Time {
	until := data.LastReviewAt
	for _, item := range data.Items {
		if item.AnalyzedAt != nil && (until == nil || item.AnalyzedAt.After(*until)) {
			until = item.AnalyzedAt
		}
	}
	return until
}

// Completion is what a completed review answers.
type Completion struct {
	LastReviewAt time.Time // the stored date (RG-71)
	Hundred      *int      // the hundred of filed items to celebrate (RG-153), nil for none
}

// Complete records until as the date up to which userID has seen the analysed items (RG-71), and
// returns the stored date with the hundred to celebrate. A date outside the contract is a
// *ValidationError and records nothing: the zero date, which a missing member decodes to, and a year
// outside 1 to 9999 in UTC, which the storage format could not read back.
//
// name is the one of this completion, "" for an app that gives none. A named completion is answered the
// hundred reached when it is the first to complete a review since, and again each time it is sent
// (RG-153, hundredth-item design D1, D3). Without a name no hundred is answered nor recorded: it waits
// for the next named one. Nothing else of the user changes.
func (s *Service) Complete(ctx context.Context, userID string, until time.Time, name string) (Completion, error) {
	// Truncated first, as NextReviewDate does: a date of the zero millisecond would be stored as it.
	if until.UTC().Truncate(time.Millisecond).IsZero() {
		return Completion{}, &ValidationError{Field: "reviewed_until", Reason: "missing or the zero date"}
	}
	if year := until.UTC().Year(); year < 1 || year > 9999 {
		return Completion{}, &ValidationError{Field: "reviewed_until", Reason: "outside years 1 to 9999 in UTC"}
	}
	var celebrate func(last *store.Celebration, filed int) store.Celebration
	if name != "" {
		celebrate = func(last *store.Celebration, filed int) store.Celebration { return nextCelebration(last, filed, name) }
	}
	stored, celebration, err := s.store.UpdateLastReview(ctx, userID, func(current *time.Time, now time.Time) time.Time {
		return NextReviewDate(current, now, until)
	}, celebrate)
	if err != nil {
		return Completion{}, fmt.Errorf("complete review: %w", err)
	}
	completion := Completion{LastReviewAt: stored}
	if name != "" && celebration.Completion == name {
		completion.Hundred = &celebration.Hundred
	}
	return completion, nil
}

// NextReviewDate is the review date after a completion with until, from the current one, nil
// before any review, and the server's time now (RG-71, morning-review design D2): until, at most
// now, both truncated to the millisecond as the analysis dates are, unless the current date is
// later. It never goes back, even when the clock does.
func NextReviewDate(current *time.Time, now, until time.Time) time.Time {
	next := until.UTC().Truncate(time.Millisecond)
	if now = now.UTC().Truncate(time.Millisecond); next.After(now) {
		next = now
	}
	if current != nil && current.After(next) {
		return current.UTC()
	}
	return next
}

// nextCelebration is what is remembered of the hundreds after a completion named completion, from the
// last one celebrated, nil when it cannot be read, and the number of filed items (RG-153, hundredth-item
// design D1). A hundred greater than the last one is answered to this completion, the highest alone when
// several are reached; else nothing changes, even once deletions brought the number down. Without a
// readable last one, the hundred reached counts as celebrated, in silence.
func nextCelebration(last *store.Celebration, filed int, completion string) store.Celebration {
	reached := filed / 100 * 100
	switch {
	case last == nil:
		return store.Celebration{Hundred: reached}
	case reached > last.Hundred:
		return store.Celebration{Hundred: reached, Completion: completion}
	default:
		return *last
	}
}
