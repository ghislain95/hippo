package storetest

import (
	"context"
	"database/sql"
	"encoding/json"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// RequestModel is the model of the answers these helpers write.
const RequestModel = "claude-request-test"

// Request is a row of item_requests, what the capture note of an item asks (RG-158), "" and the zero time
// for NULL.
type Request struct {
	Kind, State string
	StateAt     time.Time
	// Passage is the part of the note that asks, and Asked what the AI asks for it.
	Passage, Asked string
	// AnsweredPassage and AnsweredAsked are those of the last answer, of AnsweredAt.
	AnsweredPassage, AnsweredAsked string
	AnsweredAt                     time.Time
	Sentences                      []store.WebSentence // of a search
	Compared                       []store.FicheRows   // of a comparison
}

// Answered is an answered request of kind, whose note asks with the words of passage.
func Answered(kind, passage, asked string, at time.Time) Request {
	return Request{
		Kind: kind, State: store.RequestAnswered, StateAt: at, Passage: passage, Asked: asked,
		AnsweredPassage: passage, AnsweredAsked: asked, AnsweredAt: at,
	}
}

// Compared is the fiche of the item otherID set beside another, in rows of an aspect and what each says.
func Compared(otherID string, rows ...[3]string) store.FicheRows {
	fiche := store.FicheRows{ItemID: otherID}
	for _, row := range rows {
		fiche.Rows = append(fiche.Rows, store.ComparedRow{Aspect: row[0], Here: row[1], Other: row[2]})
	}
	return fiche
}

// SetRequest gives, by SQL, the request r to the item itemID of userID, in place of that of its kind, with
// the revision and the words to search that its writer gives, until an analysis and its follow-up write
// them.
func SetRequest(t testing.TB, path, userID, itemID string, r Request) {
	t.Helper()
	ctx := context.Background()
	asJSON := func(value any) string {
		t.Helper()
		raw, err := json.Marshal(value)
		if err != nil {
			t.Fatalf("set request: %v", err)
		}
		return string(raw)
	}
	var sentences, model, version any
	if !r.AnsweredAt.IsZero() {
		model, version = RequestModel, 1
	}
	text := ""
	if len(r.Sentences) > 0 {
		sentences = asJSON(map[string]any{"sentences": r.Sentences})
		for _, sentence := range r.Sentences {
			text += " " + sentence.Text
		}
	}
	writeSynced(t, path, "set request", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		if _, err := tx.ExecContext(ctx,
			`INSERT OR REPLACE INTO item_requests (user_id, item_id, kind, passage, asked, state, state_at, answered_passage, answered_asked,
			   answered_at, model, prompt_version, sentences) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, itemID, r.Kind, orNull(r.Passage), orNull(r.Asked), r.State, r.StateAt.UTC().Format(store.TimeLayout),
			orNull(r.AnsweredPassage), orNull(r.AnsweredAsked), dateOrNull(r.AnsweredAt), model, version, sentences); err != nil {
			return nil, err
		}
		if r.Kind == store.RequestCompare {
			if _, err := tx.ExecContext(ctx, `DELETE FROM compared_fiches WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
				return nil, err
			}
		}
		for position, fiche := range r.Compared {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO compared_fiches (user_id, item_id, other_id, position, aspects) VALUES (?, ?, ?, ?, ?)`,
				userID, itemID, fiche.ItemID, position, asJSON(fiche.Rows)); err != nil {
				return nil, err
			}
		}
		return tx.ExecContext(ctx,
			`UPDATE items SET updated_at = ?, change_seq = ?, web_text = CASE ? WHEN '`+store.RequestWeb+`' THEN trim(COALESCE(
			   (SELECT group_concat(json_extract(value, '$.text'), ' ') FROM json_each(web_supplement, '$.sentences')), '') || ?) ELSE web_text END
			 WHERE user_id = ? AND id = ?`, date, seq, r.Kind, text, userID, itemID)
	})
}

// each reads every row of query with read.
func each(t testing.TB, db *sql.DB, read func(scan func(dest ...any) error) error, query string, args ...any) {
	t.Helper()
	rows, err := db.QueryContext(context.Background(), query, args...)
	if err != nil {
		t.Fatalf("read rows: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	for rows.Next() {
		if err := read(rows.Scan); err != nil {
			t.Fatalf("read rows: %v", err)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read rows: %v", err)
	}
}

func orNull(text string) any {
	if text == "" {
		return nil
	}
	return text
}

func dateOrNull(at time.Time) any {
	if at.IsZero() {
		return nil
	}
	return at.UTC().Format(store.TimeLayout)
}

// Requests reads, read-only, every request of the item itemID of userID, removed ones included, the
// comparison first: no function of the store gives the part of the note that asks, nor a removal.
func Requests(t testing.TB, path, userID, itemID string) []Request {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var requests []Request
	each(t, db, func(scan func(dest ...any) error) error {
		var (
			r                                         Request
			stateAt, answeredAt, sentences            sql.Null[string]
			passage, asked, answeredPassage, answered sql.Null[string]
		)
		if err := scan(&r.Kind, &r.State, &stateAt, &passage, &asked, &answeredPassage, &answered, &answeredAt, &sentences); err != nil {
			return err
		}
		r.StateAt = *storedDate(t, stateAt)
		r.Passage, r.Asked, r.AnsweredPassage, r.AnsweredAsked = passage.V, asked.V, answeredPassage.V, answered.V
		if at := storedDate(t, answeredAt); at != nil {
			r.AnsweredAt = *at
		}
		if sentences.Valid {
			var stored struct{ Sentences []store.WebSentence }
			if err := json.Unmarshal([]byte(sentences.V), &stored); err != nil {
				return err
			}
			r.Sentences = stored.Sentences
		}
		requests = append(requests, r)
		return nil
	}, `SELECT kind, state, state_at, passage, asked, answered_passage, answered_asked, answered_at, sentences
	      FROM item_requests WHERE user_id = ? AND item_id = ? ORDER BY kind`, userID, itemID)
	for i := range requests {
		if requests[i].Kind != store.RequestCompare {
			continue
		}
		each(t, db, func(scan func(dest ...any) error) error {
			var (
				fiche   store.FicheRows
				aspects string
			)
			if err := scan(&fiche.ItemID, &aspects); err != nil {
				return err
			}
			requests[i].Compared = append(requests[i].Compared, fiche)
			return json.Unmarshal([]byte(aspects), &requests[i].Compared[len(requests[i].Compared)-1].Rows)
		}, `SELECT other_id, aspects FROM compared_fiches WHERE user_id = ? AND item_id = ? ORDER BY position`, userID, itemID)
	}
	return requests
}

// MarkCallsAsked marks, by SQL, every web search and comparison that userID has had so far as asked by a
// capture note: InsertWebCall and InsertComparisonCall record what Hippo looks for by itself.
func MarkCallsAsked(t testing.TB, path, userID string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statements below are committed when Exec returns
	for _, statement := range []string{
		`UPDATE web_calls SET asked = 1 WHERE user_id = ?`, `UPDATE comparison_calls SET asked = 1 WHERE user_id = ?`,
	} {
		if _, err := db.ExecContext(context.Background(), statement, userID); err != nil {
			t.Fatalf("mark the calls asked: %v", err)
		}
	}
}
