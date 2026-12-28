package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"
)

// This file reads an analysed item for its second pass, and writes the fiche it completed
// (RG-39, haiku-5-5 design D7).

// CompletionItem is an analysed item as its second pass needs it: what its message to the AI
// holds, its content and its fiche, read from one state of the database.
type CompletionItem struct {
	// AnalysisQueueItem carries no assets: an image has no second pass.
	AnalysisQueueItem
	Content    *string // the extracted content of a link
	Transcript *string // what the voice of a reel says (RG-106)
	// ScreenText and ScreenShown are what is written and shown on the screen of a reel (RG-107).
	ScreenText, ScreenShown *string
	TypeKey                 string
	CategoryID              *int64
	Tags                    []string // the names of its tags, sorted
	FicheJSON               json.RawMessage
	SearchText              string
	NoteLeftOut             *string // what the capture note made the analysis leave out (RG-155)
	ContentOK               bool
	AnalyzedAt              time.Time
}

// Sources are the texts the fiche of item is written from.
func (item CompletionItem) Sources() ItemSources {
	return ItemSources{Content: item.Content, Transcript: item.Transcript, ScreenText: item.ScreenText, ScreenShown: item.ScreenShown}
}

// ItemForCompletion returns the item id of userID with its content and its fiche, whatever its
// privacy and its status, so that the caller refuses what it may not send (RG-12). It returns
// ErrNotFound for an unknown, deleted, never analysed or another user's item (RG-90).
func (s *Store) ItemForCompletion(ctx context.Context, userID, id string) (CompletionItem, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return CompletionItem{}, fmt.Errorf("read item for completion: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	var (
		item                                   CompletionItem
		content, typeKey, searchText, analyzed sql.Null[string]
		transcript, screenText, screenShown    sql.Null[string]
		fiche                                  string
		categoryID                             sql.Null[int64]
		contentOK                              sql.Null[bool]
		noteLeftOut                            sql.Null[string]
	)
	row := tx.QueryRowContext(ctx,
		`SELECT `+analysisItemColumns+`, content_text, (SELECT key FROM content_types WHERE id = items.type_id), category_id,
		   fiche_json, search_text, content_ok, analyzed_at, transcript, screen_text, screen_shown, note_left_out
		 FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND fiche_json IS NOT NULL AND analyzed_at IS NOT NULL`,
		userID, id)
	item.AnalysisQueueItem, err = scanAnalysisItem(func(dest ...any) error {
		return row.Scan(append(dest, &content, &typeKey, &categoryID, &fiche, &searchText, &contentOK, &analyzed, &transcript, &screenText, &screenShown, &noteLeftOut)...)
	})
	if errors.Is(err, sql.ErrNoRows) {
		return CompletionItem{}, ErrNotFound
	}
	if err != nil {
		return CompletionItem{}, fmt.Errorf("read item for completion: %w", err)
	}
	if item.AnalyzedAt, err = parseTime(analyzed.V); err != nil {
		return CompletionItem{}, fmt.Errorf("read item for completion: analyzed_at: %w", err)
	}
	item.Content, item.Transcript = ptr(content), ptr(transcript)
	item.ScreenText, item.ScreenShown, item.NoteLeftOut = ptr(screenText), ptr(screenShown), ptr(noteLeftOut)
	item.CategoryID, item.FicheJSON = ptr(categoryID), json.RawMessage(fiche)
	item.TypeKey, item.SearchText, item.ContentOK = typeKey.V, searchText.V, contentOK.V

	if item.Tags, err = tagNamesOfItem(ctx, tx, userID, id); err != nil {
		return CompletionItem{}, fmt.Errorf("read item for completion: %w", err)
	}
	return item, nil
}

// tagNamesOfItem returns the names of the non-deleted tags of the item id of userID, sorted.
func tagNamesOfItem(ctx context.Context, db querier, userID, id string) ([]string, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT t.name FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
		 WHERE it.user_id = ? AND it.item_id = ? AND t.deleted_at IS NULL ORDER BY t.name`, userID, id)
	if err != nil {
		return nil, fmt.Errorf("list tag names: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	names := []string{}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, fmt.Errorf("list tag names: %w", err)
		}
		names = append(names, name)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list tag names: %w", err)
	}
	return names, nil
}

// Completion is the fiche a second pass completed, with what goes with it.
type Completion struct {
	FicheJSON     json.RawMessage
	SearchText    string // the fiche flattened (ADR-0007)
	SchemaVersion int    // of the fiche's template (RG-64)
}

// CompleteFiche replaces the fiche of the item itemID of userID by c, with the versions p of the
// request that completed it (RG-64), in one write transaction. It writes only the item still
// analyzed with the analysis date analyzedAt, that of the fiche c completes, and not deleted: an
// item queued again, analysed again or deleted meanwhile keeps what it has, and written is false.
// A private item keeps the result (RG-14). updated_at and change_seq move, so that the app gets
// the fiche; completing is no reanalysis: the classification, the title, the two texts of the capture
// note, analyzed_at, the reading position and status stay (RG-39, RG-62, RG-70), and
// so do the passages of the user, the removals included: only the text they are searched by is written again (RG-165).
func (s *Store) CompleteFiche(ctx context.Context, userID, itemID string, analyzedAt time.Time, p Provenance, c Completion) (written bool, err error) {
	if p.Model == "" || p.PromptVersion < 1 || p.EnvelopeVersion < 1 || c.SchemaVersion < 1 {
		return false, errors.New("complete fiche: model, prompt, envelope and schema versions are required")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	result, err := tx.ExecContext(ctx,
		`UPDATE items SET fiche_json = ?, search_text = ?, model = ?, prompt_version = ?, envelope_version = ?, schema_version = ?,
		   updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND status = 'analyzed' AND analyzed_at = ?`,
		string(c.FicheJSON), c.SearchText, p.Model, p.PromptVersion, p.EnvelopeVersion, c.SchemaVersion,
		s.now().UTC().Format(TimeLayout), seq, userID, itemID, analyzedAt.UTC().Format(TimeLayout))
	if err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	if n == 0 {
		return false, nil // rolled back: the sequence does not move
	}
	if err := rewritePassages(ctx, tx, userID, itemID, nil); err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("complete fiche of item %s: %w", itemID, err)
	}
	return true, nil
}
