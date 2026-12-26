package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file writes what an analysis asks for the capture note of its item, in the transaction of the
// analysis, and takes away what a new note no longer asks (RG-158, capture-note design D16, D17). What
// answers a request is in request_answers.go.

// WebFresh is the age up to which what a search of the web found is not searched again (RG-143, RG-158).
const WebFresh = 30 * 24 * time.Hour

// NoteAsk is a request that an answer draws from the capture note of its item.
type NoteAsk struct {
	Kind string // RequestWeb or RequestCompare
	// Passage is the part of the note that asks, found without AI, and Asked the question to search, or the
	// words to compare with, as the AI words them.
	Passage, Asked string
	// Refused tells that Asked may not leave, or that the item has nothing to answer it from.
	Refused bool
}

// asksOf are the requests of a that i may keep, and whether its requests change at all: not when a answers
// another capture note, whose question may hold a word erased since, nor for an item made private
// meanwhile, which would wait for a search that never leaves (RG-12, RG-14).
func (i lockedItem) asksOf(target resultTarget, a Analysis) (asks []NoteAsk, change bool) {
	if i.private || i.kind == "note" || i.readAnotherNote(target, a) || len(a.Asks) > 0 && !i.isCheckedNote(a) {
		return nil, false
	}
	return a.Asks, true
}

// writeAsks replaces inside tx what the capture note of the item itemID of userID asks by asks, at most one
// of each kind, and returns the kinds that the item now asks, sent or not. An answer stays beside a new
// request until another one replaces it. The revision of the item is its caller's.
func writeAsks(ctx context.Context, tx *sql.Tx, userID, itemID string, asks []NoteAsk, now time.Time) (kept []string, err error) {
	for _, kind := range []string{RequestWeb, RequestCompare} {
		i := slices.IndexFunc(asks, func(ask NoteAsk) bool { return ask.Kind == kind })
		if i < 0 {
			if err := cancelRequest(ctx, tx, userID, itemID, kind, now); err != nil {
				return nil, err
			}
			continue
		}
		state, err := writeAsk(ctx, tx, userID, itemID, asks[i], now)
		if err != nil {
			return nil, err
		}
		if state != RequestRemoved {
			kept = append(kept, kind)
		}
	}
	return kept, nil
}

// writeAsk writes ask inside tx and returns the state of the request. One whose answer the user removed
// stays so while the note asks with the same words; a search answered WebFresh ago at most is not paid
// again for the same words. A comparison is: the fiche has just changed.
func writeAsk(ctx context.Context, tx *sql.Tx, userID, itemID string, ask NoteAsk, now time.Time) (string, error) {
	var (
		state                                         string
		passage, answeredPassage, answered, answeredA sql.Null[string]
	)
	err := tx.QueryRowContext(ctx,
		`SELECT state, passage, answered_passage, answered_asked, answered_at FROM item_requests WHERE user_id = ? AND item_id = ? AND kind = ?`,
		userID, itemID, ask.Kind).Scan(&state, &passage, &answeredPassage, &answered, &answeredA)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return "", fmt.Errorf("read a request of item %s: %w", itemID, err)
	}
	if state == RequestRemoved && sameWords(passage, ask.Passage) {
		return RequestRemoved, nil
	}
	next := RequestWaiting
	if ask.Refused {
		next = RequestNotSent
	}
	if sameWords(answeredPassage, ask.Passage) {
		// Written as it was answered, so that a removal lasts whatever the case of its words became.
		ask.Passage = answeredPassage.V
		at, err := parseTime(answeredA.V)
		if err != nil {
			return "", fmt.Errorf("read a request of item %s: answered_at: %w", itemID, err)
		}
		if ask.Kind == RequestWeb && !now.After(at.Add(WebFresh)) {
			next, ask.Asked = RequestAnswered, answered.V
		}
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO item_requests (user_id, item_id, kind, passage, asked, state, state_at) VALUES (?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT (item_id, kind) DO UPDATE SET passage = excluded.passage, asked = excluded.asked, state = excluded.state,
		   state_at = CASE WHEN state = '`+RequestAnswered+`' AND excluded.state = '`+RequestAnswered+`' THEN state_at ELSE excluded.state_at END
		 WHERE user_id = excluded.user_id`,
		userID, itemID, ask.Kind, ask.Passage, ask.Asked, next, now.UTC().Format(TimeLayout)); err != nil {
		return "", fmt.Errorf("write a request of item %s: %w", itemID, err)
	}
	return next, nil
}

// sameWords tells whether stored, a passage, asks with the words of passage, whatever their case.
func sameWords(stored sql.Null[string], passage string) bool {
	return stored.Valid && naming.CategoryKey(stored.V) == naming.CategoryKey(passage)
}

// cancelRequest cancels inside tx the request of kind of the item itemID of userID, which its analysis no
// longer makes: one without answer goes, a removal aside, and one that waits beside its answer waits no
// more.
func cancelRequest(ctx context.Context, tx *sql.Tx, userID, itemID, kind string, now time.Time) error {
	if _, err := tx.ExecContext(ctx,
		`DELETE FROM item_requests WHERE user_id = ? AND item_id = ? AND kind = ? AND answered_at IS NULL AND state <> '`+RequestRemoved+`'`,
		userID, itemID, kind); err != nil {
		return fmt.Errorf("cancel a request of item %s: %w", itemID, err)
	}
	if _, err := tx.ExecContext(ctx, backToAnswer+` AND kind = ?`, now.UTC().Format(TimeLayout), userID, itemID, kind); err != nil {
		return fmt.Errorf("cancel a request of item %s: %w", itemID, err)
	}
	return nil
}

// leaveRequests takes away inside tx each request of item whose note changed, but those that stillAsks tells
// the new note makes: one without answer goes, a removal too, and an answer stays, that nothing asks any more.
// The revision of the item is its caller's.
func leaveRequests(ctx context.Context, tx *sql.Tx, item Item, stillAsks func(kind, passage string) bool, now time.Time) error {
	passages, err := passagesOf(ctx, tx, item.UserID, item.ID)
	if err != nil {
		return err
	}
	for kind, passage := range passages {
		if stillAsks(kind, passage) {
			continue
		}
		if _, err := tx.ExecContext(ctx, `DELETE FROM item_requests WHERE user_id = ? AND item_id = ? AND kind = ? AND answered_at IS NULL`,
			item.UserID, item.ID, kind); err != nil {
			return fmt.Errorf("leave a request of item %s: %w", item.ID, err)
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE item_requests SET passage = NULL, asked = NULL, state_at = CASE state WHEN '`+RequestAnswered+`' THEN state_at ELSE ? END,
			        state = '`+RequestAnswered+`' WHERE user_id = ? AND item_id = ? AND kind = ?`,
			now.UTC().Format(TimeLayout), item.UserID, item.ID, kind); err != nil {
			return fmt.Errorf("leave a request of item %s: %w", item.ID, err)
		}
	}
	return nil
}

// passagesOf are the passages of the requests that the note of the item itemID of userID makes, by kind.
func passagesOf(ctx context.Context, tx *sql.Tx, userID, itemID string) (map[string]string, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT kind, passage FROM item_requests WHERE user_id = ? AND item_id = ? AND passage IS NOT NULL`, userID, itemID)
	if err != nil {
		return nil, fmt.Errorf("read the requests of item %s: %w", itemID, err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	passages := map[string]string{}
	for rows.Next() {
		var kind, passage string
		if err := rows.Scan(&kind, &passage); err != nil {
			return nil, fmt.Errorf("read the requests of item %s: %w", itemID, err)
		}
		passages[kind] = passage
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read the requests of item %s: %w", itemID, err)
	}
	return passages, nil
}
