package storetest

import (
	"context"
	"database/sql"
	"math"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ScreenModel is the model of the screen readings these helpers write.
const ScreenModel = "claude-screen-test"

// ScreenCall is a row of screen_calls: one call of the screen of a reel (RG-107).
type ScreenCall struct {
	ItemID, Step, Model string
	// InputTokens and OutputTokens are nil until the call is settled.
	InputTokens, OutputTokens *int64
	CostUSD                   float64
	CreatedAt                 time.Time
}

// ScreenCalls reads, read-only, every screen call of userID in the order they were reserved: no
// function of the store reads them but their sum.
func ScreenCalls(t testing.TB, path, userID string) []ScreenCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT item_id, step, model, input_tokens, output_tokens, cost_usd, created_at FROM screen_calls
		 WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read screen calls: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var calls []ScreenCall
	for rows.Next() {
		var (
			c             ScreenCall
			input, output sql.Null[int64]
			created       sql.Null[string]
		)
		if err := rows.Scan(&c.ItemID, &c.Step, &c.Model, &input, &output, &c.CostUSD, &created); err != nil {
			t.Fatalf("read screen calls: %v", err)
		}
		if input.Valid {
			c.InputTokens = &input.V
		}
		if output.Valid {
			c.OutputTokens = &output.V
		}
		c.CreatedAt = *storedDate(t, created)
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read screen calls: %v", err)
	}
	return calls
}

// InsertScreenCall records, by SQL, a settled screen call of userID sent at sentAt that cost
// costUSD, for an item that may not exist: its cost counts in the month all the same.
func InsertScreenCall(t testing.TB, path, userID string, sentAt time.Time, costUSD float64) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO screen_calls (user_id, item_id, step, model, input_tokens, output_tokens, cost_usd, created_at)
		 VALUES (?, '01JB8Z6Q4M1X2Y3Z4A5B6C7V00', 'read', ?, 20000, 1000, ?, ?)`,
		userID, ScreenModel, costUSD, sentAt.UTC().Format(store.TimeLayout)); err != nil {
		t.Fatalf("insert a screen call: %v", err)
	}
}

// GiveScreen writes, through the store, the screen of the public item itemID of userID: a reading
// that cost costUSD, then outcome with its texts for a screen read or a cover, and the model and
// the prompt version of an answer (read, cover, blank). A cost of zero records no call.
func GiveScreen(t testing.TB, st *store.Store, userID, itemID string, sentAt time.Time, outcome, text, shown string, costUSD float64) {
	t.Helper()
	ctx := context.Background()
	if costUSD > 0 {
		id, err := st.ReserveScreenCall(ctx, userID,
			store.NewScreenCall{ItemID: itemID, Step: store.ScreenRead, Model: ScreenModel, MaxCostUSD: costUSD, SentAt: sentAt},
			store.SpendLimits{From: sentAt, To: sentAt.Add(time.Hour), BudgetUSD: math.MaxFloat64})
		if err != nil {
			t.Fatalf("ReserveScreenCall: %v", err)
		}
		if err := st.SettleScreenCall(ctx, userID, id, store.ScreenUsage{InputTokens: 20_000, OutputTokens: 1_000, CostUSD: costUSD}); err != nil {
			t.Fatalf("SettleScreenCall: %v", err)
		}
	}
	seen := store.Seen{Outcome: outcome, Text: text, Shown: shown}
	if outcome == store.ScreenRead || outcome == store.ScreenCover || outcome == store.ScreenBlank {
		seen.Model, seen.PromptVersion = ScreenModel, 1
	}
	if written, err := st.WriteScreenOutcome(ctx, userID, itemID, seen); err != nil || !written {
		t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
	}
}

// GiveVoiceBeforeScreen gives, by SQL, the item itemID of userID a voice read with transcript, in a
// database at version 30, before the screens: SQL is the only way to write a schema no store
// function writes any more (docs/dev/testing.md). Its revision does not move, as a voice read then
// had moved it before the last sync.
func GiveVoiceBeforeScreen(t testing.TB, path, userID, itemID, transcript string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`UPDATE items SET voice_outcome = 'read', voice_at = updated_at, transcript = ?, transcript_model = ?
		 WHERE user_id = ? AND id = ?`, transcript, TranscriptionModel, userID, itemID); err != nil {
		t.Fatalf("give a voice: %v", err)
	}
}
