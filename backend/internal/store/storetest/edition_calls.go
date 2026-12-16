package storetest

import (
	"context"
	"database/sql"
	"math"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// EditionCall is a row of edition_calls: one request of an edition (news-writing design D4).
type EditionCall struct {
	ID         int64
	Date, Step string
	// Tokens is nil until the call is settled.
	Tokens    *store.EditionTokens
	CostUSD   float64
	CreatedAt time.Time
}

// EditionCalls reads, read-only, every call of the editions of userID in the order they were
// reserved: no function of the store reads them but their sum.
func EditionCalls(t testing.TB, path, userID string) []EditionCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT id, date, step, input_tokens, output_tokens, cost_usd, created_at FROM edition_calls WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read edition calls: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var calls []EditionCall
	for rows.Next() {
		var (
			c             EditionCall
			input, output sql.Null[int64]
			created       sql.Null[string]
		)
		if err := rows.Scan(&c.ID, &c.Date, &c.Step, &input, &output, &c.CostUSD, &created); err != nil {
			t.Fatalf("read edition calls: %v", err)
		}
		if input.Valid != output.Valid {
			t.Fatalf("edition call %d: input tokens %v, output tokens %v; want both or none", c.ID, input, output)
		}
		if input.Valid {
			c.Tokens = &store.EditionTokens{Input: input.V, Output: output.V}
		}
		c.CreatedAt = *storedDate(t, created)
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read edition calls: %v", err)
	}
	return calls
}

// AddEditionCall records, through the store, an answered call of an edition of userID sent at
// sentAt that cost costUSD, whatever the limits: the tests of the month's spend need what former
// editions cost (RG-81).
func AddEditionCall(t testing.TB, st *store.Store, userID string, sentAt time.Time, costUSD float64) {
	t.Helper()
	id, err := st.ReserveEditionCall(context.Background(), userID,
		store.NewEditionCall{Date: sentAt.Format(time.DateOnly), Step: store.EditionSortGeneral, MaxCostUSD: costUSD, SentAt: sentAt},
		store.EditionLimits{From: sentAt, To: sentAt.Add(time.Hour), Sends: math.MaxInt, CapUSD: math.MaxFloat64, BudgetUSD: math.MaxFloat64})
	if err != nil {
		t.Fatalf("ReserveEditionCall: %v", err)
	}
	if err := st.SettleEditionCall(context.Background(), userID, id, store.EditionTokens{Input: 1000, Output: 200}, costUSD); err != nil {
		t.Fatalf("SettleEditionCall: %v", err)
	}
}
