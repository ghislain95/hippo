package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"
	"unicode/utf8"
)

// This file keeps the screen of a reel: what was read on it, how the reading ended, and what its
// calls cost (RG-107, reel-images design D6, D7).

// Outcomes of a reading of the screen (items.screen_outcome).
const (
	ScreenRead        = "read"
	ScreenCover       = "cover"
	ScreenBlank       = "blank"
	ScreenNoVideo     = "no_video"
	ScreenTooLong     = "too_long"
	ScreenTooLarge    = "too_large"
	ScreenUnreadable  = "unreadable"
	ScreenUnavailable = "unavailable"
	ScreenBudget      = "budget"
)

// Steps of the screen: the choice of the frames, then their reading (screen_calls.step).
const (
	ScreenChoose = "choose"
	// ScreenRead is also the step of the reading.
)

// MaxScreenText and MaxScreenShown bound the written and the shown parts, in characters, as the
// contract does (ReelSources).
const (
	MaxScreenText  = 20_000
	MaxScreenShown = 4_000
)

// ErrScreenBudget: the screen call could make the month's spend reach the budget (RG-81).
var ErrScreenBudget = errors.New("monthly budget reached by the screen of a reel")

// screenOutcomes are the outcomes the base accepts.
var screenOutcomes = map[string]bool{
	ScreenRead: true, ScreenCover: true, ScreenBlank: true, ScreenNoVideo: true, ScreenTooLong: true,
	ScreenTooLarge: true, ScreenUnreadable: true, ScreenUnavailable: true, ScreenBudget: true,
}

// NewScreenCall is a call of the screen of a reel about to leave: the choice of its frames or their
// reading.
type NewScreenCall struct {
	ItemID, Step, Model string
	MaxCostUSD          float64   // the highest it can cost
	SentAt              time.Time // within the month of the limits
}

// ReserveScreenCall records call for userID with its highest cost, and returns its id: the
// pictures may then leave, once. It is the last reading of the item before that, in the write
// transaction that lets them leave (RG-12, RG-81, RG-90): it refuses with ErrNotFound an item
// unknown, deleted or another user's, with ErrPrivate a private one, with ErrLinkOnly a link-only
// one, and with ErrScreenBudget a call that could make the month's spend reach the budget, so that
// a screen never stops by itself the analysis that follows. A refusal, like any other error, writes
// nothing: the pictures must not leave.
func (s *Store) ReserveScreenCall(ctx context.Context, userID string, call NewScreenCall, limits SpendLimits) (id int64, err error) {
	switch {
	case call.ItemID == "" || call.Model == "":
		return 0, errors.New("reserve screen call: item and model are required")
	case call.Step != ScreenChoose && call.Step != ScreenRead:
		return 0, fmt.Errorf("reserve screen call: unknown step %q", call.Step)
	case !isCost(call.MaxCostUSD) || call.MaxCostUSD == 0:
		return 0, errors.New("reserve screen call: the highest cost must be a positive number")
	case math.IsNaN(limits.BudgetUSD):
		return 0, errors.New("reserve screen call: the budget must be a number")
	case call.SentAt.Before(limits.From) || !call.SentAt.Before(limits.To):
		return 0, errors.New("reserve screen call: the call is sent outside the month of its limits")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve screen call: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var private, linkOnly bool
	err = tx.QueryRowContext(ctx, `SELECT is_private, link_only FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		userID, call.ItemID).Scan(&private, &linkOnly)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, fmt.Errorf("reserve screen call: %w", ErrNotFound)
	case err != nil:
		return 0, fmt.Errorf("reserve screen call: read the item: %w", err)
	case private:
		return 0, fmt.Errorf("reserve screen call: %w", ErrPrivate)
	case linkOnly:
		return 0, fmt.Errorf("reserve screen call: %w", ErrLinkOnly)
	}
	month, err := monthSpend(ctx, tx, userID, limits.From, limits.To)
	if err != nil {
		return 0, fmt.Errorf("reserve screen call: %w", err)
	}
	if month+call.MaxCostUSD >= limits.BudgetUSD {
		return 0, fmt.Errorf("reserve screen call: %w", ErrScreenBudget)
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO screen_calls (user_id, item_id, step, model, cost_usd, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
		userID, call.ItemID, call.Step, call.Model, call.MaxCostUSD, call.SentAt.UTC().Format(TimeLayout)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve screen call: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve screen call: %w", err)
	}
	return id, nil
}

// ScreenUsage is what the answer to a screen call used; its zero value is a refusal of the
// service, which costs nothing.
type ScreenUsage struct {
	InputTokens, OutputTokens int64
	CostUSD                   float64 // the real one, never more than the highest reserved
}

// SettleScreenCall replaces the highest cost of the call id of userID by the real one, never above
// the highest, then raises the cost of its item by it, under a savepoint (RG-105): an item made
// private meanwhile pays it, a deleted one gets nothing (RG-79). When the item alone refuses it, the
// real cost is committed and the error wraps ErrItemCostNotAdded. Nothing settles a call that may
// have been billed without an answer: its highest cost stays. A call is settled once; a second
// time, like another user's call, is ErrNotFound. The outcome of the screen is written apart, by
// WriteScreenOutcome.
func (s *Store) SettleScreenCall(ctx context.Context, userID string, id int64, used ScreenUsage) error {
	if !isCost(used.CostUSD) || used.InputTokens < 0 || used.OutputTokens < 0 {
		return errors.New("settle screen call: the tokens and the cost must be zero or more")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("settle screen call: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var itemID string
	var cost float64
	err = tx.QueryRowContext(ctx,
		`UPDATE screen_calls SET input_tokens = ?, output_tokens = ?, cost_usd = MIN(?, cost_usd)
		 WHERE id = ? AND user_id = ? AND input_tokens IS NULL
		 RETURNING item_id, cost_usd`, used.InputTokens, used.OutputTokens, used.CostUSD, id, userID).Scan(&itemID, &cost)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("settle screen call %d: %w", id, ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("settle screen call: %w", err)
	}
	refused, err := underSavepoint(ctx, tx, func() error { return addCallCost(ctx, tx, userID, itemID, cost, s.now()) })
	if err != nil {
		return fmt.Errorf("settle screen call: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("settle screen call: %w", err)
	}
	if refused != nil {
		return fmt.Errorf("settle screen call: %w: %w", ErrItemCostNotAdded, refused)
	}
	return nil
}

// Seen is how the screen of a reel was read.
type Seen struct {
	Outcome string
	// Text and Shown are the written and the shown parts of a reading (read or cover), "" for any
	// other outcome; a reading has one of them at least.
	Text, Shown string
	// Model and PromptVersion are those of an answer of the reading (read, cover, or blank: a
	// final answer that found nothing), empty for any other outcome (RG-64).
	Model         string
	PromptVersion int
}

func (seen Seen) valid() error {
	reading := seen.Outcome == ScreenRead || seen.Outcome == ScreenCover
	answered := reading || seen.Outcome == ScreenBlank
	switch {
	case !screenOutcomes[seen.Outcome]:
		return fmt.Errorf("unknown outcome %q", seen.Outcome)
	case answered != (seen.Model != "") || answered != (seen.PromptVersion > 0):
		return errors.New("an answer of the reading, and no other outcome, has its model and its prompt version")
	case reading != (seen.Text != "" || seen.Shown != ""):
		return errors.New("a reading, and no other outcome, has a text")
	case !utf8.ValidString(seen.Text) || !utf8.ValidString(seen.Shown):
		return errors.New("a text that is not UTF-8")
	case utf8.RuneCountInString(seen.Text) > MaxScreenText || utf8.RuneCountInString(seen.Shown) > MaxScreenShown:
		return errors.New("a text over its bound")
	}
	return nil
}

// WriteScreenOutcome writes on the item itemID of userID how its screen was read, with a new
// revision, and clears what an earlier reading left. What was read (read, cover, blank) is kept on
// an item made private meanwhile, as RG-14 keeps the result of a batch; a failure is written on a
// public item only. Nothing is written on an item deleted, another user's or in link alone:
// written is then false, and no sequence is drawn.
func (s *Store) WriteScreenOutcome(ctx context.Context, userID, itemID string, seen Seen) (written bool, err error) {
	if err := seen.valid(); err != nil {
		return false, fmt.Errorf("write screen outcome: %w", err)
	}
	answered := seen.Outcome == ScreenRead || seen.Outcome == ScreenCover || seen.Outcome == ScreenBlank
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("write screen outcome: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND link_only = 0
		   AND (is_private = 0 OR ?))`, userID, itemID, answered).Scan(&written); err != nil {
		return false, fmt.Errorf("write screen outcome: %w", err)
	}
	if !written {
		return false, nil
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return false, fmt.Errorf("write screen outcome: %w", err)
	}
	date := s.now().UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET screen_outcome = ?, screen_at = ?, screen_text = NULLIF(?, ''), screen_shown = NULLIF(?, ''),
		   screen_model = NULLIF(?, ''), screen_prompt_version = NULLIF(?, 0), updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		seen.Outcome, date, seen.Text, seen.Shown, seen.Model, seen.PromptVersion, date, seq, userID, itemID); err != nil {
		return false, fmt.Errorf("write the screen of item %s: %w", itemID, err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("write screen outcome: %w", err)
	}
	return true, nil
}

// ItemSources are the texts the fiche of an item is written from, each nil when it has none: its
// extracted content, which is the caption of a reel, the transcript of a reel, and what is written
// and shown on its screen.
type ItemSources struct {
	Content, Transcript, ScreenText, ScreenShown *string
}

// ItemSource returns the texts the fiche of the item id of userID is written from, or ErrNotFound.
func (s *Store) ItemSource(ctx context.Context, userID, id string) (ItemSources, error) {
	var text, spoken, written, shown sql.Null[string]
	err := s.db.QueryRowContext(ctx,
		`SELECT content_text, transcript, screen_text, screen_shown FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		userID, id).Scan(&text, &spoken, &written, &shown)
	if errors.Is(err, sql.ErrNoRows) {
		return ItemSources{}, ErrNotFound
	}
	if err != nil {
		return ItemSources{}, fmt.Errorf("read item source: %w", err)
	}
	return ItemSources{Content: ptr(text), Transcript: ptr(spoken), ScreenText: ptr(written), ScreenShown: ptr(shown)}, nil
}
