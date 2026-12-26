package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

// This file writes what became of a request of a capture note: its answer, that nothing was found, or that
// it waits for the money (RG-158, capture-note design D18 to D20). Each write reads the request and the
// items again first: an item made private, deleted or analysed again meanwhile gets and gives nothing
// (RG-12, RG-79), and neither does a request that left with its words. Nothing of the item moves but its
// revision, so that the sync brings it again, and what the search reads of the web (RG-37, RG-70, RG-95).

// Bounds of a requested comparison (RG-158).
const (
	MaxComparedRows = 5
	MaxAspect       = 40  // characters of the name of a point
	MaxComparedSide = 150 // characters of what a fiche says of it
)

// AnswerOrigin is what wrote an answer (RG-64).
type AnswerOrigin struct {
	Model         string
	PromptVersion int
}

func (o AnswerOrigin) valid() error {
	if o.Model == "" || o.PromptVersion < 1 {
		return errors.New("the model and the prompt version are required")
	}
	return nil
}

// ComparedWith is what a comparison says of the item that asks and of another one, Other.
type ComparedWith struct {
	Other Compared // with the analysis whose fiche was sent
	Rows  []ComparedRow
}

func (c ComparedWith) valid() error {
	if c.Other.ID == "" || len(c.Rows) == 0 || len(c.Rows) > MaxComparedRows {
		return errors.New("a fiche without rows, or with too many")
	}
	if !slices.ContainsFunc(c.Rows, func(row ComparedRow) bool { return row.Here != "" && row.Other != "" }) {
		return errors.New("a fiche that nothing is set against")
	}
	for _, row := range c.Rows {
		if row.Aspect == "" || row.Here == "" && row.Other == "" {
			return errors.New("a row without a point, or that says nothing")
		}
		for _, text := range []struct {
			value   string
			longest int
		}{{row.Aspect, MaxAspect}, {row.Here, MaxComparedSide}, {row.Other, MaxComparedSide}} {
			if !utf8.ValidString(text.value) || strings.TrimSpace(text.value) != text.value || strings.ContainsFunc(text.value, breaksLine) ||
				utf8.RuneCountInString(text.value) > text.longest {
				return errors.New("a row out of its bounds")
			}
		}
	}
	return nil
}

// AnswerSearch writes the sentences found for the request r of userID to search the web, dated by the clock
// of the store, in place of its former answer; without any, the request found nothing, and its former answer
// stays. Written is false when the request was withdrawn since it was read: nothing is.
func (s *Store) AnswerSearch(ctx context.Context, userID string, r AskedRequest, sentences []WebSentence, by AnswerOrigin) (written bool, err error) {
	if len(sentences) == 0 {
		return s.EndRequest(ctx, userID, r, RequestNothing)
	}
	found := WebResult{ItemID: r.Item.ID, AnalyzedAt: r.Item.AnalyzedAt, Sentences: sentences, Model: by.Model, PromptVersion: by.PromptVersion}
	if err := found.valid(); err != nil {
		return false, fmt.Errorf("answer a search: %w", err)
	}
	stored, err := json.Marshal(storedSupplement{sentences})
	if err != nil {
		return false, fmt.Errorf("answer a search: %w", err)
	}
	written, err = s.onRequest(ctx, userID, r, func(tx *sql.Tx, now time.Time) (bool, error) {
		if err := writeAnswer(ctx, tx, userID, r, by, string(stored), now); err != nil {
			return false, err
		}
		return true, writeWebText(ctx, tx, userID, r.Item.ID)
	})
	if err != nil {
		return false, fmt.Errorf("answer a search: %w", err)
	}
	return written, nil
}

// AnswerComparison writes the fiches compared for the request r of userID, MaxCandidates at most and at least
// one, in their order, in place of those of its former answer. One whose item was made private, deleted or
// analysed again since it was read is left out; when all were, or when the request was withdrawn, nothing is
// written: a request that still waits looks for its fiches again.
func (s *Store) AnswerComparison(ctx context.Context, userID string, r AskedRequest, fiches []ComparedWith, by AnswerOrigin) (written bool, err error) {
	if len(fiches) == 0 || len(fiches) > MaxCandidates {
		return false, errors.New("answer a comparison: a number of fiches out of its bounds")
	}
	if err := by.valid(); err != nil {
		return false, fmt.Errorf("answer a comparison: %w", err)
	}
	for _, fiche := range fiches {
		if err := fiche.valid(); err != nil {
			return false, fmt.Errorf("answer a comparison: %w", err)
		}
	}
	written, err = s.onRequest(ctx, userID, r, func(tx *sql.Tx, now time.Time) (bool, error) {
		var kept []ComparedWith
		for _, fiche := range fiches {
			switch _, err := readCompared(ctx, tx, userID, fiche.Other); {
			case RequestWithdrawn(err):
			case err != nil:
				return false, err
			default:
				kept = append(kept, fiche)
			}
		}
		if len(kept) == 0 {
			return false, nil
		}
		if err := writeCompared(ctx, tx, userID, r.Item.ID, kept); err != nil {
			return false, err
		}
		return true, writeAnswer(ctx, tx, userID, r, by, nil, now)
	})
	if err != nil {
		return false, fmt.Errorf("answer a comparison: %w", err)
	}
	return written, nil
}

// writeCompared replaces inside tx the fiches compared with that of the item itemID of userID.
func writeCompared(ctx context.Context, tx *sql.Tx, userID, itemID string, fiches []ComparedWith) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM compared_fiches WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
		return fmt.Errorf("replace the fiches compared with item %s: %w", itemID, err)
	}
	for position, fiche := range fiches {
		rows, err := json.Marshal(fiche.Rows)
		if err != nil {
			return err
		}
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO compared_fiches (user_id, item_id, other_id, position, aspects) VALUES (?, ?, ?, ?, ?)`,
			userID, itemID, fiche.Other.ID, position, string(rows)); err != nil {
			return fmt.Errorf("write a fiche compared with item %s: %w", itemID, err)
		}
	}
	return nil
}

// writeAnswer makes r answered inside tx, with its sentences as stored, nil for a comparison.
func writeAnswer(ctx context.Context, tx *sql.Tx, userID string, r AskedRequest, by AnswerOrigin, sentences any, now time.Time) error {
	date := now.UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE item_requests SET state = '`+RequestAnswered+`', state_at = ?, answered_passage = passage, answered_asked = asked,
		        answered_at = ?, model = ?, prompt_version = ?, sentences = ?
		 WHERE user_id = ? AND item_id = ? AND kind = ?`,
		date, date, by.Model, by.PromptVersion, sentences, userID, r.Item.ID, r.Kind); err != nil {
		return fmt.Errorf("answer a request of item %s: %w", r.Item.ID, err)
	}
	return nil
}

// EndRequest ends the request r of userID without an answer, for the reason state, RequestNothing,
// RequestNoFiche or RequestNotSent: a former answer stays. Written is false when the request was withdrawn
// since it was read.
func (s *Store) EndRequest(ctx context.Context, userID string, r AskedRequest, state string) (written bool, err error) {
	if !slices.Contains([]string{RequestNothing, RequestNoFiche, RequestNotSent}, state) {
		return false, errors.New("end a request: a state that ends none")
	}
	written, err = s.onRequest(ctx, userID, r, func(tx *sql.Tx, now time.Time) (bool, error) {
		return setRequestState(ctx, tx, userID, r, state, now, now)
	})
	if err != nil {
		return false, fmt.Errorf("end a request: %w", err)
	}
	return written, nil
}

// PostponeRequest says that the request r of userID waits for the money: the budget, or the cap of the web,
// would not hold its call (RG-81). It is written once a month, month being the start of the present one, so
// that the follow-ups of a month bring its item in one sync.
func (s *Store) PostponeRequest(ctx context.Context, userID string, r AskedRequest, month time.Time) (written bool, err error) {
	written, err = s.onRequest(ctx, userID, r, func(tx *sql.Tx, now time.Time) (bool, error) {
		return setRequestState(ctx, tx, userID, r, RequestPostponed, now, month)
	})
	if err != nil {
		return false, fmt.Errorf("postpone a request: %w", err)
	}
	return written, nil
}

// setRequestState gives r its state inside tx, and tells whether it does: not when r has had it since the
// time since.
func setRequestState(ctx context.Context, tx *sql.Tx, userID string, r AskedRequest, state string, now, since time.Time) (bool, error) {
	result, err := tx.ExecContext(ctx,
		`UPDATE item_requests SET state = ?1, state_at = ?2
		  WHERE user_id = ?3 AND item_id = ?4 AND kind = ?5 AND (state <> ?1 OR state_at < ?6)`,
		state, now.UTC().Format(TimeLayout), userID, r.Item.ID, r.Kind, since.UTC().Format(TimeLayout))
	if err != nil {
		return false, fmt.Errorf("write a request of item %s: %w", r.Item.ID, err)
	}
	n, err := result.RowsAffected()
	return n > 0, err
}

// onRequest runs write on the request r of userID, read again just before in the same transaction, and gives
// its item a revision. Written is what write tells, false when the request was withdrawn since r was read.
func (s *Store) onRequest(ctx context.Context, userID string, r AskedRequest, write func(tx *sql.Tx, now time.Time) (bool, error)) (written bool, err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if _, err := readAsked(ctx, tx, userID, r); RequestWithdrawn(err) {
		return false, nil
	} else if err != nil {
		return false, err
	}
	now := s.now()
	if written, err := write(tx, now); err != nil || !written {
		return false, err
	}
	if err := advanceItems(ctx, tx, userID, []string{r.Item.ID}, now); err != nil {
		return false, err
	}
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return true, nil
}

// askAgain makes the requests of userID whose comparison with the item otherID, just made private inside tx,
// left in the last 24 hours wait anew, and returns their items, whose revision is its caller's: an answer
// that holds something of it is that of another request, even once it is public again (RG-12).
func askAgain(ctx context.Context, tx *sql.Tx, userID, otherID string, now time.Time) ([]string, error) {
	rows, err := tx.QueryContext(ctx,
		`UPDATE item_requests SET state_at = ?
		  WHERE user_id = ? AND kind = '`+RequestCompare+`' AND `+isWaiting+` AND EXISTS (
		        SELECT 1 FROM comparison_calls c
		         WHERE c.user_id = item_requests.user_id AND c.item_id = item_requests.item_id AND c.other_id = ? AND c.asked = 1
		           AND c.created_at > ?)
		 RETURNING item_id`,
		now.UTC().Format(TimeLayout), userID, otherID, now.Add(-24*time.Hour).UTC().Format(TimeLayout))
	if err != nil {
		return nil, fmt.Errorf("ask again without item %s: %w", otherID, err)
	}
	defer func() { _ = rows.Close() }() // rows.Err below reports what matters
	var items []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("ask again without item %s: %w", otherID, err)
		}
		items = append(items, id)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("ask again without item %s: %w", otherID, err)
	}
	return items, nil
}
