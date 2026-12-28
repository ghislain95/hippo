package store

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
)

// ErrTitleWithdrawn is returned by SubmitBatch when an item whose title the requests show became
// private or was deleted since they were built (RG-12): nothing is written, and the requests are
// built again.
var ErrTitleWithdrawn = errors.New("the title of an item may no longer leave")

// ShownItem is an item whose title the référentiel shows: the one Hippo gave (hippoTitle).
type ShownItem struct {
	ID, Title string
}

// FiledItems is what the référentiel says of the items of a category (RG-52): their number, and some
// of them, those whose category the user corrected by hand first, then the latest analysed.
type FiledItems struct {
	Count int
	Shown []ShownItem
}

// mayLeave is the condition, on a row of items, for its title to leave to the AI, and for it to count
// in a line that does: neither private (RG-12), nor of a site that refuses the AI (RG-125), nor
// deleted. A link-only item has no fiche either, by a CHECK of the table: said twice rather than once.
const mayLeave = `is_private = 0 AND link_only = 0 AND deleted_at IS NULL`

// FiledItems returns, for each category of userID that is the main one of an item with a fiche, what
// the référentiel says of them, with shown items of each at most. An item that may not leave neither
// counts nor shows, and another category of an item is no place of it (RG-50).
func (s *Store) FiledItems(ctx context.Context, userID string, shown int) (map[int64]FiledItems, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT category_id, total, id, title FROM (
		   SELECT category_id, id, `+hippoTitle+` AS title, COUNT(*) OVER (PARTITION BY category_id) AS total,
		          ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY
		            EXISTS (SELECT 1 FROM json_each(items.user_edited) WHERE value = '`+editedCategory+`') DESC,
		            analyzed_at DESC, id) AS place
		     FROM items
		    WHERE user_id = ? AND category_id IS NOT NULL AND fiche_json IS NOT NULL AND `+mayLeave+`)
		  WHERE place <= ? ORDER BY category_id, place`, userID, shown)
	if err != nil {
		return nil, fmt.Errorf("list filed items: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	filed := map[int64]FiledItems{}
	for rows.Next() {
		var (
			category int64
			total    int
			item     ShownItem
		)
		if err := rows.Scan(&category, &total, &item.ID, &item.Title); err != nil {
			return nil, fmt.Errorf("list filed items: %w", err)
		}
		filed[category] = FiledItems{Count: total, Shown: append(filed[category].Shown, item)}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list filed items: %w", err)
	}
	return filed, nil
}

// TitleWithdrawn tells whether the title of one of the items ids of userID, all different, may no
// longer leave: the last check before a send (RG-12, analysis-prompt-13 design D2).
func (s *Store) TitleWithdrawn(ctx context.Context, userID string, ids []string) (bool, error) {
	return titleWithdrawn(ctx, s.db, userID, ids)
}

// titleWithdrawn is TitleWithdrawn on q. An item that is not found, purged or of another user, may
// not leave either.
func titleWithdrawn(ctx context.Context, q querier, userID string, ids []string) (bool, error) {
	if len(ids) == 0 {
		return false, nil
	}
	list, err := json.Marshal(ids)
	if err != nil {
		return false, fmt.Errorf("check shown titles: %w", err)
	}
	var allowed int
	if err := q.QueryRowContext(ctx,
		`SELECT COUNT(*) FROM items WHERE user_id = ? AND id IN (SELECT value FROM json_each(?)) AND `+mayLeave,
		userID, string(list)).Scan(&allowed); err != nil {
		return false, fmt.Errorf("check shown titles: %w", err)
	}
	return allowed != len(ids), nil
}
