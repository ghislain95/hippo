package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
)

// tagsOfItem returns the ids of the non-deleted tags of the item itemID of userID, ascending.
// Never nil.
func tagsOfItem(ctx context.Context, db querier, userID, itemID string) ([]int64, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT it.tag_id FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
		 WHERE it.user_id = ? AND it.item_id = ? AND t.deleted_at IS NULL ORDER BY it.tag_id`, userID, itemID)
	if err != nil {
		return nil, fmt.Errorf("list item tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	ids := []int64{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("list item tags: %w", err)
		}
		ids = append(ids, id)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list item tags: %w", err)
	}
	return ids, nil
}

// ReferentielTags returns the names of userID's non-deleted tags carried by at least one item
// that is neither private nor deleted, most carried first, then by name, limit at most: the
// <tags> block of the référentiel (RG-12, RG-52, RG-90, design D10). Names are normalised
// (ASCII), so the name order is the byte order.
func (s *Store) ReferentielTags(ctx context.Context, userID string, limit int) ([]string, error) {
	if limit < 1 {
		// SQLite reads a negative LIMIT as no limit.
		return nil, fmt.Errorf("list référentiel tags: limit %d, want at least 1", limit)
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT t.name FROM tags t
		   JOIN item_tags it ON it.tag_id = t.id AND it.user_id = t.user_id
		   JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
		  WHERE t.user_id = ? AND t.deleted_at IS NULL AND i.deleted_at IS NULL AND i.is_private = 0
		  GROUP BY t.id ORDER BY COUNT(*) DESC, t.name ASC LIMIT ?`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list référentiel tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	names := []string{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, fmt.Errorf("list référentiel tags: %w", err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list référentiel tags: %w", err)
	}
	return names, nil
}

// resolveAnswerTag returns the id of the tag an answer of the AI names name, inside tx (RG-58,
// RG-74, manage-types-and-tags design D8): userID's live tag of that name; else the live tag a
// former name of userID leads to, when a live item of userID that is not private carries it
// (RG-12, RG-52: a name the AI was never sent never reaches it by this path); else a new tag. name
// is already normalised. A former name is followed as long as its row exists: the purge removes
// it after 30 days.
func resolveAnswerTag(ctx context.Context, tx *sql.Tx, userID, name, date string) (int64, error) {
	id, found, err := liveTagByName(ctx, tx, userID, name)
	if err != nil || found {
		return id, err
	}
	err = tx.QueryRowContext(ctx,
		`SELECT f.tag_id FROM tag_former_names f
		   JOIN tags t ON t.id = f.tag_id AND t.user_id = f.user_id AND t.deleted_at IS NULL
		  WHERE f.user_id = ? AND f.name = ?
		    AND EXISTS (SELECT 1 FROM item_tags it JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
		                 WHERE it.user_id = f.user_id AND it.tag_id = f.tag_id AND i.deleted_at IS NULL AND i.is_private = 0)`,
		userID, name).Scan(&id)
	switch {
	case err == nil:
		return id, nil
	case !errors.Is(err, sql.ErrNoRows):
		return 0, fmt.Errorf("read former tag name: %w", err)
	}
	return insertTag(ctx, tx, userID, name, date)
}

// resolveTypedTag returns the id of userID's live tag named name, inserting it when there is
// none, inside tx: a tag typed by hand (RG-58, RG-60) never follows a former name (design D8,
// T5). name is already normalised.
func resolveTypedTag(ctx context.Context, tx *sql.Tx, userID, name, date string) (int64, error) {
	id, found, err := liveTagByName(ctx, tx, userID, name)
	if err != nil || found {
		return id, err
	}
	return insertTag(ctx, tx, userID, name, date)
}

// liveTagByName reads the id of userID's live tag named name.
func liveTagByName(ctx context.Context, tx *sql.Tx, userID, name string) (int64, bool, error) {
	var id int64
	err := tx.QueryRowContext(ctx,
		`SELECT id FROM tags WHERE user_id = ? AND name = ? AND deleted_at IS NULL`, userID, name).Scan(&id)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, false, nil
	case err != nil:
		return 0, false, fmt.Errorf("read tag: %w", err)
	}
	return id, true, nil
}

// insertTag inserts the tag name of userID with its own change_seq and returns its id. A former
// name equal to name is dropped: a live tag takes it (design D8, T3), whoever creates it.
func insertTag(ctx context.Context, tx *sql.Tx, userID, name, date string) (int64, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return 0, err
	}
	var id int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO tags (user_id, name, updated_at, change_seq) VALUES (?, ?, ?, ?) RETURNING id`,
		userID, name, date, seq).Scan(&id); err != nil {
		return 0, fmt.Errorf("insert tag: %w", err)
	}
	if err := dropFormerName(ctx, tx, userID, name); err != nil {
		return 0, err
	}
	return id, nil
}

// dropFormerName deletes the former name name of userID: a live tag now has it.
func dropFormerName(ctx context.Context, tx *sql.Tx, userID, name string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM tag_former_names WHERE user_id = ? AND name = ?`, userID, name); err != nil {
		return fmt.Errorf("drop former tag name: %w", err)
	}
	return nil
}

// recordFormerName records name as a former name of userID's live tag tagID at date, the last
// rename or merge of a name winning (RG-74).
func recordFormerName(ctx context.Context, tx *sql.Tx, userID, name string, tagID int64, date string) error {
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO tag_former_names (user_id, name, tag_id, recorded_at) VALUES (?, ?, ?, ?)
		 ON CONFLICT (user_id, name) DO UPDATE SET tag_id = excluded.tag_id, recorded_at = excluded.recorded_at`,
		userID, name, tagID, date); err != nil {
		return fmt.Errorf("record former tag name: %w", err)
	}
	return nil
}

// ErrUnknownTag is returned for the target of a tag merge that is no live tag of the user:
// unknown, merged or another user's (RG-74, RG-90).
var ErrUnknownTag = errors.New("unknown tag")

// ListTags returns userID's live tags, those no item carries included, by name, each with the
// number of userID's live items carrying it, private ones included, in one read-only transaction
// (E4-08, RG-58, RG-74, RG-90). Names are normalised (ASCII): the name order is the byte order.
func (s *Store) ListTags(ctx context.Context, userID string) ([]SyncTag, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	rows, err := tx.QueryContext(ctx, `SELECT id FROM tags WHERE user_id = ? AND deleted_at IS NULL ORDER BY name`, userID)
	if err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	ids := []any{}
	for rows.Next() {
		var id int64
		if err := rows.Scan(&id); err != nil {
			return nil, fmt.Errorf("list tags: %w", err)
		}
		ids = append(ids, strconv.FormatInt(id, 10))
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list tags: %w", err)
	}
	return syncTags(ctx, tx, userID, ids)
}

// RenameTag renames userID's live tag id to name, already normalised and valid (RG-58), in one
// write transaction (E4-08, RG-74, manage-types-and-tags design D6), and returns it as a sync
// reads it. The same name writes nothing. Its old name becomes a former name of the tag, and a
// former name equal to the new one is dropped: a live tag takes it. No item is written: an item
// carries tag ids; the search index follows by its trigger. It returns ErrNotFound for an
// unknown, merged or another user's tag, then ErrNameTaken for a name another live tag of
// userID has.
func (s *Store) RenameTag(ctx context.Context, userID string, id int64, name string) (SyncTag, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var current string
	err = tx.QueryRowContext(ctx,
		`SELECT name FROM tags WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id).Scan(&current)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return SyncTag{}, ErrNotFound
	case err != nil:
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	case current == name:
		return syncTagOf(ctx, tx, userID, id) // nothing to commit
	}
	if _, taken, err := liveTagByName(ctx, tx, userID, name); err != nil {
		return SyncTag{}, err
	} else if taken {
		return SyncTag{}, ErrNameTaken
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return SyncTag{}, err
	}
	date := s.now().UTC().Format(TimeLayout)
	_, err = tx.ExecContext(ctx,
		`UPDATE tags SET name = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		name, date, seq, userID, id)
	var violation *uniqueViolation
	if errors.As(asUniqueViolation("tags", err), &violation) {
		return SyncTag{}, ErrNameTaken
	}
	if err != nil {
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	}
	if err := recordFormerName(ctx, tx, userID, current, id, date); err != nil {
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	}
	if err := dropFormerName(ctx, tx, userID, name); err != nil {
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	}
	renamed, err := syncTagOf(ctx, tx, userID, id)
	if err != nil {
		return SyncTag{}, err
	}
	if err := tx.Commit(); err != nil {
		return SyncTag{}, fmt.Errorf("rename tag %d: %w", id, err)
	}
	return renamed, nil
}

// syncTagOf reads userID's live tag id as a sync reads it, in tx.
func syncTagOf(ctx context.Context, tx *sql.Tx, userID string, id int64) (SyncTag, error) {
	tags, err := syncTags(ctx, tx, userID, []any{strconv.FormatInt(id, 10)})
	if err != nil {
		return SyncTag{}, err
	}
	return tags[0], nil // inOrder answers a row per id
}

// finalTag returns userID's live tag that id is, or ends at following merged_into_id (RG-74,
// manage-types-and-tags design D2); false when there is none: an unknown or another user's id, or
// a tombstone without redirection. Every hop is filtered by user_id (RG-90): the column
// references the id alone. UNION ends even a forged cycle.
func finalTag(ctx context.Context, q querier, userID string, id int64) (int64, bool, error) {
	var target int64
	err := q.QueryRowContext(ctx,
		`WITH RECURSIVE hops (id, next_id, live) AS (
		   SELECT id, merged_into_id, deleted_at IS NULL FROM tags WHERE user_id = ? AND id = ?
		   UNION
		   SELECT t.id, t.merged_into_id, t.deleted_at IS NULL FROM tags t JOIN hops h ON t.id = h.next_id WHERE t.user_id = ?
		 )
		 SELECT id FROM hops WHERE live`, userID, id, userID).Scan(&target)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, false, nil
	case err != nil:
		return 0, false, fmt.Errorf("follow merged tag: %w", err)
	}
	return target, true, nil
}

// replaceItemTags sets the tags of the item itemID of userID to tagIDs inside tx. The item's
// change_seq is advanced by the caller, in the same transaction.
func replaceItemTags(ctx context.Context, tx *sql.Tx, userID, itemID string, tagIDs []int64) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM item_tags WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
		return fmt.Errorf("replace item tags: %w", err)
	}
	for _, tagID := range tagIDs {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO item_tags (item_id, tag_id, user_id) VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
			itemID, tagID, userID); err != nil {
			return fmt.Errorf("replace item tags: %w", err)
		}
	}
	return nil
}
