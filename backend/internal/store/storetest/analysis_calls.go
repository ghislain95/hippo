package storetest

import (
	"context"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// AnalysisCall is a row of analysis_calls: one immediate analysis answered with a message
// (analyze-and-retry design D7).
type AnalysisCall struct {
	ID              string // a ULID chosen by the test
	ItemID          string
	Model           string // claude-haiku-test when empty
	PromptVersion   int    // 3 when 0
	EnvelopeVersion int    // 1 when 0
	Input, Output   int64
	CacheCreation   int64 // 5-minute and 1-hour writes summed
	CacheRead       int64
	CostUSD         float64
	CreatedAt       time.Time
}

// InsertAnalysisCall inserts an immediate analysis row of userID by SQL, at the date and cost
// the test gives, until a store function writes one at a chosen date: RecordAnalysisCall
// writes the send instant of a real call, and the guards of the month's spend need rows in
// past months (RG-81). analysis_calls is not synced: the sequence does not advance.
func InsertAnalysisCall(t testing.TB, path, userID string, c AnalysisCall) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	if c.Model == "" {
		c.Model = "claude-haiku-test"
	}
	if c.PromptVersion == 0 {
		c.PromptVersion = 3
	}
	if c.EnvelopeVersion == 0 {
		c.EnvelopeVersion = 1
	}
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO analysis_calls (id, user_id, item_id, model, prompt_version, envelope_version, input_tokens,
		   output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, created_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		c.ID, userID, c.ItemID, c.Model, c.PromptVersion, c.EnvelopeVersion, c.Input, c.Output, c.CacheCreation,
		c.CacheRead, c.CostUSD, c.CreatedAt.UTC().Format(store.TimeLayout)); err != nil {
		t.Fatalf("insert analysis call: %v", err)
	}
}

// AnalysisCalls reads every immediate analysis row of userID, oldest first, read-only, until
// E3-08 reads them (the month's cost in Réglages): the tests of an immediate analysis check
// its tokens and its cost (RG-80).
func AnalysisCalls(t testing.TB, path, userID string) []AnalysisCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT id, item_id, model, prompt_version, envelope_version, input_tokens, output_tokens,
		   cache_creation_input_tokens, cache_read_input_tokens, cost_usd, created_at
		 FROM analysis_calls WHERE user_id = ? ORDER BY created_at, id`, userID)
	if err != nil {
		t.Fatalf("read analysis calls: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	calls := []AnalysisCall{}
	for rows.Next() {
		var (
			c       AnalysisCall
			created string
		)
		if err := rows.Scan(&c.ID, &c.ItemID, &c.Model, &c.PromptVersion, &c.EnvelopeVersion, &c.Input, &c.Output,
			&c.CacheCreation, &c.CacheRead, &c.CostUSD, &created); err != nil {
			t.Fatalf("read analysis calls: %v", err)
		}
		if c.CreatedAt, err = time.Parse(store.TimeLayout, created); err != nil {
			t.Fatalf("read analysis calls: created_at %q: %v", created, err)
		}
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read analysis calls: %v", err)
	}
	return calls
}

// RefuseAnalysisCalls makes every later insert of an immediate analysis row of userID fail, by
// a trigger of the database at path, as RefuseItemWrites does for an item: the tests of an
// immediate analysis check that a cost the store cannot record is logged and the answer still
// applied (analyze-and-retry design D11). userID is an id of the store.
func RefuseAnalysisCalls(t testing.TB, path, userID string) {
	t.Helper()
	refuseOn(t, path, "INSERT", "analysis_calls", "storetest_refuse_analysis_calls", "NEW.user_id = "+quoted(t, userID))
}
