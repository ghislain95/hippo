package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// AnalysisQueueItem is an item waiting for the nightly batch, with what its message to the AI
// needs except its content, read one item at a time with ItemContent while the request is
// written, so that a single content is in memory at once.
type AnalysisQueueItem struct {
	ID                string
	Kind              string
	URL               *string // as captured
	SiteName          *string
	Title             string
	ExtractionMode    *string
	ContentTruncated  bool
	UserNote          *string
	IncompleteRetried bool // the response was cut once already: the cap is doubled (RG-36)
	// IsPrivate is always false as selected; it is returned so that the request builder checks
	// it again rather than trust the selection (RG-12, fail closed).
	IsPrivate bool
	// Status is the item's status: always extracted as AnalysisQueue selects it; any status as
	// ItemForAnalysis reads it, so that an immediate analysis refuses what it may not send.
	Status string
	Assets []Asset // never nil
}

// analysisItemColumns are the columns of an AnalysisQueueItem, read by scanAnalysisItem.
const analysisItemColumns = `id, kind, url, site_name, title, extraction_mode, content_truncated, user_note, incomplete_retried,
	is_private, status`

// scanAnalysisItem reads the analysisItemColumns of a row, without the assets.
func scanAnalysisItem(scan func(dest ...any) error) (AnalysisQueueItem, error) {
	var (
		item                                AnalysisQueueItem
		url, siteName, extractionMode, note sql.Null[string]
	)
	if err := scan(&item.ID, &item.Kind, &url, &siteName, &item.Title, &extractionMode, &item.ContentTruncated,
		&note, &item.IncompleteRetried, &item.IsPrivate, &item.Status); err != nil {
		return AnalysisQueueItem{}, err
	}
	item.URL, item.SiteName, item.ExtractionMode, item.UserNote = ptr(url), ptr(siteName), ptr(extractionMode), ptr(note)
	return item, nil
}

// ItemForAnalysis returns the item id of userID as an immediate analysis needs it: what the
// nightly batch reads of a queued item, its privacy and its status, whatever they are, so that
// the caller refuses a private item or a status it may not send (RG-12, RG-33; design D4 of
// analyze-and-retry). It returns ErrNotFound for an unknown, deleted or another user's item
// (RG-90). Its content is read apart, with ItemContent.
func (s *Store) ItemForAnalysis(ctx context.Context, userID, id string) (AnalysisQueueItem, error) {
	row := s.db.QueryRowContext(ctx,
		`SELECT `+analysisItemColumns+` FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id)
	item, err := scanAnalysisItem(row.Scan)
	if errors.Is(err, sql.ErrNoRows) {
		return AnalysisQueueItem{}, ErrNotFound
	}
	if err != nil {
		return AnalysisQueueItem{}, fmt.Errorf("read item for analysis: %w", err)
	}
	if item.Assets, err = assetsOfItem(ctx, s.db, userID, id); err != nil {
		return AnalysisQueueItem{}, fmt.Errorf("read item for analysis: %w", err)
	}
	return item, nil
}

// analysisQueueWhere is the condition, besides the user, of an item waiting for the nightly
// batch: extracted, not private, not deleted (RG-12, RG-32). AnalysisQueue selects by it and
// Stats counts by it, so that the queue shown never differs from the queue sent (stats design D3).
const analysisQueueWhere = `status = 'extracted' AND is_private = 0 AND deleted_at IS NULL`

// AnalysisQueue returns at most limit items of userID waiting for the nightly batch: extracted,
// not private, not deleted, oldest capture first (ULIDs from the store clock), the order in
// which the batch takes them and leaves the surplus waiting (RG-12, RG-30 to RG-32, RG-90).
func (s *Store) AnalysisQueue(ctx context.Context, userID string, limit int) ([]AnalysisQueueItem, error) {
	if limit < 1 {
		// SQLite reads a negative LIMIT as no limit: refuse it rather than send the whole queue.
		return nil, fmt.Errorf("list analysis queue: limit %d, want at least 1", limit)
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+analysisItemColumns+`
		 FROM items
		 WHERE user_id = ? AND `+analysisQueueWhere+`
		 ORDER BY id
		 LIMIT ?`, userID, limit)
	if err != nil {
		return nil, fmt.Errorf("list analysis queue: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	queue := []AnalysisQueueItem{}
	for rows.Next() {
		item, err := scanAnalysisItem(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("list analysis queue: %w", err)
		}
		queue = append(queue, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list analysis queue: %w", err)
	}
	if err := rows.Close(); err != nil {
		return nil, fmt.Errorf("list analysis queue: %w", err)
	}
	// The assets are read once the rows are closed, so that the selection holds one connection.
	for i := range queue {
		if queue[i].Assets, err = assetsOfItem(ctx, s.db, userID, queue[i].ID); err != nil {
			return nil, fmt.Errorf("list analysis queue: %w", err)
		}
	}
	return queue, nil
}
