package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// MaxPassages is the most things done to the passages of its fiche that an item keeps: a technical bound.
const MaxPassages = 500

// ErrTooManyPassages is returned by EditItem for one passage more than MaxPassages.
var ErrTooManyPassages = errors.New("too many passages")

// readPassages reads items.passages, nil without any.
func readPassages(raw sql.Null[string]) ([]fiche.Passage, error) {
	if !raw.Valid {
		return nil, nil
	}
	var passages []fiche.Passage
	if err := json.Unmarshal([]byte(raw.V), &passages); err != nil {
		// The error of the decoding may hold a word of the user.
		return nil, errors.New("read passages: malformed")
	}
	return passages, nil
}

// planPassages returns the passages of item after edit, in the order of their last write, and whether they
// change (RG-164). The removal comes first, one of an unknown id changing nothing. A passage replaces the one
// of its id, and becomes the last, unless it is the same word for word: a write sent twice is one. One that
// says what Hippo wrote removes the one of its id. A body that removes and writes the same id, sent twice, is one
// write too. A removal written on a fiche replaced meanwhile is taken and
// not kept: it holds no word of the user, and what it was about is gone.
func planPassages(item Item, edit ItemEdit) (passages []fiche.Passage, change bool, err error) {
	passages = item.Passages
	without := func(id string) {
		if i := slices.IndexFunc(passages, func(p fiche.Passage) bool { return p.ID == id }); i >= 0 {
			passages, change = slices.Delete(slices.Clone(passages), i, i+1), true
		}
	}
	written := edit.Passage
	isThere := written != nil && slices.ContainsFunc(passages, written.Same)
	if id := edit.RemovedPassage; id != nil && (!isThere || *id != written.ID) {
		without(*id)
	}
	switch {
	case written == nil, isThere:
		return passages, change, nil
	case written.Change == fiche.Removed && (item.AnalyzedAt == nil || !item.AnalyzedAt.Equal(written.AnalyzedAt)):
		return passages, change, nil
	case written.SaysHippo():
		without(written.ID)
		return passages, change, nil
	}
	without(written.ID)
	if len(passages) >= MaxPassages {
		return nil, false, ErrTooManyPassages
	}
	return append(slices.Clone(passages), *written), true, nil
}

// rewritePassages writes again the passages of an item whose fiche was just replaced, once change changed
// them, nil for none: where each has its place may differ (RG-165). An item without passages is left alone.
func rewritePassages(ctx context.Context, tx *sql.Tx, userID, itemID string, change func([]fiche.Passage) []fiche.Passage) error {
	var raw sql.Null[string]
	if err := tx.QueryRowContext(ctx, `SELECT passages FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&raw); err != nil {
		return fmt.Errorf("rewrite passages: %w", err)
	}
	passages, err := readPassages(raw)
	if err != nil || len(passages) == 0 {
		return err
	}
	if change != nil {
		passages = change(passages)
	}
	return writePassages(ctx, tx, userID, itemID, passages)
}

// dropRemovals leaves the removals out: an analysis brings back what its user removed (RG-165).
func dropRemovals(passages []fiche.Passage) []fiche.Passage {
	return slices.DeleteFunc(passages, func(p fiche.Passage) bool { return p.Change == fiche.Removed })
}

// writePassages is the only writer of items.passages and items.shown_text, the text of the fiche as its user
// reads it (design D5); it is called once the fiche and its date are written. Both are NULL without any
// passage: the search then reads the text of Hippo. The words of the user go nowhere else: nothing that
// prepares what leaves for an AI service or the web reads these columns (RG-12).
func writePassages(ctx context.Context, tx *sql.Tx, userID, itemID string, passages []fiche.Passage) error {
	var list, text sql.Null[string]
	if len(passages) > 0 {
		var ficheJSON, analyzedAt sql.Null[string]
		if err := tx.QueryRowContext(ctx,
			`SELECT fiche_json, analyzed_at FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&ficheJSON, &analyzedAt); err != nil {
			return fmt.Errorf("write passages: %w", err)
		}
		var at time.Time
		if analyzedAt.Valid {
			var err error
			if at, err = parseTime(analyzedAt.V); err != nil {
				return fmt.Errorf("write passages: %w", err)
			}
		}
		shown, err := fiche.Show(json.RawMessage(ficheJSON.V), at, passages)
		if err != nil {
			return fmt.Errorf("write passages: %w", err)
		}
		if text.V, err = shown.SearchText(); err != nil {
			return fmt.Errorf("write passages: %w", err)
		}
		raw, err := json.Marshal(passages)
		if err != nil {
			return fmt.Errorf("write passages: %w", err)
		}
		list.V, list.Valid, text.Valid = string(raw), true, true
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET passages = ?, shown_text = ? WHERE user_id = ? AND id = ?`, list, text, userID, itemID); err != nil {
		return fmt.Errorf("write passages: %w", err)
	}
	return nil
}
