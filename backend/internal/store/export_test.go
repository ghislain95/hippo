package store

import (
	"context"
	"database/sql"
	"io/fs"
	"sort"
	"testing"
	"testing/fstest"
	"time"

	"github.com/pressly/goose/v3"
)

// TokenHashForTest reads the stored token hash of a user (tests only).
func TokenHashForTest(t testing.TB, s *Store, userID string) string {
	t.Helper()
	var hash string
	if err := s.db.QueryRowContext(t.Context(), `SELECT api_token_hash FROM users WHERE id = ?`, userID).Scan(&hash); err != nil {
		t.Fatalf("read token hash: %v", err)
	}
	return hash
}

// SequenceForTest reads the current value of the modification sequence (tests only).
func SequenceForTest(t testing.TB, s *Store) int64 {
	t.Helper()
	var value int64
	if err := s.db.QueryRowContext(t.Context(), `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&value); err != nil {
		t.Fatalf("read sequence: %v", err)
	}
	return value
}

// ItemCountForTest counts the items of a user (tests only).
func ItemCountForTest(t testing.TB, s *Store, userID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM items WHERE user_id = ?`, userID).Scan(&count); err != nil {
		t.Fatalf("count items: %v", err)
	}
	return count
}

// NullColumnsForTest tells, for the nullable text columns of an item, which ones hold NULL
// (tests only): an absent value must be NULL, never "".
func NullColumnsForTest(t testing.TB, s *Store, userID, id string) map[string]bool {
	t.Helper()
	columns := []string{"url", "normalized_url", "site_name", "user_note", "extraction_mode", "content_text", "fiche_json", "deleted_at"}
	values := make([]bool, len(columns))
	dest := make([]any, len(columns))
	for i := range values {
		dest[i] = &values[i]
	}
	err := s.db.QueryRowContext(t.Context(), `SELECT url IS NULL, normalized_url IS NULL, site_name IS NULL,
		user_note IS NULL, extraction_mode IS NULL, content_text IS NULL, fiche_json IS NULL,
		deleted_at IS NULL FROM items WHERE user_id = ? AND id = ?`, userID, id).Scan(dest...)
	if err != nil {
		t.Fatalf("read null columns: %v", err)
	}
	nulls := make(map[string]bool, len(columns))
	for i, column := range columns {
		nulls[column] = values[i]
	}
	return nulls
}

// CaptureSkippingLookupsForTest is CaptureItem without the client id and normalised URL
// lookups, as if another writer had committed the same client id or link in between: it
// reaches the safety net of each insert.
func CaptureSkippingLookupsForTest(t testing.TB, s *Store, userID string, in NewItem, merge NoteMerge) (Item, bool, error) {
	t.Helper()
	return s.captureItem(t.Context(), userID, in, merge, false)
}

// SeedVersion2ForTest creates the database at path with the migrations up to 00002 only, and
// stores a user and a link captured with clientID as E2-01 did, in items.client_id (tests of
// 00003 only). It returns the ids of the user and the item.
func SeedVersion2ForTest(t testing.TB, path, clientID string) (userID, itemID string) {
	t.Helper()
	ctx := t.Context()
	db, err := sql.Open("sqlite", dsn(path))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }() // every write below is committed
	provider, err := migrationProvider(db)
	if err != nil {
		t.Fatalf("load migrations: %v", err)
	}
	if _, err := provider.UpTo(ctx, 2); err != nil {
		t.Fatalf("migrate to version 2: %v", err)
	}
	userID, itemID = "01JB8Z6Q4M1X2Y3Z4A5B6C7D80", "01JB8Z6Q4M1X2Y3Z4A5B6C7D81"
	const date = "2026-10-26T10:00:00.000Z"
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, name, api_token_hash, created_at) VALUES (?, 'owner', 'hash', ?)`,
		userID, date); err != nil {
		t.Fatalf("seed user: %v", err)
	}
	// The schema of 00002_items.sql: client_id is a column of items, normalized_url is NULL.
	if _, err := db.ExecContext(ctx,
		`INSERT INTO items (id, user_id, kind, source, url, client_id, status, title, created_at, updated_at, change_seq)
		 VALUES (?, ?, 'link', 'share', 'https://example.com/a', ?, 'queued', 'example.com', ?, ?, 1)`,
		itemID, userID, clientID, date, date); err != nil {
		t.Fatalf("seed item: %v", err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE sync_sequence SET value = 1 WHERE id = 1`); err != nil {
		t.Fatalf("seed sequence: %v", err)
	}
	return userID, itemID
}

// InsertAssetRowForTest inserts an asset row by SQL, with the user and item it is given (tests
// of 00004 only: no function of the store can write an asset of another user than its item's).
func InsertAssetRowForTest(t testing.TB, s *Store, id, itemID, userID string) error {
	t.Helper()
	_, err := s.db.ExecContext(t.Context(),
		`INSERT INTO assets (id, item_id, user_id, path, mime_type, size_bytes, created_at)
		 VALUES (?, ?, ?, 'test.png', 'image/png', 1, '2026-10-27T10:00:00.000Z')`, id, itemID, userID)
	return err
}

// AssetCountForTest counts the assets of a user (tests only).
func AssetCountForTest(t testing.TB, s *Store, userID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM assets WHERE user_id = ?`, userID).Scan(&count); err != nil {
		t.Fatalf("count assets: %v", err)
	}
	return count
}

// ItemAssetsForTest lists the assets of an item of a user, as the item read back does (tests
// only).
func ItemAssetsForTest(t testing.TB, s *Store, userID, itemID string) ([]Asset, error) {
	t.Helper()
	return assetsOfItem(t.Context(), s.db, userID, itemID)
}

// AttemptCountForTest counts the extraction attempt rows of a user (tests only).
func AttemptCountForTest(t testing.TB, s *Store, userID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM extraction_attempts WHERE user_id = ?`, userID).Scan(&count); err != nil {
		t.Fatalf("count extraction attempts: %v", err)
	}
	return count
}

// AttemptUnderWayForTest tells whether the attempt of an item has its started_at set (tests
// only).
func AttemptUnderWayForTest(t testing.TB, s *Store, userID, itemID string) bool {
	t.Helper()
	var underWay bool
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT started_at IS NOT NULL FROM extraction_attempts WHERE user_id = ? AND item_id = ?`, userID, itemID).Scan(&underWay); err != nil {
		t.Fatalf("read extraction attempt: %v", err)
	}
	return underWay
}

// InsertDeferredPDFAttemptForTest writes the attempt row that E2-05 left for a link answered as
// a PDF (tests only: no function of the store writes it any more).
func InsertDeferredPDFAttemptForTest(t testing.TB, s *Store, userID, itemID string) {
	t.Helper()
	if _, err := s.db.ExecContext(t.Context(),
		`INSERT INTO extraction_attempts (item_id, user_id, outcome) VALUES (?, ?, 'deferred_pdf')`, itemID, userID); err != nil {
		t.Fatalf("insert deferred attempt: %v", err)
	}
}

// SeedVersion5ForTest creates the database at path with the migrations up to 00005 only, and
// stores, by SQL as E2 did, a user and two items: an extracted link and a queued note (tests of
// 00006 only). It returns the ids of the user and the items, and the value of the sequence.
func SeedVersion5ForTest(t testing.TB, path string) (userID string, itemIDs []string, sequence int64) {
	t.Helper()
	ctx := t.Context()
	db, err := sql.Open("sqlite", dsn(path))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }() // every write below is committed
	provider, err := migrationProvider(db)
	if err != nil {
		t.Fatalf("load migrations: %v", err)
	}
	if _, err := provider.UpTo(ctx, 5); err != nil {
		t.Fatalf("migrate to version 5: %v", err)
	}
	userID = "01JB8Z6Q4M1X2Y3Z4A5B6C7D90"
	itemIDs = []string{"01JB8Z6Q4M1X2Y3Z4A5B6C7D91", "01JB8Z6Q4M1X2Y3Z4A5B6C7D92"}
	const date = "2026-11-01T10:00:00.000Z"
	if _, err := db.ExecContext(ctx, `INSERT INTO users (id, name, api_token_hash, created_at) VALUES (?, 'owner', 'hash', ?)`,
		userID, date); err != nil {
		t.Fatalf("seed user: %v", err)
	}
	if _, err := db.ExecContext(ctx,
		`INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, extraction_mode, title, created_at, updated_at, extracted_at, change_seq)
		 VALUES (?, ?, 'link', 'share', 'https://example.com/a', 'https://example.com/a', 'extracted', 'full', 'A page', ?, ?, ?, 1)`,
		itemIDs[0], userID, date, date, date); err != nil {
		t.Fatalf("seed link: %v", err)
	}
	if _, err := db.ExecContext(ctx,
		`INSERT INTO items (id, user_id, kind, source, user_note, status, title, created_at, updated_at, change_seq)
		 VALUES (?, ?, 'note', 'share', 'An idea', 'queued', 'An idea', ?, ?, 2)`,
		itemIDs[1], userID, date, date); err != nil {
		t.Fatalf("seed note: %v", err)
	}
	if _, err := db.ExecContext(ctx, `UPDATE sync_sequence SET value = 2 WHERE id = 1`); err != nil {
		t.Fatalf("seed sequence: %v", err)
	}
	return userID, itemIDs, 2
}

// ContentTypeRowForTest is a row of content_types as the migration wrote it (tests only).
type ContentTypeRowForTest struct {
	ID             int64
	Key            string
	Name           string
	Status         string
	HasTemplate    int64
	ProposalReason *string
	UpdatedAt      string
	Deleted        bool
	ChangeSeq      int64
}

// ContentTypeRowsForTest reads every row of content_types, by id (tests only).
func ContentTypeRowsForTest(t testing.TB, s *Store) []ContentTypeRowForTest {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT id, key, name, status, has_template, proposal_reason, updated_at, deleted_at IS NOT NULL, change_seq
		 FROM content_types ORDER BY id`)
	if err != nil {
		t.Fatalf("read content types: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var types []ContentTypeRowForTest
	for rows.Next() {
		var (
			row    ContentTypeRowForTest
			reason sql.Null[string]
		)
		if err := rows.Scan(&row.ID, &row.Key, &row.Name, &row.Status, &row.HasTemplate, &reason, &row.UpdatedAt, &row.Deleted,
			&row.ChangeSeq); err != nil {
			t.Fatalf("read content types: %v", err)
		}
		row.ProposalReason = ptr(reason)
		types = append(types, row)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read content types: %v", err)
	}
	return types
}

// ClassificationNullsForTest tells whether type_id, category_id and batch_id of an item are
// NULL (tests only).
func ClassificationNullsForTest(t testing.TB, s *Store, userID, itemID string) (typeNull, categoryNull, batchNull bool) {
	t.Helper()
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT type_id IS NULL, category_id IS NULL, batch_id IS NULL FROM items WHERE user_id = ? AND id = ?`,
		userID, itemID).Scan(&typeNull, &categoryNull, &batchNull); err != nil {
		t.Fatalf("read classification columns: %v", err)
	}
	return typeNull, categoryNull, batchNull
}

// CategoriesSeededAtForTest reads the seeding marker of a user, nil when NULL (tests only).
func CategoriesSeededAtForTest(t testing.TB, s *Store, userID string) *string {
	t.Helper()
	var marker sql.Null[string]
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT categories_seeded_at FROM users WHERE id = ?`, userID).Scan(&marker); err != nil {
		t.Fatalf("read seeding marker: %v", err)
	}
	return ptr(marker)
}

// CategoryRowForTest is a row of categories as stored (tests only).
type CategoryRowForTest struct {
	ID             int64
	UserID         string
	Name           string
	Description    *string
	ParentID       *int64
	Status         string
	ProposalReason *string
	Color          *string
	Icon           *string
	Position       *int
	CreatedAt      string
	UpdatedAt      string
	Deleted        bool
	ChangeSeq      int64
}

// CategoryRowsForTest reads every row of categories of a user, deleted ones included, by id
// (tests only).
func CategoryRowsForTest(t testing.TB, s *Store, userID string) []CategoryRowForTest {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT id, user_id, name, description, parent_id, status, proposal_reason, color, icon, position, created_at, updated_at,
		   deleted_at IS NOT NULL, change_seq
		 FROM categories WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read categories: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var categories []CategoryRowForTest
	for rows.Next() {
		var (
			row                                      CategoryRowForTest
			description, proposalReason, color, icon sql.Null[string]
			parentID                                 sql.Null[int64]
			position                                 sql.Null[int]
		)
		if err := rows.Scan(&row.ID, &row.UserID, &row.Name, &description, &parentID, &row.Status, &proposalReason,
			&color, &icon, &position, &row.CreatedAt, &row.UpdatedAt, &row.Deleted, &row.ChangeSeq); err != nil {
			t.Fatalf("read categories: %v", err)
		}
		row.Description, row.ParentID, row.ProposalReason, row.Color, row.Icon = ptr(description), ptr(parentID), ptr(proposalReason), ptr(color), ptr(icon)
		row.Position = ptr(position)
		categories = append(categories, row)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read categories: %v", err)
	}
	return categories
}

// Version6ForTest is what SeedVersion6ForTest stored.
type Version6ForTest struct {
	UserID, OtherUserID string
	CategoryIDs         map[string]int64 // the starting tree of the user, by name
	ItemIDs             []string         // an extracted link, then a submitted one
	BatchID             string           // in progress, holding the submitted link
}

// SeedVersion6ForTest creates the database at path with the migrations up to 00006 only, and
// stores by SQL, as E3-01 did, two users, the former starting tree of the first (24 categories, no
// normalised name), an extracted link and a link submitted with a batch in progress (tests of
// 00007 only). extra runs further SQL on the version-6 base before it is closed.
func SeedVersion6ForTest(t testing.TB, path string, extra ...string) Version6ForTest {
	t.Helper()
	ctx := t.Context()
	db, err := sql.Open("sqlite", dsn(path))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }() // every write below is committed
	provider, err := migrationProvider(db)
	if err != nil {
		t.Fatalf("load migrations: %v", err)
	}
	if _, err := provider.UpTo(ctx, 6); err != nil {
		t.Fatalf("migrate to version 6: %v", err)
	}
	seed := Version6ForTest{
		UserID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0", OtherUserID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DB1",
		CategoryIDs: map[string]int64{},
		ItemIDs:     []string{"01JB8Z6Q4M1X2Y3Z4A5B6C7DB2", "01JB8Z6Q4M1X2Y3Z4A5B6C7DB3"},
		BatchID:     "01JB8Z6Q4M1X2Y3Z4A5B6C7DB4",
	}
	const date = "2026-11-06T10:00:00.000Z"
	exec := func(what, query string, args ...any) {
		t.Helper()
		if _, err := db.ExecContext(ctx, query, args...); err != nil {
			t.Fatalf("seed %s: %v", what, err)
		}
	}
	seq := int64(7) // the seven content types of 00006
	next := func() int64 { seq++; return seq }
	for _, userID := range []string{seed.UserID, seed.OtherUserID} {
		exec("user", `INSERT INTO users (id, name, api_token_hash, created_at, categories_seeded_at) VALUES (?, ?, ?, ?, ?)`,
			userID, "user "+userID, "hash "+userID, date, date)
	}
	// The schema of 00006_analysis.sql: categories have no name_key.
	insertCategory := func(name string, description *string, parentID *int64) int64 {
		var id int64
		if err := db.QueryRowContext(ctx,
			`INSERT INTO categories (user_id, name, description, parent_id, status, created_at, updated_at, change_seq)
			 VALUES (?, ?, ?, ?, 'active', ?, ?, ?) RETURNING id`,
			seed.UserID, name, description, parentID, date, date, next()).Scan(&id); err != nil {
			t.Fatalf("seed category: %v", err)
		}
		return id
	}
	for _, root := range FormerStartingTree {
		rootID := insertCategory(root.Name, &root.Description, nil)
		seed.CategoryIDs[root.Name] = rootID
		for _, sub := range root.Children {
			seed.CategoryIDs[sub.Name] = insertCategory(sub.Name, nil, &rootID)
		}
	}
	exec("batch", `INSERT INTO batches (id, user_id, anthropic_batch_id, status, model, prompt_version, envelope_version, item_count, created_at, sent_at)
		VALUES (?, ?, 'msgbatch_v6', 'in_progress', 'claude-haiku-test', 3, 1, 1, ?, ?)`, seed.BatchID, seed.UserID, date, date)
	exec("extracted link", `INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, extraction_mode, title, created_at, updated_at, extracted_at, change_seq)
		VALUES (?, ?, 'link', 'share', 'https://example.com/a', 'https://example.com/a', 'extracted', 'full', 'A page', ?, ?, ?, ?)`,
		seed.ItemIDs[0], seed.UserID, date, date, date, next())
	exec("submitted link", `INSERT INTO items (id, user_id, kind, source, url, normalized_url, status, extraction_mode, title, created_at, updated_at, extracted_at, batch_id, change_seq)
		VALUES (?, ?, 'link', 'share', 'https://example.com/b', 'https://example.com/b', 'submitted', 'full', 'B page', ?, ?, ?, ?, ?)`,
		seed.ItemIDs[1], seed.UserID, date, date, date, seed.BatchID, next())
	exec("sequence", `UPDATE sync_sequence SET value = ? WHERE id = 1`, seq)
	for _, query := range extra {
		exec("extra", query)
	}
	return seed
}

// MigrateOnlyForTest applies every migration to the database at path, without what Open does
// after them (the normalised names of the categories), and returns a connection to it, closed
// when the test ends (tests of 00007 only).
func MigrateOnlyForTest(t testing.TB, path string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", dsn(path))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	if err := migrate(t.Context(), db); err != nil {
		t.Fatalf("migrate: %v", err)
	}
	return db
}

// CategoryKeysForTest reads the name_key of every category of a user, by id, "" for NULL, and
// tells how many are NULL (tests only).
func CategoryKeysForTest(t testing.TB, s *Store, userID string) (keys map[int64]string, nulls int) {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(), `SELECT id, name_key FROM categories WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read category keys: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	keys = map[int64]string{}
	for rows.Next() {
		var (
			id  int64
			key sql.Null[string]
		)
		if err := rows.Scan(&id, &key); err != nil {
			t.Fatalf("read category keys: %v", err)
		}
		if !key.Valid {
			nulls++
		}
		keys[id] = key.V
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read category keys: %v", err)
	}
	return keys, nulls
}

// TagRowForTest is a row of tags as stored (tests only).
type TagRowForTest struct {
	ID        int64
	Name      string
	Deleted   bool
	ChangeSeq int64
}

// TagRowsForTest reads every tag of a user, deleted ones included, by id (tests only).
func TagRowsForTest(t testing.TB, s *Store, userID string) []TagRowForTest {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT id, name, deleted_at IS NOT NULL, change_seq FROM tags WHERE user_id = ? ORDER BY id`, userID)
	if err != nil {
		t.Fatalf("read tags: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	tags := []TagRowForTest{}
	for rows.Next() {
		var row TagRowForTest
		if err := rows.Scan(&row.ID, &row.Name, &row.Deleted, &row.ChangeSeq); err != nil {
			t.Fatalf("read tags: %v", err)
		}
		tags = append(tags, row)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read tags: %v", err)
	}
	return tags
}

// ItemTagRowsForTest counts the item_tags rows of a user (tests only).
func ItemTagRowsForTest(t testing.TB, s *Store, userID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM item_tags WHERE user_id = ?`, userID).Scan(&count); err != nil {
		t.Fatalf("count item tags: %v", err)
	}
	return count
}

// AnalysisColumnsForTest reads the columns of an item that store.Item does not carry (tests
// only).
func AnalysisColumnsForTest(t testing.TB, s *Store, userID, itemID string) (searchText string, incompleteRetried bool) {
	t.Helper()
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT search_text, incomplete_retried FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&searchText, &incompleteRetried); err != nil {
		t.Fatalf("read analysis columns: %v", err)
	}
	return searchText, incompleteRetried
}

// BatchRowForTest is the closing state of a batch row (tests only).
type BatchRowForTest struct {
	Status               string
	Input, Output        *int64
	CacheCreation        *int64
	CacheRead            *int64
	CostUSD              *float64
	EndedAt              *string
	ResultsUnavailableAt *string
	ResultsLinesRead     *int64
}

// BatchRowForTestOf reads the closing state of a batch of a user (tests only).
func BatchRowForTestOf(t testing.TB, s *Store, userID, batchID string) BatchRowForTest {
	t.Helper()
	var (
		row                                  BatchRowForTest
		input, output, creation, read, lines sql.Null[int64]
		cost                                 sql.Null[float64]
		endedAt, unavailableAt               sql.Null[string]
	)
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT status, input_tokens, output_tokens, cache_creation_input_tokens, cache_read_input_tokens, cost_usd, ended_at,
		   results_unavailable_at, results_lines_read FROM batches WHERE user_id = ? AND id = ?`, userID, batchID).Scan(
		&row.Status, &input, &output, &creation, &read, &cost, &endedAt, &unavailableAt, &lines); err != nil {
		t.Fatalf("read batch: %v", err)
	}
	row.Input, row.Output, row.CacheCreation, row.CacheRead = ptr(input), ptr(output), ptr(creation), ptr(read)
	row.CostUSD, row.EndedAt, row.ResultsUnavailableAt, row.ResultsLinesRead = ptr(cost), ptr(endedAt), ptr(unavailableAt), ptr(lines)
	return row
}

// HoldCaptureForTest begins a write transaction that inserts a new item of userID through the
// capture's own insert, and leaves it open, uncommitted, until the returned function rolls it
// back (tests of a snapshot taken during a write).
func HoldCaptureForTest(t testing.TB, s *Store, userID string, in NewItem) (rollback func()) {
	t.Helper()
	tx, err := s.db.BeginTx(t.Context(), nil)
	if err != nil {
		t.Fatalf("begin write: %v", err)
	}
	if _, err := s.insertItem(t.Context(), tx, userID, in, s.now().UTC()); err != nil {
		_ = tx.Rollback()
		t.Fatalf("insert item: %v", err)
	}
	return func() {
		if err := tx.Rollback(); err != nil {
			t.Errorf("roll back the write: %v", err)
		}
	}
}

// SnapshotDBForTest opens the connection Snapshot copies the database through (tests that it
// cannot write).
func SnapshotDBForTest(t testing.TB, path string) *sql.DB {
	t.Helper()
	db, err := openSnapshotSource(path)
	if err != nil {
		t.Fatalf("open snapshot connection: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

// MigrateFirstForTest opens the database at path with a goose provider over the first n
// migration files only, as an older binary would after a rollback, and runs Up. It returns the
// versions Up applied and its error (tests of analyze-and-retry, task 2.2).
func MigrateFirstForTest(t testing.TB, path string, n int) (applied []int64, err error) {
	t.Helper()
	files, err := fs.Sub(migrations, "migrations")
	if err != nil {
		t.Fatalf("load migrations: %v", err)
	}
	names, err := fs.Glob(files, "*.sql")
	if err != nil {
		t.Fatalf("list migrations: %v", err)
	}
	sort.Strings(names)
	if n > len(names) {
		t.Fatalf("%d migrations wanted, %d embedded", n, len(names))
	}
	older := fstest.MapFS{}
	for _, name := range names[:n] {
		data, err := fs.ReadFile(files, name)
		if err != nil {
			t.Fatalf("read migration %s: %v", name, err)
		}
		older[name] = &fstest.MapFile{Data: data}
	}
	db, err := sql.Open("sqlite", dsn(path))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	defer func() { _ = db.Close() }() // Up commits what it applies
	provider, err := goose.NewProvider(goose.DialectSQLite3, db, older)
	if err != nil {
		t.Fatalf("load the first %d migrations: %v", n, err)
	}
	results, err := provider.Up(t.Context())
	for _, r := range results {
		applied = append(applied, r.Source.Version)
	}
	return applied, err
}

// StampEpochForTest writes a new epoch into the database copy at path, as Snapshot does after
// its VACUUM INTO (tests of a stamping that fails).
func StampEpochForTest(ctx context.Context, path string) error {
	return stampEpoch(ctx, path)
}

// TombstoneColumnsForTest reads, for an item of a user deleted or not, every column the deletion
// clears or keeps, by name; a NULL is nil (tests of DeleteItem only).
func TombstoneColumnsForTest(t testing.TB, s *Store, userID, itemID string) map[string]any {
	t.Helper()
	columns := []string{
		"title", "search_text", "user_edited", "url", "normalized_url", "site_name", "user_note", "content_text",
		"fiche_json", "content_ok", "content_issue", "language", "freshness", "annotations", "reading_minutes", "type_id",
		"category_id", "model", "prompt_version", "schema_version", "envelope_version", "last_error", "read_progress_at",
		"is_pinned", "kind", "source", "status", "batch_id", "is_private", "created_at", "attempts", "deleted_at",
		"updated_at", "change_seq", "analysis_cost_micro_usd", "voice_outcome", "voice_at", "transcript", "transcript_model",
		"screen_outcome", "screen_at", "screen_text", "screen_shown", "screen_model", "screen_prompt_version",
		"web_question", "related_analyzed_at", "web_supplement", "web_text", "web_searched_at", "web_model",
		"web_prompt_version", "web_analyzed_at", "web_removed", "note_left_out", "note_added", "given_title",
		"passages", "shown_text",
	}
	values := make([]any, len(columns))
	dest := make([]any, len(columns))
	for i := range values {
		dest[i] = &values[i]
	}
	query := `SELECT `
	for i, column := range columns {
		if i > 0 {
			query += ", "
		}
		query += column
	}
	if err := s.db.QueryRowContext(t.Context(), query+` FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(dest...); err != nil {
		t.Fatalf("read tombstone columns: %v", err)
	}
	row := make(map[string]any, len(columns))
	for i, column := range columns {
		row[column] = values[i]
	}
	return row
}

// SearchIndexRowsForTest counts the rows of the search index of an item (tests only).
func SearchIndexRowsForTest(t testing.TB, s *Store, itemID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT COUNT(*) FROM items_fts WHERE rowid IN (SELECT fts_rowid FROM items_fts_rowids WHERE item_id = ?)`,
		itemID).Scan(&count); err != nil {
		t.Fatalf("count search index rows: %v", err)
	}
	return count
}

// CaptureIDCountForTest counts the client ids recorded for an item of a user (tests only).
func CaptureIDCountForTest(t testing.TB, s *Store, userID, itemID string) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(),
		`SELECT COUNT(*) FROM capture_ids WHERE user_id = ? AND item_id = ?`, userID, itemID).Scan(&count); err != nil {
		t.Fatalf("count capture ids: %v", err)
	}
	return count
}

// RowExistsForTest tells whether table holds the row of value, live or deleted, any user's
// (tests of PurgeTombstones): an item or its search map row by item id, a category or a tag by
// id, a content type by key.
func RowExistsForTest(t testing.TB, s *Store, table string, value any) bool {
	t.Helper()
	queries := map[string]string{
		"items":            `SELECT COUNT(*) FROM items WHERE id = ?`,
		"items_fts_rowids": `SELECT COUNT(*) FROM items_fts_rowids WHERE item_id = ?`,
		"categories":       `SELECT COUNT(*) FROM categories WHERE id = ?`,
		"tags":             `SELECT COUNT(*) FROM tags WHERE id = ?`,
		"content_types":    `SELECT COUNT(*) FROM content_types WHERE key = ?`,
	}
	query, ok := queries[table]
	if !ok {
		t.Fatalf("no row lookup for table %s", table)
	}
	var count int
	if err := s.db.QueryRowContext(t.Context(), query, value).Scan(&count); err != nil {
		t.Fatalf("look for a row of %s: %v", table, err)
	}
	return count > 0
}

// SearchSegmentsForTest counts the segments of the search index: one after the FTS5 optimize
// command, more after writes in separate transactions (tests of PurgeTombstones).
func SearchSegmentsForTest(t testing.TB, s *Store) int {
	t.Helper()
	var count int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(DISTINCT segid) FROM items_fts_idx`).Scan(&count); err != nil {
		t.Fatalf("count search index segments: %v", err)
	}
	return count
}

// LastReviewForTest reads the review date of a user, nil before any review (tests only: the API
// answers it with the review and the sync).
func LastReviewForTest(t testing.TB, s *Store, userID string) *time.Time {
	t.Helper()
	date, err := lastReviewAt(t.Context(), s.db, userID)
	if err != nil {
		t.Fatalf("read last review: %v", err)
	}
	return date
}

// FinalTargetForTest runs finalTarget in a read-only transaction (tests of the redirections of
// merged categories, manage-categories design D8).
func FinalTargetForTest(t testing.TB, s *Store, userID string, id int64) (int64, bool) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	target, found, err := finalTarget(t.Context(), tx, userID, id)
	if err != nil {
		t.Fatalf("finalTarget: %v", err)
	}
	return target, found
}

// CategoryRedirectionsForTest reads where each merged category of a user went, by id (tests only).
func CategoryRedirectionsForTest(t testing.TB, s *Store, userID string) map[int64]int64 {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT id, merged_into_id FROM categories WHERE user_id = ? AND merged_into_id IS NOT NULL`, userID)
	if err != nil {
		t.Fatalf("read redirections: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	redirections := map[int64]int64{}
	for rows.Next() {
		var id, target int64
		if err := rows.Scan(&id, &target); err != nil {
			t.Fatalf("read redirections: %v", err)
		}
		redirections[id] = target
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read redirections: %v", err)
	}
	return redirections
}

// FinalTypeForTest runs finalType in a read-only transaction (tests of the redirections of
// merged content types, manage-types-and-tags design D2).
func FinalTypeForTest(t testing.TB, s *Store, id int64) (int64, bool) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	target, found, err := finalType(t.Context(), tx, id)
	if err != nil {
		t.Fatalf("finalType: %v", err)
	}
	return target, found
}

// FinalTagForTest runs finalTag in a read-only transaction (tests of the redirections of merged
// tags, manage-types-and-tags design D2).
func FinalTagForTest(t testing.TB, s *Store, userID string, id int64) (int64, bool) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	target, found, err := finalTag(t.Context(), tx, userID, id)
	if err != nil {
		t.Fatalf("finalTag: %v", err)
	}
	return target, found
}

// PaletteEntryForTest is a starting root's name and its palette colour.
type PaletteEntryForTest struct {
	Name, Color string
}

// FormerPaletteForTest returns the name and the colour of each root of the former starting tree, in
// its order, as the seeding wrote them (tests of 00014_category_palette.sql).
func FormerPaletteForTest() []PaletteEntryForTest {
	palette := make([]PaletteEntryForTest, 0, len(FormerStartingTree))
	for _, root := range FormerStartingTree {
		palette = append(palette, PaletteEntryForTest{Name: root.Name, Color: root.Color})
	}
	return palette
}

// MigrationSQLForTest returns the embedded migration file name, as goose reads it (tests only).
func MigrationSQLForTest(t testing.TB, name string) string {
	t.Helper()
	data, err := fs.ReadFile(migrations, "migrations/"+name)
	if err != nil {
		t.Fatalf("read migration %s: %v", name, err)
	}
	return string(data)
}

// CategoryTreeForTest gives the questions a categoryTree answers (category-levels design D1).
type CategoryTreeForTest struct {
	Below          func(id int64) []int64
	IsBelow        func(id, ancestor int64) bool
	RootOf         func(id int64) (int64, bool)
	UpToLevel      func(id int64, level int) (int64, bool)
	InheritedColor func(id int64) *string
	InheritedIcon  func(id int64) *string
}

// ReadCategoryTreeForTest reads the tree of a user in a read-only transaction.
func ReadCategoryTreeForTest(t testing.TB, s *Store, userID string) CategoryTreeForTest {
	t.Helper()
	tree := categoryTreeForTest(t, s, userID)
	return CategoryTreeForTest{
		Below: tree.below, IsBelow: tree.isBelow, RootOf: func(id int64) (int64, bool) { return tree.upToLevel(id, 1) }, UpToLevel: tree.upToLevel,
		InheritedColor: tree.inheritedColor, InheritedIcon: tree.inheritedIcon,
	}
}

func categoryTreeForTest(t testing.TB, s *Store, userID string) categoryTree {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	tree, err := readCategoryTree(t.Context(), tx, userID)
	if err != nil {
		t.Fatalf("readCategoryTree: %v", err)
	}
	return tree
}

// MergePlanForTest is what a merge would write: the categories merged with the one each joins, and
// those moved with their new parent, in the order of the plan.
type MergePlanForTest struct{ Pairs, Moved [][2]int64 }

// PlanMergeForTest plans the merge of a user's category in a read-only transaction: it writes
// nothing.
func PlanMergeForTest(t testing.TB, s *Store, userID string, id, targetID int64) (MergePlanForTest, error) {
	t.Helper()
	tree := categoryTreeForTest(t, s, userID)
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	plan, err := planMerge(t.Context(), tx, userID, tree, tree.rows[id], targetID)
	if err != nil {
		return MergePlanForTest{}, err
	}
	var got MergePlanForTest
	for _, pair := range plan.pairs {
		got.Pairs = append(got.Pairs, [2]int64{pair.from.id, pair.into.id})
	}
	for _, move := range plan.moved {
		got.Moved = append(got.Moved, [2]int64{move.id, move.parentID})
	}
	return got, nil
}
