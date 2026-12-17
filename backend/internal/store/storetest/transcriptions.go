package storetest

import (
	"context"
	"database/sql"
	"math"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// TranscriptionModel is the model of the transcriptions these helpers write.
const TranscriptionModel = "voxtral-test"

// TranscriptionCall is a row of transcription_calls: the sound of a reel sent once (RG-106).
type TranscriptionCall struct {
	ItemID, Model string
	// Seconds is nil until the call is settled.
	Seconds   *float64
	CostUSD   float64
	CreatedAt time.Time
}

// TranscriptionCalls reads, read-only, every transcription of userID in the order they were
// reserved: no function of the store reads them but their sum.
func TranscriptionCalls(t testing.TB, path, userID string) []TranscriptionCall {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT item_id, model, seconds, cost_usd, created_at FROM transcription_calls WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read transcriptions: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var calls []TranscriptionCall
	for rows.Next() {
		var (
			c       TranscriptionCall
			seconds sql.Null[float64]
			created sql.Null[string]
		)
		if err := rows.Scan(&c.ItemID, &c.Model, &seconds, &c.CostUSD, &created); err != nil {
			t.Fatalf("read transcriptions: %v", err)
		}
		if seconds.Valid {
			c.Seconds = &seconds.V
		}
		c.CreatedAt = *storedDate(t, created)
		calls = append(calls, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read transcriptions: %v", err)
	}
	return calls
}

// InsertTranscription records by SQL an answered transcription of userID, sent at sentAt, that cost
// costUSD, for an item that no longer exists: the tests of the month's spend need no reel.
func InsertTranscription(t testing.TB, path, userID string, sentAt time.Time, costUSD float64) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO transcription_calls (user_id, item_id, model, seconds, cost_usd, created_at)
		 VALUES (?, '01JB8Z6Q4M1X2Y3Z4A5B6C7V00', ?, 60, ?, ?)`,
		userID, TranscriptionModel, costUSD, sentAt.UTC().Format(store.TimeLayout)); err != nil {
		t.Fatalf("insert a transcription: %v", err)
	}
}

// GiveVoice writes, through the store, the voice of the public item itemID of userID: outcome, with
// its transcript for a voice read, and what its transcription cost.
func GiveVoice(t testing.TB, st *store.Store, userID, itemID string, sentAt time.Time, outcome, transcript string, costUSD float64) {
	t.Helper()
	id, err := st.ReserveTranscription(context.Background(), userID,
		store.NewTranscription{ItemID: itemID, Model: TranscriptionModel, MaxCostUSD: max(costUSD, 1e-6), SentAt: sentAt},
		store.SpendLimits{From: sentAt, To: sentAt.Add(time.Hour), BudgetUSD: math.MaxFloat64})
	if err != nil {
		t.Fatalf("ReserveTranscription: %v", err)
	}
	if err := st.SettleTranscription(context.Background(), userID, id,
		store.Heard{Outcome: outcome, Transcript: transcript, Seconds: 60, CostUSD: costUSD}); err != nil {
		t.Fatalf("SettleTranscription: %v", err)
	}
}
