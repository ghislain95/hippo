package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// ExportCursor is the place of the last item of an export page, in ascending (created_at, id)
// (markdown-export design D2). Its zero value starts at the earliest item.
type ExportCursor struct {
	CreatedAt string // TimeLayout, compared as stored
	ID        string
}

// ExportItem is a live item as the Markdown export writes it (RG-91): never its extracted
// content (content_text, search_text), its reading position, its pin or its processing state.
type ExportItem struct {
	ID          string
	Kind        string // link, image or note
	Title       string
	URL         *string
	UserNote    *string // the capture note, or the text of a note
	Annotations *string
	IsPrivate   bool
	// TypeKey and TypeName name the item's current content type; nil until analysed or sorted.
	// Content types are shared by every user (ADR-0022).
	TypeKey  *string
	TypeName *string
	// CategoryID is the item's category, nil for À trier. It may name a category gone since:
	// the export reads the tree on its own (store.Categories).
	CategoryID *int64
	// SecondaryCategoryIDs are its other categories, ascending, none for À trier; never nil. They
	// too may name a category gone since.
	SecondaryCategoryIDs []int64
	// Tags are the names of the item's live tags, by name; never nil.
	Tags       []string
	CreatedAt  time.Time
	UpdatedAt  time.Time
	AnalyzedAt *time.Time
	// FicheJSON is the stored fiche, nil without one.
	FicheJSON json.RawMessage
	Assets    []Asset // oldest first; never nil
	// Links are its links with other items, the one captured last first (RG-144); nil without any.
	Links []ExportLink
	// WebSupplement is what the AI found on the web about it (RG-143), nil without any.
	WebSupplement *WebSupplement
	// Requests are what its capture note asks to search or to compare, with the answers (RG-158); nil without
	// any.
	Requests []NoteRequest
	// NoteLeftOut is what its capture note left out of its fiche, NoteAdded what it adds (RG-155), nil for
	// nothing.
	NoteLeftOut, NoteAdded *string
	// Passages are what its user did to the passages of its fiche, FicheJSON being the one of Hippo (RG-164);
	// nil without any.
	Passages []fiche.Passage
}

// ExportLink is a link of an exported item, with the title of the other item.
type ExportLink struct {
	RelatedItem
	Title string
}

// ExportPage is one page of the export: its items, and the cursor of the next page, nil after
// the last one.
type ExportPage struct {
	Items []ExportItem
	Next  *ExportCursor
}

// ExportPage returns at most limit live items of userID after the cursor, private ones included
// (RG-91, RG-92), in ascending (created_at, id) on the index items_user_created, with their live
// tags and their images (markdown-export design D2). It reads in one read-only transaction, so
// that a page is one state of the database and no write waits for it; the export as a whole is
// a copy at a point in time per page. Every query is filtered by userID (RG-90), the content
// type aside (shared, ADR-0022). limit is between 1 and bulkChunk.
func (s *Store) ExportPage(ctx context.Context, userID string, after ExportCursor, limit int) (ExportPage, error) {
	if limit < 1 || limit > bulkChunk {
		return ExportPage{}, fmt.Errorf("export page: limit %d, want 1 to %d", limit, bulkChunk)
	}
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return ExportPage{}, fmt.Errorf("export page: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	// One more than the page tells whether another page follows.
	items, err := exportItems(ctx, tx, userID, after, limit+1)
	if err != nil {
		return ExportPage{}, err
	}
	page := ExportPage{Items: items}
	if len(items) > limit {
		page.Items = items[:limit]
		last := page.Items[limit-1]
		page.Next = &ExportCursor{CreatedAt: last.CreatedAt.UTC().Format(TimeLayout), ID: last.ID}
	}
	if err := exportParts(ctx, tx, userID, page.Items); err != nil {
		return ExportPage{}, err
	}
	return page, nil
}

func exportItems(ctx context.Context, db querier, userID string, after ExportCursor, limit int) ([]ExportItem, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT i.id, i.kind, i.title, i.url, i.user_note, i.annotations, i.is_private, ct.key, ct.name,
		        i.category_id, i.created_at, i.updated_at, i.analyzed_at, i.fiche_json, i.web_supplement, i.web_searched_at,
		        i.note_left_out, i.note_added, i.passages
		 FROM items i LEFT JOIN content_types ct ON ct.id = i.type_id
		 WHERE i.user_id = ? AND i.deleted_at IS NULL AND (i.created_at, i.id) > (?, ?)
		 ORDER BY i.created_at, i.id LIMIT ?`, userID, after.CreatedAt, after.ID, limit)
	if err != nil {
		return nil, fmt.Errorf("export page: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	items := []ExportItem{}
	for rows.Next() {
		item, err := scanExportItem(rows.Scan)
		if err != nil {
			return nil, err
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("export page: %w", err)
	}
	return items, nil
}

func scanExportItem(scan func(dest ...any) error) (ExportItem, error) {
	var (
		item                          ExportItem
		url, userNote, annotations    sql.Null[string]
		typeKey, typeName, analyzedAt sql.Null[string]
		ficheJSON, passages           sql.Null[string]
		supplement, searchedAt        sql.Null[string]
		noteLeftOut, noteAdded        sql.Null[string]
		categoryID                    sql.Null[int64]
		createdAt, updatedAt          string
	)
	if err := scan(&item.ID, &item.Kind, &item.Title, &url, &userNote, &annotations, &item.IsPrivate,
		&typeKey, &typeName, &categoryID, &createdAt, &updatedAt, &analyzedAt, &ficheJSON, &supplement, &searchedAt,
		&noteLeftOut, &noteAdded, &passages); err != nil {
		return ExportItem{}, fmt.Errorf("export page: %w", err)
	}
	item.URL, item.UserNote, item.Annotations = ptr(url), ptr(userNote), ptr(annotations)
	item.TypeKey, item.TypeName, item.CategoryID = ptr(typeKey), ptr(typeName), ptr(categoryID)
	item.NoteLeftOut, item.NoteAdded = ptr(noteLeftOut), ptr(noteAdded)
	if item.TypeName != nil && *item.TypeName == "" {
		// A merged type keeps its key and an empty name (manage-types-and-tags design D2).
		item.TypeName = nil
	}
	if ficheJSON.Valid {
		item.FicheJSON = json.RawMessage(ficheJSON.V)
	}
	var err error
	if item.CreatedAt, err = parseTime(createdAt); err != nil {
		return ExportItem{}, fmt.Errorf("export item %s: created_at: %w", item.ID, err)
	}
	if item.UpdatedAt, err = parseTime(updatedAt); err != nil {
		return ExportItem{}, fmt.Errorf("export item %s: updated_at: %w", item.ID, err)
	}
	if analyzedAt.Valid {
		parsed, err := parseTime(analyzedAt.V)
		if err != nil {
			return ExportItem{}, fmt.Errorf("export item %s: analyzed_at: %w", item.ID, err)
		}
		item.AnalyzedAt = &parsed
	}
	if item.Passages, err = readPassages(passages); err != nil {
		return ExportItem{}, fmt.Errorf("export item %s: %w", item.ID, err)
	}
	if item.WebSupplement, err = readSupplement(supplement, searchedAt); err != nil {
		return ExportItem{}, fmt.Errorf("export item %s: %w", item.ID, err)
	}
	item.Tags, item.SecondaryCategoryIDs, item.Assets = []string{}, []int64{}, []Asset{}
	return item, nil
}

// exportParts reads the live tag names, the other categories, the images, the links and the requests of
// items in one query per table, filtered by userID (RG-90), and sets them on each item.
func exportParts(ctx context.Context, db querier, userID string, items []ExportItem) error {
	if len(items) == 0 {
		return nil
	}
	index := make(map[string]int, len(items))
	args := make([]any, 0, len(items)+1)
	args = append(args, userID)
	for i, item := range items {
		index[item.ID] = i
		args = append(args, item.ID)
	}
	in := placeholders(len(items))

	rows, err := db.QueryContext(ctx,
		`SELECT it.item_id, t.name FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
		 WHERE it.user_id = ? AND it.item_id IN `+in+` AND t.deleted_at IS NULL ORDER BY it.item_id, t.name`, args...)
	if err != nil {
		return fmt.Errorf("export page tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var itemID, name string
		if err := rows.Scan(&itemID, &name); err != nil {
			return fmt.Errorf("export page tags: %w", err)
		}
		i := index[itemID]
		items[i].Tags = append(items[i].Tags, name)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("export page tags: %w", err)
	}
	if err := rows.Close(); err != nil {
		return fmt.Errorf("export page tags: %w", err)
	}

	others, err := bulkSecondaryCategories(ctx, db, in, args)
	if err != nil {
		return fmt.Errorf("export page: %w", err)
	}
	for itemID, ids := range others {
		items[index[itemID]].SecondaryCategoryIDs = ids
	}

	assetRows, err := db.QueryContext(ctx,
		`SELECT `+assetColumns+` FROM assets WHERE user_id = ? AND item_id IN `+in+` ORDER BY item_id, id`, args...)
	if err != nil {
		return fmt.Errorf("export page assets: %w", err)
	}
	defer func() { _ = assetRows.Close() }() // read only: assetRows.Err below reports what matters
	for assetRows.Next() {
		var asset Asset
		if err := scanAsset(assetRows.Scan, &asset); err != nil {
			return fmt.Errorf("export page assets: %w", err)
		}
		i := index[asset.ItemID]
		items[i].Assets = append(items[i].Assets, asset)
	}
	if err := assetRows.Err(); err != nil {
		return fmt.Errorf("export page assets: %w", err)
	}
	if err := assetRows.Close(); err != nil {
		return fmt.Errorf("export page assets: %w", err)
	}

	if err := bulkLinks(ctx, db, in, args, func(itemID string, link RelatedItem, title string) {
		i := index[itemID]
		items[i].Links = append(items[i].Links, ExportLink{RelatedItem: link, Title: title})
	}); err != nil {
		return fmt.Errorf("export page: %w", err)
	}

	requests, err := bulkRequests(ctx, db, in, args)
	if err != nil {
		return fmt.Errorf("export page: %w", err)
	}
	for itemID, of := range requests {
		items[index[itemID]].Requests = of
	}
	return nil
}
