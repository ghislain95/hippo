package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"math"
	"time"
)

// This file keeps the voice of a reel: what was heard, how the listening ended, and what it cost
// (RG-106, reel-voice design D6, D7).

// Outcomes of a listening (items.voice_outcome).
const (
	VoiceRead        = "read"
	VoiceNoSpeech    = "no_speech"
	VoiceNoVideo     = "no_video"
	VoiceTooLong     = "too_long"
	VoiceTooLarge    = "too_large"
	VoiceUnreadable  = "unreadable"
	VoiceUnavailable = "unavailable"
	VoiceBudget      = "budget"
)

var (
	// ErrLinkOnly is returned when the site of an item refuses the AI and the operation would send
	// something of it (RG-112, RG-125).
	ErrLinkOnly = errors.New("item is link-only")
	// ErrTranscriptionBudget: the transcription could make the month's spend reach the budget (RG-81).
	ErrTranscriptionBudget = errors.New("monthly budget reached by the transcription")
)

// NewTranscription is the sound of a reel about to leave.
type NewTranscription struct {
	ItemID     string
	Model      string
	MaxCostUSD float64   // the highest it can cost
	SentAt     time.Time // within the month of the limits
}

// SpendLimits are the budget of a Paris calendar month, [From, To). Their zero value refuses
// every call.
type SpendLimits struct {
	From, To  time.Time
	BudgetUSD float64
}

// ReserveTranscription records call for userID with its highest cost, and returns its id: the sound
// may then leave, once. It is the last reading of the item before that, in the write transaction
// that lets the sound leave (RG-12, RG-81, RG-90): it refuses with ErrNotFound an item unknown,
// deleted or another user's, with ErrPrivate a private one, with ErrLinkOnly a link-only one, and
// with ErrTranscriptionBudget a call that could make the month's spend reach the budget, so that a
// voice never stops by itself the analysis that follows. A refusal, like any other error, writes
// nothing: the sound must not leave.
func (s *Store) ReserveTranscription(ctx context.Context, userID string, call NewTranscription, limits SpendLimits) (id int64, err error) {
	switch {
	case call.ItemID == "" || call.Model == "":
		return 0, errors.New("reserve transcription: item and model are required")
	case !isCost(call.MaxCostUSD) || call.MaxCostUSD == 0:
		return 0, errors.New("reserve transcription: the highest cost must be a positive number")
	case math.IsNaN(limits.BudgetUSD):
		return 0, errors.New("reserve transcription: the budget must be a number")
	case call.SentAt.Before(limits.From) || !call.SentAt.Before(limits.To):
		return 0, errors.New("reserve transcription: the call is sent outside the month of its limits")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return 0, fmt.Errorf("reserve transcription: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var private, linkOnly bool
	err = tx.QueryRowContext(ctx, `SELECT is_private, link_only FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		userID, call.ItemID).Scan(&private, &linkOnly)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return 0, fmt.Errorf("reserve transcription: %w", ErrNotFound)
	case err != nil:
		return 0, fmt.Errorf("reserve transcription: read the item: %w", err)
	case private:
		return 0, fmt.Errorf("reserve transcription: %w", ErrPrivate)
	case linkOnly:
		return 0, fmt.Errorf("reserve transcription: %w", ErrLinkOnly)
	}
	month, err := monthSpend(ctx, tx, userID, limits.From, limits.To)
	if err != nil {
		return 0, fmt.Errorf("reserve transcription: %w", err)
	}
	if month+call.MaxCostUSD >= limits.BudgetUSD {
		return 0, fmt.Errorf("reserve transcription: %w", ErrTranscriptionBudget)
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO transcription_calls (user_id, item_id, model, cost_usd, created_at) VALUES (?, ?, ?, ?, ?) RETURNING id`,
		userID, call.ItemID, call.Model, call.MaxCostUSD, call.SentAt.UTC().Format(TimeLayout)).Scan(&id); err != nil {
		return 0, fmt.Errorf("reserve transcription: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return 0, fmt.Errorf("reserve transcription: %w", err)
	}
	return id, nil
}

// Heard is the answer to a transcription.
type Heard struct {
	// Outcome is written on the item; "" writes nothing on it, for a refusal after which the sound is
	// sent again.
	Outcome string
	// Transcript is the text of a voice read, "" for any other outcome.
	Transcript string
	Seconds    float64
	CostUSD    float64 // the real one, 0 for a refusal
}

// SettleTranscription replaces the highest cost of the call id of userID by the real one, then
// writes on its item, in the same transaction, how the voice was heard, its transcript and its cost
// (RG-105, RG-106). An item made private meanwhile keeps them, as RG-14 keeps the result of a
// batch; a deleted one gets nothing (RG-79). When the item alone refuses them, the real cost is
// committed and the error wraps ErrItemCostNotAdded. Nothing settles a call that may have been
// billed without an answer: its highest cost stays. A call is settled once; a second time, like
// another user's call, is ErrNotFound.
func (s *Store) SettleTranscription(ctx context.Context, userID string, id int64, heard Heard) error {
	if !isCost(heard.CostUSD) || !isCost(heard.Seconds) {
		return errors.New("settle transcription: the seconds and the cost must be zero or more")
	}
	if (heard.Outcome == VoiceRead) != (heard.Transcript != "") {
		return errors.New("settle transcription: a voice read has a transcript, and no other outcome has one")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return fmt.Errorf("settle transcription: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	var itemID, model string
	err = tx.QueryRowContext(ctx,
		`UPDATE transcription_calls SET seconds = ?, cost_usd = ? WHERE id = ? AND user_id = ? AND seconds IS NULL
		 RETURNING item_id, model`, heard.Seconds, heard.CostUSD, id, userID).Scan(&itemID, &model)
	if errors.Is(err, sql.ErrNoRows) {
		return fmt.Errorf("settle transcription %d: %w", id, ErrNotFound)
	}
	if err != nil {
		return fmt.Errorf("settle transcription: %w", err)
	}
	if heard.Outcome != VoiceRead {
		model = ""
	}
	var refused error
	if heard.Outcome != "" {
		refused, err = underSavepoint(ctx, tx, func() error {
			if _, err := raiseItemCost(ctx, tx, userID, itemID, heard.CostUSD); err != nil {
				return err
			}
			_, err := s.writeVoice(ctx, tx, userID, itemID, voice{outcome: heard.Outcome, transcript: heard.Transcript, model: model})
			return err
		})
		if err != nil {
			return fmt.Errorf("settle transcription: %w", err)
		}
	}
	if err := tx.Commit(); err != nil {
		return fmt.Errorf("settle transcription: %w", err)
	}
	if refused != nil {
		return fmt.Errorf("settle transcription: %w: %w", ErrItemCostNotAdded, refused)
	}
	return nil
}

// WriteVoiceOutcome writes on the item itemID of userID why it has no voice, when nothing was heard
// of it. Nothing is written on an item deleted or made private meanwhile: written is then false.
func (s *Store) WriteVoiceOutcome(ctx context.Context, userID, itemID, outcome string) (written bool, err error) {
	if outcome == VoiceRead {
		return false, errors.New("write voice outcome: a voice read comes with its transcript")
	}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("write voice outcome: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit
	if written, err = s.writeVoice(ctx, tx, userID, itemID, voice{outcome: outcome, publicOnly: true}); err != nil {
		return false, fmt.Errorf("write voice outcome: %w", err)
	}
	if !written {
		return false, nil
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("write voice outcome: %w", err)
	}
	return true, nil
}

// voice is what writeVoice writes.
type voice struct {
	outcome, transcript, model string // the last two "" without transcript
	publicOnly                 bool
}

// writeVoice writes v on the live item itemID of userID inside tx, with a new revision. written is
// false, and no sequence is drawn, when there is no such item.
func (s *Store) writeVoice(ctx context.Context, tx *sql.Tx, userID, itemID string, v voice) (written bool, err error) {
	if err := tx.QueryRowContext(ctx,
		`SELECT EXISTS (SELECT 1 FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND (is_private = 0 OR NOT ?))`,
		userID, itemID, v.publicOnly).Scan(&written); err != nil || !written {
		return false, err
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return false, err
	}
	date := s.now().UTC().Format(TimeLayout)
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET voice_outcome = ?, voice_at = ?, transcript = NULLIF(?, ''), transcript_model = NULLIF(?, ''),
		   updated_at = ?, change_seq = ?
		 WHERE user_id = ? AND id = ? AND deleted_at IS NULL`,
		v.outcome, date, v.transcript, v.model, date, seq, userID, itemID); err != nil {
		return false, fmt.Errorf("write the voice of item %s: %w", itemID, err)
	}
	return true, nil
}

// ItemSource returns the texts the fiche of the item id of userID is written from: its extracted
// content, which is the caption of a reel, and the transcript of a reel, each nil when it has none;
// or ErrNotFound.
func (s *Store) ItemSource(ctx context.Context, userID, id string) (content, transcript *string, err error) {
	var text, spoken sql.Null[string]
	err = s.db.QueryRowContext(ctx,
		`SELECT content_text, transcript FROM items WHERE user_id = ? AND id = ? AND deleted_at IS NULL`, userID, id).Scan(&text, &spoken)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil, ErrNotFound
	}
	if err != nil {
		return nil, nil, fmt.Errorf("read item source: %w", err)
	}
	return ptr(text), ptr(spoken), nil
}
