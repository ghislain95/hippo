package storetest

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The merges of content types and tags dated in the past (manage-types-and-tags design D10): the
// store writes a merge at its clock's time, and the scenarios of the purge, the former names and
// the answers of the AI need one 31 or 32 days old. Each helper writes, by SQL, what the store's
// merge writes, every synced row with its own change_seq.

// inSequencedTx runs write in one transaction of the database at path, with a function that
// advances the modification sequence as the store does, and fails the test on any error.
func inSequencedTx(t testing.TB, path, what string, write func(tx *sql.Tx, next func() int64) error) {
	t.Helper()
	ctx := context.Background()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the transaction below is committed or rolled back
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		t.Fatalf("%s: %v", what, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	next := func() int64 {
		var seq int64
		if err := tx.QueryRowContext(ctx, `UPDATE sync_sequence SET value = value + 1 WHERE id = 1 RETURNING value`).Scan(&seq); err != nil {
			t.Fatalf("%s: advance sequence: %v", what, err)
		}
		return seq
	}
	if err := write(tx, next); err != nil {
		t.Fatalf("%s: %v", what, err)
	}
	if err := tx.Commit(); err != nil {
		t.Fatalf("%s: %v", what, err)
	}
}

// MergeContentType merges the live content type key into the live type targetKey at a date, by
// SQL, as store.MergeContentType does: every live item of the type, of every user, moves to the
// target, then the type is a tombstone that keeps its key, its template flag and its target, its
// name, description and reason cleared. Neither the status of the type nor anything else is checked.
func MergeContentType(t testing.TB, path, key, targetKey string, at time.Time) {
	t.Helper()
	ctx := context.Background()
	date := at.UTC().Format(store.TimeLayout)
	inSequencedTx(t, path, "merge content type", func(tx *sql.Tx, next func() int64) error {
		var sourceID, targetID int64
		if err := tx.QueryRowContext(ctx, `SELECT id FROM content_types WHERE key = ? AND deleted_at IS NULL`, key).Scan(&sourceID); err != nil {
			return fmt.Errorf("read the type: %w", err)
		}
		if err := tx.QueryRowContext(ctx, `SELECT id FROM content_types WHERE key = ? AND deleted_at IS NULL`, targetKey).Scan(&targetID); err != nil {
			return fmt.Errorf("read the target: %w", err)
		}
		items, err := pairs(ctx, tx, `SELECT user_id, id FROM items WHERE type_id = ? AND deleted_at IS NULL ORDER BY user_id, id`, sourceID)
		if err != nil {
			return err
		}
		for _, item := range items {
			if _, err := tx.ExecContext(ctx, `UPDATE items SET type_id = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
				targetID, date, next(), item[0], item[1]); err != nil {
				return err
			}
		}
		_, err = tx.ExecContext(ctx,
			`UPDATE content_types SET name = '', description = NULL, proposal_reason = NULL, merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ?
			 WHERE id = ?`, targetID, date, date, next(), sourceID)
		return err
	})
}

// MergeTag merges the live tag id of userID into the live tag targetID of userID at a date, by
// SQL, as store.MergeTag does: the live items carrying the tag carry the target instead, once,
// the former names of the tag and its own name lead to the target from that date, and the tag is
// a tombstone named "-" that keeps its target.
func MergeTag(t testing.TB, path, userID string, id, targetID int64, at time.Time) {
	t.Helper()
	ctx := context.Background()
	date := at.UTC().Format(store.TimeLayout)
	inSequencedTx(t, path, "merge tag", func(tx *sql.Tx, next func() int64) error {
		var name string
		if err := tx.QueryRowContext(ctx, `SELECT name FROM tags WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id).Scan(&name); err != nil {
			return fmt.Errorf("read the tag: %w", err)
		}
		items, err := pairs(ctx, tx,
			`SELECT it.user_id, it.item_id FROM item_tags it JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
			 WHERE it.user_id = ? AND it.tag_id = ? AND i.deleted_at IS NULL ORDER BY it.item_id`, userID, id)
		if err != nil {
			return err
		}
		for _, item := range items {
			for _, statement := range []string{
				`DELETE FROM item_tags WHERE user_id = ?1 AND item_id = ?2 AND tag_id = ?3
				   AND EXISTS (SELECT 1 FROM item_tags WHERE user_id = ?1 AND item_id = ?2 AND tag_id = ?4)`,
				`UPDATE item_tags SET tag_id = ?4 WHERE user_id = ?1 AND item_id = ?2 AND tag_id = ?3`,
			} {
				if _, err := tx.ExecContext(ctx, statement, userID, item[1], id, targetID); err != nil {
					return err
				}
			}
			if _, err := tx.ExecContext(ctx, `UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
				date, next(), userID, item[1]); err != nil {
				return err
			}
		}
		for _, statement := range []struct {
			query string
			args  []any
		}{
			{`UPDATE tag_former_names SET tag_id = ? WHERE user_id = ? AND tag_id = ?`, []any{targetID, userID, id}},
			{
				`INSERT INTO tag_former_names (user_id, name, tag_id, recorded_at) VALUES (?, ?, ?, ?)
			  ON CONFLICT (user_id, name) DO UPDATE SET tag_id = excluded.tag_id, recorded_at = excluded.recorded_at`,
				[]any{userID, name, targetID, date},
			},
			{
				`UPDATE tags SET name = '-', merged_into_id = ?, deleted_at = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
				[]any{targetID, date, date, next(), userID, id},
			},
		} {
			if _, err := tx.ExecContext(ctx, statement.query, statement.args...); err != nil {
				return err
			}
		}
		return nil
	})
}

// AddFormerTagName records name, normalised, as a former name of the tag tagID of userID at a
// date, by SQL, as a rename of the store does, the last one of a name winning; the tag keeps its
// own name (RenameTag stays a bare rename).
func AddFormerTagName(t testing.TB, path, userID, name string, tagID int64, at time.Time) {
	t.Helper()
	db := openForWrite(t, path)
	defer func() { _ = db.Close() }() // the write below is committed when Exec returns
	if _, err := db.ExecContext(context.Background(),
		`INSERT INTO tag_former_names (user_id, name, tag_id, recorded_at) VALUES (?, ?, ?, ?)
		 ON CONFLICT (user_id, name) DO UPDATE SET tag_id = excluded.tag_id, recorded_at = excluded.recorded_at`,
		userID, name, tagID, at.UTC().Format(store.TimeLayout)); err != nil {
		t.Fatalf("add former tag name: %v", err)
	}
}

// FormerTagNames returns the former names of the tags of userID, name to tag id, read only: no
// store function answers them.
func FormerTagNames(t testing.TB, path, userID string) map[string]int64 {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(), `SELECT name, tag_id FROM tag_former_names WHERE user_id = ?`, userID)
	if err != nil {
		t.Fatalf("read former tag names: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	names := map[string]int64{}
	for rows.Next() {
		var (
			name string
			id   int64
		)
		if err := rows.Scan(&name, &id); err != nil {
			t.Fatalf("read former tag names: %v", err)
		}
		names[name] = id
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read former tag names: %v", err)
	}
	return names
}

// ContentTypeRows returns every row of content_types, deleted ones included, every column, as one
// text line each, by id, read only: no store function answers a merged type (tests of its
// tombstone, manage-types-and-tags design D2).
func ContentTypeRows(t testing.TB, path string) []string {
	t.Helper()
	return tableRows(t, path, "content_types", `SELECT * FROM content_types ORDER BY id`)
}

// TagRows returns every row of tags, every user's, deleted ones included, as ContentTypeRows.
func TagRows(t testing.TB, path string) []string {
	t.Helper()
	return tableRows(t, path, "tags", `SELECT * FROM tags ORDER BY id`)
}

// tableRows reads every row of table by query, every column.
func tableRows(t testing.TB, path, table, query string) []string {
	t.Helper()
	ctx := context.Background()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(ctx, query)
	if err != nil {
		t.Fatalf("read %s: %v", table, err)
	}
	defer func() { _ = rows.Close() }() // read only
	columns, err := rows.Columns()
	if err != nil {
		t.Fatalf("read %s: %v", table, err)
	}
	var lines []string
	for rows.Next() {
		values, pointers := make([]any, len(columns)), make([]any, len(columns))
		for i := range values {
			pointers[i] = &values[i]
		}
		if err := rows.Scan(pointers...); err != nil {
			t.Fatalf("read %s: %v", table, err)
		}
		cells := make([]string, len(columns))
		for i, column := range columns {
			cells[i] = fmt.Sprintf("%s=%#v", column, values[i])
		}
		lines = append(lines, strings.Join(cells, ", "))
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read %s: %v", table, err)
	}
	return lines
}

// pairs reads the two text columns of query.
func pairs(ctx context.Context, tx *sql.Tx, query string, args ...any) ([][2]string, error) {
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var out [][2]string
	for rows.Next() {
		var p [2]string
		if err := rows.Scan(&p[0], &p[1]); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, rows.Err()
}
