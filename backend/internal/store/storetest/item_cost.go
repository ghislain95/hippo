package storetest

import (
	"context"
	"testing"
)

// beforeItemCost is the version of a database whose items have no cost yet (analysis-cost).
const beforeItemCost = 20

// BeforeItemCost is what SeedBeforeItemCost wrote: the user, the item ids, the batch in progress of
// the submitted one and the value of the modification sequence.
type BeforeItemCost struct {
	UserID              string
	Analysed, Submitted string // item ids
	BatchID             string
	Sequence            int64
}

// SeedBeforeItemCost creates the database at path as it was before the items had a cost, and stores
// by SQL: a user, a link analysed by a batch that cost 0.001 $ then by an immediate analysis that
// cost 0.002 $, and a link submitted in a batch in progress (analysis-cost, « Past analyses give no
// figure »). SQL is the only way to write a schema no store function writes any more
// (docs/dev/testing.md).
func SeedBeforeItemCost(t testing.TB, path string) BeforeItemCost {
	t.Helper()
	ctx := context.Background()
	CreateAtVersion(t, path, beforeItemCost)
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // every write below is committed
	seed := BeforeItemCost{
		UserID: "01JB8Z6Q4M1X2Y3Z4A5B6C7F00", Analysed: "01JB8Z6Q4M1X2Y3Z4A5B6C7F01", Submitted: "01JB8Z6Q4M1X2Y3Z4A5B6C7F02",
		BatchID: "01JB8Z6Q4M1X2Y3Z4A5B6C7F04",
	}
	const (
		endedBatch = "01JB8Z6Q4M1X2Y3Z4A5B6C7F03"
		date       = "2026-12-16T23:00:00.000Z"
	)
	if err := db.QueryRowContext(ctx, `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&seed.Sequence); err != nil {
		t.Fatalf("read sequence: %v", err)
	}
	seed.Sequence += 2
	for _, st := range []struct {
		query string
		args  []any
	}{
		{
			`INSERT INTO users (id, name, api_token_hash, created_at, categories_seeded_at) VALUES (?, 'owner', 'hash', ?, ?)`,
			[]any{seed.UserID, date, date},
		},
		{
			`INSERT INTO batches (id, user_id, anthropic_batch_id, status, model, prompt_version, envelope_version, item_count,
			   input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, created_at, sent_at, ended_at)
			 VALUES (?, ?, 'msgbatch_ended', 'ended', 'claude-haiku-test', 3, 1, 1, 1000, 200, 0, 0, 0.001, ?, ?, ?)`,
			[]any{endedBatch, seed.UserID, date, date, date},
		},
		{
			`INSERT INTO batches (id, user_id, anthropic_batch_id, status, model, prompt_version, envelope_version, item_count,
			   created_at, sent_at)
			 VALUES (?, ?, 'msgbatch_open', 'in_progress', 'claude-haiku-test', 3, 1, 1, ?, ?)`,
			[]any{seed.BatchID, seed.UserID, date, date},
		},
		{
			`INSERT INTO items (id, user_id, kind, source, url, status, extraction_mode, content_text, title, search_text, fiche_json,
			   type_id, content_ok, language, freshness, model, prompt_version, schema_version, envelope_version,
			   created_at, updated_at, extracted_at, analyzed_at, change_seq)
			 VALUES (?, ?, 'link', 'share', 'https://example.com/analysed', 'analyzed', 'full', 'Le contenu', 'Un titre', 'Une astuce.',
			   '{"template":"tip","tip":"Une astuce.","steps":[],"materials":[],"warnings":[]}', 3, 1, 'fr', 'timeless',
			   'claude-haiku-test', 3, 1, 1, ?, ?, ?, ?, ?)`,
			[]any{seed.Analysed, seed.UserID, date, date, date, date, seed.Sequence - 1},
		},
		{
			`INSERT INTO items (id, user_id, kind, source, url, status, extraction_mode, content_text, title, batch_id,
			   created_at, updated_at, extracted_at, change_seq)
			 VALUES (?, ?, 'link', 'share', 'https://example.com/submitted', 'submitted', 'full', 'Le contenu', 'example.com', ?, ?, ?, ?, ?)`,
			[]any{seed.Submitted, seed.UserID, seed.BatchID, date, date, date, seed.Sequence},
		},
		{
			`INSERT INTO analysis_calls (id, user_id, item_id, model, prompt_version, envelope_version, input_tokens,
			   output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, created_at)
			 VALUES ('01JB8Z6Q4M1X2Y3Z4A5B6C7F05', ?, ?, 'claude-haiku-test', 3, 1, 1000, 200, 0, 0, 0.002, ?)`,
			[]any{seed.UserID, seed.Analysed, date},
		},
		{`UPDATE sync_sequence SET value = ? WHERE id = 1`, []any{seed.Sequence}},
	} {
		if _, err := db.ExecContext(ctx, st.query, st.args...); err != nil {
			t.Fatalf("seed the database before the cost of the items: %v", err)
		}
	}
	return seed
}
