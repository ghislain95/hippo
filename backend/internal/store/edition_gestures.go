package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// The swipe setting of the editions (RG-134, edition-redesign design D2, D13): one row for a user who
// changed it, none for the defaults. Not synced: the app reads it after each sync.

// The actions of a side of a swipe on an event of an edition (RG-134).
const (
	GestureRead    = "read"    // read, or unread when it is read
	GestureKeep    = "keep"    // keep the article proposed, or undo it (RG-125)
	GestureFollow  = "follow"  // follow, or stop (RG-128)
	GestureDismiss = "dismiss" // « Pas pour moi » (RG-133)
	GestureNone    = "none"    // the side does not move
)

// EditionGestures is the action of each side of a swipe, one of the Gesture constants.
type EditionGestures struct {
	Right, Left string
}

// DefaultEditionGestures returns the setting of a user who never changed it (RG-134).
func DefaultEditionGestures() EditionGestures {
	return EditionGestures{Right: GestureRead, Left: GestureDismiss}
}

// EditionGestures returns the swipe setting of userID, DefaultEditionGestures() when the user never
// changed it.
func (s *Store) EditionGestures(ctx context.Context, userID string) (EditionGestures, error) {
	var g EditionGestures
	err := s.db.QueryRowContext(ctx, `SELECT right_action, left_action FROM edition_gestures WHERE user_id = ?`, userID).
		Scan(&g.Right, &g.Left)
	if errors.Is(err, sql.ErrNoRows) {
		return DefaultEditionGestures(), nil
	}
	if err != nil {
		return EditionGestures{}, fmt.Errorf("read edition gestures: %w", err)
	}
	return g, nil
}

// SetEditionGestures replaces the swipe setting of userID, in one statement, and returns it as
// stored. An action that is not one of the Gesture constants is refused by the database.
func (s *Store) SetEditionGestures(ctx context.Context, userID string, g EditionGestures) (EditionGestures, error) {
	var stored EditionGestures
	if err := s.db.QueryRowContext(ctx,
		`INSERT INTO edition_gestures (user_id, right_action, left_action) VALUES (?, ?, ?)
		 ON CONFLICT (user_id) DO UPDATE SET right_action = excluded.right_action, left_action = excluded.left_action
		 RETURNING right_action, left_action`,
		userID, g.Right, g.Left).Scan(&stored.Right, &stored.Left); err != nil {
		return EditionGestures{}, fmt.Errorf("set edition gestures: %w", err)
	}
	return stored, nil
}
