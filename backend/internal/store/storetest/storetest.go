// Package storetest opens real SQLite databases for tests: a fresh file per call, with every
// migration applied. Tests never mock the store (ADR-0004, docs/dev/testing.md).
//
// It also writes, by SQL, the states no function of the store writes yet (a deleted item,
// category or tag, a category or a tag created by the user, a correction by hand, a batch in
// any status, cost and versions): each helper names the story that will write it, and goes
// when that story ships. Only tests import it.
// Those helpers advance sync_sequence by SQL, outside the store's single sequence function: a
// test-only exception to that rule, like the seeding of migration 00006. A few others read,
// read-only, states no store function reads yet (tags, search text, a batch's tokens, the rowids
// of the search index, the database epoch), each naming the story that will or why.
// A new database is a copy of a database migrated once per test binary (fresh.go), whose epoch
// the copy rewrites in its bytes: the service never writes it again after migration 00008, a
// test-only exception that gives each new database its own life, as a migration would.
package storetest

import (
	"context"
	"database/sql"
	"encoding/json"
	"net/url"
	"path/filepath"
	"strconv"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Open returns a store on a new database in t.TempDir(), closed when the test ends. The new
// database is a copy of a database migrated once per test binary, with its own epoch (see
// writeFresh): the same file the migrations give, without replaying them for every test.
func Open(t testing.TB) *store.Store {
	t.Helper()
	st, _ := OpenWithPath(t)
	return st
}

// OpenWithPath is Open, and also returns the path of the database file, for ItemCount.
func OpenWithPath(t testing.TB) (*store.Store, string) {
	t.Helper()
	return open(t)
}

// OpenWithClock is OpenWithPath with a store that reads the time from now (store.WithClock).
// now is called from the goroutines of concurrent requests: it must be safe for that.
func OpenWithClock(t testing.TB, now func() time.Time) (*store.Store, string) {
	t.Helper()
	return open(t, store.WithClock(now))
}

// OpenAt returns a store on the database file at path, created or migrated to the latest
// version as the service does at start-up, reading the time from now, closed when the test ends:
// a service started on a database left behind (SeedBeforeSearch), or restarted on its own.
func OpenAt(t testing.TB, path string, now func() time.Time) *store.Store {
	t.Helper()
	return openAt(t, path, store.WithClock(now))
}

func open(t testing.TB, opts ...store.Option) (*store.Store, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "hippo.db")
	writeFresh(t, path)
	return openAt(t, path, opts...), path
}

func openAt(t testing.TB, path string, opts ...store.Option) *store.Store {
	t.Helper()
	st, err := store.Open(context.Background(), path, opts...)
	if err != nil {
		t.Fatalf("open test database: %v", err)
	}
	t.Cleanup(func() {
		if err := st.Close(); err != nil {
			t.Errorf("close test database: %v", err)
		}
	})
	return st
}

// ItemCount counts the items of userID in the database at path, through a read-only
// connection: it proves that a refused request stored nothing while no API reads items yet.
func ItemCount(t testing.TB, path, userID string) int {
	t.Helper()
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: "mode=ro"}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		t.Fatalf("open test database read-only: %v", err)
	}
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var count int
	if err := db.QueryRowContext(context.Background(), `SELECT COUNT(*) FROM items WHERE user_id = ?`, userID).Scan(&count); err != nil {
		t.Fatalf("count items: %v", err)
	}
	return count
}

// SetAnalysisState writes the status, analyzed_at and attempts of the item itemID of userID in
// the database at path, by SQL. The store writes them only through a batch's results
// (WriteAnalysis, SettleItem); tests use this helper to set a starting state in one step: an
// analysed or failed item for the privacy switch (item-editing spec), a submitted item that
// already counts attempts for the threshold of RG-35. A nil analyzedAt is stored as NULL. It
// fails the test unless exactly one item was written.
func SetAnalysisState(t testing.TB, path, userID, itemID, status string, analyzedAt *time.Time, attempts int) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	var analyzed *string
	if analyzedAt != nil {
		date := analyzedAt.UTC().Format(store.TimeLayout)
		analyzed = &date
	}
	result, err := db.ExecContext(context.Background(),
		`UPDATE items SET status = ?, analyzed_at = ?, attempts = ? WHERE user_id = ? AND id = ?`,
		status, analyzed, attempts, userID, itemID)
	if err != nil {
		t.Fatalf("set analysis state: %v", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		t.Fatalf("set analysis state: %d rows written (%v), want 1", n, err)
	}
}

// openForWrite opens the database at path for a helper that writes by SQL, waiting for the
// store's writers rather than failing, with foreign keys on as in the store.
func openForWrite(t testing.TB, path string) *sql.DB {
	t.Helper()
	query := url.Values{}
	query.Add("_pragma", "busy_timeout(5000)")
	query.Add("_pragma", "foreign_keys(1)")
	query.Set("_txlock", "immediate")
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: query.Encode()}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		t.Fatalf("open test database: %v", err)
	}
	return db
}

// syncedUpdate writes one synced row in tx, with seq the next value of the modification
// sequence and date the time of the write.
type syncedUpdate func(tx *sql.Tx, seq int64, date string) (sql.Result, error)

// writeSynced runs update in one transaction with the next value of the modification sequence,
// as a store write of a synced row does (ADR-0035), and fails the test unless it wrote exactly
// one row.
func writeSynced(t testing.TB, path, what string, update syncedUpdate) {
	t.Helper()
	writeAllSynced(t, path, what, update)
}

// writeAllSynced runs the updates in turn, as writeSynced runs one, through one connection and
// in one transaction: opening a connection reads the whole schema again, which costs about
// 15 ms under -race, and the tests that write hundreds of rows paid it for each.
func writeAllSynced(t testing.TB, path, what string, updates ...syncedUpdate) {
	t.Helper()
	ctx := context.Background()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the transaction below is committed or rolled back
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("%s: %v", what, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	for _, update := range updates {
		var seq int64
		if err := tx.QueryRowContext(ctx, `UPDATE sync_sequence SET value = value + 1 WHERE id = 1 RETURNING value`).Scan(&seq); err != nil {
			t.Fatalf("%s: advance sequence: %v", what, err)
		}
		result, err := update(tx, seq, time.Now().UTC().Format(store.TimeLayout))
		if err != nil {
			t.Fatalf("%s: %v", what, err)
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			t.Fatalf("%s: %d rows written (%v), want 1", what, n, err)
		}
	}
	if err := tx.Commit(); err != nil {
		t.Fatalf("%s: %v", what, err)
	}
}

// DeleteItem marks the item itemID of userID deleted, by SQL, until E4 writes a deletion: the
// selection of the nightly batch must leave deleted items out.
func DeleteItem(t testing.TB, path, userID, itemID string) {
	t.Helper()
	writeSynced(t, path, "delete item", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET deleted_at = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			date, date, seq, userID, itemID)
	})
}

// SetIncompleteRetried marks the item itemID of userID as already sent once more after a cut
// response (RG-36), by SQL. The store writes the mark only when a cut response comes back
// (SettleItem); tests use this helper to start from an item retried once, without playing a
// first batch.
func SetIncompleteRetried(t testing.TB, path, userID, itemID string) {
	t.Helper()
	writeSynced(t, path, "set incomplete retried", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET incomplete_retried = 1, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			date, seq, userID, itemID)
	})
}

// NewCategory is a category written by AddCategory.
type NewCategory struct {
	Name           string
	Description    *string
	ParentID       *int64 // nil for a root
	Status         string // active or proposed
	ProposalReason *string
}

// AddCategory inserts a category of userID by SQL, with its normalised name (name_key, RG-54),
// and returns its id, until E4 writes a category created by the user. The parent must be a
// category of the same user (composite foreign key); the tree has no maximum depth
// (RG-51). A name whose key a non-deleted category already holds under the same parent fails
// the test (unique index categories_user_parent_name).
func AddCategory(t testing.TB, path, userID string, c NewCategory) int64 {
	t.Helper()
	var id int64
	writeSynced(t, path, "add category", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		result, err := tx.ExecContext(context.Background(),
			`INSERT INTO categories (user_id, name, name_key, description, parent_id, status, proposal_reason, created_at, updated_at, change_seq)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, c.Name, naming.CategoryKey(c.Name), c.Description, c.ParentID, c.Status, c.ProposalReason, date, date, seq)
		if err != nil {
			return nil, err
		}
		id, err = result.LastInsertId()
		return result, err
	})
	return id
}

// DeleteCategory deletes the category id of userID by hand, by SQL, at the time of the machine:
// the tombstone store.DeleteCategory writes, for a category that may still hold items or
// subcategories, which the store refuses.
func DeleteCategory(t testing.TB, path, userID string, id int64) {
	t.Helper()
	buryCategory(t, path, "delete category", userID, id, nil, time.Now())
}

// MergeCategory marks the category id of userID merged into targetID at a date, by SQL: only the
// tombstone and its redirection, without content (manage-categories design D6, D7). targetID may be
// any category of the database, deleted or another user's: the tests of the redirections write
// hops and cycles no merge of the store writes (RG-90).
func MergeCategory(t testing.TB, path, userID string, id, targetID int64, at time.Time) {
	t.Helper()
	buryCategory(t, path, "merge category", userID, id, &targetID, at)
}

// buryCategory writes the tombstone of a category, without content, with a redirection when
// targetID is set.
func buryCategory(t testing.TB, path, what, userID string, id int64, targetID *int64, at time.Time) {
	t.Helper()
	writeSynced(t, path, what, func(tx *sql.Tx, seq int64, _ string) (sql.Result, error) {
		date := at.UTC().Format(store.TimeLayout)
		return tx.ExecContext(context.Background(),
			`UPDATE categories SET name = '', name_key = '', description = NULL, proposal_reason = NULL, color = NULL,
			   icon = NULL, position = NULL, merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ?
			 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			targetID, date, date, seq, userID, id)
	})
}

// Batch is a batch row written by InsertBatch.
type Batch struct {
	ID               string // a ULID chosen by the test
	Status           string // pending, in_progress, ended or failed
	AnthropicBatchID *string
	ItemCount        int
	CostUSD          *float64
	CreatedAt        time.Time
	EndedAt          *time.Time // ended_at stays NULL when nil
	Model            string     // claude-haiku-test when empty
	PromptVersion    int        // 3 when 0
	EnvelopeVersion  int        // 1 when 0
}

// InsertBatch inserts a batch of userID by SQL, in any status, with any cost and any recorded
// versions, until E3-07 lets a batch be sent with other versions than the running ones (the
// envelope check of apply-batch-results, design D4) and the guards of the nightly pass read
// costs no store function writes before a results file was read (RG-81).
func InsertBatch(t testing.TB, path, userID string, b Batch) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	var sentAt *string
	if b.AnthropicBatchID != nil {
		date := b.CreatedAt.UTC().Format(store.TimeLayout)
		sentAt = &date
	}
	var endedAt *string
	if b.EndedAt != nil {
		date := b.EndedAt.UTC().Format(store.TimeLayout)
		endedAt = &date
	}
	if b.Model == "" {
		b.Model = "claude-haiku-test"
	}
	if b.PromptVersion == 0 {
		b.PromptVersion = 3
	}
	if b.EnvelopeVersion == 0 {
		b.EnvelopeVersion = 1
	}
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO batches (id, user_id, anthropic_batch_id, status, model, prompt_version, envelope_version, item_count,
		   cost_usd, created_at, sent_at, ended_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		b.ID, userID, b.AnthropicBatchID, b.Status, b.Model, b.PromptVersion, b.EnvelopeVersion, b.ItemCount, b.CostUSD,
		b.CreatedAt.UTC().Format(store.TimeLayout), sentAt, endedAt); err != nil {
		t.Fatalf("insert batch: %v", err)
	}
}

// SetBatchEnvelopeVersion writes the envelope version recorded with the batch batchID of
// userID, by SQL, until a batch can be sent with another envelope version than the running
// one: the check of design D4 (apply-batch-results) sends such a batch's items back.
func SetBatchEnvelopeVersion(t testing.TB, path, userID, batchID string, version int) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	result, err := db.ExecContext(context.Background(),
		`UPDATE batches SET envelope_version = ? WHERE user_id = ? AND id = ?`, version, userID, batchID)
	if err != nil {
		t.Fatalf("set batch envelope version: %v", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		t.Fatalf("set batch envelope version: %d rows written (%v), want 1", n, err)
	}
}

// SetUserEdited writes the fields of the item itemID of userID corrected by hand (RG-60,
// RG-61: content_type, category, tags), by SQL, until E4 writes a correction.
func SetUserEdited(t testing.TB, path, userID, itemID string, fields ...string) {
	t.Helper()
	if fields == nil {
		fields = []string{}
	}
	edited, err := json.Marshal(fields)
	if err != nil {
		t.Fatalf("set user edited: %v", err)
	}
	writeSynced(t, path, "set user edited", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET user_edited = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			string(edited), date, seq, userID, itemID)
	})
}

// SetLastError writes the failure code of the last attempt of the item itemID of userID
// (invalid_response, request_errored, too_long), by SQL: the scenarios of a success after
// failed attempts need an item that failed with one batch and is submitted with the next,
// which no store function writes until E3-07's « Relancer ».
func SetLastError(t testing.TB, path, userID, itemID, code string) {
	t.Helper()
	writeSynced(t, path, "set last error", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET last_error = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			code, date, seq, userID, itemID)
	})
}

// AddTag inserts a tag of userID by SQL and returns its id, until E4 writes a tag created by
// the user. name must be the normalised form (RG-58).
func AddTag(t testing.TB, path, userID, name string) int64 {
	t.Helper()
	var id int64
	writeSynced(t, path, "add tag", addTag(userID, name, &id))
	return id
}

// AttachTag attaches the tag tagID to the item itemID, both of userID, by SQL, with a new
// change_seq of the item, until E4 writes a correction of the tags: the référentiel counts the
// items that carry a tag (RG-52) and a correction by hand keeps them (RG-61).
func AttachTag(t testing.TB, path, userID, itemID string, tagID int64) {
	t.Helper()
	writeSynced(t, path, "attach tag", attachTag(userID, itemID, &tagID))
}

// AddTagsCarriedBy inserts a tag of userID for each name and attaches it to each item of
// itemIDs, as AddTag then AttachTag do, but through one connection: for the tests that need
// hundreds of tags. It returns the ids of the tags, in the order of names.
func AddTagsCarriedBy(t testing.TB, path, userID string, names []string, itemIDs ...string) []int64 {
	t.Helper()
	ids := make([]int64, len(names))
	updates := make([]syncedUpdate, 0, len(names)*(1+len(itemIDs)))
	for i, name := range names {
		updates = append(updates, addTag(userID, name, &ids[i]))
		for _, itemID := range itemIDs {
			updates = append(updates, attachTag(userID, itemID, &ids[i]))
		}
	}
	writeAllSynced(t, path, "add tags", updates...)
	return ids
}

// AddTagPerItem inserts a tag of userID for each name and attaches the i-th to the i-th item of
// itemIDs, as AddTag then AttachTag do for each pair, but through one connection: for the tests
// that give each of a hundred items a tag of its own. It returns the ids of the tags, in the
// order of names.
func AddTagPerItem(t testing.TB, path, userID string, names, itemIDs []string) []int64 {
	t.Helper()
	if len(names) != len(itemIDs) {
		t.Fatalf("add a tag per item: %d names for %d items", len(names), len(itemIDs))
	}
	ids := make([]int64, len(names))
	updates := make([]syncedUpdate, 0, 2*len(names))
	for i, name := range names {
		updates = append(updates, addTag(userID, name, &ids[i]), attachTag(userID, itemIDs[i], &ids[i]))
	}
	writeAllSynced(t, path, "add a tag per item", updates...)
	return ids
}

// addTag inserts the tag name of userID and stores its id in id.
func addTag(userID, name string, id *int64) syncedUpdate {
	return func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		result, err := tx.ExecContext(context.Background(),
			`INSERT INTO tags (user_id, name, updated_at, change_seq) VALUES (?, ?, ?, ?)`, userID, name, date, seq)
		if err != nil {
			return nil, err
		}
		*id, err = result.LastInsertId()
		return result, err
	}
}

// attachTag attaches the tag *tagID, read when the update runs, to the item itemID of userID.
func attachTag(userID, itemID string, tagID *int64) syncedUpdate {
	return func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		if _, err := tx.ExecContext(context.Background(),
			`INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, ?, ?)`, itemID, *tagID, userID); err != nil {
			return nil, err
		}
		return tx.ExecContext(context.Background(),
			`UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`, date, seq, userID, itemID)
	}
}

// DeleteTag marks the tag id of userID deleted, by SQL, until E4 writes a deletion or a merge
// of tags (RG-74).
func DeleteTag(t testing.TB, path, userID string, id int64) {
	t.Helper()
	writeSynced(t, path, "delete tag", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE tags SET deleted_at = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
			date, date, seq, userID, id)
	})
}

// SetBatchState writes the status and cost of the batch batchID of userID by SQL, until E3-02
// writes them when the results come back. A nil cost is stored as NULL.
func SetBatchState(t testing.TB, path, userID, batchID, status string, costUSD *float64) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	result, err := db.ExecContext(context.Background(),
		`UPDATE batches SET status = ?, cost_usd = ? WHERE user_id = ? AND id = ?`, status, costUSD, userID, batchID)
	if err != nil {
		t.Fatalf("set batch state: %v", err)
	}
	if n, err := result.RowsAffected(); err != nil || n != 1 {
		t.Fatalf("set batch state: %d rows written (%v), want 1", n, err)
	}
}

// openForRead opens the database at path read-only, for a helper that reads a state no store
// function reads yet.
func openForRead(t testing.TB, path string) *sql.DB {
	t.Helper()
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: "mode=ro"}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		t.Fatalf("open test database read-only: %v", err)
	}
	return db
}

// TagIDs returns the ids of the non-deleted tags of userID by name, read-only, until E4 reads
// the tags (GET /api/tags): the tests of a batch's results check which tags were created.
func TagIDs(t testing.TB, path, userID string) map[string]int64 {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT name, id FROM tags WHERE user_id = ? AND deleted_at IS NULL`, userID)
	if err != nil {
		t.Fatalf("read tags: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	ids := map[string]int64{}
	for rows.Next() {
		var (
			name string
			id   int64
		)
		if err := rows.Scan(&name, &id); err != nil {
			t.Fatalf("read tags: %v", err)
		}
		ids[name] = id
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read tags: %v", err)
	}
	return ids
}

// AnalysisColumns are columns of an item that store.Item does not carry.
type AnalysisColumns struct {
	SearchText        *string
	IncompleteRetried bool
	// Passages and ShownText are what its user did to its fiche, as stored, and its text as they read it.
	Passages, ShownText *string
}

// ItemAnalysisColumns reads the search texts, the passages and the cut-retry mark of the item itemID of
// userID, read-only, until E4 reads the search text (search) and E3-07 the mark: the tests of a
// batch's results check them (ADR-0007, RG-36).
func ItemAnalysisColumns(t testing.TB, path, userID, itemID string) AnalysisColumns {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var (
		cols                  AnalysisColumns
		text, passages, shown sql.Null[string]
	)
	if err := db.QueryRowContext(context.Background(),
		`SELECT search_text, incomplete_retried, passages, shown_text FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(
		&text, &cols.IncompleteRetried, &passages, &shown); err != nil {
		t.Fatalf("read item analysis columns: %v", err)
	}
	if text.Valid {
		cols.SearchText = &text.V
	}
	if passages.Valid {
		cols.Passages = &passages.V
	}
	if shown.Valid {
		cols.ShownText = &shown.V
	}
	return cols
}

// BatchClosing is the closing state of a batch row: its token sums (nil until written), cost,
// end and whether its results were unavailable.
type BatchClosing struct {
	Status                                  string
	Input, Output, CacheCreation, CacheRead *int64
	CostUSD                                 *float64
	EndedAt                                 *string
	ResultsUnavailable                      bool
	ResultsLinesRead                        *int64
}

// BatchClosingOf reads the closing state of the batch batchID of userID, read-only, until E3-08
// reads the tokens and the cost of a batch (Réglages): the tests of a batch's results check
// them (RG-80).
func BatchClosingOf(t testing.TB, path, userID, batchID string) BatchClosing {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var (
		c                                    BatchClosing
		input, output, creation, read, lines sql.Null[int64]
		cost                                 sql.Null[float64]
		endedAt                              sql.Null[string]
	)
	if err := db.QueryRowContext(context.Background(),
		`SELECT status, input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, ended_at,
		   results_unavailable_at IS NOT NULL, results_lines_read
		 FROM batches WHERE user_id = ? AND id = ?`, userID, batchID).Scan(
		&c.Status, &input, &output, &creation, &read, &cost, &endedAt, &c.ResultsUnavailable, &lines); err != nil {
		t.Fatalf("read batch closing: %v", err)
	}
	nullable := func(v sql.Null[int64]) *int64 {
		if !v.Valid {
			return nil
		}
		return &v.V
	}
	c.Input, c.Output, c.CacheCreation, c.CacheRead, c.ResultsLinesRead = nullable(input), nullable(output),
		nullable(creation), nullable(read), nullable(lines)
	if cost.Valid {
		c.CostUSD = &cost.V
	}
	if endedAt.Valid {
		c.EndedAt = &endedAt.V
	}
	return c
}

// RefuseItemWrites makes every later update of the item itemID of userID fail, by a trigger of
// the database at path: an update that would set the status toStatus, or any update when
// toStatus is empty. It plays a write of the store that fails for another reason than a context
// done (a constraint, a full disk), which no store function can be made to do otherwise: the
// tests of the follow-up check that such a failure neither blocks the batch for good nor loses a
// write (apply-batch-results design D8). userID and itemID are ids of the store.
func RefuseItemWrites(t testing.TB, path, userID, itemID, toStatus string) {
	t.Helper()
	when := "OLD.user_id = " + quoted(t, userID) + " AND OLD.id = " + quoted(t, itemID)
	if toStatus != "" {
		when += " AND NEW.status = " + quoted(t, toStatus)
	}
	refuse(t, path, "items", "storetest_refuse_item_"+itemID+toStatus, when)
}

// RefuseItemRevision makes every later write of the change_seq of the item itemID of userID fail, as
// RefuseItemWrites does, and lets its other columns be written: an operation that writes the item in
// two statements then fails at the second one (analysis-cost design D3).
func RefuseItemRevision(t testing.TB, path, userID, itemID string) {
	t.Helper()
	refuseOn(t, path, "UPDATE OF change_seq", "items", "storetest_refuse_revision_"+itemID,
		"OLD.user_id = "+quoted(t, userID)+" AND OLD.id = "+quoted(t, itemID))
}

// RefuseCategoryWrites makes every later update of the category id of userID fail, by a trigger of
// the database at path: an operation that writes several categories then fails in the middle
// (category-order design D4).
func RefuseCategoryWrites(t testing.TB, path, userID string, id int64) {
	t.Helper()
	text := strconv.FormatInt(id, 10)
	refuse(t, path, "categories", "storetest_refuse_category_"+text, "OLD.user_id = "+quoted(t, userID)+" AND OLD.id = "+text)
}

// RefuseBatchWrites makes every later update of the batch batchID of userID fail, by a trigger
// of the database at path, as RefuseItemWrites does for an item: the tests of the follow-up
// check that a batch row the store cannot write is logged and read again (design D8).
func RefuseBatchWrites(t testing.TB, path, userID, batchID string) {
	t.Helper()
	refuse(t, path, "batches", "storetest_refuse_batch_"+batchID,
		"OLD.user_id = "+quoted(t, userID)+" AND OLD.id = "+quoted(t, batchID))
}

// RefuseSettingWrites makes the database at path refuse every write of the setting key, or of the whole
// settings table when key is empty, so that a test proves a call writes nothing (morning-review), or
// writes two settings together or none (hundredth-item).
func RefuseSettingWrites(t testing.TB, path, key string) {
	t.Helper()
	when := "1"
	if key != "" {
		when = "NEW.key = " + quoted(t, key)
	}
	refuseOn(t, path, "INSERT", "settings", "storetest_refuse_setting_insert"+key, when)
	refuseOn(t, path, "UPDATE", "settings", "storetest_refuse_setting_update"+key, when)
}

// refuse creates the trigger name that aborts the updates of table matching when; name is built
// from values quoted checked.
func refuse(t testing.TB, path, table, name, when string) {
	t.Helper()
	refuseOn(t, path, "UPDATE", table, name, when)
}

// refuseOn creates the trigger name that aborts the statements event (UPDATE, UPDATE OF a column,
// INSERT) of table matching when.
func refuseOn(t testing.TB, path, event, table, name, when string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`CREATE TRIGGER `+name+` BEFORE `+event+` ON `+table+` WHEN `+when+
			` BEGIN SELECT RAISE(ABORT, 'storetest: write refused'); END`); err != nil {
		t.Fatalf("refuse writes of %s: %v", table, err)
	}
}

// quoted is value as an SQL string literal. A trigger takes no parameter: the ids and statuses
// written in it, and in its name, are checked to be non-empty, of letters, digits and
// underscores (ULIDs, statuses).
func quoted(t testing.TB, value string) string {
	t.Helper()
	if value == "" {
		t.Fatal("refuse writes: an empty id or status")
	}
	for _, c := range value {
		if (c < '0' || c > '9') && (c < 'A' || c > 'Z') && (c < 'a' || c > 'z') && c != '_' {
			t.Fatalf("refuse writes: %q is not an id nor a status", value)
		}
	}
	return "'" + value + "'"
}

// SetFicheJSON writes raw as the stored fiche of the item itemID of userID, by SQL: a fiche
// that may not decode, which no store function writes (every fiche written passed the schema).
// The tests of the API check that such a stored value is an internal error that quotes nothing
// (apply-batch-results design D13).
func SetFicheJSON(t testing.TB, path, userID, itemID, raw string) {
	t.Helper()
	writeSynced(t, path, "set fiche", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET fiche_json = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			raw, date, seq, userID, itemID)
	})
}

// IntegrityCheck returns the answer of PRAGMA integrity_check on the database at path, read
// only: "ok" for a sound database (tests of a backup's copy, nightly-backup).
func IntegrityCheck(t testing.TB, path string) string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var answer string
	if err := db.QueryRowContext(context.Background(), `PRAGMA integrity_check`).Scan(&answer); err != nil {
		t.Fatalf("integrity check: %v", err)
	}
	return answer
}

// MigrationVersion returns the last migration applied to the database at path, read only from
// goose's own table (tests that a backup migrates nothing, nightly-backup).
func MigrationVersion(t testing.TB, path string) int64 {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var version int64
	if err := db.QueryRowContext(context.Background(),
		`SELECT COALESCE(MAX(version_id), 0) FROM goose_db_version WHERE is_applied = 1`).Scan(&version); err != nil {
		t.Fatalf("read migration version: %v", err)
	}
	return version
}

// CreateAtVersion creates the database at path with the migrations up to version only: a
// database behind the binary, as an update finds it before it migrates (nightly-backup).
func CreateAtVersion(t testing.TB, path string, version int64) {
	t.Helper()
	if err := store.CreateAtVersion(context.Background(), path, version); err != nil {
		t.Fatalf("create database at version %d: %v", version, err)
	}
}

// HoldItemInsert begins a write transaction that inserts an item of userID, as the store's
// capture does between its insert and its commit, and leaves it uncommitted until the returned
// function rolls it back. No function of the store leaves a write open: tests of a backup taken
// during a write use it (nightly-backup). The insert writes a subset of the columns of
// insertItem (items.go) and advances the sequence in the same transaction.
func HoldItemInsert(t testing.TB, path, userID, itemID string) (rollback func()) {
	t.Helper()
	ctx := context.Background()
	db := openForWrite(t, path)
	db.SetMaxOpenConns(1)
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		_ = db.Close()
		t.Fatalf("begin write: %v", err)
	}
	var seq int64
	if err := tx.QueryRowContext(ctx, `UPDATE sync_sequence SET value = value + 1 WHERE id = 1 RETURNING value`).Scan(&seq); err != nil {
		_ = tx.Rollback()
		_ = db.Close()
		t.Fatalf("advance sequence: %v", err)
	}
	date := time.Now().UTC().Format(store.TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO items (id, user_id, kind, source, status, title, created_at, updated_at, change_seq)
		 VALUES (?, ?, 'note', 'share', 'queued', 'An uncommitted note', ?, ?, ?)`,
		itemID, userID, date, date, seq); err != nil {
		_ = tx.Rollback()
		_ = db.Close()
		t.Fatalf("insert item: %v", err)
	}
	return func() {
		if err := tx.Rollback(); err != nil {
			t.Errorf("roll back the write: %v", err)
		}
		if err := db.Close(); err != nil {
			t.Errorf("close database: %v", err)
		}
	}
}

// SetPinned pins or unpins the item itemID of userID, by SQL, until E4-03 writes the pin
// (RG-77): the tests of the library order put pinned items first within a category.
func SetPinned(t testing.TB, path, userID, itemID string, pinned bool) {
	t.Helper()
	value := 0
	if pinned {
		value = 1
	}
	writeSynced(t, path, "set pinned", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET is_pinned = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			value, date, seq, userID, itemID)
	})
}

// SetAnnotations writes the annotations of the item itemID of userID, nil for none, by SQL,
// until E4-03 writes them: the search reads them (RG-95).
func SetAnnotations(t testing.TB, path, userID, itemID string, annotations *string) {
	t.Helper()
	writeSynced(t, path, "set annotations", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET annotations = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			annotations, date, seq, userID, itemID)
	})
}

// SetItemCategory sets the category of the item itemID of userID, nil for À trier, by SQL,
// until E4-03 writes a correction of the category. The id is written as given, even another
// user's category: items.category_id references categories (id) only, and the tests of the
// library prove that such an item is never listed under the other user's category (RG-90).
func SetItemCategory(t testing.TB, path, userID, itemID string, categoryID *int64) {
	t.Helper()
	writeSynced(t, path, "set item category", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET category_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			categoryID, date, seq, userID, itemID)
	})
}

// SetSecondaryCategories replaces the other categories of the item itemID of userID by SQL, with a
// new change_seq of the item: unlike a correction by hand it leaves user_edited alone, and it checks
// nothing but the foreign keys, so that a test can give a deleted category.
func SetSecondaryCategories(t testing.TB, path, userID, itemID string, categoryIDs ...int64) {
	t.Helper()
	writeSynced(t, path, "set secondary categories", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		ctx := context.Background()
		if _, err := tx.ExecContext(ctx, `DELETE FROM item_categories WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
			return nil, err
		}
		for _, id := range categoryIDs {
			if _, err := tx.ExecContext(ctx,
				`INSERT INTO item_categories (item_id, category_id, user_id) VALUES (?, ?, ?)`, itemID, id, userID); err != nil {
				return nil, err
			}
		}
		return tx.ExecContext(ctx,
			`UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`, date, seq, userID, itemID)
	})
}

// SetCategoryColor writes the colour of the category id of userID, nil for none, by SQL, until
// E4-07 writes the colour of a category (RG-59).
func SetCategoryColor(t testing.TB, path, userID string, id int64, color *string) {
	t.Helper()
	writeSynced(t, path, "set category color", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE categories SET color = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			color, date, seq, userID, id)
	})
}

// SetCategoryParent writes the parent of the category id of userID, nil for a root, by SQL and
// without any check: the tests of the tree write with it the loops the store refuses (RG-51). The
// foreign key still wants a category of the same user.
func SetCategoryParent(t testing.TB, path, userID string, id int64, parentID *int64) {
	t.Helper()
	writeSynced(t, path, "set category parent", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE categories SET parent_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			parentID, date, seq, userID, id)
	})
}

// SetTitle writes the title of the item itemID of userID, by SQL: the extraction (RG-26) and
// the analysis write it, each after a longer setup; the tests of the search set it in one step.
func SetTitle(t testing.TB, path, userID, itemID, title string) {
	t.Helper()
	writeSynced(t, path, "set title", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET title = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			title, date, seq, userID, itemID)
	})
}

// SetSearchText writes the flattened fiche of the item itemID of userID, by SQL: the analysis
// writes it with a batch's results (E3-05); the tests of the search set it in one step.
func SetSearchText(t testing.TB, path, userID, itemID, text string) {
	t.Helper()
	writeSynced(t, path, "set search text", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET search_text = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			text, date, seq, userID, itemID)
	})
}

// SetCreatedAt writes the capture date of the item itemID of userID, by SQL: only the capture
// writes it, from the store's clock; the tests of the library order set dates without a clock
// (two items of the same millisecond, an order given out of sequence).
func SetCreatedAt(t testing.TB, path, userID, itemID string, createdAt time.Time) {
	t.Helper()
	writeSynced(t, path, "set created at", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET created_at = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			createdAt.UTC().Format(store.TimeLayout), date, seq, userID, itemID)
	})
}

// RenameTag renames the tag id of userID, by SQL, until E4-08 writes a renaming. name must be
// the normalised form (RG-58).
func RenameTag(t testing.TB, path, userID string, id int64, name string) {
	t.Helper()
	writeSynced(t, path, "rename tag", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE tags SET name = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			name, date, seq, userID, id)
	})
}

// DetachTag removes the tag tagID from the item itemID, both of userID, by SQL, with a new
// change_seq of the item, until E4-03 writes a correction of the tags.
func DetachTag(t testing.TB, path, userID, itemID string, tagID int64) {
	t.Helper()
	writeSynced(t, path, "detach tag", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		result, err := tx.ExecContext(context.Background(),
			`DELETE FROM item_tags WHERE user_id = ? AND item_id = ? AND tag_id = ?`, userID, itemID, tagID)
		if err != nil {
			return nil, err
		}
		if n, err := result.RowsAffected(); err != nil || n != 1 {
			return result, err
		}
		return tx.ExecContext(context.Background(),
			`UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`, date, seq, userID, itemID)
	})
}

// DeleteContentType makes the content type key a tombstone without content nor redirection, as
// store.DeleteContentType does (RG-72, RG-79), but by SQL and whatever the type: one of the start or
// one that has items, which the store refuses to delete. Content types are shared by every user
// (ADR-0022): no user_id.
func DeleteContentType(t testing.TB, path, key string) {
	t.Helper()
	writeSynced(t, path, "delete content type", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE content_types SET name = '', description = NULL, proposal_reason = NULL, deleted_at = ?, updated_at = ?, change_seq = ?
			 WHERE key = ? AND deleted_at IS NULL`, date, date, seq, key)
	})
}

// NewProposedType is a content type proposed by the AI, written by AddProposedType.
type NewProposedType struct {
	Key, Name, Reason string
}

// AddProposedType inserts a proposed content type, as the analysis does when it reads a
// proposal in an item's result, and gives it to the item itemID of userID, both writes with
// one new change_seq, and returns the type's id. The analysis writes it only through a batch's
// results (E3-02); the tests of the sync use this helper to write a type proposed for another
// user's item: content types are shared (ADR-0022), so its reason is synced to every user.
func AddProposedType(t testing.TB, path, userID, itemID string, p NewProposedType) int64 {
	t.Helper()
	var id int64
	writeSynced(t, path, "add proposed type", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		if err := tx.QueryRowContext(context.Background(),
			`INSERT INTO content_types (key, name, status, has_template, proposal_reason, updated_at, change_seq)
			 VALUES (?, ?, 'proposed', 0, ?, ?, ?) RETURNING id`, p.Key, p.Name, p.Reason, date, seq).Scan(&id); err != nil {
			return nil, err
		}
		return tx.ExecContext(context.Background(),
			`UPDATE items SET type_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			id, date, seq, userID, itemID)
	})
	return id
}

// DropSearchIndex drops the search index of the database at path: a real SQLite on which every
// search fails, for the tests that a failed search logs no query (read-api design D16). Any
// later write of a searched field fails too: its trigger no longer finds the index.
func DropSearchIndex(t testing.TB, path string) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(), `DROP TABLE items_fts`); err != nil {
		t.Fatalf("drop search index: %v", err)
	}
}

// SearchRowids returns the rowids of the search index of the database at path, ascending, read
// only: the index invariant is one row per live item, under its fts_rowid (read-api design D2).
func SearchRowids(t testing.TB, path string) []int64 {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(), `SELECT rowid FROM items_fts ORDER BY rowid`)
	if err != nil {
		t.Fatalf("read search index: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	rowids := []int64{}
	for rows.Next() {
		var rowid int64
		if err := rows.Scan(&rowid); err != nil {
			t.Fatalf("read search index: %v", err)
		}
		rowids = append(rowids, rowid)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read search index: %v", err)
	}
	return rowids
}

// DatabaseEpoch returns the epoch of the database at path, read only, and fails the test unless
// database_epoch holds exactly one row (read-api design D14).
func DatabaseEpoch(t testing.TB, path string) string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var (
		count int
		value string
	)
	if err := db.QueryRowContext(context.Background(),
		`SELECT COUNT(*), COALESCE(MAX(value), '') FROM database_epoch`).Scan(&count, &value); err != nil {
		t.Fatalf("read database epoch: %v", err)
	}
	if count != 1 {
		t.Fatalf("database_epoch holds %d rows, want 1", count)
	}
	return value
}

// HasDatabaseEpoch tells whether the database at path has the table database_epoch, read only:
// a database behind the binary, and its backup copy, have none (read-api design D14).
func HasDatabaseEpoch(t testing.TB, path string) bool {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var n int
	if err := db.QueryRowContext(context.Background(),
		`SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'database_epoch'`).Scan(&n); err != nil {
		t.Fatalf("look for the database epoch: %v", err)
	}
	return n == 1
}

// ExecWithoutSequence runs one SQL write on the database at path and returns the number of rows
// it changed, without advancing the modification sequence: only the tests of the search
// index's triggers use it, to prove that the triggers never touch sync_sequence nor change_seq
// (read-api design D2), and the helpers of what is not synced (feeds.go, hundreds.go). Every other
// state goes through a store function or a helper above.
func ExecWithoutSequence(t testing.TB, path, query string, args ...any) int64 {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the statement below is committed when Exec returns
	result, err := db.ExecContext(context.Background(), query, args...)
	if err != nil {
		t.Fatalf("write without sequence: %v", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		t.Fatalf("write without sequence: %v", err)
	}
	return n
}

// SetItemType gives the content type key to the item itemID of userID, by SQL, until E4-03
// writes a correction of the type: the analysis writes it only through a batch's results.
func SetItemType(t testing.TB, path, userID, itemID, key string) {
	t.Helper()
	writeSynced(t, path, "set item type", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET type_id = (SELECT id FROM content_types WHERE key = ?), updated_at = ?, change_seq = ?
			 WHERE user_id = ? AND id = ?`, key, date, seq, userID, itemID)
	})
}

// SetReadStatus writes the reading status of the item itemID of userID (to_read, in_progress,
// read), by SQL, until E4-04 writes the reading progress.
func SetReadStatus(t testing.TB, path, userID, itemID, status string) {
	t.Helper()
	writeSynced(t, path, "set read status", func(tx *sql.Tx, seq int64, date string) (sql.Result, error) {
		return tx.ExecContext(context.Background(),
			`UPDATE items SET read_status = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			status, date, seq, userID, itemID)
	})
}

// BeforeSearch is what SeedBeforeSearch wrote: the user, the item ids and the value of the
// modification sequence.
type BeforeSearch struct {
	UserID                      string
	Tagged, OldLink, OldDeleted string // item ids
	Sequence                    int64
}

// SeedBeforeSearch creates the database at path with the migrations up to 00007 only, the
// migration before the search index, and stores by SQL, as E3 left them: a user, an analysed
// item tagged `ancien`, a live link titled « Vieux lien » and a deleted one titled « Vieux
// supprimé » (read-api, « Items captured before the search existed are found »). SQL is the only
// way to write a schema no store function writes any more (docs/dev/testing.md).
func SeedBeforeSearch(t testing.TB, path string) BeforeSearch {
	t.Helper()
	ctx := context.Background()
	CreateAtVersion(t, path, 7)
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // every write below is committed
	seed := BeforeSearch{
		UserID: "01JB8Z6Q4M1X2Y3Z4A5B6C7E00", Tagged: "01JB8Z6Q4M1X2Y3Z4A5B6C7E03",
		OldLink: "01JB8Z6Q4M1X2Y3Z4A5B6C7E01", OldDeleted: "01JB8Z6Q4M1X2Y3Z4A5B6C7E02",
	}
	const date = "2026-11-20T10:00:00.000Z"
	var base int64
	if err := db.QueryRowContext(ctx, `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&base); err != nil {
		t.Fatalf("read sequence: %v", err)
	}
	statements := []struct {
		query string
		args  []any
	}{
		{`INSERT INTO users (id, name, api_token_hash, created_at) VALUES (?, 'owner', 'hash', ?)`, []any{seed.UserID, date}},
		{
			`INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, title, created_at, updated_at, change_seq)
		  VALUES (?, ?, 'link', 'share', 'https://example.com/old', 'https://example.com/old', 'extracted', 'Vieux lien', ?, ?, ?)`,
			[]any{seed.OldLink, seed.UserID, date, date, base + 1},
		},
		{
			`INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, title, created_at, updated_at, deleted_at, change_seq)
		  VALUES (?, ?, 'link', 'share', 'https://example.com/gone', 'https://example.com/gone', 'extracted', 'Vieux supprimé', ?, ?, ?, ?)`,
			[]any{seed.OldDeleted, seed.UserID, date, date, date, base + 2},
		},
		{
			`INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, title, search_text, fiche_json, type_id,
		    analyzed_at, created_at, updated_at, change_seq)
		  VALUES (?, ?, 'link', 'share', 'https://example.com/tip', 'https://example.com/tip', 'analyzed', 'Un article',
		    'Une fiche', '{"template":"tip","summary":"A tip","steps":["Do it"]}', 3, ?, ?, ?, ?)`,
			[]any{seed.Tagged, seed.UserID, date, date, date, base + 3},
		},
		{`INSERT INTO tags (id, user_id, name, updated_at, change_seq) VALUES (1, ?, 'ancien', ?, ?)`, []any{seed.UserID, date, base + 4}},
		{`INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, 1, ?)`, []any{seed.Tagged, seed.UserID}},
		{`UPDATE sync_sequence SET value = ? WHERE id = 1`, []any{base + 4}},
	}
	for _, st := range statements {
		if _, err := db.ExecContext(ctx, st.query, st.args...); err != nil {
			t.Fatalf("seed the database before the search: %v", err)
		}
	}
	seed.Sequence = base + 4
	return seed
}
