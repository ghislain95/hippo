// Package editing holds the rules of the writes a user makes to an item: the edit of its
// classification, pin, annotations, note and privacy (E4-03), its reading progress (E4-04), its
// deletion (E4-05), the removal of a link with another item (E9-11) and of what was found on the web
// (E9-12). httpapi decodes a request, calls this package and maps its errors; the store writes each
// change in one transaction. It knows neither HTTP nor the image files, which it removes through the
// AssetRemover it is given (depguard rule editing-knows-no-http; design D1 of edit-and-delete).
package editing

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ErrInvalidTag is a tag name that is empty or holds another character than unaccented
// lower-case letters, digits and dashes once normalised (RG-58).
var ErrInvalidTag = errors.New("invalid tag")

// ErrTooManyTags is a tag list of more than MaxManualTags distinct names once normalised
// (RG-58, RG-60).
var ErrTooManyTags = errors.New("too many tags")

// ErrEmptyNote is an edit that would leave a note item without text (RG-02). The store checks
// it, in the transaction where it reads the kind of the item.
var ErrEmptyNote = store.ErrEmptyNote

// ValidationError is a request whose shape breaks the contract beyond what the generated
// decoder checks: an empty patch, a malformed content type key.
type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason)
}

// Store is what editing needs from the store.
type Store interface {
	EditItem(ctx context.Context, userID, itemID string, edit store.ItemEdit) (store.Item, error)
	UpdateReading(ctx context.Context, userID, itemID string, next func(current store.Reading, now time.Time) store.Reading) (store.Item, error)
	DeleteItem(ctx context.Context, userID, itemID string) (store.DeletedItem, error)
	RemoveRelation(ctx context.Context, userID, itemID, otherID string) error
	RemoveWebSupplement(ctx context.Context, userID, itemID string) error
	RemoveRequestAnswer(ctx context.Context, userID, itemID, kind string, answeredAt time.Time) error
}

// Service applies the edits of the items of a user.
type Service struct {
	store  Store
	paris  *time.Location
	logger *slog.Logger
}

// NewService returns the editing service over st. paris is the zone of the provisional title of
// an image (capture.LoadParis); logger receives the item ids and member names, never a value.
func NewService(st Store, paris *time.Location, logger *slog.Logger) *Service {
	return &Service{store: st, paris: paris, logger: logger}
}
