package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

const (
	// settingLastReviewAt is the key of the settings of a user that holds their review date
	// (RG-71), in TimeLayout. No row means no review yet.
	settingLastReviewAt = "last_review_at"
	// settingCelebratedHundred is the one that holds their last Celebration (RG-153), as its text.
	// No row means no hundred yet. The hundreds reached before it existed are in it (00039).
	settingCelebratedHundred = "celebrated_hundred"
)

// setting reads the setting key of userID inside the caller's transaction, false without a row (RG-90).
func setting(ctx context.Context, db querier, userID, key string) (string, bool, error) {
	var value string
	err := db.QueryRowContext(ctx, `SELECT value FROM settings WHERE user_id = ? AND key = ?`, userID, key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	return value, err == nil, err
}

// writeSetting writes the setting key of userID in tx (RG-90).
func writeSetting(ctx context.Context, tx *sql.Tx, userID, key, value string) error {
	_, err := tx.ExecContext(ctx,
		`INSERT INTO settings (user_id, key, value) VALUES (?, ?, ?)
		 ON CONFLICT (user_id, key) DO UPDATE SET value = excluded.value`, userID, key, value)
	return err
}

// lastReviewAt reads the review date of userID inside the caller's transaction, nil before any
// review (RG-70, RG-90).
func lastReviewAt(ctx context.Context, db querier, userID string) (*time.Time, error) {
	raw, found, err := setting(ctx, db, userID, settingLastReviewAt)
	if err != nil {
		return nil, fmt.Errorf("read last review: %w", err)
	}
	if !found {
		return nil, nil
	}
	date, err := parseTime(raw)
	if err != nil {
		return nil, fmt.Errorf("read last review: %w", err)
	}
	return &date, nil
}

// Celebration is the last hundred of filed items celebrated for a user (RG-153): a filed item is a live
// one that has a category, and a hundred a multiple of 100.
type Celebration struct {
	Hundred    int    // 0 before any
	Completion string // the name of the completion it was answered to, "" for none
}

// text is the stored form of c: the hundred, then a space and the completion when there is one.
func (c Celebration) text() string {
	if c.Completion == "" {
		return strconv.Itoa(c.Hundred)
	}
	return strconv.Itoa(c.Hundred) + " " + c.Completion
}

// parseCelebration reads the text of a Celebration, nil when raw is none: a row edited by hand.
func parseCelebration(raw string) *Celebration {
	number, completion, _ := strings.Cut(raw, " ")
	hundred, err := strconv.Atoi(number)
	c := Celebration{Hundred: hundred, Completion: completion}
	if err != nil || hundred < 0 || hundred%100 != 0 || hundred == 0 && completion != "" || c.text() != raw {
		return nil
	}
	return &c
}

// filedCountQuery counts the live items of a user that have a category, private ones included (RG-153).
const filedCountQuery = `SELECT COUNT(*) FROM items WHERE user_id = ? AND category_id IS NOT NULL AND deleted_at IS NULL`

// updateCelebration applies celebrate to the last Celebration of userID in tx, and tells whether it wrote
// another one. A row that cannot be read is no error, which would stop the review: celebrate gets nil, and
// its answer replaces the row.
func updateCelebration(ctx context.Context, tx *sql.Tx, userID string, celebrate func(last *Celebration, filed int) Celebration) (next Celebration, written bool, err error) {
	raw, found, err := setting(ctx, tx, userID, settingCelebratedHundred)
	if err != nil {
		return Celebration{}, false, fmt.Errorf("read celebrated hundred: %w", err)
	}
	last := &Celebration{}
	if found {
		last = parseCelebration(raw)
	}
	var filed int
	if err := tx.QueryRowContext(ctx, filedCountQuery, userID).Scan(&filed); err != nil {
		return Celebration{}, false, fmt.Errorf("count filed items: %w", err)
	}
	next = celebrate(last, filed)
	if last != nil && next == *last {
		return next, false, nil
	}
	if err := writeSetting(ctx, tx, userID, settingCelebratedHundred, next.text()); err != nil {
		return Celebration{}, false, fmt.Errorf("write celebrated hundred: %w", err)
	}
	return next, true, nil
}

// UpdateLastReview applies next to the review date of userID, in one write transaction (POST
// /api/review/done, morning-review design D2), and returns the stored date. next gets the date
// read in the transaction, nil before any review, and the store's clock; the rule lives in
// internal/review. Writers are serialised, so two completions at once both see a stored date.
// The date is written only when it differs from the stored one, at the stored precision; a date
// the storage format cannot read back is an error and writes nothing.
//
// celebrate, applied in the same transaction, does as much for the hundreds of filed items (RG-153,
// hundredth-item design D1): it gets the last one celebrated, nil when it cannot be read, and the number
// of filed items, and answers what to remember, which is returned too. With a nil celebrate nothing of
// them is read, counted nor written, and the Celebration returned is zero. The date and the hundred are
// written together or not at all.
//
// It is the only writer of the two settings, but for the migration that brought the second one, and
// advances no modification sequence: settings is not synced (ADR-0035).
func (s *Store) UpdateLastReview(ctx context.Context, userID string,
	next func(current *time.Time, now time.Time) time.Time, celebrate func(last *Celebration, filed int) Celebration,
) (time.Time, Celebration, error) {
	fail := func(err error) (time.Time, Celebration, error) {
		return time.Time{}, Celebration{}, fmt.Errorf("update last review: %w", err)
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fail(err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	current, err := lastReviewAt(ctx, tx, userID)
	if err != nil {
		return fail(err)
	}
	value := next(current, s.now().UTC()).UTC().Format(TimeLayout)
	stored, err := parseTime(value)
	if err != nil {
		return fail(err)
	}
	dated := current == nil || !stored.Equal(*current)
	if dated {
		if err := writeSetting(ctx, tx, userID, settingLastReviewAt, value); err != nil {
			return fail(err)
		}
	}
	var (
		celebration Celebration
		celebrated  bool
	)
	if celebrate != nil {
		if celebration, celebrated, err = updateCelebration(ctx, tx, userID, celebrate); err != nil {
			return fail(err)
		}
	}
	if !dated && !celebrated {
		return stored, celebration, nil // nothing to commit
	}
	if err := tx.Commit(); err != nil {
		return fail(err)
	}
	return stored, celebration, nil
}
