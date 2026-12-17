package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// The shopping list of a user (RG-109, shopping-list design D1, D2): one list, read whole and
// changed by ordered sets of changes. It is not synced: no write advances the sequence. Nothing of
// it goes to the AI (RG-12): neither the analysis nor the batch reads its tables.

// ShoppingChangeRetention is how long the id of an applied change is remembered: a change sent
// again within it is skipped (RG-102).
const ShoppingChangeRetention = 30 * 24 * time.Hour

// ShoppingLine is what one recipe, or the user by hand, asks to buy.
type ShoppingLine struct {
	ShoppingIngredient
	Ticked bool
	// Recipe is the recipe of the line, nil for a line typed by hand.
	Recipe *ShoppingRecipe
}

// ShoppingRecipe is a recipe as it was put in the list. Its item may have been deleted since: the
// list keeps what it shows of it, and never reads the item.
type ShoppingRecipe struct {
	ItemID, Title string
	// Portions is nil when the fiche gives no single number (RG-108).
	Portions *int
}

// ShoppingIngredient is a line as a recipe gives it: the id chosen by the app, the name, and the
// quantity as the fiche writes it, before the factor.
type ShoppingIngredient struct {
	ID, Name string
	Quantity *string
	// Factor is what the quantity is multiplied by (RG-108), 0 for a line typed by hand. Two lines of
	// a recipe may have different ones: an ingredient a reanalysis removed keeps the one it had.
	Factor float64
}

// ShoppingChange is one gesture on the list: an id chosen by the app, and exactly one of the others.
type ShoppingChange struct {
	ID string
	// PutRecipe makes the lines of a recipe those it holds.
	PutRecipe *ShoppingRecipeLines
	// AddLine adds a line typed by hand.
	AddLine *ShoppingAddedLine
	Tick    *ShoppingTick
	// Remove deletes the lines of these ids.
	Remove []string
}

// ShoppingAddedLine is a line typed by hand.
type ShoppingAddedLine struct{ ID, Name string }

// ShoppingRecipeLines is a recipe and its lines, at least one, whose ids are distinct.
type ShoppingRecipeLines struct {
	ShoppingRecipe
	Lines []ShoppingIngredient
}

// ShoppingTick ticks or unticks the lines of these ids, at least one.
type ShoppingTick struct {
	IDs    []string
	Ticked bool
}

// ShoppingList returns every line of the list of userID, in the order they arrived.
func (s *Store) ShoppingList(ctx context.Context, userID string) ([]ShoppingLine, error) {
	lines, err := shoppingLines(ctx, s.db, userID)
	if err != nil {
		return nil, fmt.Errorf("read shopping list: %w", err)
	}
	return lines, nil
}

// ChangeShoppingList applies changes to the list of userID in their order, all or nothing, and
// returns the whole list. A change whose id was already applied is skipped. An id of a line that is
// not in the list of userID, another user's included, is ignored (RG-90).
func (s *Store) ChangeShoppingList(ctx context.Context, userID string, changes []ShoppingChange) ([]ShoppingLine, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return nil, fmt.Errorf("change shopping list: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	now := s.now().UTC()
	for _, change := range changes {
		applied, err := tx.ExecContext(ctx,
			`INSERT INTO shopping_change_ids (user_id, id, applied_at) VALUES (?, ?, ?) ON CONFLICT (user_id, id) DO NOTHING`,
			userID, change.ID, now.Format(TimeLayout))
		if err != nil {
			return nil, fmt.Errorf("change shopping list: remember the change: %w", err)
		}
		added, err := applied.RowsAffected()
		if err != nil {
			return nil, fmt.Errorf("change shopping list: remember the change: %w", err)
		}
		if added == 0 {
			continue
		}
		if err := applyShoppingChange(ctx, tx, userID, change); err != nil {
			return nil, fmt.Errorf("change shopping list: %w", err)
		}
	}
	// After the changes: one sent again at the limit is skipped once more.
	if _, err := tx.ExecContext(ctx, `DELETE FROM shopping_change_ids WHERE user_id = ? AND applied_at < ?`,
		userID, now.Add(-ShoppingChangeRetention).Format(TimeLayout)); err != nil {
		return nil, fmt.Errorf("change shopping list: forget the old changes: %w", err)
	}
	lines, err := shoppingLines(ctx, tx, userID)
	if err != nil {
		return nil, fmt.Errorf("change shopping list: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return nil, fmt.Errorf("change shopping list: %w", err)
	}
	return lines, nil
}

// The statements that take a list of line ids, each followed by its placeholders.
const (
	tickShoppingLines   = `UPDATE shopping_lines SET ticked = ? WHERE user_id = ? AND id IN `
	removeShoppingLines = `DELETE FROM shopping_lines WHERE user_id = ? AND id IN `
	removeLeftOutLines  = `DELETE FROM shopping_lines WHERE user_id = ? AND item_id = ? AND id NOT IN `
)

// applyShoppingChange applies a change to the list of userID, in the transaction of the caller.
func applyShoppingChange(ctx context.Context, tx *sql.Tx, userID string, change ShoppingChange) error {
	switch {
	case change.PutRecipe != nil:
		return putShoppingRecipe(ctx, tx, userID, *change.PutRecipe)
	case change.AddLine != nil:
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO shopping_lines (user_id, id, name, ticked) VALUES (?, ?, ?, 0) ON CONFLICT (user_id, id) DO NOTHING`,
			userID, change.AddLine.ID, change.AddLine.Name); err != nil {
			return fmt.Errorf("add a line: %w", err)
		}
	case change.Tick != nil:
		if _, err := tx.ExecContext(ctx, tickShoppingLines+placeholders(len(change.Tick.IDs)),
			withLineIDs(change.Tick.IDs, change.Tick.Ticked, userID)...); err != nil {
			return fmt.Errorf("tick lines: %w", err)
		}
	case len(change.Remove) != 0:
		if _, err := tx.ExecContext(ctx, removeShoppingLines+placeholders(len(change.Remove)),
			withLineIDs(change.Remove, userID)...); err != nil {
			return fmt.Errorf("remove lines: %w", err)
		}
	default:
		return errors.New("a change that does nothing")
	}
	return nil
}

// putShoppingRecipe makes the lines of the recipe those of put. An update keeps the place (seq) and
// the tick of a line: the tick is only changed by its own gesture (ADR-0018, design D2).
func putShoppingRecipe(ctx context.Context, tx *sql.Tx, userID string, put ShoppingRecipeLines) error {
	kept := make([]string, 0, len(put.Lines))
	for _, line := range put.Lines {
		kept = append(kept, line.ID)
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO shopping_lines (user_id, id, item_id, recipe_title, portions, factor, name, quantity, ticked)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)
			 ON CONFLICT (user_id, id) DO UPDATE SET
			   item_id = excluded.item_id, recipe_title = excluded.recipe_title, portions = excluded.portions,
			   factor = excluded.factor, name = excluded.name, quantity = excluded.quantity`,
			userID, line.ID, put.ItemID, put.Title, put.Portions, line.Factor, line.Name, line.Quantity); err != nil {
			return fmt.Errorf("put a recipe: %w", err)
		}
	}
	if _, err := tx.ExecContext(ctx, removeLeftOutLines+placeholders(len(kept)),
		withLineIDs(kept, userID, put.ItemID)...); err != nil {
		return fmt.Errorf("put a recipe: remove the lines left out: %w", err)
	}
	return nil
}

// withLineIDs is the arguments first, then the ids of lines.
func withLineIDs(ids []string, first ...any) []any {
	args := make([]any, 0, len(first)+len(ids))
	args = append(args, first...)
	for _, id := range ids {
		args = append(args, id)
	}
	return args
}

// shoppingLines reads every line of userID, in the order they arrived.
func shoppingLines(ctx context.Context, db querier, userID string) ([]ShoppingLine, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT id, name, quantity, ticked, item_id, recipe_title, portions, factor
		 FROM shopping_lines WHERE user_id = ? ORDER BY seq`, userID)
	if err != nil {
		return nil, fmt.Errorf("lines: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var lines []ShoppingLine
	for rows.Next() {
		var (
			line          ShoppingLine
			itemID, title sql.Null[string]
			portions      *int
			factor        sql.Null[float64]
		)
		if err := rows.Scan(&line.ID, &line.Name, &line.Quantity, &line.Ticked, &itemID, &title, &portions, &factor); err != nil {
			return nil, fmt.Errorf("lines: %w", err)
		}
		if itemID.Valid {
			line.Recipe = &ShoppingRecipe{ItemID: itemID.V, Title: title.V, Portions: portions}
			line.Factor = factor.V
		}
		lines = append(lines, line)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("lines: %w", err)
	}
	return lines, nil
}
