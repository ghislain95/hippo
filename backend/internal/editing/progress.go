package editing

import (
	"context"
	"log/slog"
	"math"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ReadThreshold is the reading position from which a fiche is read (RG-75: 95 % of the scroll).
const ReadThreshold = 0.95

// Read statuses (glossary « Statut de lecture »).
const (
	statusToRead     = "to_read"
	statusInProgress = "in_progress"
	statusRead       = "read"
)

// Progress is a reading write as the user sent it (ReadingProgress): a position from 0 to 1, a
// forced status (read or to_read), or both; nil is absent.
type Progress struct {
	Position *float64
	Status   *string
}

// members are the names of the members p carries, for the logs.
func (p Progress) members() []string {
	var names []string
	if p.Position != nil {
		names = append(names, "read_progress")
	}
	if p.Status != nil {
		names = append(names, "read_status")
	}
	return names
}

// check refuses a write outside the contract: no member, a position not finite or outside
// [0, 1], a status other than read and to_read (in_progress only comes from a position).
func (p Progress) check() error {
	if p.Position == nil && p.Status == nil {
		return &ValidationError{Field: "body", Reason: "no member"}
	}
	if p.Position != nil {
		if v := *p.Position; math.IsNaN(v) || v < 0 || v > 1 {
			return &ValidationError{Field: "read_progress", Reason: "outside [0, 1]"}
		}
	}
	if p.Status != nil && *p.Status != statusRead && *p.Status != statusToRead {
		return &ValidationError{Field: "read_status", Reason: "neither read nor to_read"}
	}
	return nil
}

// NextReading is the reading state after p is applied to current at now (RG-75 as made precise
// on 2 December 2026, edit-and-delete design D5):
//
//   - forced to_read: to_read, position 0, no read date and no reading write date, whatever
//     position is sent with it;
//   - forced read: read, its first read date kept when already read, else now; the position
//     sent, else the current one;
//   - a position alone: stored; to_read becomes in_progress; ReadThreshold or more reads the
//     item now unless it is already read; a read item stays read.
//
// The date of the last reading write becomes now when the status or the position changes, and
// is kept otherwise, so that the same values change nothing. p is checked by the caller.
func NextReading(current store.Reading, p Progress, now time.Time) store.Reading {
	if p.Status != nil && *p.Status == statusToRead {
		return store.Reading{Status: statusToRead}
	}
	next := current
	if p.Position != nil {
		next.Progress = *p.Position
	}
	switch {
	case current.Status == statusRead:
		// Read stays read, with the date of its first reading.
	case p.Status != nil && *p.Status == statusRead, next.Progress >= ReadThreshold:
		next.Status, next.ReadAt = statusRead, &now
	default:
		next.Status = statusInProgress
	}
	if next.Status != current.Status || next.Progress != current.Progress {
		next.ProgressAt = &now
	}
	return next
}

// UpdateReading records the reading write p of the item itemID of userID (E4-04,
// PUT /api/items/{item_id}/progress) by NextReading, in one write of the store, and returns the
// item as stored. A write outside the contract is a *ValidationError; an unknown, deleted or
// another user's item is store.ErrNotFound. The same values write nothing. Nothing else of the
// item changes, and nothing is queued for analysis.
func (s *Service) UpdateReading(ctx context.Context, userID, itemID string, p Progress) (store.Item, error) {
	if err := p.check(); err != nil {
		return store.Item{}, err
	}
	item, err := s.store.UpdateReading(ctx, userID, itemID, func(current store.Reading, now time.Time) store.Reading {
		return NextReading(current, p, now)
	})
	if err != nil {
		return store.Item{}, err
	}
	s.logger.DebugContext(ctx, "update reading", slog.String("item_id", item.ID), slog.Any("members", p.members()))
	return item, nil
}
