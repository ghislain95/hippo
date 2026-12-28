package store

import (
	"context"
	"database/sql"
	"fmt"
	"slices"
	"strings"
)

// This file keeps the two titles of an item (RG-163, ADR-0060, item-title design D1 to D3). items.title is
// the title shown, that the lists, the search, the sync and the export read; items.given_title is the one
// Hippo gave, while the user has their own, NULL otherwise: it is not NULL if and only if user_edited holds
// editedTitle.

// hippoTitle is the title that Hippo gave to a row of items. Every read of a title that prepares what leaves
// for an AI service or the web, that judges it or that Hippo writes back, reads this expression, never title
// alone: the title of the user never leaves (RG-12, RG-92).
const hippoTitle = `COALESCE(given_title, title)`

// setHippoTitle is the SET fragment that writes a title of Hippo, that of the extraction, of an analysis or of
// a changed note, the only one to do it: beside the title of the user when there is one. Its arguments are the
// title, NULL to keep the current one, twice.
const setHippoTitle = `title = CASE WHEN given_title IS NULL THEN COALESCE(?, title) ELSE title END,
	given_title = CASE WHEN given_title IS NOT NULL THEN COALESCE(?, given_title) END, `

// titleChange is what an edit does to the title shown, once setHippoTitle has written that of a changed note.
type titleChange int

const (
	titleKept   titleChange = iota
	titleByUser             // the user gives their own
	titleBack               // Hippo's is put back
)

// planTitle compares title, that of an edit, with those of item, hippo being the one that the changed note
// gives, nil for none. A title that says what Hippo's does is Hippo's, even when both already say the same.
func planTitle(item Item, title Change[string], hippo *string) titleChange {
	given, shown := item.Title, item.Title
	if item.GivenTitle != nil {
		given = *item.GivenTitle
	}
	if hippo != nil {
		given = *hippo
	}
	if item.GivenTitle == nil {
		shown = given
	}
	switch {
	case !title.Set:
		return titleKept
	case title.Value == nil || sameTitle(*title.Value, given):
		if item.GivenTitle == nil {
			return titleKept
		}
		return titleBack
	case sameTitle(*title.Value, shown):
		return titleKept
	default:
		return titleByUser
	}
}

// writeTitle writes change on the item itemID of userID inside tx, title being the one of the user. The
// caller writes user_edited in the same transaction.
func writeTitle(ctx context.Context, tx *sql.Tx, userID, itemID string, change titleChange, title *string) error {
	var err error
	switch change {
	case titleByUser:
		_, err = tx.ExecContext(ctx,
			`UPDATE items SET title = ?, given_title = COALESCE(given_title, title) WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			title, userID, itemID)
	case titleBack:
		_, err = tx.ExecContext(ctx,
			`UPDATE items SET title = given_title, given_title = NULL
			 WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND given_title IS NOT NULL`, userID, itemID)
	case titleKept:
	}
	if err != nil {
		return fmt.Errorf("write title: %w", err)
	}
	return nil
}

// sameTitle tells whether two titles hold the same words: that of a user is cleaned, and one of Hippo may
// hold several spaces in a row, that nobody sees.
func sameTitle(a, b string) bool { return slices.Equal(strings.Fields(a), strings.Fields(b)) }
