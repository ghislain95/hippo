package store

// The read of GET /api/review (morning-review design D4).

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// ReviewData is what the user has to review, read in one state of the database.
type ReviewData struct {
	// LastReviewAt is the user's review date, nil before any review.
	LastReviewAt *time.Time
	// Items are the live items analysed since, latest analysis first, with their tags and covers but
	// without fiche, capture note, annotations nor assets: what an ItemSummary shows.
	Items                []Item
	ProposedCategories   []SyncCategory
	ProposedContentTypes []SyncContentType
}

// reviewColumns are the itemColumns with NULL for the contents an ItemSummary does not show, so
// that scanItem reads them and no fiche is loaded. A test keeps the two in step.
const reviewColumns = `i.id, i.user_id, i.kind, i.source, i.title, i.url, i.site_name, NULL, i.is_private, i.status,
	i.extraction_mode, i.content_truncated, i.reading_minutes, i.content_ok, i.content_issue, i.language, i.freshness, i.model,
	i.prompt_version, i.schema_version, i.user_edited, NULL, i.is_pinned, i.read_status, i.read_progress, i.attempts,
	i.last_error, i.created_at, i.updated_at, i.extracted_at, i.analyzed_at, i.read_at, i.change_seq, i.batch_id,
	ct.key, i.category_id, NULL, i.envelope_version, i.read_progress_at,
	i.analysis_cost_micro_usd, i.link_only, i.voice_outcome, i.voice_at, NULL,
	i.screen_outcome, i.screen_at, NULL, NULL, NULL, NULL,
	NULL, NULL, NULL, NULL`

// reviewItemsQuery reads the live items of a user analysed after a date, every analysed one for
// an empty date, from the index items_user_analyzed. Dates are compared as stored (TimeLayout).
const reviewItemsQuery = `SELECT ` + reviewColumns + itemsFrom + `
	WHERE i.user_id = ? AND i.analyzed_at > ? AND i.deleted_at IS NULL
	ORDER BY i.analyzed_at DESC, i.id DESC`

// ReadReview reads the review of userID (RG-70, RG-73), in one read-only transaction: their
// review date; every live item analysed after it, without limit (the review is completed as a
// whole, RG-71), whatever its status; every live proposed category of the user and every live
// proposed content type, shared by every user (ADR-0022) with the user's counts, in creation
// order, as a sync reads them. Items, tags, categories and counts are userID's only (RG-90).
func (s *Store) ReadReview(ctx context.Context, userID string) (ReviewData, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return ReviewData{}, fmt.Errorf("read review: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	data, err := readReview(ctx, tx, userID)
	if err != nil {
		return ReviewData{}, fmt.Errorf("read review: %w", err)
	}
	return data, nil
}

func readReview(ctx context.Context, tx *sql.Tx, userID string) (ReviewData, error) {
	var (
		data ReviewData
		err  error
	)
	if data.LastReviewAt, err = lastReviewAt(ctx, tx, userID); err != nil {
		return ReviewData{}, err
	}
	if data.Items, err = reviewItems(ctx, tx, userID, data.LastReviewAt); err != nil {
		return ReviewData{}, err
	}
	categoryIDs, err := syncIDs(ctx, tx,
		`SELECT CAST(id AS TEXT) FROM categories WHERE user_id = ? AND status = 'proposed' AND deleted_at IS NULL ORDER BY id`, userID)
	if err != nil {
		return ReviewData{}, fmt.Errorf("read proposed categories: %w", err)
	}
	if data.ProposedCategories, err = syncCategories(ctx, tx, userID, categoryIDs); err != nil {
		return ReviewData{}, err
	}
	// content_types is shared by every user (ADR-0022).
	keys, err := syncIDs(ctx, tx,
		`SELECT key FROM content_types WHERE status = 'proposed' AND deleted_at IS NULL ORDER BY id`)
	if err != nil {
		return ReviewData{}, fmt.Errorf("read proposed content types: %w", err)
	}
	if data.ProposedContentTypes, err = syncContentTypes(ctx, tx, userID, keys); err != nil {
		return ReviewData{}, err
	}
	return data, nil
}

// reviewItems reads the live items of userID analysed after since, with their tags, their other
// categories and their covers.
func reviewItems(ctx context.Context, tx *sql.Tx, userID string, since *time.Time) ([]Item, error) {
	after := "" // before every date
	if since != nil {
		after = since.UTC().Format(TimeLayout)
	}
	rows, err := tx.QueryContext(ctx, reviewItemsQuery, userID, after)
	if err != nil {
		return nil, fmt.Errorf("read analysed items: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	items := []Item{}
	for rows.Next() {
		item, err := scanItem(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("read analysed items: %w", err)
		}
		item.Assets = []Asset{}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read analysed items: %w", err)
	}
	if err := loadCovers(ctx, tx, userID, items); err != nil {
		return nil, fmt.Errorf("read analysed items: %w", err)
	}
	if err := loadClassification(ctx, tx, userID, items); err != nil {
		return nil, fmt.Errorf("read analysed items: %w", err)
	}
	return items, nil
}

// syncIDs reads the ids of query, as text, in the form syncCategories and syncContentTypes take
// them.
func syncIDs(ctx context.Context, tx *sql.Tx, query string, args ...any) ([]any, error) {
	rows, err := tx.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var ids []any
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
