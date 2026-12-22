package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

// SubjectsAndQuestion returns what the latest analysis of the item id of userID kept beside its fiche:
// its subjects, in their order, and what to search on the internet to complete it, nil for nothing
// (RG-34). No route gives them; the eval set reads them (internal/promptev). It returns ErrNotFound for
// an unknown, deleted or another user's item (RG-90).
func (s *Store) SubjectsAndQuestion(ctx context.Context, userID, id string) (subjects []string, question *string, err error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, nil, fmt.Errorf("read subjects: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	err = tx.QueryRowContext(ctx,
		`SELECT web_question FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id).Scan(&question)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil, ErrNotFound
	}
	if err != nil {
		return nil, nil, fmt.Errorf("read subjects: %w", err)
	}
	rows, err := tx.QueryContext(ctx, `SELECT name FROM item_subjects WHERE user_id = ? AND item_id = ? ORDER BY position`, userID, id)
	if err != nil {
		return nil, nil, fmt.Errorf("read subjects: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			return nil, nil, fmt.Errorf("read subjects: %w", err)
		}
		subjects = append(subjects, name)
	}
	if err := rows.Err(); err != nil {
		return nil, nil, fmt.Errorf("read subjects: %w", err)
	}
	return subjects, question, nil
}
