package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"
)

// This file keeps the queue of the comparisons (E9-11, RG-144, related-items design D4, D7): the items
// whose last analysis asks for some, the links that a new analysis makes doubtful, and the pairs that
// wait for the next analysis of one of their items.

// Holds tells whether the sentence of a link still holds with the title Hippo gave to its newer item, from
// which it was written, and with its fiche (RG-144). It runs inside a transaction: it calls no function of the store.
type Holds func(adds, title string, fiche json.RawMessage) bool

// toRelate is the condition of the queue on a row of items, bound to its user.
const toRelate = `user_id = ? AND analyzed_at IS NOT NULL AND related_analyzed_at IS NOT analyzed_at
		    AND status IN ('analyzed', 'failed') AND fiche_json IS NOT NULL AND ` + mayLeave + `
		    AND (EXISTS (SELECT 1 FROM item_subjects s WHERE s.user_id = items.user_id AND s.item_id = items.id)
		      OR EXISTS (SELECT 1 FROM related_items r WHERE r.user_id = items.user_id AND r.state = '` + RelationLinked + `'
		                    AND (r.older_id = items.id OR r.newer_id = items.id)))`

// CountItemsToRelate is the number of items of userID in the queue of ItemsToRelate.
func (s *Store) CountItemsToRelate(ctx context.Context, userID string) (int, error) {
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM items WHERE `+toRelate, userID).Scan(&n); err != nil {
		return 0, fmt.Errorf("count the items to relate: %w", err)
	}
	return n, nil
}

// ItemsToRelate returns the items of userID whose last analysis has not finished its comparisons, limit
// at most, the one analysed last first: the public ones that have a fiche, and a subject or a link to
// check. A reanalysis that failed left the fiche and the subjects of the one before: they are compared.
// An item that waits for its analysis, or for the answer of its batch, waits here too: its fiche is
// about to be replaced.
func (s *Store) ItemsToRelate(ctx context.Context, userID string, limit int) ([]Compared, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, analyzed_at FROM items WHERE `+toRelate+` ORDER BY analyzed_at DESC, id DESC LIMIT ?`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("items to relate: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var items []Compared
	for rows.Next() {
		var (
			item     Compared
			analysed string
		)
		if err := rows.Scan(&item.ID, &analysed); err != nil {
			return nil, fmt.Errorf("items to relate: %w", err)
		}
		if item.AnalyzedAt, err = parseTime(analysed); err != nil {
			return nil, fmt.Errorf("items to relate: item %s: analyzed_at: %w", item.ID, err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("items to relate: %w", err)
	}
	return items, nil
}

// FinishRelating ends the comparisons of the analysis of item, of userID, in one transaction: the item
// leaves the queue until its next analysis, without coming in the sync. A link that no longer holds and
// that no comparison judged is undone, and brings both its items (RG-144). An item deleted, analysed
// again meanwhile or of another user is left as it is.
func (s *Store) FinishRelating(ctx context.Context, userID string, item Compared, holds Holds) error {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("finish relating: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	marked, err := tx.ExecContext(ctx,
		`UPDATE items SET related_analyzed_at = analyzed_at WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND analyzed_at = ?`,
		userID, item.ID, item.AnalyzedAt.UTC().Format(TimeLayout))
	if err != nil {
		return fmt.Errorf("finish relating item %s: %w", item.ID, err)
	}
	switch n, err := marked.RowsAffected(); {
	case err != nil:
		return fmt.Errorf("finish relating item %s: %w", item.ID, err)
	case n == 0:
		return nil
	}
	doubtful, err := doubtfulLinks(ctx, tx, userID, item.ID, holds)
	if err != nil {
		return fmt.Errorf("finish relating item %s: %w", item.ID, err)
	}
	if len(doubtful) > 0 {
		now := s.now()
		if err := pairsWait(ctx, tx, userID, item.ID, doubtful, now); err != nil {
			return fmt.Errorf("finish relating: %w", err)
		}
		if err := advanceItems(ctx, tx, userID, append(doubtful, item.ID), now); err != nil {
			return fmt.Errorf("finish relating: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("finish relating item %s: %w", item.ID, err)
	}
	return nil
}

// doubtfulLinks returns the other items of the links of an item that no longer hold, in the order of
// their capture; never nil.
func doubtfulLinks(ctx context.Context, db querier, userID, itemID string, holds Holds) ([]string, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT IIF(r.older_id = ?, r.newer_id, r.older_id) AS other_id, r.adds, `+hippoTitle+`, i.fiche_json
		   FROM related_items r JOIN items i ON i.id = r.newer_id AND i.user_id = r.user_id
		  WHERE r.user_id = ? AND (r.older_id = ? OR r.newer_id = ?) AND r.state = '`+RelationLinked+`'
		  ORDER BY other_id`, itemID, userID, itemID, itemID)
	if err != nil {
		return nil, fmt.Errorf("check links: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	doubtful := []string{}
	for rows.Next() {
		var other, adds, title, fiche string
		if err := rows.Scan(&other, &adds, &title, &fiche); err != nil {
			return nil, fmt.Errorf("check links: %w", err)
		}
		if !holds(adds, title, json.RawMessage(fiche)) {
			doubtful = append(doubtful, other)
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("check links: %w", err)
	}
	return doubtful, nil
}

// pairsWait makes the pairs of the item itemID of userID with others wait for the next analysis of one
// of their items, inside tx: without link, their sentence erased, and dated after both analyses, as
// WriteRelation dates them. others nil means every pair. One whose link the user removed stays removed.
// The revision of the items that lose a link is the caller's.
func pairsWait(ctx context.Context, tx *sql.Tx, userID, itemID string, others []string, now time.Time) error {
	list, err := json.Marshal(others)
	if err != nil {
		return fmt.Errorf("undo links: %w", err)
	}
	if _, err := tx.ExecContext(ctx,
		`UPDATE related_items SET state = '`+RelationNone+`', adds = NULL, decided_at = MAX(?,
		        (SELECT MAX(i.analyzed_at) FROM items i
		          WHERE i.user_id = related_items.user_id AND i.id IN (related_items.older_id, related_items.newer_id)))
		  WHERE user_id = ? AND (older_id = ? OR newer_id = ?) AND state <> '`+RelationRemoved+`'
		    AND (? OR IIF(older_id = ?, newer_id, older_id) IN (SELECT value FROM json_each(?)))`,
		now.UTC().Format(TimeLayout), userID, itemID, itemID, others == nil, itemID, string(list)); err != nil {
		return fmt.Errorf("undo links of item %s: %w", itemID, err)
	}
	return nil
}

// pairsLeft makes a pair without link of each comparison of the item itemID of userID that left in the
// last 24 hours and has no pair yet, inside tx: its answer may still come (RG-12). Its version is 0,
// that of no prompt. One asked by a capture note makes no pair (RG-158).
func pairsLeft(ctx context.Context, tx *sql.Tx, userID, itemID string, now time.Time) error {
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO related_items (user_id, older_id, newer_id, state, prompt_version, model, decided_at)
		 SELECT c.user_id, MIN(c.item_id, c.other_id) AS older, MAX(c.item_id, c.other_id) AS newer, '`+RelationNone+`', 0, MAX(c.model), ?
		   FROM comparison_calls c
		  WHERE c.user_id = ? AND c.asked = 0 AND c.created_at > ? AND ? IN (c.item_id, c.other_id)
		    AND (SELECT COUNT(*) FROM items i
		          WHERE i.user_id = c.user_id AND i.id IN (c.item_id, c.other_id) AND i.deleted_at IS NULL) = 2
		  GROUP BY older, newer
		 ON CONFLICT (older_id, newer_id) DO NOTHING`,
		now.UTC().Format(TimeLayout), userID, now.Add(-24*time.Hour).UTC().Format(TimeLayout), itemID); err != nil {
		return fmt.Errorf("keep the pairs compared of item %s: %w", itemID, err)
	}
	return nil
}

// linkedWith returns the other items of the links of the item itemID of userID, in the order of their
// capture. It reads no fiche: that of an item just deleted is gone.
func linkedWith(ctx context.Context, db querier, userID, itemID string) ([]string, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT IIF(older_id = ?, newer_id, older_id) AS other_id FROM related_items
		  WHERE user_id = ? AND (older_id = ? OR newer_id = ?) AND state = '`+RelationLinked+`' ORDER BY other_id`,
		itemID, userID, itemID, itemID)
	if err != nil {
		return nil, fmt.Errorf("read links: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var linked []string
	for rows.Next() {
		var other string
		if err := rows.Scan(&other); err != nil {
			return nil, fmt.Errorf("read links: %w", err)
		}
		linked = append(linked, other)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read links: %w", err)
	}
	return linked, nil
}
