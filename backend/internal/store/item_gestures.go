package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// The swipe setting of « À lire » (RG-137, reading-gestures design D2): one row for a user who
// changed it, none for the defaults. Apart from the setting of the editions (edition_gestures.go),
// whose actions differ. Not synced: the app reads it after each sync.

// The actions of a side of a swipe on a card of « À lire » (RG-137).
const (
	ItemGestureRead     = "read"     // read, or unread when it is read (RG-75)
	ItemGesturePin      = "pin"      // pin, or unpin when it is pinned (RG-77)
	ItemGestureAnnotate = "annotate" // open the annotations (RG-78)
	ItemGestureCorrect  = "correct"  // open the correction of the type, the category and the tags (RG-60)
	ItemGestureNone     = "none"     // the side does not move
)

// ItemGestures is the action of each side of a swipe on a card of « À lire », one of the
// ItemGesture constants.
type ItemGestures struct {
	Right, Left string
}

// DefaultItemGestures returns the setting of a user who never changed it (RG-137).
func DefaultItemGestures() ItemGestures {
	return ItemGestures{Right: ItemGestureRead, Left: ItemGesturePin}
}

// ItemGestures returns the swipe setting of « À lire » of userID, DefaultItemGestures() when the
// user never changed it.
func (s *Store) ItemGestures(ctx context.Context, userID string) (ItemGestures, error) {
	var g ItemGestures
	err := s.db.QueryRowContext(ctx, `SELECT right_action, left_action FROM item_gestures WHERE user_id = ?`, userID).
		Scan(&g.Right, &g.Left)
	if errors.Is(err, sql.ErrNoRows) {
		return DefaultItemGestures(), nil
	}
	if err != nil {
		return ItemGestures{}, fmt.Errorf("read item gestures: %w", err)
	}
	return g, nil
}

// SetItemGestures replaces the swipe setting of « À lire » of userID, in one statement, and returns
// it as stored. An action that is not one of the ItemGesture constants is refused by the database.
func (s *Store) SetItemGestures(ctx context.Context, userID string, g ItemGestures) (ItemGestures, error) {
	var stored ItemGestures
	if err := s.db.QueryRowContext(ctx,
		`INSERT INTO item_gestures (user_id, right_action, left_action) VALUES (?, ?, ?)
		 ON CONFLICT (user_id) DO UPDATE SET right_action = excluded.right_action, left_action = excluded.left_action
		 RETURNING right_action, left_action`,
		userID, g.Right, g.Left).Scan(&stored.Right, &stored.Left); err != nil {
		return ItemGestures{}, fmt.Errorf("set item gestures: %w", err)
	}
	return stored, nil
}
