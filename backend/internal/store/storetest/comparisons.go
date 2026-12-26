package storetest

import (
	"context"
	"database/sql"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ComparisonModel is the model of the comparisons these helpers write.
const ComparisonModel = "claude-comparison-test"

// Relation is a row of related_items: a pair compared, and what came of it (RG-144).
type Relation struct {
	OlderID, NewerID, State string
	// Adds is the sentence of a link, "" for a pair without one.
	Adds      string
	DecidedAt time.Time
}

// Relations reads, read-only, every pair of userID, the one captured first first: no function of the
// store gives a pair that is no link.
func Relations(t testing.TB, path, userID string) []Relation {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT older_id, newer_id, state, COALESCE(adds, ''), decided_at FROM related_items
		 WHERE user_id = ? ORDER BY older_id, newer_id`, userID)
	if err != nil {
		t.Fatalf("read relations: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var relations []Relation
	for rows.Next() {
		var (
			r       Relation
			decided sql.Null[string]
		)
		if err := rows.Scan(&r.OlderID, &r.NewerID, &r.State, &r.Adds, &decided); err != nil {
			t.Fatalf("read relations: %v", err)
		}
		r.DecidedAt = *storedDate(t, decided)
		relations = append(relations, r)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read relations: %v", err)
	}
	return relations
}

// Relate writes, through the store, what a comparison of two analysed public items of userID answered,
// given in either order: a link with the sentence adds, or a pair without link when adds is empty.
func Relate(t testing.TB, st *store.Store, userID, oneID, otherID, adds string) {
	t.Helper()
	ctx := context.Background()
	compared := func(id string) store.Compared {
		item, err := st.Item(ctx, userID, id)
		if err != nil {
			t.Fatalf("read item %s: %v", id, err)
		}
		if item.AnalyzedAt == nil {
			t.Fatalf("item %s has no analysis: it cannot be compared", id)
		}
		return store.Compared{ID: id, AnalyzedAt: *item.AnalyzedAt}
	}
	older, newer := compared(min(oneID, otherID)), compared(max(oneID, otherID))
	written, err := st.WriteRelation(ctx, userID, store.Relation{
		Older: older, Newer: newer, Adds: adds, Model: ComparisonModel, PromptVersion: 1,
	})
	if err != nil || !written {
		t.Fatalf("WriteRelation = %t, %v; want the pair written", written, err)
	}
}

// ComparisonCall is a row of comparison_calls: one comparison of two fiches (RG-144).
type ComparisonCall struct {
	ItemID, OtherID, Model string
	// AnalyzedAt is the analysis of the item compared that the comparison follows.
	AnalyzedAt time.Time
	// InputTokens and OutputTokens are nil until the call is settled.
	InputTokens, OutputTokens *int64
	CostUSD                   float64
	CreatedAt                 time.Time
	Asked                     bool // by the capture note of the item (RG-158)
}

// ComparisonCalls reads, read-only, every comparison of userID in the order they were reserved: no
// function of the store reads them but their sum.
func ComparisonCalls(t testing.TB, path, userID string) []ComparisonCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT item_id, other_id, model, analyzed_at, input_tokens, output_tokens, cost_usd, created_at, asked
		   FROM comparison_calls WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read comparison calls: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var calls []ComparisonCall
	for rows.Next() {
		var (
			c                 ComparisonCall
			input, output     sql.Null[int64]
			analysed, created sql.Null[string]
		)
		if err := rows.Scan(&c.ItemID, &c.OtherID, &c.Model, &analysed, &input, &output, &c.CostUSD, &created, &c.Asked); err != nil {
			t.Fatalf("read comparison calls: %v", err)
		}
		if input.Valid {
			c.InputTokens = &input.V
		}
		if output.Valid {
			c.OutputTokens = &output.V
		}
		c.AnalyzedAt, c.CreatedAt = *storedDate(t, analysed), *storedDate(t, created)
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read comparison calls: %v", err)
	}
	return calls
}

// InsertComparisonCall records, by SQL, a settled comparison of userID sent at sentAt that cost
// costUSD, for items that may not exist: its cost counts in the month all the same.
func InsertComparisonCall(t testing.TB, path, userID string, sentAt time.Time, costUSD float64) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	date := sentAt.UTC().Format(store.TimeLayout)
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO comparison_calls (user_id, item_id, analyzed_at, other_id, model, input_tokens, output_tokens, cost_usd, created_at)
		 VALUES (?, '01JB8Z6Q4M1X2Y3Z4A5B6C7W00', ?, '01JB8Z6Q4M1X2Y3Z4A5B6C7W01', ?, 3000, 100, ?, ?)`,
		userID, date, ComparisonModel, costUSD, date); err != nil {
		t.Fatalf("insert a comparison call: %v", err)
	}
}

// SetRelatedAnalyzedAt marks, by SQL, the comparisons of the analysis of analyzedAt of an item as over,
// on an item that has none: Store.FinishRelating marks the last analysis of an item only. No route
// answers it, so that its revision does not move.
func SetRelatedAnalyzedAt(t testing.TB, path, userID, itemID string, analyzedAt time.Time) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`UPDATE items SET related_analyzed_at = ? WHERE user_id = ? AND id = ?`,
		analyzedAt.UTC().Format(store.TimeLayout), userID, itemID); err != nil {
		t.Fatalf("mark the comparisons of an item: %v", err)
	}
}
