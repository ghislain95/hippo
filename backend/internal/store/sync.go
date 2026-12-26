package store

// The reads of GET /api/sync (read-api design D11, D12; ADR-0035).
//
// Single-writer invariant. Every write of a synced row runs in a BEGIN IMMEDIATE transaction
// and draws its change_seq inside it (nextChangeSeq): writers are serialised, so transactions
// commit in the order of their sequence values. A reader whose snapshot holds the sequence
// value B therefore sees every row whose change_seq is at most B, and no row can later appear
// at or under B. The first page of a sync fixes its bound B in its own read transaction; the
// following pages answer rows up to B only, and a row written meanwhile rises above B and comes
// in the next sync, which starts after B. Nothing is missed, nothing is answered twice by one
// sync. The search index's triggers never touch the sequence (migration 00008).

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

// SyncRank is the rank of a synced table in the order of a sync: at an equal change_seq, a
// referenced row comes before the item that references it.
type SyncRank int

// The synced tables, in their order at an equal change_seq.
const (
	RankContentType SyncRank = iota
	RankCategory
	RankTag
	RankItem
)

// SyncState is what a sync token or cursor is checked against: the epoch of the database and
// the current value of its modification sequence (read-api design D13, D14).
type SyncState struct {
	Epoch    string
	Sequence int64
}

// SyncWindow is the slice of the modification sequence a page of a sync reads.
type SyncWindow struct {
	// From is the bound of the previous sync: rows with a greater change_seq are answered. 0
	// for a full sync.
	From int64
	// Full answers live rows only, without tombstones.
	Full bool
	// Bound is the bound of this sync, 0 on its first page: the page then fixes it, in its
	// own read transaction.
	Bound int64
	// After is the position of the last entry of the previous page, nil on the first page.
	After *SyncPosition
	// Limit is the most entries the page answers, rows and tombstones of every table counted
	// together; one more is read to tell whether a page follows.
	Limit int
}

// SyncPosition is the place of an entry in the order of a sync: change_seq, table rank, id
// (a content type by its key, a category or a tag by its decimal id).
type SyncPosition struct {
	Seq  int64
	Rank SyncRank
	ID   string
}

// SyncCategory is a category as a sync answers it, with its colour and its icon, those it inherits
// and the user's live items in it and in every live category below it.
type SyncCategory struct {
	Category
	ProposalReason *string
	Color          *string
	InheritedColor *string // the colour of the nearest category above that has one, nil when none has
	Icon           *string // a key of the contract's list (RG-130)
	InheritedIcon  *string // the icon of the nearest category above that has one, nil when none has
	Position       *int    // among its siblings, nil when it has none (RG-132)
	CreatedAt      time.Time
	UpdatedAt      time.Time
	ItemCount      int
}

// DefaultCategoryColor is the display colour of a category when neither it nor any category above
// it has a colour (RG-59 covers inheritance only): the blue of the category palette chosen on 7
// December 2026 (change category-palette), the one of « Tech » in the starting tree and of « Dev »
// in the former one, whose dark pair the app holds. Changing it changes
// the displayed colour of every category that falls back to it, and the constant alone advances
// no change_seq: such a change needs a migration that advances those categories, as
// 00014_category_palette.sql does, or the app's copy keeps the old colour.
const DefaultCategoryColor = "#3F71D3"

// DisplayColor is the colour to display: the category's own, else the one it inherits, else the
// default (RG-59).
func (c SyncCategory) DisplayColor() string {
	switch {
	case c.Color != nil:
		return *c.Color
	case c.InheritedColor != nil:
		return *c.InheritedColor
	default:
		return DefaultCategoryColor
	}
}

// DefaultCategoryIcon is the icon of a category when neither it nor any category above it has one
// (RG-130), a key of the contract's list. As for DefaultCategoryColor, changing it needs a migration
// that advances the categories that fall back to it.
const DefaultCategoryIcon = "folder"

// DisplayIcon is the icon to display: the category's own, else the one it inherits, else the default
// (RG-130).
func (c SyncCategory) DisplayIcon() string {
	switch {
	case c.Icon != nil:
		return *c.Icon
	case c.InheritedIcon != nil:
		return *c.InheritedIcon
	default:
		return DefaultCategoryIcon
	}
}

// SyncContentType is a content type as a sync answers it: shared by every user (ADR-0022), its
// proposal reason included, with the user's live items of that type.
type SyncContentType struct {
	ContentType
	ProposalReason *string
	ItemCount      int
}

// SyncTag is a tag of the user with the user's live items carrying it.
type SyncTag struct {
	ID        int64
	Name      string
	ItemCount int
}

// Tombstone is a deleted row: its table, its id (a content type's key) and its deletion date,
// nothing else (RG-79).
type Tombstone struct {
	Rank      SyncRank
	ID        string
	DeletedAt time.Time
}

// SyncPage is one page of a sync, each table's rows in modification order.
type SyncPage struct {
	// Bound is the bound of this sync: fixed by its first page.
	Bound int64
	// PurgedThrough is the highest change_seq of a tombstone already purged, 0 before any purge,
	// read in the snapshot of the page (edit-and-delete design D8): a token or cursor whose bound
	// is below it may have missed that deletion, and the page must not be answered.
	PurgedThrough int64
	// LastReviewAt is the user's review date, nil before any review, read in the snapshot of the
	// page. It is no entry: neither the limit nor the bound counts it, so it may be later than
	// every row of the page (morning-review design D7).
	LastReviewAt *time.Time
	Items        []Item
	Categories   []SyncCategory
	ContentTypes []SyncContentType
	Tags         []SyncTag
	Tombstones   []Tombstone
	// Last is the position of the last entry answered, nil for an empty page.
	Last *SyncPosition
	// More tells that entries follow under the bound.
	More bool
}

// SyncState reads the epoch of the database and the current value of its sequence, in one
// read-only transaction.
func (s *Store) SyncState(ctx context.Context) (SyncState, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return SyncState{}, fmt.Errorf("read sync state: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	var state SyncState
	if err := tx.QueryRowContext(ctx, `SELECT value FROM database_epoch WHERE id = 1`).Scan(&state.Epoch); err != nil {
		return SyncState{}, fmt.Errorf("read database epoch: %w", err)
	}
	if err := tx.QueryRowContext(ctx, `SELECT value FROM sync_sequence WHERE id = 1`).Scan(&state.Sequence); err != nil {
		return SyncState{}, fmt.Errorf("read change sequence: %w", err)
	}
	return state, nil
}

// ReadSync reads one page of the sync of userID through w, in one read-only transaction: the
// union of the four synced tables in the order (change_seq, table rank, id), after w.From and up
// to the bound, after w.After; then each table's rows of the page in bulk by id. Items,
// categories and tags are userID's only (RG-90); content types are every user's (ADR-0022),
// with userID's counts. A full sync answers live rows only; an incremental one answers deleted
// rows as tombstones, with their id or key and their deletion date only (RG-79). Never
// content_text. The page carries the purge horizon of its own snapshot, which the caller checks
// the token and the cursor against before answering it.
func (s *Store) ReadSync(ctx context.Context, userID string, w SyncWindow) (SyncPage, error) {
	if err := w.check(); err != nil {
		return SyncPage{}, err
	}
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return SyncPage{}, fmt.Errorf("read sync: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	return readSync(ctx, tx, userID, w)
}

// readSync reads the page of ReadSync in tx.
func readSync(ctx context.Context, tx *sql.Tx, userID string, w SyncWindow) (SyncPage, error) {
	page := SyncPage{
		Bound: w.Bound, Items: []Item{}, Categories: []SyncCategory{}, ContentTypes: []SyncContentType{},
		Tags: []SyncTag{}, Tombstones: []Tombstone{},
	}
	// The first statement of the transaction: its snapshot holds every row up to the current
	// value, and the purge horizon of exactly the rows the page reads.
	var current int64
	if err := tx.QueryRowContext(ctx,
		`SELECT value, purged_through FROM sync_sequence WHERE id = 1`).Scan(&current, &page.PurgedThrough); err != nil {
		return SyncPage{}, fmt.Errorf("read sync bound: %w", err)
	}
	if page.Bound == 0 {
		page.Bound = current
	}
	var err error
	if page.LastReviewAt, err = lastReviewAt(ctx, tx, userID); err != nil {
		return SyncPage{}, fmt.Errorf("read sync: %w", err)
	}
	entries, err := syncEntries(ctx, tx, userID, w, page.Bound)
	if err != nil {
		return SyncPage{}, err
	}
	if len(entries) > w.Limit {
		entries, page.More = entries[:w.Limit], true
	}
	if len(entries) > 0 {
		last := entries[len(entries)-1].position
		page.Last = &last
	}
	if err := page.load(ctx, tx, userID, entries); err != nil {
		return SyncPage{}, err
	}
	return page, nil
}

// check refuses a window the store cannot read: programming errors of the caller, which reads
// the token and the cursor first.
func (w SyncWindow) check() error {
	switch {
	case w.Limit < 1:
		return fmt.Errorf("read sync: limit %d, want at least 1", w.Limit)
	case w.From < 0 || w.Bound < 0:
		return errors.New("read sync: a negative sequence value")
	case w.Full && w.From != 0:
		return errors.New("read sync: a full sync starts at 0")
	case w.After != nil && w.Bound == 0:
		return errors.New("read sync: a position without the bound of its sync")
	case w.After != nil && (w.After.Seq <= w.From || w.After.Seq > w.Bound):
		return errors.New("read sync: a position outside the window")
	case w.Bound != 0 && w.Bound < w.From:
		return errors.New("read sync: a bound before the start")
	}
	return nil
}

// syncEntry is one entry of the union: its position, and its deletion date for a tombstone.
type syncEntry struct {
	position  SyncPosition
	deletedAt sql.Null[string]
}

// syncEntries reads, in sync order, at most w.Limit + 1 entries of the union after w.From, up to
// bound, after w.After. Every branch but content types filters by userID (RG-90).
func syncEntries(ctx context.Context, tx *sql.Tx, userID string, w SyncWindow, bound int64) ([]syncEntry, error) {
	lower := w.From
	if w.After != nil {
		// change_seq >= After.Seq inside each branch lets the indexes on change_seq start there.
		lower = w.After.Seq - 1
	}
	live := ""
	if w.Full {
		live = ` AND deleted_at IS NULL`
	}
	branch := func(rank SyncRank, id, table, owner string) string {
		return fmt.Sprintf(`SELECT change_seq AS seq, %d AS rank, %s AS id, deleted_at FROM %s
			WHERE %schange_seq > ? AND change_seq <= ?%s`, rank, id, table, owner, live)
	}
	var b strings.Builder
	args := []any{}
	b.WriteString(`SELECT seq, rank, id, deleted_at FROM (`)
	b.WriteString(branch(RankContentType, `key`, `content_types`, ``))
	args = append(args, lower, bound)
	for _, t := range []struct {
		rank  SyncRank
		id    string
		table string
	}{{RankCategory, `CAST(id AS TEXT)`, `categories`}, {RankTag, `CAST(id AS TEXT)`, `tags`}, {RankItem, `id`, `items`}} {
		b.WriteString(` UNION ALL ` + branch(t.rank, t.id, t.table, `user_id = ? AND `))
		args = append(args, userID, lower, bound)
	}
	b.WriteString(`)`)
	if w.After != nil {
		b.WriteString(` WHERE (seq, rank, id) > (?, ?, ?)`)
		args = append(args, w.After.Seq, int(w.After.Rank), w.After.ID)
	}
	b.WriteString(` ORDER BY seq, rank, id LIMIT ?`)
	args = append(args, w.Limit+1)

	rows, err := tx.QueryContext(ctx, b.String(), args...)
	if err != nil {
		return nil, fmt.Errorf("read sync entries: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	entries := []syncEntry{}
	for rows.Next() {
		var (
			e    syncEntry
			rank int
		)
		if err := rows.Scan(&e.position.Seq, &rank, &e.position.ID, &e.deletedAt); err != nil {
			return nil, fmt.Errorf("read sync entries: %w", err)
		}
		e.position.Rank = SyncRank(rank)
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read sync entries: %w", err)
	}
	return entries, nil
}

// load sets the page's tombstones from entries, then reads each table's live rows of the page in
// bulk, a query per table, in the order of entries.
func (p *SyncPage) load(ctx context.Context, tx *sql.Tx, userID string, entries []syncEntry) error {
	ids := map[SyncRank][]any{}
	for _, e := range entries {
		if e.deletedAt.Valid {
			deletedAt, err := parseTime(e.deletedAt.V)
			if err != nil {
				return fmt.Errorf("read tombstone: %w", err)
			}
			p.Tombstones = append(p.Tombstones, Tombstone{Rank: e.position.Rank, ID: e.position.ID, DeletedAt: deletedAt})
			continue
		}
		ids[e.position.Rank] = append(ids[e.position.Rank], e.position.ID)
	}
	var err error
	if p.ContentTypes, err = syncContentTypes(ctx, tx, userID, ids[RankContentType]); err != nil {
		return err
	}
	if p.Categories, err = syncCategories(ctx, tx, userID, ids[RankCategory]); err != nil {
		return err
	}
	if p.Tags, err = syncTags(ctx, tx, userID, ids[RankTag]); err != nil {
		return err
	}
	if p.Items, err = syncItems(ctx, tx, userID, ids[RankItem]); err != nil {
		return err
	}
	return nil
}

// The reads of a page's content types, tags and items, followed by the placeholders of their ids:
// only placeholders are added to the text, the ids are bound.
const (
	syncContentTypesSelect = `SELECT ct.id, ct.key, ct.name, ct.description, ct.status, ct.has_template, ct.change_seq, ct.proposal_reason,
		   (SELECT COUNT(*) FROM items i WHERE i.user_id = ? AND i.type_id = ct.id AND i.deleted_at IS NULL)
		 FROM content_types ct WHERE ct.deleted_at IS NULL AND ct.key IN `
	syncTagsSelect = `SELECT t.id, t.name,
		   (SELECT COUNT(*) FROM item_tags it JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
		     WHERE it.user_id = t.user_id AND it.tag_id = t.id AND i.deleted_at IS NULL)
		 FROM tags t WHERE t.user_id = ? AND t.deleted_at IS NULL AND t.id IN `
	syncItemsSelect = `SELECT ` + itemColumns + itemsFrom + ` WHERE i.user_id = ? AND i.deleted_at IS NULL AND i.id IN `
)

// syncCategoriesSelect reads a page's categories, followed by the placeholders of their ids, bound as
// above.
//
// The count of a category starts from the ids of the live categories at or below it. UNION, never
// UNION ALL, and no column for the depth: a row already seen is dropped, so a loop ends
// (category-levels design D1). filedUnder filters the items by user.
func syncCategoriesSelect() string {
	return `SELECT c.id, c.name, c.description, c.parent_id, c.status, c.change_seq, c.proposal_reason, c.color, c.icon, c.position,
		   c.created_at, c.updated_at,
		   (WITH RECURSIVE under(id) AS (
		       SELECT c.id
		       UNION
		       SELECT s.id FROM under JOIN categories s ON s.parent_id = under.id
		       WHERE s.user_id = c.user_id AND s.deleted_at IS NULL)
		     SELECT COUNT(*) FROM items i WHERE i.deleted_at IS NULL AND ` + filedUnder("c.user_id") + `)
		 FROM categories c
		 WHERE c.user_id = ? AND c.deleted_at IS NULL AND c.id IN `
}

// placeholders is "(?, ?, …)" for n values, n at least 1.
func placeholders(n int) string {
	return `(?` + strings.Repeat(`, ?`, n-1) + `)`
}

// withIntIDs is userID followed by the integer ids of a category or tag the union answered as
// text, for a lookup by primary key.
func withIntIDs(userID string, ids []any) ([]any, error) {
	args := make([]any, 0, len(ids)+1)
	args = append(args, userID)
	for _, id := range ids {
		n, err := strconv.ParseInt(id.(string), 10, 64)
		if err != nil {
			return nil, fmt.Errorf("an id of the page: %w", err)
		}
		args = append(args, n)
	}
	return args, nil
}

// inOrder returns rows in the order of ids, keyed by key: the order of the page.
func inOrder[T any](ids []any, rows map[string]T) ([]T, error) {
	ordered := make([]T, 0, len(ids))
	for _, id := range ids {
		row, ok := rows[id.(string)]
		if !ok {
			// The union and this read share one snapshot: a missing row is a broken invariant.
			return nil, fmt.Errorf("read sync: row %v of the page not found", id)
		}
		ordered = append(ordered, row)
	}
	return ordered, nil
}

// syncContentTypes reads the content types of keys, shared by every user (ADR-0022), each with
// the number of userID's live items of that type, private ones included.
func syncContentTypes(ctx context.Context, tx *sql.Tx, userID string, keys []any) ([]SyncContentType, error) {
	if len(keys) == 0 {
		return []SyncContentType{}, nil
	}
	args, in := append([]any{userID}, keys...), placeholders(len(keys))
	rows, err := tx.QueryContext(ctx, syncContentTypesSelect+in, args...)
	if err != nil {
		return nil, fmt.Errorf("read synced content types: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	byKey := map[string]SyncContentType{}
	for rows.Next() {
		var (
			ct                  SyncContentType
			description, reason sql.Null[string]
		)
		if err := rows.Scan(&ct.ID, &ct.Key, &ct.Name, &description, &ct.Status, &ct.HasTemplate, &ct.ChangeSeq, &reason,
			&ct.ItemCount); err != nil {
			return nil, fmt.Errorf("read synced content types: %w", err)
		}
		ct.Description, ct.ProposalReason = ptr(description), ptr(reason)
		byKey[ct.Key] = ct
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read synced content types: %w", err)
	}
	return inOrder(keys, byKey)
}

// syncCategories reads the live categories of userID among ids, with the colour and icon each inherits and
// the number of userID's live items in each and in every live category below it.
func syncCategories(ctx context.Context, tx *sql.Tx, userID string, ids []any) ([]SyncCategory, error) {
	if len(ids) == 0 {
		return []SyncCategory{}, nil
	}
	args, err := withIntIDs(userID, ids)
	if err != nil {
		return nil, fmt.Errorf("read synced categories: %w", err)
	}
	// The nearest colour and icon need an order by depth: read in Go, not in SQL.
	tree, err := readCategoryTree(ctx, tx, userID)
	if err != nil {
		return nil, fmt.Errorf("read synced categories: %w", err)
	}
	in := placeholders(len(ids))
	rows, err := tx.QueryContext(ctx, syncCategoriesSelect()+in, args...)
	if err != nil {
		return nil, fmt.Errorf("read synced categories: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	byID := map[string]SyncCategory{}
	for rows.Next() {
		var (
			c                                SyncCategory
			description, reason, color, icon sql.Null[string]
			parentID                         sql.Null[int64]
			position                         sql.Null[int]
			createdAt, updatedAt             string
		)
		if err := rows.Scan(&c.ID, &c.Name, &description, &parentID, &c.Status, &c.ChangeSeq, &reason, &color, &icon, &position,
			&createdAt, &updatedAt, &c.ItemCount); err != nil {
			return nil, fmt.Errorf("read synced categories: %w", err)
		}
		c.Description, c.ParentID, c.ProposalReason, c.Color, c.Icon = ptr(description), ptr(parentID), ptr(reason), ptr(color), ptr(icon)
		c.Position = ptr(position)
		c.InheritedColor, c.InheritedIcon = tree.inheritedColor(c.ID), tree.inheritedIcon(c.ID)
		if c.CreatedAt, err = parseTime(createdAt); err != nil {
			return nil, fmt.Errorf("read category %d: created_at: %w", c.ID, err)
		}
		if c.UpdatedAt, err = parseTime(updatedAt); err != nil {
			return nil, fmt.Errorf("read category %d: updated_at: %w", c.ID, err)
		}
		byID[strconv.FormatInt(c.ID, 10)] = c
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read synced categories: %w", err)
	}
	return inOrder(ids, byID)
}

// syncTags reads the live tags of userID among ids, with the number of userID's live items
// carrying each.
func syncTags(ctx context.Context, tx *sql.Tx, userID string, ids []any) ([]SyncTag, error) {
	if len(ids) == 0 {
		return []SyncTag{}, nil
	}
	args, err := withIntIDs(userID, ids)
	if err != nil {
		return nil, fmt.Errorf("read synced tags: %w", err)
	}
	in := placeholders(len(ids))
	rows, err := tx.QueryContext(ctx, syncTagsSelect+in, args...)
	if err != nil {
		return nil, fmt.Errorf("read synced tags: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	byID := map[string]SyncTag{}
	for rows.Next() {
		var tag SyncTag
		if err := rows.Scan(&tag.ID, &tag.Name, &tag.ItemCount); err != nil {
			return nil, fmt.Errorf("read synced tags: %w", err)
		}
		byID[strconv.FormatInt(tag.ID, 10)] = tag
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read synced tags: %w", err)
	}
	return inOrder(ids, byID)
}

// syncItems reads the live items of userID among ids, with their assets and live tags loaded in
// bulk, as a page of the list does.
func syncItems(ctx context.Context, tx *sql.Tx, userID string, ids []any) ([]Item, error) {
	if len(ids) == 0 {
		return []Item{}, nil
	}
	args := append([]any{userID}, ids...)
	rows, err := tx.QueryContext(ctx,
		syncItemsSelect+placeholders(len(ids)), args...)
	if err != nil {
		return nil, fmt.Errorf("read synced items: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	items := []Item{}
	for rows.Next() {
		item, err := scanItem(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("read synced items: %w", err)
		}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read synced items: %w", err)
	}
	if err := loadParts(ctx, tx, userID, items); err != nil {
		return nil, fmt.Errorf("read synced items: %w", err)
	}
	if err := loadLinks(ctx, tx, userID, items); err != nil {
		return nil, fmt.Errorf("read synced items: %w", err)
	}
	if err := loadRequests(ctx, tx, userID, items); err != nil {
		return nil, fmt.Errorf("read synced items: %w", err)
	}
	byID := make(map[string]Item, len(items))
	for _, item := range items {
		byID[item.ID] = item
	}
	return inOrder(ids, byID)
}
