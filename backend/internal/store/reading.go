package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"

	"modernc.org/sqlite"
)

// ListQuery is one page of the library: filters, search words and position (read-api design
// D4 to D7). The library validates the request; the store reads it.
type ListQuery struct {
	TypeKey    *string
	CategoryID *int64
	TagIDs     []int64 // distinct, at most MaxListTags; every one required
	Status     *string
	ReadStatus *string
	Pinned     bool
	Unsorted   bool
	// Words are the searchable words of q; empty means no search. Only the store writes FTS5
	// syntax (matchExpression).
	Words []string
	// After is the keyset position of the previous page, without search.
	After *ListPosition
	// Offset is the number of entries already answered, with search only.
	Offset int
	// Limit is the number of entries to read (the library asks one more than the page).
	Limit int
}

// ListPosition is the place of an item in the order of the library without search: the pin
// counts only with a category filter.
type ListPosition struct {
	Pinned    bool
	CreatedAt string // TimeLayout, compared as stored
	ID        string
}

// MaxListTags is the most tags a list can require: a bound on the EXISTS clauses of a query.
const MaxListTags = 20

// titleWeight is the weight of the title column in bm25, every other searched column weighing
// 1 (read-api design D5; the value of the FTS5 documentation's own example). A constant of the
// code, never a value of the request.
const titleWeight = "10.0"

// bulkChunk is the most ids one query of the bulk loading binds, far below SQLite's limit of
// parameters.
const bulkChunk = 100

// ListItems returns the user's live items matching q, private ones included (RG-11), in the
// order of the library: newest first; pinned first with a category filter and no search
// (RG-77); by relevance, the title first, then newest with a search (RG-95). It reads in one
// read-only transaction, which never takes the write lock. Every item carries its assets, tags
// and other categories, loaded in bulk. Every table is filtered by userID (RG-90), content types
// aside (shared, ADR-0022). The error of a failed search never holds the query (design D16).
func (s *Store) ListItems(ctx context.Context, userID string, q ListQuery) ([]Item, error) {
	if err := q.check(); err != nil {
		return nil, err
	}
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, fmt.Errorf("list items: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	return listItems(ctx, tx, userID, q)
}

// PositionOf is the list position of item, for the cursor of the next page.
func PositionOf(item Item) ListPosition {
	return ListPosition{Pinned: item.IsPinned, CreatedAt: item.CreatedAt.UTC().Format(TimeLayout), ID: item.ID}
}

// check refuses a query the store cannot read: those are programming errors of the caller,
// which validates the request first.
func (q ListQuery) check() error {
	search := len(q.Words) > 0
	switch {
	case q.Limit < 1:
		// SQLite reads a negative LIMIT as no limit.
		return fmt.Errorf("list items: limit %d, want at least 1", q.Limit)
	case q.Offset < 0:
		return fmt.Errorf("list items: offset %d, want at least 0", q.Offset)
	case search && q.After != nil:
		return errors.New("list items: a keyset position with a search")
	case !search && q.Offset != 0:
		return errors.New("list items: an offset without a search")
	case len(q.TagIDs) > MaxListTags:
		return fmt.Errorf("list items: %d tags, want at most %d", len(q.TagIDs), MaxListTags)
	}
	for _, word := range q.Words {
		if word == "" {
			return errors.New("list items: an empty search word")
		}
	}
	return nil
}

// readOnlyTx begins a read-only transaction: a deferred BEGIN, whatever the _txlock of the
// pool (modernc.org/sqlite tx.go), so a reader never takes the write lock, and reads one WAL
// snapshot from its first statement (read-api design D9).
func readOnlyTx(ctx context.Context, db *sql.DB) (*sql.Tx, error) {
	tx, err := db.BeginTx(ctx, &sql.TxOptions{ReadOnly: true})
	if err != nil {
		return nil, fmt.Errorf("begin read: %w", err)
	}
	return tx, nil
}

func listItems(ctx context.Context, db querier, userID string, q ListQuery) ([]Item, error) {
	query, args := listQuery(userID, q)
	search := len(q.Words) > 0
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		if search {
			return nil, searchError(err)
		}
		return nil, fmt.Errorf("list items: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	items := []Item{}
	for rows.Next() {
		item, err := scanItem(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("list items: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		if search {
			return nil, searchError(err)
		}
		return nil, fmt.Errorf("list items: %w", err)
	}
	if err := loadParts(ctx, db, userID, items); err != nil {
		return nil, fmt.Errorf("list items: %w", err)
	}
	return items, nil
}

// filedUnder is the condition that the row i of items is one of a user's and that one of its
// categories, the main one or another, is in the table under(id), a category and those below it
// (RG-50, RG-51): the one form of the category filter and of the count of a category. A condition and
// never a join, so that an item in several of them comes, and counts, once (secondary-categories
// design D3). An item pointing at another user's category stays out: under holds categories of the
// user only.
//
// user is the SQL of the user's id, a placeholder, bound three times, or a column of an outer query.
// It is written on both sides of the OR, and the query must not name it before the OR too: SQLite then
// searches each side by its index (TestCategoryCountQueryPlan, TestCategoryListQueryPlan), instead of
// reading every item of the user, which the count does once per category: 3 s for 5,000 items instead
// of 20 ms.
func filedUnder(user string) string {
	return `((i.user_id = ` + user + ` AND i.category_id IN (SELECT id FROM under))
		OR (i.user_id = ` + user + ` AND i.id IN (SELECT ic.item_id FROM item_categories ic
			WHERE ic.user_id = ` + user + ` AND ic.category_id IN (SELECT id FROM under))))`
}

// listQuery builds the SQL of q (read-api design D6, D7). Only placeholders carry values: the
// text added depends on which filters are set, never on their values.
func listQuery(userID string, q ListQuery) (string, []any) {
	var (
		b    strings.Builder
		args []any
	)
	search := len(q.Words) > 0
	if q.CategoryID != nil {
		// The user's live category and every live category below it; nothing when the category is
		// deleted, unknown or another user's. UNION without a column for the depth: a loop ends
		// (category-levels design D1).
		b.WriteString(`WITH RECURSIVE under(id) AS (
			SELECT c.id FROM categories c WHERE c.id = ? AND c.user_id = ? AND c.deleted_at IS NULL
			UNION
			SELECT s.id FROM under JOIN categories s ON s.parent_id = under.id
			WHERE s.user_id = ? AND s.deleted_at IS NULL) `)
		args = append(args, *q.CategoryID, userID, userID)
	}
	b.WriteString(`SELECT ` + itemColumns)
	if search {
		// The search starts from the FTS5 match and joins items by primary key.
		b.WriteString(` FROM items_fts
			JOIN items_fts_rowids m ON m.fts_rowid = items_fts.rowid
			JOIN items i ON i.id = m.item_id
			LEFT JOIN content_types ct ON ct.id = i.type_id
			WHERE items_fts MATCH ? AND i.deleted_at IS NULL`)
		args = append(args, matchExpression(q.Words))
	} else {
		b.WriteString(itemsFrom + ` WHERE i.deleted_at IS NULL`)
	}
	// The items of userID only (RG-90): a category names the user on both sides of its OR. Named here
	// too, the user would make SQLite read every item of theirs instead of those of the category.
	if q.CategoryID != nil {
		b.WriteString(` AND ` + filedUnder("?"))
		args = append(args, userID, userID, userID)
	} else {
		b.WriteString(` AND i.user_id = ?`)
		args = append(args, userID)
	}
	if q.TypeKey != nil {
		// content_types is shared by every user (ADR-0022).
		b.WriteString(` AND i.type_id = (SELECT id FROM content_types WHERE key = ? AND deleted_at IS NULL)`)
		args = append(args, *q.TypeKey)
	}
	for _, tagID := range q.TagIDs {
		b.WriteString(` AND EXISTS (SELECT 1 FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
			WHERE it.user_id = ? AND it.item_id = i.id AND it.tag_id = ? AND t.deleted_at IS NULL)`)
		args = append(args, userID, tagID)
	}
	if q.Status != nil {
		b.WriteString(` AND i.status = ?`)
		args = append(args, *q.Status)
	}
	if q.ReadStatus != nil {
		b.WriteString(` AND i.read_status = ?`)
		args = append(args, *q.ReadStatus)
	}
	if q.Pinned {
		b.WriteString(` AND i.is_pinned = 1`)
	}
	if q.Unsorted {
		b.WriteString(` AND i.category_id IS NULL`)
	}
	switch {
	case search:
		// bm25 is lower for a better match; a category filter does not put pinned items first
		// during a search (RG-77, RG-95).
		b.WriteString(` ORDER BY bm25(items_fts, ` + titleWeight + `, 1.0, 1.0, 1.0, 1.0), i.created_at DESC, i.id DESC
			LIMIT ? OFFSET ?`)
		args = append(args, q.Limit, q.Offset)
	case q.CategoryID != nil:
		if q.After != nil {
			b.WriteString(` AND (i.is_pinned, i.created_at, i.id) < (?, ?, ?)`)
			args = append(args, boolInt(q.After.Pinned), q.After.CreatedAt, q.After.ID)
		}
		b.WriteString(` ORDER BY i.is_pinned DESC, i.created_at DESC, i.id DESC LIMIT ?`)
		args = append(args, q.Limit)
	default:
		if q.After != nil {
			b.WriteString(` AND (i.created_at, i.id) < (?, ?)`)
			args = append(args, q.After.CreatedAt, q.After.ID)
		}
		b.WriteString(` ORDER BY i.created_at DESC, i.id DESC LIMIT ?`)
		args = append(args, q.Limit)
	}
	return b.String(), args
}

// matchExpression is the FTS5 expression of the search words (read-api design D4): each word
// a string, its quotes doubled, followed by * (a prefix query), the strings joined by FTS5's
// implicit AND. Operators, column filters and punctuation inside a string are plain
// characters; a word the tokenizer splits (spring-boot, title:citron) is a phrase whose parts
// must follow each other. It is bound as a parameter, never written into the SQL.
func matchExpression(words []string) string {
	quoted := make([]string, len(words))
	for i, word := range words {
		quoted[i] = ftsString(word) + `*`
	}
	return strings.Join(quoted, " ")
}

// ftsString is s as a string of FTS5: a phrase whose words must follow each other, where nothing is a
// syntax. Its quotes are doubled, and a zero byte, which would end the expression there, is a space.
func ftsString(s string) string { return `"` + ftsQuotes.Replace(s) + `"` }

var ftsQuotes = strings.NewReplacer(`"`, `""`, "\x00", " ")

// searchError is the error of a failed search. SQLite's messages can quote the MATCH
// expression, hence the user's query (« no such column: <word> »), so an error of the driver
// keeps its result code only; it still unwraps to the driver's error for errors.Is and As
// (read-api design D16).
func searchError(err error) error {
	var sqliteErr *sqlite.Error
	if errors.As(err, &sqliteErr) {
		return &redacted{msg: fmt.Sprintf("search items: sqlite error %d", sqliteErr.Code()), err: err}
	}
	return fmt.Errorf("search items: %w", err)
}

// loadParts reads the assets, the covers, the links with other items, the live tags and the other
// categories of items in bulk, a query per table and per bulkChunk ids, and sets them on each item;
// every query is filtered by userID (RG-90).
func loadParts(ctx context.Context, db querier, userID string, items []Item) error {
	for i := range items {
		items[i].Assets = []Asset{}
	}
	if err := inChunks(userID, items, func(in string, args []any, index map[string]int) error {
		return bulkAssets(ctx, db, in, args, items, index)
	}); err != nil {
		return err
	}
	if err := loadCovers(ctx, db, userID, items); err != nil {
		return err
	}
	if err := loadLinks(ctx, db, userID, items); err != nil {
		return err
	}
	return loadClassification(ctx, db, userID, items)
}

// loadClassification reads the live tags and the other categories of items in bulk, a query per table
// and per bulkChunk ids, and sets them on each item; every query is filtered by userID (RG-90).
func loadClassification(ctx context.Context, db querier, userID string, items []Item) error {
	for i := range items {
		items[i].TagIDs, items[i].SecondaryCategoryIDs = []int64{}, []int64{}
	}
	return inChunks(userID, items, func(in string, args []any, index map[string]int) error {
		if err := bulkTags(ctx, db, in, args, items, index); err != nil {
			return err
		}
		others, err := bulkSecondaryCategories(ctx, db, in, args)
		if err != nil {
			return err
		}
		for itemID, ids := range others {
			items[index[itemID]].SecondaryCategoryIDs = ids
		}
		return nil
	})
}

// inChunks calls read for every bulkChunk of items, with the placeholders of their ids, the
// arguments (userID, then the ids) and the index of each item by its id.
func inChunks(userID string, items []Item, read func(in string, args []any, index map[string]int) error) error {
	index := make(map[string]int, len(items))
	for i := range items {
		index[items[i].ID] = i
	}
	for start := 0; start < len(items); start += bulkChunk {
		end := min(start+bulkChunk, len(items))
		args := make([]any, 0, end-start+1)
		args = append(args, userID)
		for _, item := range items[start:end] {
			args = append(args, item.ID)
		}
		if err := read(placeholders(end-start), args, index); err != nil {
			return err
		}
	}
	return nil
}

// bulkAssets reads the assets of the items whose ids follow userID in args, oldest first, as
// assetsOfItem does for one item.
func bulkAssets(ctx context.Context, db querier, in string, args []any, items []Item, index map[string]int) error {
	rows, err := db.QueryContext(ctx,
		`SELECT `+assetColumns+` FROM assets WHERE user_id = ? AND item_id IN `+in+` ORDER BY item_id, id`, args...)
	if err != nil {
		return fmt.Errorf("list assets: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var asset Asset
		if err := scanAsset(rows.Scan, &asset); err != nil {
			return err
		}
		i := index[asset.ItemID]
		items[i].Assets = append(items[i].Assets, asset)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("list assets: %w", err)
	}
	return nil
}

// bulkTags reads the live tags of the items whose ids follow userID in args, ascending, as
// tagsOfItem does for one item.
func bulkTags(ctx context.Context, db querier, in string, args []any, items []Item, index map[string]int) error {
	rows, err := db.QueryContext(ctx,
		`SELECT it.item_id, it.tag_id FROM item_tags it JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
		 WHERE it.user_id = ? AND it.item_id IN `+in+` AND t.deleted_at IS NULL ORDER BY it.item_id, it.tag_id`, args...)
	if err != nil {
		return fmt.Errorf("list item tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var (
			itemID string
			tagID  int64
		)
		if err := rows.Scan(&itemID, &tagID); err != nil {
			return fmt.Errorf("list item tags: %w", err)
		}
		i := index[itemID]
		items[i].TagIDs = append(items[i].TagIDs, tagID)
	}
	if err := rows.Err(); err != nil {
		return fmt.Errorf("list item tags: %w", err)
	}
	return nil
}
