package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
)

// AnalysisQueueItem is an item waiting for the nightly batch, with what its message to the AI
// needs except its content, read one item at a time with ItemSource while the request is
// written, so that a single content is in memory at once.
type AnalysisQueueItem struct {
	ID               string
	Kind             string
	URL              *string // as captured
	SiteName         *string
	Title            string // the one Hippo gave (hippoTitle): that of the user never leaves
	ExtractionMode   *string
	ContentTruncated bool
	UserNote         *string
	// TitleByAI tells that an analysis wrote Title, after reading the capture note of then: a word it
	// alone holds may be the note's (RG-12).
	TitleByAI         bool
	IncompleteRetried bool // the response was cut once already: the cap is doubled (RG-36)
	// IsPrivate is always false as selected; it is returned so that the request builder checks
	// it again rather than trust the selection (RG-12, fail closed).
	IsPrivate bool
	// LinkOnly is checked again for the same reason: the site of the item refuses the AI (RG-112,
	// RG-125).
	LinkOnly bool
	// Status is the item's status: always extracted as AnalysisQueue selects it; any status as
	// ItemForAnalysis reads it, so that an immediate analysis refuses what it may not send.
	Status string
	// VoiceOutcome is how the voice of a reel was listened to, nil when it never was (RG-106).
	VoiceOutcome *string
	// ScreenOutcome is how the screen of a reel was read, nil when it never was (RG-107).
	ScreenOutcome *string
	// ChosenType is the key of the type the user corrected by hand, and ChosenCategoryID the id of the
	// main category they corrected by hand, each nil when the AI chose it; an item sent back to À trier
	// has none. They are given to the AI, which writes the fiche in the format of that type (RG-60).
	ChosenType       *string
	ChosenCategoryID *int64
	Assets           []Asset // never nil
}

// analysisItemColumns are the columns of an AnalysisQueueItem, read by scanAnalysisItem.
const analysisItemColumns = `id, kind, url, site_name, ` + hippoTitle + `, extraction_mode, content_truncated, user_note, incomplete_retried,
	is_private, link_only, status, voice_outcome, screen_outcome, user_edited,
	(SELECT t.key FROM content_types t WHERE t.id = items.type_id), category_id, analyzed_at IS NOT NULL`

// scanAnalysisItem reads the analysisItemColumns of a row, without the assets.
func scanAnalysisItem(scan func(dest ...any) error) (AnalysisQueueItem, error) {
	var (
		item                                AnalysisQueueItem
		url, siteName, extractionMode, note sql.Null[string]
		voice, screen, typeKey              sql.Null[string]
		categoryID                          sql.Null[int64]
		userEdited                          string
	)
	if err := scan(&item.ID, &item.Kind, &url, &siteName, &item.Title, &extractionMode, &item.ContentTruncated,
		&note, &item.IncompleteRetried, &item.IsPrivate, &item.LinkOnly, &item.Status, &voice, &screen,
		&userEdited, &typeKey, &categoryID, &item.TitleByAI); err != nil {
		return AnalysisQueueItem{}, err
	}
	var edited []string
	if err := json.Unmarshal([]byte(userEdited), &edited); err != nil {
		return AnalysisQueueItem{}, fmt.Errorf("item %s: user_edited: %w", item.ID, err)
	}
	if slices.Contains(edited, editedContentType) {
		item.ChosenType = ptr(typeKey)
	}
	if slices.Contains(edited, editedCategory) {
		item.ChosenCategoryID = ptr(categoryID)
	}
	item.URL, item.SiteName, item.ExtractionMode, item.UserNote = ptr(url), ptr(siteName), ptr(extractionMode), ptr(note)
	item.VoiceOutcome, item.ScreenOutcome = ptr(voice), ptr(screen)
	return item, nil
}

// ItemForAnalysis returns the item id of userID as an immediate analysis needs it: what the
// nightly batch reads of a queued item, its privacy, its refusal of the AI and its status, whatever
// they are, so that the caller refuses what it may not send (RG-12, RG-33, RG-125; design D4 of
// analyze-and-retry). It returns ErrNotFound for an unknown, deleted or another user's item
// (RG-90). Its content is read apart, with ItemSource.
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

// waitingForAnalysis is the condition, besides the user, of an item waiting for the nightly batch:
// extracted, not private, not link-only, not deleted (RG-12, RG-32, RG-125). It is written here only:
// AnalysisQueue selects by it, SubmitBatch checks it again, WaitingCount and Stats count by it, so
// that what is shown never differs from what is sent (stats design D3, news-keep design D2).
const waitingForAnalysis = `status = 'extracted' AND is_private = 0 AND link_only = 0 AND deleted_at IS NULL`

// AnalysisQueue returns at most limit items of userID waiting for the nightly batch: extracted,
// not private, not link-only, not deleted, oldest capture first (ULIDs from the store clock), the order in
// which the batch takes them and leaves the surplus waiting (RG-12, RG-30 to RG-32, RG-90).
func (s *Store) AnalysisQueue(ctx context.Context, userID string, limit int) ([]AnalysisQueueItem, error) {
	if limit < 1 {
		// SQLite reads a negative LIMIT as no limit: refuse it rather than send the whole queue.
		return nil, fmt.Errorf("list analysis queue: limit %d, want at least 1", limit)
	}
	rows, err := s.db.QueryContext(ctx,
		`SELECT `+analysisItemColumns+`
		 FROM items
		 WHERE user_id = ? AND `+waitingForAnalysis+`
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
