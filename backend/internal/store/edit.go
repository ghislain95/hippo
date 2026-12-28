package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// ErrUnknownCategory is returned for a category chosen for an item (EditItem), or as the parent of
// another (CreateCategory, UpdateCategory), that is not a live category of the user: unknown,
// deleted, merged or another user's (RG-50, RG-90).
var ErrUnknownCategory = errors.New("unknown category")

// ErrUnknownContentType is returned by EditItem for a content type key that is not a live
// content type: unknown or deleted (RG-57).
var ErrUnknownContentType = errors.New("unknown content type")

// ErrEmptyNote is returned by EditItem when the edit would leave a note item without text
// (RG-02): the text of a note is its user_note.
var ErrEmptyNote = errors.New("the text of a note is empty")

// Change is a member of an edit that may be absent (Set false), cleared (Set, Value nil) or set
// to Value.
type Change[T any] struct {
	Set   bool
	Value *T
}

// ItemEdit is the edit of an item by its user (PATCH /api/items/{item_id}, edit-and-delete
// design D2). A nil pointer, or a Change not Set, leaves the member as it is. The rules that
// need no database (trimming, tag normalisation and count) are applied by the caller
// (internal/editing).
type ItemEdit struct {
	// ContentType is the key of a live content type, active or proposed.
	ContentType *string
	// CategoryID is the main category, a live category of the user, active or proposed; cleared, À
	// trier, which leaves the other categories too.
	CategoryID Change[int64]
	// SecondaryCategoryIDs are the other categories, live ones of the user, active or proposed, as a
	// set: the main one among them is left out; empty removes them (RG-50, ADR-0052).
	SecondaryCategoryIDs *[]int64
	// Tags are the item's tags by name, already normalised and distinct; empty removes them.
	Tags *[]string
	// Title is the title of the user, on one line and never empty, cleaned by the caller; cleared, Hippo's is
	// put back, and so it is by a title that says the same (RG-163).
	Title Change[string]
	// IsPinned pins or unpins the item (RG-77).
	IsPinned *bool
	// Annotations are trimmed by the caller; cleared, none (RG-78).
	Annotations Change[string]
	// UserNote is the capture note, or the text of a note item, trimmed by the caller;
	// cleared, none, which a note item refuses (ErrEmptyNote).
	UserNote Change[string]
	// RebaseNote computes the note to write from stored, the one the item has, UserNote being written from a
	// former one (RG-04, capture-note design D21), at the time of the change; nil writes UserNote. The rule
	// belongs to the capture domain; the store runs it in the transaction that reads the note.
	RebaseNote func(stored *string, now time.Time) *string
	// RemovedPassage is the id of a passage of the user to remove, which puts back the text of Hippo, an unknown
	// one changing nothing; it is applied before Passage, one passage written whole, cleaned by the caller
	// (RG-164, planPassages).
	RemovedPassage *string
	Passage        *fiche.Passage
	// IsPrivate changes the privacy flag (RG-14).
	IsPrivate *bool
	// ProvisionalTitle computes the title that Hippo gives to an item never analysed from its kind, its
	// new note and its creation date (RG-26); false keeps the current one. Called only when the note
	// changes and analyzed_at is NULL; nil keeps the title. That of the user stays (RG-163).
	ProvisionalTitle func(kind string, note *string, createdAt time.Time) (string, bool)
	// SaysAddition tells whether note, the new one, still says added, what former, the one it replaces, added
	// to the content (Item.NoteAdded): else the edit empties it (RG-155, capture-note design D7). Called only
	// when the note changes, is not cleared and the item has an addition; nil empties it.
	SaysAddition func(added, former, note string) bool
	// StillAsks tells whether note, the new one, still asks passage, what former, the one it replaces, asked for
	// a request of kind: else the edit cancels this request (RG-158, capture-note design D17). Called only when
	// the note changes and is not cleared; nil cancels every request. An edit never makes one.
	StillAsks func(kind, passage, former, note string) bool
}

// stillAsks tells whether note, the new capture note, still asks passage, which former asked.
func (e ItemEdit) stillAsks(kind, passage string, former, note *string) bool {
	return former != nil && note != nil && e.StillAsks != nil && e.StillAsks(kind, passage, *former, *note)
}

// keepsAddition tells whether note, the new capture note, still says added, which former added. An addition
// without a former note is not theirs.
func (e ItemEdit) keepsAddition(added string, former, note *string) bool {
	return former != nil && note != nil && e.SaysAddition != nil && e.SaysAddition(added, *former, *note)
}

// Fields of user_edited this edit may add, in the order they are added (RG-60).
var editedOrder = []string{editedContentType, editedCategory, editedTags, editedTitle}

// EditItem applies edit to the live item itemID of userID in one write transaction, all or
// nothing (edit-and-delete design D2). It returns ErrNotFound for an unknown, deleted or another
// user's item; ErrUnknownContentType, ErrUnknownCategory, ErrNoMainCategory, ErrEmptyNote or
// ErrTooManyPassages for a refused member; nothing is written then. A content type, category, tag set or
// title different from the current one adds content_type, category, tags or title to user_edited once, the current value sent again
// adds nothing (RG-60, decision Q1); tags and other categories compare as a set, and the main
// category and the others are one value, category (ADR-0052, filing.after). Missing tags are
// created, each with its own change_seq, only when the set changes. The title of Hippo is kept beside the one
// of the user; put back, title leaves user_edited (RG-163, planTitle). A passage of the user is written beside
// the fiche and corrects nothing (RG-164, writePassages). A body that changes nothing writes nothing;
// otherwise the item gets one new change_seq and updated_at. When the note changes and the item
// was never analysed, the title of Hippo is recomputed by edit.ProvisionalTitle (RG-26); when it no longer says
// what it added, by edit.SaysAddition, that text is emptied with it (RG-155), and each request it no longer
// makes, by edit.StillAsks, is cancelled (RG-158). Checking Privé
// cancels a queued reanalysis, as SetPrivate does (RG-14, design D6 of analyze-and-retry). Nothing
// is ever queued for analysis (RG-63).
func (s *Store) EditItem(ctx context.Context, userID, itemID string, edit ItemEdit) (Item, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Item{}, fmt.Errorf("edit item: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, err := itemByID(ctx, tx, userID, itemID)
	if err != nil {
		return Item{}, err
	}
	now := s.now()
	plan, err := planEdit(ctx, tx, item, edit, now)
	if err != nil {
		return Item{}, err
	}
	if plan.empty() {
		return item, nil // nothing to commit
	}

	date := now.UTC().Format(TimeLayout)
	if plan.tags != nil {
		ids, err := resolveTags(ctx, tx, userID, *plan.tags, date)
		if err != nil {
			return Item{}, err
		}
		plan.tagIDs = ids
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return Item{}, err
	}
	// The items row first, then its tags: both search index triggers fire inside this
	// transaction, the tag one reading the row already written. Every editable column is
	// written with its final value, unchanged ones with the value read above.
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET type_id = ?, category_id = ?, is_pinned = ?, annotations = ?,
		   `+setHippoTitle+replaceNote+`note_added = ?, is_private = ?, user_edited = ?, updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		plan.typeID, plan.filing.main, boolInt(plan.isPinned), plan.annotations, plan.hippoTitle, plan.hippoTitle,
		plan.userNote, plan.userNote, plan.userNote, plan.noteAdded,
		boolInt(plan.isPrivate), plan.userEdited, date, seq, userID, itemID); err != nil {
		return Item{}, fmt.Errorf("edit item: %w", err)
	}
	if err := writeTitle(ctx, tx, userID, itemID, plan.title, edit.Title.Value); err != nil {
		return Item{}, fmt.Errorf("edit item: %w", err)
	}
	if plan.passagesChange {
		if err := writePassages(ctx, tx, userID, itemID, plan.passages); err != nil {
			return Item{}, fmt.Errorf("edit item: %w", err)
		}
	}
	if plan.tags != nil {
		if err := replaceItemTags(ctx, tx, userID, itemID, plan.tagIDs); err != nil {
			return Item{}, err
		}
	}
	if plan.othersChange {
		if err := replaceSecondaryCategories(ctx, tx, userID, itemID, plan.filing.others); err != nil {
			return Item{}, err
		}
	}
	if plan.noteChanges {
		if err := leaveRequests(ctx, tx, item, func(kind, passage string) bool {
			return edit.stillAsks(kind, passage, item.UserNote, plan.userNote)
		}, now); err != nil {
			return Item{}, fmt.Errorf("edit item: %w", err)
		}
	}
	if plan.becomesPrivate {
		if err := madePrivate(ctx, tx, userID, itemID, now); err != nil {
			return Item{}, fmt.Errorf("edit item: %w", err)
		}
	}
	if item, err = itemByID(ctx, tx, userID, itemID); err != nil {
		return Item{}, err
	}
	if err := tx.Commit(); err != nil {
		return Item{}, fmt.Errorf("edit item: %w", err)
	}
	return item, nil
}

// replaceNote is the SET fragment that writes a capture note, the only one: a note that changes takes
// the question to search with it, since the AI may have drawn it from the former one, and is no longer
// the one that a request under way holds (RG-12, RG-34). Its arguments are the note, nil for none, three
// times.
const replaceNote = `web_question = CASE WHEN user_note IS ? THEN web_question END,
	note_changed = note_changed OR user_note IS NOT ?, user_note = ?, `

// editPlan is what an edit writes: the final value of every editable column of the items
// row, the categories of the item and whether the others change, the tag names when the set
// changes, the passages of the user and whether they change, whether anything changes, whether the
// capture note does, and whether the item becomes private.
type editPlan struct {
	changed        bool
	typeID         sql.Null[int64]
	filing         filing
	othersChange   bool
	isPinned       bool
	annotations    *string
	userNote       *string
	noteChanges    bool
	noteAdded      *string
	hippoTitle     *string // the title that the changed note gives, nil for none
	title          titleChange
	passages       []fiche.Passage
	passagesChange bool
	isPrivate      bool
	userEdited     string // JSON array
	tags           *[]string
	tagIDs         []int64
	becomesPrivate bool
}

func (p *editPlan) empty() bool { return !p.changed }

// planEdit compares edit with item, read in tx, and returns what to write. It reads the
// database only: the content type and category are resolved, the tags looked up; nothing is
// written, so a refusal leaves nothing behind.
func planEdit(ctx context.Context, tx *sql.Tx, item Item, edit ItemEdit, now time.Time) (editPlan, error) {
	typeID, err := itemTypeID(ctx, tx, item)
	if err != nil {
		return editPlan{}, err
	}
	plan := editPlan{
		typeID: typeID, filing: filingOf(item), isPinned: item.IsPinned, annotations: item.Annotations,
		userNote: item.UserNote, noteAdded: item.NoteAdded, isPrivate: item.IsPrivate,
	}
	edited := map[string]bool{}

	if edit.ContentType != nil {
		newTypeID, err := liveContentType(ctx, tx, *edit.ContentType)
		if err != nil {
			return editPlan{}, err
		}
		if !typeID.Valid || typeID.V != newTypeID {
			plan.typeID = sql.Null[int64]{V: newTypeID, Valid: true}
			edited[editedContentType] = true
		}
	}
	if edit.CategoryID.Set || edit.SecondaryCategoryIDs != nil {
		current := plan.filing
		if plan.filing, err = planFiling(ctx, tx, item.UserID, current, edit); err != nil {
			return editPlan{}, err
		}
		plan.othersChange = !slices.Equal(plan.filing.others, current.others)
		edited[editedCategory] = !plan.filing.equal(current)
	}
	if edit.Tags != nil {
		changed, err := tagsChange(ctx, tx, item, *edit.Tags)
		if err != nil {
			return editPlan{}, err
		}
		if changed {
			plan.tags = edit.Tags
			plan.changed = true
			edited[editedTags] = true
		}
	}
	if edit.IsPinned != nil && *edit.IsPinned != item.IsPinned {
		plan.isPinned, plan.changed = *edit.IsPinned, true
	}
	if edit.Annotations.Set && !equalPtr(item.Annotations, edit.Annotations.Value) {
		plan.annotations, plan.changed = edit.Annotations.Value, true
	}
	if edit.UserNote.Set {
		if item.Kind == "note" && edit.UserNote.Value == nil {
			return editPlan{}, ErrEmptyNote
		}
		note := edit.UserNote.Value
		if edit.RebaseNote != nil {
			note = edit.RebaseNote(item.UserNote, now)
		}
		if !equalPtr(item.UserNote, note) {
			plan.userNote, plan.noteChanges, plan.changed = note, true, true
			if item.NoteAdded != nil && !edit.keepsAddition(*item.NoteAdded, item.UserNote, note) {
				plan.noteAdded = nil
			}
			if item.AnalyzedAt == nil && edit.ProvisionalTitle != nil {
				if title, ok := edit.ProvisionalTitle(item.Kind, note, item.CreatedAt); ok {
					plan.hippoTitle = &title
				}
			}
		}
	}
	if plan.passages, plan.passagesChange, err = planPassages(item, edit); err != nil {
		return editPlan{}, err
	}
	plan.changed = plan.changed || plan.passagesChange
	if edit.IsPrivate != nil && *edit.IsPrivate != item.IsPrivate {
		plan.isPrivate, plan.changed = *edit.IsPrivate, true
		plan.becomesPrivate = *edit.IsPrivate
	}

	userEdited := slices.Clone(item.UserEdited)
	switch plan.title = planTitle(item, edit.Title, plan.hippoTitle); plan.title {
	case titleByUser:
		edited[editedTitle] = true
	case titleBack:
		plan.changed = true
		userEdited = slices.DeleteFunc(userEdited, func(field string) bool { return field == editedTitle })
	case titleKept:
	}
	for _, field := range editedOrder {
		if edited[field] {
			plan.changed = true
			if !slices.Contains(userEdited, field) {
				userEdited = append(userEdited, field)
			}
		}
	}
	if plan.userEdited, err = marshalUserEdited(userEdited); err != nil {
		return editPlan{}, err
	}
	return plan, nil
}

// planFiling checks every category edit names and returns what it leaves of current, the filing of an
// item of userID.
func planFiling(ctx context.Context, tx *sql.Tx, userID string, current filing, edit ItemEdit) (filing, error) {
	var sent []int64
	if edit.CategoryID.Value != nil {
		sent = append(sent, *edit.CategoryID.Value)
	}
	if edit.SecondaryCategoryIDs != nil {
		sent = append(sent, *edit.SecondaryCategoryIDs...)
	}
	for _, id := range sent {
		if err := checkCategoryOf(ctx, tx, userID, id); err != nil {
			return filing{}, err
		}
	}
	return current.after(edit.CategoryID, edit.SecondaryCategoryIDs)
}

// itemTypeID reads the type_id of item, which Item carries as a key only.
func itemTypeID(ctx context.Context, tx *sql.Tx, item Item) (sql.Null[int64], error) {
	var typeID sql.Null[int64]
	if err := tx.QueryRowContext(ctx,
		`SELECT type_id FROM items WHERE user_id = ? AND id = ?`, item.UserID, item.ID).Scan(&typeID); err != nil {
		return typeID, fmt.Errorf("read item type: %w", err)
	}
	return typeID, nil
}

// liveContentType returns the id of the live content type key, active or proposed, or
// ErrUnknownContentType. Content types are shared by every user (ADR-0022).
func liveContentType(ctx context.Context, tx *sql.Tx, key string) (int64, error) {
	var id int64
	err := tx.QueryRowContext(ctx, `SELECT id FROM content_types WHERE key = ? AND deleted_at IS NULL`, key).Scan(&id)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, ErrUnknownContentType
	case err != nil:
		return 0, fmt.Errorf("read content type: %w", err)
	}
	return id, nil
}

// checkCategoryOf fails with ErrUnknownCategory unless id is a live category of userID, active
// or proposed (RG-90).
func checkCategoryOf(ctx context.Context, tx *sql.Tx, userID string, id int64) error {
	var alive bool
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM categories WHERE user_id = ? AND id = ? AND deleted_at IS NULL)`,
		userID, id).Scan(&alive); err != nil {
		return fmt.Errorf("read category: %w", err)
	}
	if !alive {
		return ErrUnknownCategory
	}
	return nil
}

// tagsChange tells whether the tags named names differ, as a set, from the live tags of item.
// A name without a live tag of the user is a change.
func tagsChange(ctx context.Context, tx *sql.Tx, item Item, names []string) (bool, error) {
	if len(names) != len(item.TagIDs) {
		return true, nil
	}
	ids := make([]int64, 0, len(names))
	for _, name := range names {
		var id int64
		err := tx.QueryRowContext(ctx,
			`SELECT id FROM tags WHERE user_id = ? AND name = ? AND deleted_at IS NULL`, item.UserID, name).Scan(&id)
		if errors.Is(err, sql.ErrNoRows) {
			return true, nil
		}
		if err != nil {
			return false, fmt.Errorf("read tag: %w", err)
		}
		ids = append(ids, id)
	}
	slices.Sort(ids)
	return !slices.Equal(ids, item.TagIDs), nil
}

// resolveTags returns the ids of userID's live tags named names, creating the missing ones
// (RG-58).
func resolveTags(ctx context.Context, tx *sql.Tx, userID string, names []string, date string) ([]int64, error) {
	ids := make([]int64, 0, len(names))
	for _, name := range names {
		id, err := resolveTypedTag(ctx, tx, userID, name, date)
		if err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

// equalPtr tells whether two nullable values are both nil or hold the same value.
func equalPtr[T comparable](a, b *T) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// marshalUserEdited is the JSON array stored in items.user_edited.
func marshalUserEdited(fields []string) (string, error) {
	raw, err := json.Marshal(fields)
	if err != nil {
		return "", fmt.Errorf("edit item: user_edited: %w", err)
	}
	return string(raw), nil
}
