package store

import (
	"crypto/sha256"
	"database/sql"
	"encoding/hex"
	"testing"
)

// MatchForTest returns the ids of the live items whose row of the search index matches the
// FTS5 expression match, by id (tests of the index and its triggers only: the API searches
// through ListItems).
func MatchForTest(t testing.TB, s *Store, match string) []string {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT m.item_id FROM items_fts JOIN items_fts_rowids m ON m.fts_rowid = items_fts.rowid
		 JOIN items i ON i.id = m.item_id
		 WHERE items_fts MATCH ? AND i.deleted_at IS NULL ORDER BY m.item_id`, match)
	if err != nil {
		t.Fatalf("search index: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	ids := []string{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			t.Fatalf("search index: %v", err)
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("search index: %v", err)
	}
	return ids
}

// LiveSearchRowidsForTest returns the fts_rowid of every live item, ascending: the rowids the
// search index must hold, exactly (read-api design D2).
func LiveSearchRowidsForTest(t testing.TB, s *Store) []int64 {
	t.Helper()
	return int64s(t, s.db, `SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
		WHERE i.deleted_at IS NULL ORDER BY m.fts_rowid`)
}

// SearchMapSizeForTest counts the rows of the rowid map of the search index.
func SearchMapSizeForTest(t testing.TB, s *Store) int {
	t.Helper()
	var n int
	if err := s.db.QueryRowContext(t.Context(), `SELECT COUNT(*) FROM items_fts_rowids`).Scan(&n); err != nil {
		t.Fatalf("count search map: %v", err)
	}
	return n
}

// SearchIntegrityForTest runs the integrity check of FTS5 on the search index: nil when the
// index is sound.
func SearchIntegrityForTest(t testing.TB, s *Store) error {
	t.Helper()
	_, err := s.db.ExecContext(t.Context(), `INSERT INTO items_fts (items_fts) VALUES ('integrity-check')`)
	return err
}

// SearchIndexDigestForTest is a digest of the stored blocks of the search index: any write of
// the index, even one that deletes and inserts a row back as it was, changes it.
func SearchIndexDigestForTest(t testing.TB, s *Store) string {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(), `SELECT id, block FROM items_fts_data ORDER BY id`)
	if err != nil {
		t.Fatalf("read search index blocks: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	sum := sha256.New()
	for rows.Next() {
		var (
			id    int64
			block []byte
		)
		if err := rows.Scan(&id, &block); err != nil {
			t.Fatalf("read search index blocks: %v", err)
		}
		_, _ = sum.Write([]byte{byte(id), byte(id >> 8), byte(id >> 16), byte(id >> 24)})
		_, _ = sum.Write(block)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read search index blocks: %v", err)
	}
	return hex.EncodeToString(sum.Sum(nil))
}

// ChangeSeqsForTest returns the change_seq of every row of the four synced tables, keyed by
// table and id (tests that the index triggers never touch the sequence).
func ChangeSeqsForTest(t testing.TB, s *Store) map[string]int64 {
	t.Helper()
	rows, err := s.db.QueryContext(t.Context(),
		`SELECT 'items/' || id, change_seq FROM items
		 UNION ALL SELECT 'categories/' || id, change_seq FROM categories
		 UNION ALL SELECT 'content_types/' || id, change_seq FROM content_types
		 UNION ALL SELECT 'tags/' || id, change_seq FROM tags`)
	if err != nil {
		t.Fatalf("read change_seq: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	seqs := map[string]int64{}
	for rows.Next() {
		var (
			key string
			seq int64
		)
		if err := rows.Scan(&key, &seq); err != nil {
			t.Fatalf("read change_seq: %v", err)
		}
		seqs[key] = seq
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read change_seq: %v", err)
	}
	return seqs
}

func int64s(t testing.TB, db *sql.DB, query string, args ...any) []int64 {
	t.Helper()
	rows, err := db.QueryContext(t.Context(), query, args...)
	if err != nil {
		t.Fatalf("read: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	values := []int64{}
	for rows.Next() {
		var v int64
		if err := rows.Scan(&v); err != nil {
			t.Fatalf("read: %v", err)
		}
		values = append(values, v)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read: %v", err)
	}
	return values
}

// HoldReadForTest begins the read-only transaction of a list and leaves it open: list reads a
// page of userID inside it, as ListItems does, until done ends it (tests that a reader never
// delays a writer and reads one state).
func HoldReadForTest(t testing.TB, s *Store, userID string, q ListQuery) (list func() []Item, done func()) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	list = func() []Item {
		t.Helper()
		items, err := listItems(t.Context(), tx, userID, q)
		if err != nil {
			t.Fatalf("list in the held read: %v", err)
		}
		return items
	}
	return list, func() { _ = tx.Rollback() }
}

// HoldReviewForTest begins the read-only transaction of a review and leaves it open: read reads
// the review of userID inside it, as ReadReview does, until done ends it (tests that a review
// reads one state and never delays a writer).
func HoldReviewForTest(t testing.TB, s *Store, userID string) (read func() ReviewData, done func()) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	read = func() ReviewData {
		t.Helper()
		data, err := readReview(t.Context(), tx, userID)
		if err != nil {
			t.Fatalf("review in the held read: %v", err)
		}
		return data
	}
	return read, func() { _ = tx.Rollback() }
}

// HoldSyncForTest begins the read-only transaction of a sync page and leaves it open: read reads
// the page of userID through w inside it, as ReadSync does, until done ends it.
func HoldSyncForTest(t testing.TB, s *Store, userID string, w SyncWindow) (read func() SyncPage, done func()) {
	t.Helper()
	tx, err := readOnlyTx(t.Context(), s.db)
	if err != nil {
		t.Fatalf("begin read: %v", err)
	}
	read = func() SyncPage {
		t.Helper()
		page, err := readSync(t.Context(), tx, userID, w)
		if err != nil {
			t.Fatalf("sync in the held read: %v", err)
		}
		return page
	}
	return read, func() { _ = tx.Rollback() }
}
