package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"time"
)

// This file keeps the queue of the requests that capture notes make (RG-158, capture-note design D18), a
// query so that a restart loses nothing, and reads a request again before its call leaves, then before its
// answer is written.

// AskedRequest is a request of a capture note that waits, as its call was built from it.
type AskedRequest struct {
	Kind string   // RequestWeb or RequestCompare
	Item Compared // the item whose note asks, with the analysis that made the request
	// Passage is the part of the note that asks, and Asked the question, or the words to compare with.
	Passage, Asked string
	// Since is when its state began: with the same words, a request made again is another one.
	Since time.Time
}

// ErrRequestLeft: the request of the capture note waits for no answer any more, or for another one.
var ErrRequestLeft = errors.New("request of a capture note that waits no more")

func (r AskedRequest) of(kind string, item Compared) bool {
	return r.Kind == kind && r.Item.ID == item.ID && r.Item.AnalyzedAt.Equal(item.AnalyzedAt)
}

// RequestWithdrawn tells whether err says that a request of a capture note, or a fiche to compare for it,
// changed since it was read, rather than a failure of the database.
func RequestWithdrawn(err error) bool {
	return slices.ContainsFunc([]error{ErrNotFound, ErrPrivate, ErrLinkOnly, ErrAnalyzedAgain, ErrRequestLeft, ErrWebAsksOther},
		func(refusal error) bool { return errors.Is(err, refusal) })
}

// AskedSearch is a request to search the web, with its item as the call is built: its question is that of the
// request.
type AskedSearch struct {
	Request AskedRequest
	Item    WebItem
}

// askedFrom reads the requests of a kind that wait for their answer, of a user (RG-90): those of the public
// items whose fiche is that of their last analysis.
const askedFrom = ` FROM item_requests r CROSS JOIN items ON items.id = r.item_id AND items.user_id = r.user_id
		  WHERE r.user_id = ? AND r.kind = ? AND r.` + isWaiting + ` AND items.kind <> 'note' AND items.fiche_json IS NOT NULL
		    AND items.analyzed_at IS NOT NULL AND items.status IN ('analyzed', 'failed') AND ` + mayLeave + `
		  ORDER BY r.state_at, r.item_id LIMIT ?`

// RequestsToSearch returns the requests of userID to search the web, limit at most, the oldest first. They
// are read once, long before the last one leaves: ReserveWebSearch reads each again.
func (s *Store) RequestsToSearch(ctx context.Context, userID string, limit int) ([]AskedSearch, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+webItemColumns+`, r.asked, r.passage, r.state_at`+askedFrom, userID, RequestWeb, limit)
	if err != nil {
		return nil, fmt.Errorf("requests to search: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var searches []AskedSearch
	for rows.Next() {
		var (
			search = AskedSearch{Request: AskedRequest{Kind: RequestWeb}}
			since  string
		)
		if search.Item, err = scanWebItem(rows, &search.Request.Passage, &since); err != nil {
			return nil, fmt.Errorf("requests to search: %w", err)
		}
		search.Request.Item = Compared{ID: search.Item.ID, AnalyzedAt: search.Item.AnalyzedAt}
		search.Request.Asked = search.Item.Question
		if search.Request.Since, err = parseTime(since); err != nil {
			return nil, fmt.Errorf("requests to search: item %s: state_at: %w", search.Item.ID, err)
		}
		searches = append(searches, search)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("requests to search: %w", err)
	}
	return searches, nil
}

// RequestsToCompare returns the requests of userID to compare a fiche with others, limit at most, the oldest
// first.
func (s *Store) RequestsToCompare(ctx context.Context, userID string, limit int) ([]AskedRequest, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT items.id, items.analyzed_at, r.passage, r.asked, r.state_at`+askedFrom, userID, RequestCompare, limit)
	if err != nil {
		return nil, fmt.Errorf("requests to compare: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var requests []AskedRequest
	for rows.Next() {
		var (
			r               = AskedRequest{Kind: RequestCompare}
			analysed, since string
		)
		if err := rows.Scan(&r.Item.ID, &analysed, &r.Passage, &r.Asked, &since); err != nil {
			return nil, fmt.Errorf("requests to compare: %w", err)
		}
		if r.Item.AnalyzedAt, err = parseTime(analysed); err != nil {
			return nil, fmt.Errorf("requests to compare: item %s: analyzed_at: %w", r.Item.ID, err)
		}
		if r.Since, err = parseTime(since); err != nil {
			return nil, fmt.Errorf("requests to compare: item %s: state_at: %w", r.Item.ID, err)
		}
		requests = append(requests, r)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("requests to compare: %w", err)
	}
	return requests, nil
}

// readAsked reads the request r of userID again inside tx, with its item, and returns the capture note. Its
// error says what keeps its call from leaving, or its answer from being written (RequestWithdrawn): what
// readCompared refuses of the item (RG-12), or a request that waits no more, that asks for something else or
// that was made again since (ErrRequestLeft). The text of a note asks nothing.
func readAsked(ctx context.Context, tx *sql.Tx, userID string, r AskedRequest) (note *string, err error) {
	if _, err := readCompared(ctx, tx, userID, r.Item); err != nil {
		return nil, err
	}
	var now sql.Null[string]
	err = tx.QueryRowContext(ctx,
		`SELECT i.user_note FROM item_requests r JOIN items i ON i.id = r.item_id AND i.user_id = r.user_id AND i.kind <> 'note'
		  WHERE r.user_id = ? AND r.item_id = ? AND r.kind = ? AND r.passage = ? AND r.asked = ? AND r.state_at = ? AND r.`+isWaiting,
		userID, r.Item.ID, r.Kind, r.Passage, r.Asked, r.Since.UTC().Format(TimeLayout)).Scan(&now)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrRequestLeft
	}
	if err != nil {
		return nil, fmt.Errorf("read a request: %w", err)
	}
	return ptr(now), nil
}
