package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

// This file keeps what the capture note of an item asks Hippo to search on the web or to compare with other
// fiches, with the answers (E7-06, RG-158, capture-note design D15, D17): a row of item_requests of each
// kind at most, and a row of compared_fiches for each fiche of a comparison. They are apart from the web_*
// columns, whose rules are those of what Hippo looks for by itself. Every change gives the item a revision,
// so that the sync brings it again.

// Kinds of a request (item_requests.kind).
const (
	RequestWeb     = "web"
	RequestCompare = "compare"
)

// States of a request (item_requests.state).
const (
	RequestWaiting   = "waiting"
	RequestPostponed = "postponed" // it waits for the budget, or for the cap of the web
	RequestNothing   = "nothing"
	RequestNoFiche   = "no_fiche"
	RequestNotSent   = "not_sent"
	RequestAnswered  = "answered"
	RequestRemoved   = "removed" // its answer was removed by the user, and the note still asks with the same words
)

// NoteRequest is a request of a capture note, with its last answer (Item.requests).
type NoteRequest struct {
	Kind, State string
	StateAt     time.Time // when the state began
	// Asked is the question to search or the words to compare with, nil once the note no longer asks.
	Asked  *string
	Answer *RequestAnswer // nil without any
}

// RequestAnswer is what was found or compared for a request.
type RequestAnswer struct {
	Asked      string // what this answer answers: a new request may wait beside it
	AnsweredAt time.Time
	Sentences  []WebSentence // of a search
	Compared   []FicheRows   // of a comparison, in the order it gave them
}

// FicheRows is another fiche of the user set beside that of the item. Title is that of its item now.
type FicheRows struct {
	ItemID, Title string
	Rows          []ComparedRow
}

// ComparedRow is what each of two fiches says of the same point, "" for nothing. Its members are those
// stored.
type ComparedRow struct {
	Aspect string `json:"aspect"`
	Here   string `json:"here"`
	Other  string `json:"other"`
}

// loadRequests reads the requests of items in bulk and sets them on each item, the search first. An item
// without any keeps nil.
func loadRequests(ctx context.Context, db querier, userID string, items []Item) error {
	return inChunks(userID, items, func(in string, args []any, index map[string]int) error {
		requests, err := bulkRequests(ctx, db, in, args)
		for itemID, of := range requests {
			items[index[itemID]].Requests = of
		}
		return err
	})
}

// requestsSelect reads the requests told of the items of in, a list of placeholders bound to the arguments
// after the user (RG-90): a removed answer is not told.
func requestsSelect(in string) string {
	return `SELECT item_id, kind, state, state_at, asked, answered_asked, answered_at, sentences FROM item_requests
		 WHERE user_id = ? AND item_id IN ` + in + ` AND state <> '` + RequestRemoved + `' ORDER BY item_id, kind DESC`
}

// comparedSelect reads the fiches compared with the items of in, as requestsSelect. CROSS JOIN keeps SQLite
// from reading every item of the user first.
func comparedSelect(in string) string {
	return `SELECT c.item_id, c.other_id, c.aspects, i.title
		   FROM compared_fiches c CROSS JOIN items i ON i.id = c.other_id AND i.user_id = c.user_id AND i.deleted_at IS NULL
		  WHERE c.user_id = ? AND c.item_id IN ` + in + ` ORDER BY c.item_id, c.position`
}

// bulkRequests returns the requests of each item of in, a list of placeholders bound to args after the user:
// the search, then the comparison. It reads the fiches compared when an item has some.
func bulkRequests(ctx context.Context, db querier, in string, args []any) (map[string][]NoteRequest, error) {
	rows, err := db.QueryContext(ctx, requestsSelect(in), args...)
	if err != nil {
		return nil, fmt.Errorf("list requests: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	requests, comparisons := map[string][]NoteRequest{}, map[string]*RequestAnswer{}
	for rows.Next() {
		itemID, r, err := scanRequest(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("list requests: %w", err)
		}
		requests[itemID] = append(requests[itemID], r)
		if r.Kind == RequestCompare && r.Answer != nil {
			comparisons[itemID] = r.Answer
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list requests: %w", err)
	}
	if len(comparisons) == 0 {
		return requests, nil
	}
	return requests, bulkCompared(ctx, db, in, args, comparisons)
}

func scanRequest(scan func(dest ...any) error) (itemID string, r NoteRequest, err error) {
	var (
		stateAt                                 string
		asked, answered, answeredAt, supplement sql.Null[string]
	)
	if err := scan(&itemID, &r.Kind, &r.State, &stateAt, &asked, &answered, &answeredAt, &supplement); err != nil {
		return "", NoteRequest{}, err
	}
	if r.StateAt, err = parseTime(stateAt); err != nil {
		return "", NoteRequest{}, fmt.Errorf("item %s: state_at: %w", itemID, err)
	}
	r.Asked = ptr(asked)
	if !answeredAt.Valid {
		return itemID, r, nil
	}
	r.Answer = &RequestAnswer{Asked: answered.V}
	if r.Answer.AnsweredAt, err = parseTime(answeredAt.V); err != nil {
		return "", NoteRequest{}, fmt.Errorf("item %s: answered_at: %w", itemID, err)
	}
	if r.Answer.Sentences, err = storedSentences(supplement); err != nil {
		return "", NoteRequest{}, fmt.Errorf("item %s: sentences: %w", itemID, err)
	}
	return itemID, r, nil
}

// bulkCompared adds to the answer of each item, by its id, the fiches it was compared with.
func bulkCompared(ctx context.Context, db querier, in string, args []any, answers map[string]*RequestAnswer) error {
	rows, err := db.QueryContext(ctx, comparedSelect(in), args...)
	if err != nil {
		return fmt.Errorf("list compared fiches: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var (
			itemID, aspects string
			fiche           FicheRows
		)
		if err := rows.Scan(&itemID, &fiche.ItemID, &aspects, &fiche.Title); err != nil {
			return fmt.Errorf("list compared fiches: %w", err)
		}
		if err := json.Unmarshal([]byte(aspects), &fiche.Rows); err != nil {
			return fmt.Errorf("list compared fiches: item %s: aspects: %w", itemID, err)
		}
		if answer := answers[itemID]; answer != nil {
			answer.Compared = append(answer.Compared, fiche)
		}
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("list compared fiches: %w", err)
	}
	return nil
}

// RemoveRequestAnswer removes the answer of answeredAt to the request of kind of the item itemID of userID,
// private or not (RG-158, capture-note design D17): one that came since the user looked is ErrNotFound, and
// stays. While the note asks with the words that were answered, the request stays
// as removed, so that no analysis asks it again; one that waits for other words stays as it is, and one that
// the note no longer makes goes with its answer. The item comes in the next sync. An answer removed already
// writes nothing. An item without answer of this kind, or an unknown kind, like an item unknown, deleted or
// another user's, is ErrNotFound (RG-90).
func (s *Store) RemoveRequestAnswer(ctx context.Context, userID, itemID, kind string, answeredAt time.Time) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("remove request answer: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	r, err := readRequest(ctx, tx, userID, itemID, kind)
	switch {
	case err != nil:
		return fmt.Errorf("remove request answer: %w", err)
	case r.state == RequestRemoved:
		return nil
	case !r.answered || !r.answeredAt.Equal(answeredAt):
		return ErrNotFound
	}
	state := r.state
	if r.sameWords || state == RequestAnswered {
		state = RequestRemoved
	}
	if kind == RequestCompare {
		if _, err := tx.ExecContext(ctx, `DELETE FROM compared_fiches WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
			return fmt.Errorf("remove request answer of item %s: %w", itemID, err)
		}
	}
	if err := dropAnswer(ctx, tx, userID, itemID, kind, r, state, s.now()); err != nil {
		return fmt.Errorf("remove request answer: %w", err)
	}
	if err := advanceItems(ctx, tx, userID, []string{itemID}, s.now()); err != nil {
		return fmt.Errorf("remove request answer: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("remove request answer: %w", err)
	}
	return nil
}

// storedRequest is what tells how a request may change.
type storedRequest struct {
	state      string
	asks       bool // the note still asks
	sameWords  bool // the note asks with the words of its answer
	answered   bool // it has an answer, of answeredAt
	answeredAt time.Time
}

// readRequest reads the request of kind of the live item itemID of userID inside tx, ErrNotFound without any.
func readRequest(ctx context.Context, tx *sql.Tx, userID, itemID, kind string) (storedRequest, error) {
	var (
		r          storedRequest
		answeredAt sql.Null[string]
	)
	err := tx.QueryRowContext(ctx,
		`SELECT r.state, r.passage IS NOT NULL, r.answered_at, r.passage IS NOT NULL AND r.passage IS r.answered_passage
		   FROM item_requests r JOIN items i ON i.id = r.item_id AND i.user_id = r.user_id AND i.deleted_at IS NULL
		  WHERE r.user_id = ? AND r.item_id = ? AND r.kind = ?`, userID, itemID, kind).
		Scan(&r.state, &r.asks, &answeredAt, &r.sameWords)
	if errors.Is(err, sql.ErrNoRows) {
		return storedRequest{}, ErrNotFound
	}
	if err != nil {
		return storedRequest{}, fmt.Errorf("read a request: %w", err)
	}
	if r.answered = answeredAt.Valid; r.answered {
		if r.answeredAt, err = parseTime(answeredAt.V); err != nil {
			return storedRequest{}, fmt.Errorf("read a request: answered_at: %w", err)
		}
	}
	return r, nil
}

// dropAnswer takes the answer of the request r away inside tx, which becomes state, or goes when the note no
// longer asks. The fiches compared and the revision of the item are its caller's.
func dropAnswer(ctx context.Context, tx *sql.Tx, userID, itemID, kind string, r storedRequest, state string, now time.Time) error {
	query := `DELETE FROM item_requests WHERE user_id = ? AND item_id = ? AND kind = ?`
	args := []any{userID, itemID, kind}
	if r.asks {
		query = `UPDATE item_requests SET state_at = CASE state WHEN ? THEN state_at ELSE ? END, state = ?, answered_passage = NULL,
			        answered_asked = NULL, answered_at = NULL, model = NULL, prompt_version = NULL, sentences = NULL
			 WHERE user_id = ? AND item_id = ? AND kind = ?`
		args = append([]any{state, now.UTC().Format(TimeLayout), state}, args...)
	}
	if _, err := tx.ExecContext(ctx, query, args...); err != nil {
		return fmt.Errorf("drop the answer of item %s: %w", itemID, err)
	}
	if kind != RequestWeb {
		return nil
	}
	return writeWebText(ctx, tx, userID, itemID)
}

// cancelWaitingRequests cancels inside tx the requests of the item itemID of userID that wait for their
// answer, the item being now private (RG-12): one without answer goes, one with a former answer keeps it,
// and asks nothing before a new analysis (RG-14). Asked again with the words of this answer, it is that of
// the answer again, so that removing it lasts as long as the note says them. The revision of the item is its
// caller's.
func cancelWaitingRequests(ctx context.Context, tx *sql.Tx, userID, itemID string, now time.Time) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM item_requests WHERE user_id = ? AND item_id = ? AND `+isWaiting+` AND answered_at IS NULL`,
		userID, itemID); err != nil {
		return fmt.Errorf("cancel the requests of item %s: %w", itemID, err)
	}
	if _, err := tx.ExecContext(ctx, backToAnswer, now.UTC().Format(TimeLayout), userID, itemID); err != nil {
		return fmt.Errorf("cancel the requests of item %s: %w", itemID, err)
	}
	return nil
}

// isWaiting is the condition of a request that waits for its answer.
const isWaiting = `state IN ('` + RequestWaiting + `', '` + RequestPostponed + `')`

// backToAnswer makes the requests of an item that wait beside a former answer those of this answer again, or
// of none when they ask otherwise: its arguments are the date, the user and the item.
const backToAnswer = `UPDATE item_requests SET passage = CASE WHEN passage = answered_passage THEN passage END,
	        asked = CASE WHEN passage = answered_passage THEN answered_asked END, state = '` + RequestAnswered + `', state_at = ?
	 WHERE user_id = ? AND item_id = ? AND answered_at IS NOT NULL AND ` + isWaiting

// leaveComparisons deletes inside tx what the item otherID of userID, just made private or deleted, gave to
// the comparisons of other items (RG-12, RG-79), and returns these items, whose revision is its caller's. A
// comparison left without any fiche has no answer any more: its request says that no public fiche speaks of
// it, unless it waits for a new one, and goes when the note no longer asks.
func leaveComparisons(ctx context.Context, tx *sql.Tx, userID, otherID string, now time.Time) ([]string, error) {
	items, err := comparedWith(ctx, tx, userID, otherID)
	if err != nil {
		return nil, err
	}
	if _, err := tx.ExecContext(ctx, `DELETE FROM compared_fiches WHERE user_id = ? AND other_id = ?`, userID, otherID); err != nil {
		return nil, fmt.Errorf("leave the comparisons of item %s: %w", otherID, err)
	}
	for _, itemID := range items {
		var left bool
		if err := tx.QueryRowContext(ctx, `SELECT EXISTS (SELECT 1 FROM compared_fiches WHERE user_id = ? AND item_id = ?)`, userID, itemID).
			Scan(&left); err != nil {
			return nil, fmt.Errorf("read the comparisons of item %s: %w", itemID, err)
		}
		if left {
			continue
		}
		r, err := readRequest(ctx, tx, userID, itemID, RequestCompare)
		if errors.Is(err, ErrNotFound) {
			continue // a row without its request, which no writer leaves, must not stop a deletion
		}
		if err != nil {
			return nil, fmt.Errorf("item %s: %w", itemID, err)
		}
		state := r.state
		if state == RequestAnswered {
			state = RequestNoFiche
		}
		if err := dropAnswer(ctx, tx, userID, itemID, RequestCompare, r, state, now); err != nil {
			return nil, err
		}
	}
	return items, nil
}

// comparedWith returns the items of userID whose comparison holds the item otherID.
func comparedWith(ctx context.Context, tx *sql.Tx, userID, otherID string) ([]string, error) {
	rows, err := tx.QueryContext(ctx, comparedWithQuery, userID, otherID)
	if err != nil {
		return nil, fmt.Errorf("read the comparisons with item %s: %w", otherID, err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var items []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("read the comparisons with item %s: %w", otherID, err)
		}
		items = append(items, id)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read the comparisons with item %s: %w", otherID, err)
	}
	return items, nil
}

const comparedWithQuery = `SELECT item_id FROM compared_fiches WHERE user_id = ? AND other_id = ? ORDER BY item_id`

// dropRequests deletes the requests of the item itemID of userID, just deleted inside tx, with their answers
// and what it gave to the comparisons of other items, which it returns: their revision is its caller's.
func dropRequests(ctx context.Context, tx *sql.Tx, userID, itemID string, now time.Time) ([]string, error) {
	for _, statement := range []string{
		`DELETE FROM compared_fiches WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM item_requests WHERE user_id = ? AND item_id = ?`,
	} {
		if _, err := tx.ExecContext(ctx, statement, userID, itemID); err != nil {
			return nil, fmt.Errorf("delete the requests of item %s: %w", itemID, err)
		}
	}
	return leaveComparisons(ctx, tx, userID, itemID, now)
}

// writeWebText writes inside tx what the search reads of the web about the item itemID of userID
// (items.web_text): the sentences of its supplement, then those found at the request of its note, never the
// name of a site (RG-95). Whoever writes either calls it after its own write: it is the only writer of this
// text, a deletion aside, so that neither erases the other's.
func writeWebText(ctx context.Context, tx *sql.Tx, userID, itemID string) error {
	var stored [2]sql.Null[string]
	if err := tx.QueryRowContext(ctx,
		`SELECT i.web_supplement, r.sentences FROM items i
		   LEFT JOIN item_requests r ON r.item_id = i.id AND r.user_id = i.user_id AND r.kind = '`+RequestWeb+`'
		  WHERE i.user_id = ? AND i.id = ?`, userID, itemID).Scan(&stored[0], &stored[1]); err != nil {
		return fmt.Errorf("read what the web says of item %s: %w", itemID, err)
	}
	var texts []string
	for _, raw := range stored {
		sentences, err := storedSentences(raw)
		if err != nil {
			return fmt.Errorf("read what the web says of item %s: %w", itemID, err)
		}
		for _, sentence := range sentences {
			texts = append(texts, sentence.Text)
		}
	}
	if _, err := tx.ExecContext(ctx, `UPDATE items SET web_text = ? WHERE user_id = ? AND id = ?`,
		strings.Join(texts, " "), userID, itemID); err != nil {
		return fmt.Errorf("write what the web says of item %s: %w", itemID, err)
	}
	return nil
}
