package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// MaxAttempts is the number of attempts after which an item is failed (RG-35).
const MaxAttempts = 3

// Codes of items.last_error (contract AnalysisError): never a message of the API or the
// validator, which may quote the request or the fiche.
const (
	// LastErrorInvalidResponse: the AI's response was rejected by the validation.
	LastErrorInvalidResponse = "invalid_response"
	// LastErrorRequestErrored: the AI service reported the request in error.
	LastErrorRequestErrored = "request_errored"
	// LastErrorTooLong: the response was cut by its output cap after its retry (RG-36).
	LastErrorTooLong = "too_long"
	// LastErrorStorageFailed: the AI's response was valid but the store could not write it
	// (apply-batch-results design D8, decided with Ghislain on 2026-11-07).
	LastErrorStorageFailed = "storage_failed"
)

// Outcome is what a result line asks of its item when it writes no analysis (design D4).
type Outcome string

// Outcomes of SettleItem.
const (
	// OutcomeRequeue: the request was not processed (expired, canceled), or its batch was sent
	// with another envelope version: back to extracted without batch nor attempt.
	OutcomeRequeue Outcome = "requeue"
	// OutcomeCut: the response stopped at its output cap. The first time, back to extracted,
	// marked retried; when already retried, failed with too_long. No attempt either way (RG-36).
	OutcomeCut Outcome = "cut"
	// OutcomeInvalid: the response was rejected (RG-35): one attempt, invalid_response.
	OutcomeInvalid Outcome = "invalid"
	// OutcomeErrored: the service reported the request in error: one attempt, request_errored.
	OutcomeErrored Outcome = "errored"
	// OutcomeStorageFailed: a valid response that WriteAnalysis could not write: one attempt,
	// storage_failed, so that a write refused at every read fails the item after three nights
	// instead of keeping its batch open.
	OutcomeStorageFailed Outcome = "storage_failed"
)

// Settlement is the state SettleItem or WriteAnalysis left the item in.
type Settlement string

// Settlements of SettleItem and WriteAnalysis.
const (
	// SettledAnalyzed: the analysis was written. The item waits for another one all the same when the
	// request of a direct call held fewer images than it has (RG-154).
	SettledAnalyzed Settlement = "analyzed"
	// SettledExtracted: back in the queue of the nightly batch, without batch.
	SettledExtracted Settlement = "extracted"
	// SettledFailed: failed, its batch kept for traceability.
	SettledFailed Settlement = "failed"
	// SettledNotSubmitted: the item of this user is not submitted in this batch (unknown, another
	// user's, settled already, or submitted with another batch): nothing was written.
	SettledNotSubmitted Settlement = "not_submitted"
	// SettledDeleted: the item was deleted after its batch left: nothing was written (RG-79).
	SettledDeleted Settlement = "deleted"
)

// Reasons WriteAnalysis rejects a response for, at the validation steps that need the database
// (design D6). They are classes for the logs, never stored.
const (
	// RejectUnknownType: the chosen type does not exist, or its key is held by a deleted type that
	// leads to no live one. A proposed type is never rejected for its key.
	RejectUnknownType = "unknown_type"
	// RejectTemplate: the fiche's template does not match the type.
	RejectTemplate = "template"
	// RejectUnknownCategory: the chosen category is not a non-deleted category of the user.
	RejectUnknownCategory = "unknown_category"
)

// genericTemplate is the template of a type without its own (RG-57).
const genericTemplate = "generic"

// Fields of items.user_edited (RG-60, contract CorrectedField).
const (
	editedContentType = "content_type"
	editedCategory    = "category"
	editedTags        = "tags"
	editedTitle       = "title"
)

// TypeChoice is the type of a response: an existing type by its key, or a proposal.
type TypeChoice struct {
	Key      string        // an existing type, when Proposed is nil
	Proposed *ProposedType // a proposal (RG-57)
}

// ProposedType is a type the AI proposes.
type ProposedType struct {
	Key, Name, Reason string
}

// CategoryChoice is the category of a response: an existing category of the user by its id, or
// a proposal.
type CategoryChoice struct {
	ID       int64             // an existing category, when Proposed is nil
	Proposed *ProposedCategory // a proposal (RG-53)
}

// ProposedCategory is a category the AI proposes. ParentID is corrected, never a reason to
// reject (RG-55).
type ProposedCategory struct {
	Name        string
	ParentID    *int64 // nil for a root
	Description string
	Reason      string
}

// Analysis is a response that passed the validation steps outside the database (design D5).
type Analysis struct {
	Type     TypeChoice
	Template string // the template of the fiche
	Category CategoryChoice
	// SecondaryCategoryIDs are the other categories, as the response gives them: those that do not
	// suit are left out, never a reason to reject (RG-50).
	SecondaryCategoryIDs []int64
	Tags                 []string // normalised and distinct (RG-58)
	// Subjects are what the item is about, in order: three at most, as written, distinct by
	// naming.CategoryKey (RG-34).
	Subjects []string
	// WebQuestion is what to search on the internet to complete the fiche, nil for nothing (RG-34). It
	// is left out when the capture note is no longer the one of the request: SentNote for a direct call,
	// nil for none; NewBatch.Notes told that of a batch.
	WebQuestion *string
	SentNote    *string
	// SentImages is, for a direct call, the number of images that the item had when the request was
	// written: one that got another since waits for the next night (RG-154).
	SentImages int
	// NoteLeftOut is what the capture note made the AI leave out of the fiche, NoteAdded what the note adds
	// to the content (RG-155), each on one line, nil for nothing. CheckedNote is the capture note that
	// NoteAdded was checked against, nil for none.
	NoteLeftOut, NoteAdded *string
	CheckedNote            *string
	// Asks are what the capture note asks to search and to compare, one of each kind at most (RG-158): the
	// analysis found their passages in CheckedNote. A search among them takes the place of WebQuestion.
	Asks          []NoteAsk
	Title         string
	FicheJSON     json.RawMessage
	SearchText    string // the fiche flattened (ADR-0007)
	Language      string
	Freshness     string
	ContentOK     bool
	ContentIssue  *string
	SchemaVersion int // of the fiche's template (RG-64)
}

// AnalysisWrite is what WriteAnalysis did.
type AnalysisWrite struct {
	Settlement Settlement
	// Reason is set when a database step rejected the response (Reject*): the attempt was
	// counted, nothing else written.
	Reason string
	// LeftOutCategories is the number of other categories of the response that were left out, 0 when
	// the user's own were kept.
	LeftOutCategories int
	// NoteLeftOut and NoteAdded tell which of the two texts of the capture note the item now has.
	NoteLeftOut, NoteAdded bool
	// Asked are the kinds of the requests of the response that the item now has, sent or not (RG-158).
	Asked []string
}

// resultTarget is where a result comes from, and so which items it may be written on (design
// D3 of analyze-and-retry): a line of the batch batchID, written only while the item is still
// submitted in that batch; or a direct call (batchID ""), written while the item is extracted,
// analyzed or failed, whatever changed on it during the call but its deletion.
type resultTarget struct {
	batchID string
	direct  bool
	// costUSD is what the line was billed, added to the cost of the item by the write that settles
	// it (RG-105). Zero for a direct call: RecordAnalysisCall added its cost already.
	costUSD float64
}

// batchTarget is the target of a result line of the batch batchID billed costUSD.
func batchTarget(batchID string, costUSD float64) resultTarget {
	return resultTarget{batchID: batchID, costUSD: costUSD}
}

// callTarget is the target of the answer of a direct call.
var callTarget = resultTarget{direct: true}

// inTarget is the SQL condition, on the items row, of an item the target may write; its
// arguments are targetArgs. One constant condition serves both targets, so that no statement
// is built by concatenation.
const inTarget = `((? = 1 AND status IN ('extracted', 'analyzed', 'failed'))
	OR (? = 0 AND status = 'submitted' AND batch_id IS ?))`

// targetWhere is the WHERE clause of a write of an item by a target: its arguments are userID,
// itemID, then targetArgs. It is the condition lockItem read under the same transaction.
const targetWhere = ` WHERE user_id = ? AND id = ? AND deleted_at IS NULL AND ` + inTarget

// clearBatch is the SET fragment that leaves the item without batch, whatever its new status,
// for a direct call: its result was not produced by the batch a failed or analysed item kept
// (design D3). A batch keeps its id on a failed or analysed item, for traceability. Its
// argument is clearArg.
const clearBatch = `batch_id = CASE WHEN ? = 1 THEN NULL ELSE batch_id END, `

// targetArgs are the arguments of inTarget.
func (r resultTarget) targetArgs() []any {
	return []any{boolInt(r.direct), boolInt(r.direct), r.batchID}
}

// whereArgs are the arguments of targetWhere for the item itemID of userID.
func (r resultTarget) whereArgs(userID, itemID string) []any {
	return append([]any{userID, itemID}, r.targetArgs()...)
}

// clearArg is the argument of clearBatch.
func (r resultTarget) clearArg() any { return boolInt(r.direct) }

// lockedItem is the state of an item read under the write transaction of its result.
type lockedItem struct {
	kind       string
	attempts   int64
	lastError  sql.Null[string]
	retried    bool
	typeID     sql.Null[int64]
	categoryID sql.Null[int64]
	userEdited []string
	private    bool
	// note is the capture note, and noteChanged tells that it is no longer that of the last batch.
	note        sql.Null[string]
	noteChanged bool
	images      int
}

// readAnotherNote tells whether the request that a answers for target held another capture note than
// that of i (RG-12, RG-34).
func (i lockedItem) readAnotherNote(target resultTarget, a Analysis) bool {
	if !target.direct {
		return i.noteChanged
	}
	return i.note.Valid != (a.SentNote != nil) || i.note.Valid && i.note.V != *a.SentNote
}

// statusAfter is the status of i once the valid response a of target is written: analyzed, or extracted
// when its preview came during a direct call, so that the next night reads it, once (RG-154). A private
// item is never sent again (RG-12), and a submitted one takes no preview: a batch has nothing to tell.
func (i lockedItem) statusAfter(target resultTarget, a Analysis) string {
	if target.direct && !i.private && i.images > a.SentImages {
		return "extracted"
	}
	return "analyzed"
}

// sentNoNote tells whether the request that a answers for target surely held no capture note: nothing was
// left out for one then. The text of an item of kind note is its content. A batch keeps no note: that of
// an item which got one since is not known.
func (i lockedItem) sentNoNote(target resultTarget, a Analysis) bool {
	switch {
	case i.kind == "note":
		return true
	case target.direct:
		return a.SentNote == nil
	default:
		return !i.note.Valid && !i.noteChanged
	}
}

// isCheckedNote tells whether the capture note of i is still the one that a.NoteAdded was checked against,
// and where the passages of a.Asks were found.
func (i lockedItem) isCheckedNote(a Analysis) bool {
	return i.kind != "note" && i.note.Valid && a.CheckedNote != nil && i.note.V == *a.CheckedNote
}

// corrected tells whether the user corrected field, one of the edited* fields, by hand (RG-60).
func (i lockedItem) corrected(field string) bool { return slices.Contains(i.userEdited, field) }

// lockItem reads the item itemID of userID inside tx and tells whether the target may write it
// and it is not deleted (design D4 of apply-batch-results, D3 of analyze-and-retry). A
// settlement other than "" means nothing is to be written. For a direct call on a failed item,
// the attempts count from zero and the last error is cleared (decision Q6): the new values are
// computed from this state and written explicitly.
func lockItem(ctx context.Context, tx *sql.Tx, userID, itemID string, target resultTarget) (lockedItem, Settlement, error) {
	var (
		item                     lockedItem
		matches, deleted, failed bool
		userEdited               string
	)
	err := tx.QueryRowContext(ctx,
		`SELECT `+inTarget+`, deleted_at IS NOT NULL, status = 'failed', attempts, last_error, incomplete_retried, type_id,
		   category_id, user_edited, is_private, user_note, note_changed, kind, `+imageCount+`
		 FROM items WHERE user_id = ? AND id = ?`, append(target.targetArgs(), userID, itemID)...).Scan(
		&matches, &deleted, &failed, &item.attempts, &item.lastError, &item.retried, &item.typeID, &item.categoryID, &userEdited, &item.private,
		&item.note, &item.noteChanged, &item.kind, &item.images)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return lockedItem{}, SettledNotSubmitted, nil
	case err != nil:
		return lockedItem{}, "", fmt.Errorf("read item %s: %w", itemID, err)
	case !matches:
		return lockedItem{}, SettledNotSubmitted, nil
	case deleted:
		return lockedItem{}, SettledDeleted, nil
	}
	if err := json.Unmarshal([]byte(userEdited), &item.userEdited); err != nil {
		return lockedItem{}, "", fmt.Errorf("read item %s: user_edited: %w", itemID, err)
	}
	if target.direct && failed {
		item.attempts, item.lastError = 0, sql.Null[string]{}
	}
	return item, "", nil
}

// SettleItem writes the outcome of the result of the item itemID of userID in its batch
// batchID, when it writes no analysis (design D4), in one write transaction: only while the
// item is still submitted in that batch and not deleted, re-read under the transaction, so
// that a line applied before a stop, or repeated, writes nothing. costUSD, what the line was
// billed, is added to the cost of the item by the same transaction (RG-105). Each write advances
// updated_at and change_seq. An extracted item has no batch; a failed one keeps it. A private
// item with a fiche put back in the queue goes back to analyzed instead (design D6 of
// analyze-and-retry); the settlement stays the outcome's.
func (s *Store) SettleItem(ctx context.Context, userID, batchID, itemID string, outcome Outcome, costUSD float64) (Settlement, error) {
	switch outcome {
	case OutcomeRequeue, OutcomeCut, OutcomeInvalid, OutcomeErrored, OutcomeStorageFailed:
	default:
		return "", fmt.Errorf("settle item %s: unknown outcome %q", itemID, outcome)
	}
	return s.settleTx(ctx, userID, itemID, batchTarget(batchID, costUSD), outcome)
}

// SettleCall writes the outcome of the answer of a direct call on the item itemID of userID,
// when it writes no analysis (design D3 of analyze-and-retry), in one write transaction: only
// while the item is extracted, analyzed or failed and not deleted, re-read under the
// transaction. It applies the outcomes of a result line (RG-35, RG-36), except a requeue, which
// a call never asks: a failed item counts its attempts from zero, the item is left without
// batch in every outcome, a fiche it had is kept. Each write advances updated_at and change_seq.
func (s *Store) SettleCall(ctx context.Context, userID, itemID string, outcome Outcome) (Settlement, error) {
	switch outcome {
	case OutcomeCut, OutcomeInvalid, OutcomeErrored, OutcomeStorageFailed:
	default:
		return "", fmt.Errorf("settle call on item %s: outcome %q is not one of a call", itemID, outcome)
	}
	return s.settleTx(ctx, userID, itemID, callTarget, outcome)
}

// settleTx runs settle in its own write transaction.
func (s *Store) settleTx(ctx context.Context, userID, itemID string, target resultTarget, outcome Outcome) (Settlement, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return "", fmt.Errorf("settle item %s: %w", itemID, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, skipped, err := lockItem(ctx, tx, userID, itemID, target)
	if err != nil || skipped != "" {
		return skipped, err
	}
	settled, err := s.settle(ctx, tx, userID, itemID, target, item, outcome)
	if err != nil {
		return "", fmt.Errorf("settle item %s: %w", itemID, err)
	}
	if err := tx.Commit(); err != nil {
		return "", fmt.Errorf("settle item %s: %w", itemID, err)
	}
	return settled, nil
}

// settle writes outcome on the item locked for target inside tx. The attempts and the last
// error are written from the locked state (lockItem).
func (s *Store) settle(ctx context.Context, tx *sql.Tx, userID, itemID string, target resultTarget, item lockedItem, outcome Outcome) (Settlement, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return "", err
	}
	date := s.now().UTC().Format(TimeLayout)
	key := target.whereArgs(userID, itemID)
	var (
		result  sql.Result
		settled = SettledExtracted
	)
	switch {
	case outcome == OutcomeRequeue:
		result, err = tx.ExecContext(ctx,
			`UPDATE items SET status = 'extracted', batch_id = NULL, updated_at = ?, change_seq = ?`+targetWhere,
			append([]any{date, seq}, key...)...)
	case outcome == OutcomeCut && item.retried:
		settled = SettledFailed
		result, err = tx.ExecContext(ctx,
			`UPDATE items SET status = 'failed', `+clearBatch+`attempts = ?, last_error = ?, updated_at = ?,
			   change_seq = ?`+targetWhere,
			append([]any{target.clearArg(), item.attempts, LastErrorTooLong, date, seq}, key...)...)
	case outcome == OutcomeCut:
		result, err = tx.ExecContext(ctx,
			`UPDATE items SET status = 'extracted', batch_id = NULL, attempts = ?, last_error = ?, incomplete_retried = 1,
			   updated_at = ?, change_seq = ?`+targetWhere,
			append([]any{item.attempts, item.lastError, date, seq}, key...)...)
	default: // OutcomeInvalid, OutcomeErrored, OutcomeStorageFailed: one attempt (RG-35)
		code := LastErrorInvalidResponse
		switch outcome {
		case OutcomeErrored:
			code = LastErrorRequestErrored
		case OutcomeStorageFailed:
			code = LastErrorStorageFailed
		}
		if item.attempts+1 >= MaxAttempts {
			settled = SettledFailed
			result, err = tx.ExecContext(ctx,
				`UPDATE items SET status = 'failed', `+clearBatch+`attempts = ?, last_error = ?, updated_at = ?,
				   change_seq = ?`+targetWhere,
				append([]any{target.clearArg(), item.attempts + 1, code, date, seq}, key...)...)
		} else {
			result, err = tx.ExecContext(ctx,
				`UPDATE items SET status = 'extracted', batch_id = NULL, attempts = ?, last_error = ?, updated_at = ?,
				   change_seq = ?`+targetWhere,
				append([]any{item.attempts + 1, code, date, seq}, key...)...)
		}
	}
	if err != nil {
		return "", fmt.Errorf("write outcome %s: %w", outcome, err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return "", fmt.Errorf("write outcome %s: %w", outcome, err)
	}
	if n != 1 {
		// lockItem read the item in the target in this transaction: a programming error.
		return "", fmt.Errorf("write outcome %s: %d rows written, want 1", outcome, n)
	}
	if _, err := raiseItemCost(ctx, tx, userID, itemID, target.costUSD); err != nil {
		return "", fmt.Errorf("write outcome %s: %w", outcome, err)
	}
	if settled == SettledExtracted {
		if err := cancelQueuedReanalysis(ctx, tx, userID, []string{itemID}); err != nil {
			return "", fmt.Errorf("write outcome %s: %w", outcome, err)
		}
	}
	return settled, nil
}

// cancelQueuedReanalysis puts back to analyzed, with its fiche, each item of ids of userID that
// is extracted, private and has a fiche: a queued reanalysis of a private item, which checking
// Privé cancels (RG-14, decision Q9, design D6 of analyze-and-retry). Its counters are reset;
// its fiche, classification and analyzed_at are untouched. It runs at the end of every
// transaction that puts items back to extracted, which already wrote these rows with a fresh
// change_seq and updated_at: it draws no sequence of its own.
func cancelQueuedReanalysis(ctx context.Context, tx *sql.Tx, userID string, ids []string) error {
	for _, id := range ids {
		if _, err := tx.ExecContext(ctx,
			`UPDATE items SET status = 'analyzed', batch_id = NULL, attempts = 0, last_error = NULL, incomplete_retried = 0
			 WHERE user_id = ? AND id = ? AND status = 'extracted' AND is_private = 1 AND fiche_json IS NOT NULL
			   AND deleted_at IS NULL`, userID, id); err != nil {
			return fmt.Errorf("cancel queued reanalysis of item %s: %w", id, err)
		}
	}
	return nil
}

// Provenance is what an analysis records of the request that produced it (RG-64): the model,
// prompt version and envelope version it was built with.
type Provenance struct {
	Model           string
	PromptVersion   int
	EnvelopeVersion int
}

// WriteAnalysis writes a valid response of the item itemID of userID in its batch batchID, in
// one write transaction (design D6), under the same check as SettleItem. The steps of the
// validation that need the database run first and write nothing: the type exists (or is
// proposed), the template matches it, the category is a non-deleted one of the user or was merged
// into one, which the item is then filed in (RG-74). A failure
// counts one attempt as an invalid response, in the same transaction, and writes nothing else:
// no proposal, no tag (RG-35). Otherwise, in order: the proposed type is created or reused, the
// proposed category's parent corrected and its normalised name matched or created (RG-53 to
// RG-57, RG-59), the other categories resolved on the final main one (suitingCategories, RG-50), the
// subjects replaced and the question too, none when the capture note is no longer the one of the request
// (RG-34), the two texts of the note replaced, by null when there is none (RG-155): what it left out is
// dropped when the request surely held no note, what it adds when the note is no longer CheckedNote, its
// requests written as writeAsks says (RG-158), the tags reused or created (RG-58), each new row with its own change_seq;
// nothing existing is changed (RG-56). A field of user_edited keeps its value and proposes
// nothing (RG-61); a title of the user stays shown, the new one of Hippo beside it (RG-163).
// The item gets status analyzed, the model, prompt and envelope versions of
// its batch row (RG-64), and its failure counters reset. When it already had a fiche, its
// reading position goes back to 0, its read status, pin, annotations and capture note
// untouched (RG-61, RG-62). Its analyzed_at is later than every one of the user and than their
// review date (nextAnalysisDate); updated_at stays the store's clock. costUSD is added to the cost
// of the item, its response rejected or not, as SettleItem does (RG-105).
func (s *Store) WriteAnalysis(ctx context.Context, userID, batchID, itemID string, costUSD float64, a Analysis) (AnalysisWrite, error) {
	return s.writeAnalysisTx(ctx, userID, itemID, batchTarget(batchID, costUSD), nil, a)
}

// WriteCallAnalysis writes the valid response of a direct call on the item itemID of userID, in
// one write transaction, as WriteAnalysis writes a line of a batch (design D3 of
// analyze-and-retry): only while the item is extracted, analyzed or failed and not deleted,
// whatever else changed on it during the call (privacy, a correction, « Relancer »). The item
// records the versions of p, those the request was built with (RG-64), and is left without
// batch. A failed item counts its attempts from zero when a database step rejects the response. An
// item whose preview came during the call is left extracted, for the next night (a.SentImages, RG-154).
func (s *Store) WriteCallAnalysis(ctx context.Context, userID, itemID string, p Provenance, a Analysis) (AnalysisWrite, error) {
	if p.Model == "" || p.PromptVersion < 1 || p.EnvelopeVersion < 1 {
		return AnalysisWrite{}, errors.New("write call analysis: model, prompt version and envelope version are required")
	}
	return s.writeAnalysisTx(ctx, userID, itemID, callTarget, &p, a)
}

// writeAnalysisTx runs writeAnalysis in its own write transaction.
func (s *Store) writeAnalysisTx(ctx context.Context, userID, itemID string, target resultTarget, p *Provenance, a Analysis) (AnalysisWrite, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return AnalysisWrite{}, fmt.Errorf("write analysis of item %s: %w", itemID, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	written, err := s.writeAnalysis(ctx, tx, userID, itemID, target, p, a)
	if err != nil {
		return AnalysisWrite{}, fmt.Errorf("write analysis of item %s: %w", itemID, err)
	}
	if err := tx.Commit(); err != nil {
		return AnalysisWrite{}, fmt.Errorf("write analysis of item %s: %w", itemID, err)
	}
	return written, nil
}

// writeAnalysis writes a on the item locked for target inside tx. A nil provenance is read in
// the target's batch row, in the same transaction.
func (s *Store) writeAnalysis(ctx context.Context, tx *sql.Tx, userID, itemID string, target resultTarget, p *Provenance, a Analysis) (AnalysisWrite, error) {
	item, skipped, err := lockItem(ctx, tx, userID, itemID, target)
	if err != nil || skipped != "" {
		return AnalysisWrite{Settlement: skipped}, err
	}
	if p == nil {
		p = &Provenance{}
		if err := tx.QueryRowContext(ctx,
			`SELECT model, prompt_version, envelope_version FROM batches WHERE user_id = ? AND id = ?`, userID, target.batchID).Scan(
			&p.Model, &p.PromptVersion, &p.EnvelopeVersion); err != nil {
			return AnalysisWrite{}, fmt.Errorf("read batch %s: %w", target.batchID, err)
		}
	}

	// Validation steps that read the database; nothing is written before they all pass.
	chosenType, reason, err := checkType(ctx, tx, item, a)
	var chosenCategory int64
	if err == nil && reason == "" {
		chosenCategory, reason, err = checkCategory(ctx, tx, userID, a.Category)
	}
	if err != nil {
		return AnalysisWrite{}, err
	}
	if reason != "" {
		settled, err := s.settle(ctx, tx, userID, itemID, target, item, OutcomeInvalid)
		return AnalysisWrite{Settlement: settled, Reason: reason}, err
	}

	now := s.now().UTC()
	date := now.Format(TimeLayout)
	typeID, categoryID, leftOut := item.typeID, item.categoryID, 0
	if !item.corrected(editedContentType) {
		if chosenType == 0 {
			if chosenType, err = insertProposedType(ctx, tx, *a.Type.Proposed, date); err != nil {
				return AnalysisWrite{}, err
			}
		}
		typeID = sql.Null[int64]{V: chosenType, Valid: true}
	}
	if !item.corrected(editedCategory) {
		// The id the answer ends at, never the one it names: that one may be a tombstone.
		if a.Category.Proposed != nil {
			if chosenCategory, err = resolveProposedCategory(ctx, tx, userID, *a.Category.Proposed, date); err != nil {
				return AnalysisWrite{}, err
			}
		}
		others, err := suitingCategories(ctx, tx, userID, chosenCategory, a.SecondaryCategoryIDs)
		if err != nil {
			return AnalysisWrite{}, err
		}
		filed := newFiling(&chosenCategory, others)
		// Even without any: those of the former analysis go (RG-61).
		if err := replaceSecondaryCategories(ctx, tx, userID, itemID, filed.others); err != nil {
			return AnalysisWrite{}, err
		}
		categoryID, leftOut = sql.Null[int64]{V: *filed.main, Valid: true}, len(a.SecondaryCategoryIDs)-len(filed.others)
	}
	if item.readAnotherNote(target, a) {
		a.WebQuestion = nil
	}
	if item.sentNoNote(target, a) {
		a.NoteLeftOut = nil
	}
	if !item.isCheckedNote(a) {
		a.NoteAdded = nil
	}
	var asked []string
	if asks, change := item.asksOf(target, a); change {
		if asked, err = writeAsks(ctx, tx, userID, itemID, asks, now); err != nil {
			return AnalysisWrite{}, err
		}
		if slices.Contains(asked, RequestWeb) {
			a.WebQuestion = nil // one analysis brings one search at most
		}
	}
	if err := replaceSubjects(ctx, tx, userID, itemID, a.Subjects); err != nil {
		return AnalysisWrite{}, err
	}
	if !item.corrected(editedTags) {
		tagIDs := make([]int64, 0, len(a.Tags))
		for _, name := range a.Tags {
			id, err := resolveAnswerTag(ctx, tx, userID, name, date)
			if err != nil {
				return AnalysisWrite{}, err
			}
			tagIDs = append(tagIDs, id)
		}
		if err := replaceItemTags(ctx, tx, userID, itemID, tagIDs); err != nil {
			return AnalysisWrite{}, err
		}
	}

	analyzedAt, err := nextAnalysisDate(ctx, tx, userID, now)
	if err != nil {
		return AnalysisWrite{}, err
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return AnalysisWrite{}, err
	}
	// read_progress is evaluated on the row before this write: reset when the item had a fiche
	// (RG-62, design D5 of analyze-and-retry).
	result, err := tx.ExecContext(ctx,
		`UPDATE items SET status = ?, `+clearBatch+`type_id = ?, category_id = ?, `+setHippoTitle+`fiche_json = ?,
		   search_text = ?, language = ?, freshness = ?, content_ok = ?, content_issue = ?, model = ?, prompt_version = ?,
		   envelope_version = ?, schema_version = ?, web_question = ?, note_left_out = ?, note_added = ?, analyzed_at = ?, updated_at = ?, attempts = 0, last_error = NULL,
		   incomplete_retried = 0, read_progress = CASE WHEN fiche_json IS NULL THEN read_progress ELSE 0 END,
		   change_seq = ?`+targetWhere,
		append([]any{
			item.statusAfter(target, a), target.clearArg(), typeID, categoryID, a.Title, a.Title, string(a.FicheJSON), a.SearchText, a.Language, a.Freshness,
			boolInt(a.ContentOK), a.ContentIssue, p.Model, p.PromptVersion, p.EnvelopeVersion, a.SchemaVersion,
			a.WebQuestion, a.NoteLeftOut, a.NoteAdded, analyzedAt, date, seq,
		}, target.whereArgs(userID, itemID)...)...)
	if err != nil {
		return AnalysisWrite{}, fmt.Errorf("write item: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return AnalysisWrite{}, fmt.Errorf("write item: %w", err)
	}
	if n != 1 {
		// lockItem read the item in the target in this transaction: a programming error.
		return AnalysisWrite{}, fmt.Errorf("write item: %d rows written, want 1", n)
	}
	if err := rewritePassages(ctx, tx, userID, itemID, dropRemovals); err != nil {
		return AnalysisWrite{}, err
	}
	if _, err := raiseItemCost(ctx, tx, userID, itemID, target.costUSD); err != nil {
		return AnalysisWrite{}, err
	}
	return AnalysisWrite{
		Settlement: SettledAnalyzed, LeftOutCategories: leftOut, NoteLeftOut: a.NoteLeftOut != nil, NoteAdded: a.NoteAdded != nil,
		Asked: asked,
	}, nil
}

// latestAnalysisQuery reads the latest analysis date of a user, tombstones included, from the
// index items_user_analyzed.
const latestAnalysisQuery = `SELECT analyzed_at FROM items WHERE user_id = ? AND analyzed_at IS NOT NULL
	ORDER BY analyzed_at DESC LIMIT 1`

// nextAnalysisDate is the analysis date, in TimeLayout, of a valid response of userID written in
// tx at now: now, unless it is not later than every analysis date of the user, the item's
// previous one and the tombstones' included, and than their review date; then a millisecond
// after the latest of them (morning-review design D3). The analysis dates of a user thus follow
// the commit order, even within a millisecond or when the clock goes back: a comparison of dates
// misses no item (RG-70, RG-71).
func nextAnalysisDate(ctx context.Context, tx *sql.Tx, userID string, now time.Time) (string, error) {
	date := now.UTC().Truncate(time.Millisecond)
	reviewed, err := lastReviewAt(ctx, tx, userID)
	if err != nil {
		return "", err
	}
	if reviewed != nil && !date.After(*reviewed) {
		date = reviewed.Add(time.Millisecond)
	}
	var raw string
	err = tx.QueryRowContext(ctx, latestAnalysisQuery, userID).Scan(&raw)
	switch {
	case errors.Is(err, sql.ErrNoRows):
		return date.Format(TimeLayout), nil
	case err != nil:
		return "", fmt.Errorf("read latest analysis: %w", err)
	}
	latest, err := parseTime(raw)
	if err != nil {
		return "", fmt.Errorf("read latest analysis: %w", err)
	}
	if !date.After(latest) {
		date = latest.Add(time.Millisecond)
	}
	return date.Format(TimeLayout), nil
}

// checkType runs the type and template steps of the validation (design D6 steps 1 and 2). It
// returns the id of the type to file the item under, 0 for a proposed type to create, or a
// rejection reason. A key held by the tombstone of a merged type, chosen or proposed, files the
// item under the live type its merges end at, with a generic fiche, as long as the tombstone
// exists (RG-57, RG-72, manage-types-and-tags design D7): a proposal of that key would otherwise
// fail the unique key at every try. A key whose tombstone leads to no live type, that of a type
// deleted by hand or merged into one deleted since, is free for a proposal, which takes its row back
// (insertProposedType); chosen without being proposed, it is a rejection, as a category deleted by
// hand is (content-type-create design D3).
//
// The fiche of an item whose type was corrected by hand is in the format of that type, generic when
// it has none, whatever type the answer names: that one is not written (RG-60, analysis-prompt-13
// design D4). An item that became private meanwhile keeps the fiche received, in the format of the
// type the answer names: nothing can be asked again (RG-12, RG-14).
func checkType(ctx context.Context, tx *sql.Tx, item lockedItem, a Analysis) (int64, string, error) {
	key := a.Type.Key
	if a.Type.Proposed != nil {
		key = a.Type.Proposed.Key
	}
	var (
		id                   int64
		hasTemplate, deleted bool
	)
	err := tx.QueryRowContext(ctx,
		`SELECT id, has_template, deleted_at IS NOT NULL FROM content_types WHERE key = ?`, key).Scan(&id, &hasTemplate, &deleted)
	found := err == nil
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return 0, "", fmt.Errorf("read content type: %w", err)
	}
	if !found && a.Type.Proposed == nil {
		return 0, RejectUnknownType, nil
	}
	want := genericTemplate
	if found && !deleted && a.Type.Proposed == nil && hasTemplate {
		want = key
	}
	if item.corrected(editedContentType) && item.typeID.Valid && !item.private {
		if want, err = templateOf(ctx, tx, item.typeID.V); err != nil {
			return 0, "", err
		}
	}
	if a.Template != want {
		return 0, RejectTemplate, nil
	}
	if !deleted {
		return id, "", nil // id is 0 when not found: a proposed type to create
	}
	final, alive, err := finalType(ctx, tx, id)
	switch {
	case err != nil:
		return 0, "", err
	case alive:
		return final, "", nil
	case a.Type.Proposed != nil:
		return 0, "", nil // the proposal takes the key back
	}
	// Deleted by hand, or merged into a type deleted by hand since.
	return 0, RejectUnknownType, nil
}

// templateOf returns the template of the fiche of the content type id: its key, or the generic one
// when it has none of its own (RG-57).
func templateOf(ctx context.Context, tx *sql.Tx, id int64) (string, error) {
	var (
		key         string
		hasTemplate bool
	)
	if err := tx.QueryRowContext(ctx, `SELECT key, has_template FROM content_types WHERE id = ?`, id).Scan(&key, &hasTemplate); err != nil {
		return "", fmt.Errorf("read the template of content type %d: %w", id, err)
	}
	if !hasTemplate {
		return genericTemplate, nil
	}
	return key, nil
}

// checkCategory runs the category step of the validation (design D6 step 3). It returns the id of
// the category to file the item under, 0 for a proposed one, or a rejection reason: a chosen id
// must be a live category of userID, or one merged into a live one, which is then the category
// (RG-74, manage-categories design D8). A category deleted by hand is rejected; a proposal never
// is (RG-55).
func checkCategory(ctx context.Context, tx *sql.Tx, userID string, c CategoryChoice) (int64, string, error) {
	if c.Proposed != nil {
		return 0, "", nil
	}
	id, found, err := finalTarget(ctx, tx, userID, c.ID)
	if err != nil {
		return 0, "", err
	}
	if !found {
		return 0, RejectUnknownCategory, nil
	}
	return id, "", nil
}

// maxAnswerCategories is the number of other categories an analysis gives an item at most; by hand
// there is no bound (RG-50).
const maxAnswerCategories = 2

// suitingCategories returns the other categories of a response that suit an item of userID filed in
// main, a live category, in their order and two at most: each id leads to the live category its merges
// end at, which is neither main, nor above or below it, nor kept already. The others are left out,
// unknown ones included, never a reason to reject (RG-41, RG-50, RG-74, analysis-prompt-13 design D5).
func suitingCategories(ctx context.Context, tx *sql.Tx, userID string, main int64, ids []int64) ([]int64, error) {
	if len(ids) == 0 {
		return nil, nil
	}
	tree, err := readCategoryTree(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	var kept []int64
	for _, id := range ids {
		if len(kept) == maxAnswerCategories {
			break
		}
		final, found, err := finalTarget(ctx, tx, userID, id)
		if err != nil {
			return nil, err
		}
		if !found || final == main || tree.isBelow(final, main) || tree.isBelow(main, final) || slices.Contains(kept, final) {
			continue
		}
		kept = append(kept, final)
	}
	return kept, nil
}

// replaceSubjects sets the subjects of the item itemID of userID to names, in their order, inside tx.
// They are not synced: the change_seq of the item is the caller's.
func replaceSubjects(ctx context.Context, tx *sql.Tx, userID, itemID string, names []string) error {
	if _, err := tx.ExecContext(ctx, `DELETE FROM item_subjects WHERE user_id = ? AND item_id = ?`, userID, itemID); err != nil {
		return fmt.Errorf("replace subjects: %w", err)
	}
	for i, name := range names {
		if _, err := tx.ExecContext(ctx,
			`INSERT INTO item_subjects (item_id, user_id, position, name, normalized_name) VALUES (?, ?, ?, ?, ?)`,
			itemID, userID, i+1, name, naming.CategoryKey(name)); err != nil {
			return fmt.Errorf("replace subjects: %w", err)
		}
	}
	return nil
}

// BatchTokens are the token sums of a batch's succeeded lines, as batches records them (RG-80).
// CacheCreation is the sum of both cache-write durations; the cost is computed from the split
// before it is summed (design D12).
type BatchTokens struct {
	Input, Output, CacheCreation, CacheRead int64
}

// ClosedBatch is what a closing wrote.
type ClosedBatch struct {
	Requeued int // items still submitted, back to extracted without attempt
	Tokens   BatchTokens
	CostUSD  float64
}

// openBatch is the condition of a batch whose results may still be applied: accepted by
// Anthropic and without a recorded cost.
const openBatch = `status IN ('in_progress', 'ended') AND cost_usd IS NULL`

// BatchesToFollow returns the batches of userID to follow (design D1): in progress, or ended
// without a recorded cost (an older binary, or storetest), oldest first.
func (s *Store) BatchesToFollow(ctx context.Context, userID string) ([]Batch, error) {
	return s.batches(ctx, batchSelect+` AND `+openBatch+batchOrder, userID)
}

// RecordCutRead records the token sums of a read of the results of the batch batchID of userID
// that was cut after lines lines, when it went further than the recorded one, so that a batch
// whose results disappear afterwards keeps the tokens read (decision 1, design D8). The batch
// stays without cost. It tells whether it wrote.
func (s *Store) RecordCutRead(ctx context.Context, userID, batchID string, tokens BatchTokens, lines int) (bool, error) {
	result, err := s.db.ExecContext(ctx,
		`UPDATE batches SET input_tokens = ?, output_tokens = ?, cache_creation_input_tokens = ?, cache_read_input_tokens = ?,
		   results_lines_read = ?
		 WHERE user_id = ? AND id = ? AND `+openBatch+` AND (results_lines_read IS NULL OR results_lines_read < ?)`,
		tokens.Input, tokens.Output, tokens.CacheCreation, tokens.CacheRead, lines, userID, batchID, lines)
	if err != nil {
		return false, fmt.Errorf("record cut read of batch %s: %w", batchID, err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return false, fmt.Errorf("record cut read of batch %s: %w", batchID, err)
	}
	return n == 1, nil
}

// CloseBatch ends the batch batchID of userID once every line of its results was read (design
// D8), in one write transaction: every item still submitted with it and not deleted goes back
// to extracted without batch, its attempts unchanged, with a new updated_at and change_seq
// (no readable result: RG-35), or to analyzed when private with a fiche (design D6 of
// analyze-and-retry); the batch gets the token sums of this full read, its cost, and
// ended_at (endedAt, or now when zero). It returns ErrNotFound when the user has no batch of
// this id in progress or ended without cost: a batch closed already is never written again,
// so its cost is written once.
func (s *Store) CloseBatch(ctx context.Context, userID, batchID string, tokens BatchTokens, costUSD float64, endedAt time.Time) (ClosedBatch, error) {
	return s.closeBatch(ctx, userID, batchID, func(*sql.Tx, time.Time) (BatchTokens, float64, *time.Time, error) {
		return tokens, costUSD, nil, nil
	}, endedAt)
}

// CloseBatchUnavailable ends the batch batchID of userID whose results Anthropic no longer
// serves (not found, archived; decision 1, design D8), as CloseBatch does, with the token sums
// of the most complete cut read recorded (zeros when none), their cost as cost computes it, and
// results_unavailable_at and ended_at now.
func (s *Store) CloseBatchUnavailable(ctx context.Context, userID, batchID string, cost func(BatchTokens) float64) (ClosedBatch, error) {
	return s.closeBatch(ctx, userID, batchID, func(tx *sql.Tx, now time.Time) (BatchTokens, float64, *time.Time, error) {
		var tokens BatchTokens
		err := tx.QueryRowContext(ctx,
			`SELECT COALESCE(input_tokens, 0), COALESCE(output_tokens, 0), COALESCE(cache_creation_input_tokens, 0),
			   COALESCE(cache_read_input_tokens, 0)
			 FROM batches WHERE user_id = ? AND id = ? AND `+openBatch, userID, batchID).Scan(
			&tokens.Input, &tokens.Output, &tokens.CacheCreation, &tokens.CacheRead)
		if errors.Is(err, sql.ErrNoRows) {
			return BatchTokens{}, 0, nil, ErrNotFound
		}
		if err != nil {
			return BatchTokens{}, 0, nil, err
		}
		return tokens, cost(tokens), &now, nil
	}, time.Time{})
}

// closeBatch runs a closing: totals gives the tokens, the cost and results_unavailable_at.
func (s *Store) closeBatch(ctx context.Context, userID, batchID string,
	totals func(tx *sql.Tx, now time.Time) (BatchTokens, float64, *time.Time, error), endedAt time.Time,
) (ClosedBatch, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	now := s.now().UTC()
	if endedAt.IsZero() {
		endedAt = now
	}
	tokens, cost, unavailableAt, err := totals(tx, now)
	if errors.Is(err, ErrNotFound) {
		return ClosedBatch{}, fmt.Errorf("close batch %s: no batch to close: %w", batchID, ErrNotFound)
	}
	if err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	var unavailable *string
	if unavailableAt != nil {
		date := unavailableAt.Format(TimeLayout)
		unavailable = &date
	}
	result, err := tx.ExecContext(ctx,
		`UPDATE batches SET status = 'ended', input_tokens = ?, output_tokens = ?, cache_creation_input_tokens = ?,
		   cache_read_input_tokens = ?, cost_usd = ?, ended_at = ?, results_unavailable_at = ?
		 WHERE user_id = ? AND id = ? AND `+openBatch,
		tokens.Input, tokens.Output, tokens.CacheCreation, tokens.CacheRead, cost, endedAt.UTC().Format(TimeLayout), unavailable,
		userID, batchID)
	if err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	if n, err := result.RowsAffected(); err != nil || n == 0 {
		if err != nil {
			return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
		}
		return ClosedBatch{}, fmt.Errorf("close batch %s: no batch to close: %w", batchID, ErrNotFound)
	}
	ids, err := queryIDs(ctx, tx,
		`SELECT id FROM items WHERE user_id = ? AND batch_id = ? AND status = 'submitted' AND deleted_at IS NULL ORDER BY id`,
		userID, batchID)
	if err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	date := now.Format(TimeLayout)
	for _, id := range ids {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
		}
		if _, err := tx.ExecContext(ctx,
			`UPDATE items SET status = 'extracted', batch_id = NULL, updated_at = ?, change_seq = ?
			 WHERE user_id = ? AND id = ? AND batch_id = ? AND status = 'submitted'`,
			date, seq, userID, id, batchID); err != nil {
			return ClosedBatch{}, fmt.Errorf("close batch %s: put item %s back: %w", batchID, id, err)
		}
	}
	if err := cancelQueuedReanalysis(ctx, tx, userID, ids); err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	if err := tx.Commit(); err != nil {
		return ClosedBatch{}, fmt.Errorf("close batch %s: %w", batchID, err)
	}
	return ClosedBatch{Requeued: len(ids), Tokens: tokens, CostUSD: cost}, nil
}
