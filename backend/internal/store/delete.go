package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"slices"
	"time"
)

// DeletedItem is what DeleteItem did: nothing for an item already deleted, or else the asset rows
// and the cover it deleted, whose files the caller removes after the commit.
type DeletedItem struct {
	AlreadyDeleted bool
	Assets         []Asset       // never nil
	Cover          *DeletedCover // nil without cover
}

// DeletedCover is the cover of a deleted item: its id, and the path of its file.
type DeletedCover struct{ ID, Path string }

// DeleteItem deletes the item itemID of userID for good, in one write transaction (E4-05,
// RG-79, edit-and-delete design D6). The row stays as a tombstone for the sync until the purge:
// deleted_at and updated_at now, a new change_seq, every content column cleared (both titles, text,
// note, annotations, passages of the user and their text, URL and normalised URL, extraction, fiche, classification, pin, date of the
// last reading write, cost, question to search, comparisons, web supplement and its marks), the identity and the processing columns kept, so that a batch result
// that comes back for it still finds a deleted row. Its tags, other categories, subjects, asset rows, cover,
// extraction attempt and capture ids are deleted after the tombstone is written, so that the search index triggers
// leave it out: the same link or a replayed capture then creates a new item (RG-04, RG-08). Its pairs
// with other items are deleted too, with the requests of its note and what it gave to the comparisons of
// other items (RG-158), and the items it was linked to or compared with at their request come in the next
// sync (RG-144); what its comparisons and its web searches cost stays in the month's spend.
//
// It returns the deleted asset rows and cover; their files are still on disk, and the caller removes them
// after the commit: a crash in between leaves orphan files, never a row without file. An item
// already deleted and not purged yet returns AlreadyDeleted and writes nothing; an unknown,
// purged or another user's item returns ErrNotFound (RG-90).
func (s *Store) DeleteItem(ctx context.Context, userID, itemID string) (DeletedItem, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var deleted bool
	err = tx.QueryRowContext(ctx,
		`SELECT deleted_at IS NOT NULL FROM items WHERE user_id = ? AND id = ?`, userID, itemID).Scan(&deleted)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return DeletedItem{}, ErrNotFound
	case err != nil:
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	case deleted:
		return DeletedItem{AlreadyDeleted: true, Assets: []Asset{}}, nil
	}
	assets, err := assetsOfItem(ctx, tx, userID, itemID)
	if err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	cover, err := coverFile(ctx, tx, userID, itemID)
	if err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}

	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return DeletedItem{}, err
	}
	date := s.now().UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET deleted_at = ?, updated_at = ?, change_seq = ?,
		   title = '', search_text = '', user_edited = '[]', is_pinned = 0,
		   url = NULL, normalized_url = NULL, site_name = NULL, user_note = NULL, content_text = NULL, fiche_json = NULL,
		   content_ok = NULL, content_issue = NULL, language = NULL, freshness = NULL, annotations = NULL,
		   reading_minutes = NULL, type_id = NULL, category_id = NULL, model = NULL, prompt_version = NULL,
		   schema_version = NULL, envelope_version = NULL, last_error = NULL, read_progress_at = NULL,
		   analysis_cost_micro_usd = NULL, voice_outcome = NULL, voice_at = NULL, transcript = NULL, transcript_model = NULL,
		   screen_outcome = NULL, screen_at = NULL, screen_text = NULL, screen_shown = NULL, screen_model = NULL,
		   screen_prompt_version = NULL, web_question = NULL, related_analyzed_at = NULL,
		   web_supplement = NULL, web_text = '', web_searched_at = NULL, web_model = NULL, web_prompt_version = NULL,
		   web_analyzed_at = NULL, web_removed = 0, note_left_out = NULL, note_added = NULL, given_title = NULL,
		   passages = NULL, shown_text = NULL
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		date, date, seq, userID, itemID); err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	// After the tombstone: the trigger of item_tags then finds the item deleted and indexes
	// nothing again; the one of items already removed its search index row.
	for _, statement := range []string{
		`DELETE FROM item_tags WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM item_categories WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM item_subjects WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM assets WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM item_covers WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM extraction_attempts WHERE user_id = ? AND item_id = ?`,
		`DELETE FROM capture_ids WHERE user_id = ? AND item_id = ?`,
	} {
		if _, err := tx.ExecContext(ctx, statement, userID, itemID); err != nil {
			return DeletedItem{}, fmt.Errorf("delete item: %w", err)
		}
	}
	linked, err := dropRelations(ctx, tx, userID, itemID)
	if err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	compared, err := dropRequests(ctx, tx, userID, itemID, s.now())
	if err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	if err := advanceItems(ctx, tx, userID, slices.Concat(linked, compared), s.now()); err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return DeletedItem{}, fmt.Errorf("delete item: %w", err)
	}
	return DeletedItem{Assets: assets, Cover: cover}, nil
}

// TombstoneRetention is how long a tombstone stays for the sync before the purge removes it
// (RG-79, ADR-0018, ADR-0035): the retention of sync tokens too.
const TombstoneRetention = 30 * 24 * time.Hour

// PurgeCounts is what PurgeTombstones removed, per table, and the purge horizon after it.
type PurgeCounts struct {
	Items        int
	Categories   int
	ContentTypes int
	Tags         int
	// FormerTagNames counts the former names of tags removed (RG-74): no tombstone, they leave
	// the purge horizon alone.
	FormerTagNames int
	// PurgedThrough is the purge horizon after the purge (sync_sequence.purged_through).
	PurgedThrough int64
}

// The statements of the purge, in their order (edit-and-delete design D8). Each one guards
// itself with NOT EXISTS, so that a tombstone a row still references is kept for a later purge
// rather than failing a foreign key. The cutoff is bound to every ?.
const (
	// The rows that still reference an old item tombstone: none after DeleteItem, kept for the
	// tombstones written before it existed (test fixtures). The composite foreign keys match
	// (item_id, user_id); capture_ids references the item id alone.
	purgeItemTags = `DELETE FROM item_tags WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = item_tags.item_id AND i.user_id = item_tags.user_id AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemCategories = `DELETE FROM item_categories WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = item_categories.item_id AND i.user_id = item_categories.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemSubjects = `DELETE FROM item_subjects WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = item_subjects.item_id AND i.user_id = item_subjects.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeRelatedItems = `DELETE FROM related_items WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id IN (related_items.older_id, related_items.newer_id) AND i.user_id = related_items.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemRequests = `DELETE FROM item_requests WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = item_requests.item_id AND i.user_id = item_requests.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeComparedFiches = `DELETE FROM compared_fiches WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id IN (compared_fiches.item_id, compared_fiches.other_id) AND i.user_id = compared_fiches.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemAssets = `DELETE FROM assets WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = assets.item_id AND i.user_id = assets.user_id AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemAttempts = `DELETE FROM extraction_attempts WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = extraction_attempts.item_id AND i.user_id = extraction_attempts.user_id
		  AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	purgeItemCaptureIDs = `DELETE FROM capture_ids WHERE EXISTS (SELECT 1 FROM items i
		WHERE i.id = capture_ids.item_id AND i.deleted_at IS NOT NULL AND i.deleted_at < ?)`
	// The former names of tags kept 30 days (RG-74, manage-types-and-tags design D9): first, so
	// that the tags they lead to may go in the same purge. Not synced: no change_seq.
	purgeFormerTagNames = `DELETE FROM tag_former_names WHERE recorded_at < ?`
	// The trigger items_fts_ad removes each item's row of items_fts_rowids.
	purgeItems = `DELETE FROM items WHERE deleted_at IS NOT NULL AND deleted_at < ? RETURNING change_seq`
	// A merged tag's target outlives the tombstones and the former names that lead to it,
	// whatever their dates: ids are reused once purged, and a former name must never lead to
	// another tag (manage-types-and-tags design D2).
	purgeTags = `DELETE FROM tags WHERE deleted_at IS NOT NULL AND deleted_at < ?
		AND NOT EXISTS (SELECT 1 FROM item_tags it WHERE it.tag_id = tags.id AND it.user_id = tags.user_id)
		AND NOT EXISTS (SELECT 1 FROM tags m WHERE m.merged_into_id = tags.id)
		AND NOT EXISTS (SELECT 1 FROM tag_former_names f WHERE f.tag_id = tags.id)
		RETURNING change_seq`
	// items.category_id and merged_into_id reference the id alone: a row of any user keeps the
	// category. No live item has a deleted category among its others (a merge replaces it, a
	// deletion is refused): the clause keeps the purge from failing a foreign key. The target of a merge outlives the tombstones that point at it, whatever their
	// dates (a clock set back): ids are reused once purged, and an answer of the AI must never
	// follow one to another category (manage-categories design D2).
	purgeCategories = `DELETE FROM categories WHERE deleted_at IS NOT NULL AND deleted_at < ?
		AND NOT EXISTS (SELECT 1 FROM items i WHERE i.category_id = categories.id)
		AND NOT EXISTS (SELECT 1 FROM item_categories ic WHERE ic.user_id = categories.user_id AND ic.category_id = categories.id)
		AND NOT EXISTS (SELECT 1 FROM categories s WHERE s.parent_id = categories.id)
		AND NOT EXISTS (SELECT 1 FROM categories m WHERE m.merged_into_id = categories.id)
		RETURNING change_seq`
	// A merged type's target outlives the tombstones that lead to it, as a category's.
	purgeContentTypes = `DELETE FROM content_types WHERE deleted_at IS NOT NULL AND deleted_at < ?
		AND NOT EXISTS (SELECT 1 FROM items i WHERE i.type_id = content_types.id)
		AND NOT EXISTS (SELECT 1 FROM content_types m WHERE m.merged_into_id = content_types.id)
		RETURNING change_seq`
)

// PurgeTombstones removes for good, in one write transaction, every former name of a tag recorded
// before the cutoff before, then every tombstone of an item, tag, category or content type
// deleted before it, unless a row still references it (RG-74, RG-79, edit-and-delete design D8,
// manage-types-and-tags design D9): first the rows left referencing the purged items, the former
// names, the items, then the tags, the categories and the content types, each of these three
// again until none goes, so that a deleted parent follows its deleted subcategory and the target
// of a merge the rows merged into it. It raises the purge horizon to the highest change_seq of
// the tombstones purged, never lowers it, and advances no sequence: a purge writes no synced row.
// When items went, the FTS5 optimize command rewrites the search index without their tokens.
//
// Maintenance across users, as the migrations are: no statement filters user_id. It reads no
// content and answers no client, the one documented exception to RG-90 with AssetPaths
// (conventions-backend « Stockage SQLite »).
func (s *Store) PurgeTombstones(ctx context.Context, before time.Time) (PurgeCounts, error) {
	cutoff := before.UTC().Format(TimeLayout)
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return PurgeCounts{}, fmt.Errorf("purge tombstones: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	for _, statement := range []string{
		purgeItemTags, purgeItemCategories, purgeItemSubjects, purgeRelatedItems, purgeItemRequests, purgeComparedFiches,
		purgeItemAssets, purgeItemAttempts, purgeItemCaptureIDs,
	} {
		if _, err := tx.ExecContext(ctx, statement, cutoff); err != nil {
			return PurgeCounts{}, fmt.Errorf("purge tombstones: rows of purged items: %w", err)
		}
	}
	var (
		counts  PurgeCounts
		highest int64
	)
	formerNames, err := tx.ExecContext(ctx, purgeFormerTagNames, cutoff)
	if err != nil {
		return PurgeCounts{}, fmt.Errorf("purge tombstones: former tag names: %w", err)
	}
	n, err := formerNames.RowsAffected()
	if err != nil {
		return PurgeCounts{}, fmt.Errorf("purge tombstones: former tag names: %w", err)
	}
	counts.FormerTagNames = int(n)
	for _, step := range []struct {
		name      string
		statement string
		count     *int
		repeat    bool
	}{
		{"items", purgeItems, &counts.Items, false},
		{"tags", purgeTags, &counts.Tags, true},
		{"categories", purgeCategories, &counts.Categories, true},
		{"content types", purgeContentTypes, &counts.ContentTypes, true},
	} {
		for {
			n, seq, err := purgeRows(ctx, tx, step.statement, cutoff)
			if err != nil {
				return PurgeCounts{}, fmt.Errorf("purge tombstones: %s: %w", step.name, err)
			}
			*step.count += n
			highest = max(highest, seq)
			if !step.repeat || n == 0 {
				break
			}
		}
	}
	purged := counts.Items + counts.Tags + counts.Categories + counts.ContentTypes
	if purged > 0 {
		if err := raisePurgeHorizon(ctx, tx, highest); err != nil {
			return PurgeCounts{}, err
		}
	}
	if counts.Items > 0 {
		if _, err := tx.ExecContext(ctx, `INSERT INTO items_fts (items_fts) VALUES ('optimize')`); err != nil {
			return PurgeCounts{}, fmt.Errorf("purge tombstones: optimise the search index: %w", err)
		}
	}
	if err := tx.QueryRowContext(ctx, `SELECT purged_through FROM sync_sequence WHERE id = 1`).Scan(&counts.PurgedThrough); err != nil {
		return PurgeCounts{}, fmt.Errorf("purge tombstones: read the purge horizon: %w", err)
	}
	if purged == 0 && counts.FormerTagNames == 0 {
		return counts, nil // nothing written: the rollback ends the transaction
	}
	if err := tx.Commit(); err != nil {
		return PurgeCounts{}, fmt.Errorf("purge tombstones: %w", err)
	}
	return counts, nil
}

// purgeRows runs a DELETE … RETURNING change_seq statement of the purge with the cutoff, and
// returns how many rows it deleted and the highest change_seq among them (0 for none).
func purgeRows(ctx context.Context, tx *sql.Tx, statement, cutoff string) (int, int64, error) {
	rows, err := tx.QueryContext(ctx, statement, cutoff)
	if err != nil {
		return 0, 0, err
	}
	defer func() { _ = rows.Close() }() // rows.Err below reports what matters
	var (
		n       int
		highest int64
	)
	for rows.Next() {
		var seq int64
		if err := rows.Scan(&seq); err != nil {
			return 0, 0, err
		}
		n++
		highest = max(highest, seq)
	}
	if err := rows.Err(); err != nil {
		return 0, 0, err
	}
	return n, highest, nil
}

// AssetPaths returns the path of every asset and cover of every user, relative to the assets directory,
// for the start-up removal of orphan image files (edit-and-delete design D9). Maintenance across
// users, as PurgeTombstones: it reads paths built from server identifiers only and answers no
// client (exception to RG-90).
func (s *Store) AssetPaths(ctx context.Context) (map[string]bool, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT path FROM assets UNION ALL SELECT path FROM item_covers WHERE outcome = 'kept'`)
	if err != nil {
		return nil, fmt.Errorf("list asset paths: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	paths := map[string]bool{}
	for rows.Next() {
		var path string
		if err := rows.Scan(&path); err != nil {
			return nil, fmt.Errorf("list asset paths: %w", err)
		}
		paths[path] = true
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list asset paths: %w", err)
	}
	return paths, nil
}
