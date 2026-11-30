// Package library is the domain of reading the user's items: the list of the library with its
// filters, the full-text search and its order, the list cursor, and the detail of one item
// (read-api design D4, D6, D8, D17; RG-11, RG-77, RG-95, RG-96). It checks what the generated
// API code does not, turns the query into search words, and binds a cursor to the request that
// issued it; the store reads. It knows neither HTTP nor the generated API code
// (docs/dev/conventions-backend.md, depguard rule library-knows-no-http).
//
// No error of this package holds the query q, a cursor or the content of an item: the HTTP
// layer logs the errors it does not answer (read-api design D16).
package library

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Store is what the library reads (internal/store).
type Store interface {
	ListItems(ctx context.Context, userID string, q store.ListQuery) ([]store.Item, error)
	Item(ctx context.Context, userID, id string) (store.Item, error)
	SyncState(ctx context.Context) (store.SyncState, error)
	ReadSync(ctx context.Context, userID string, w store.SyncWindow) (store.SyncPage, error)
}

// Service reads the library of a user.
type Service struct {
	store Store
	// now is the clock of the sync token's expiry (read-api design D13, offline-sync).
	now func() time.Time
}

// NewService returns the library service on st; now is the clock of the sync token's expiry.
func NewService(st Store, now func() time.Time) *Service {
	return &Service{store: st, now: now}
}

// ErrBadCursor is a list cursor that cannot be read, or that was issued for other filters or
// another query; a sync cursor or a sync token sent as a list cursor is one too (→ 400).
var ErrBadCursor = errors.New("cursor is not readable or not for this request")

// ValidationError is a parameter of the request out of its bounds (→ 400). It names the field
// and the rule, never the value: the value may be the user's query.
type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason)
}

// Item returns the live item id of userID: store.ErrNotFound for an unknown, deleted, another
// user's or malformed id (RG-90, read-api design D10).
func (s *Service) Item(ctx context.Context, userID, id string) (store.Item, error) {
	item, err := s.store.Item(ctx, userID, id)
	if err != nil {
		return store.Item{}, fmt.Errorf("read item: %w", err)
	}
	return item, nil
}
