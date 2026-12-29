package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// ErrNotFound is returned when a row does not exist for this user (RG-90: another user's row is
// not found either).
var ErrNotFound = errors.New("not found")

// ErrPrivate is returned when an item is private and the operation would send it to the AI or
// reanalyse it (RG-12, RG-14).
var ErrPrivate = errors.New("item is private")

// ErrNotRetryable is returned by RetryItem for an item neither failed nor analysed (RG-35).
var ErrNotRetryable = errors.New("item is neither failed nor analysed")

// NewItem is a captured item to store. Nil pointers are stored as NULL, never as "".
type NewItem struct {
	Kind   string
	Source string
	Status string
	Title  string
	// TitleAt, when set, computes the title from the store's clock at insert time instead of
	// Title, so that a dated title (RG-26) and created_at share one clock reading.
	TitleAt       func(now time.Time) string
	URL           *string
	NormalizedURL *string // RG-05; nil for a capture that is never a duplicate (RG-04)
	UserNote      *string
	ClientID      *string
	IsPrivate     bool
	Asset         *NewAsset // the image of an image capture, inserted with the new item only
}

// NoteMerge computes the note of an existing item after a duplicate capture (RG-04), from its
// current note and the store's clock, and tells whether it changed. The rule belongs to the
// capture domain; the store runs it inside the capture transaction, so that it extends the
// note it read.
type NoteMerge func(existing *string, now time.Time) (merged *string, changed bool)

// Item is a stored item, without its extracted content.
type Item struct {
	ID        string
	UserID    string
	Kind      string
	Source    string
	Title     string // shown: that of the user when UserEdited holds title, else Hippo's
	URL       *string
	SiteName  *string
	UserNote  *string
	IsPrivate bool
	Status    string
	// LinkOnly: an article kept from an edition whose site refuses the AI (RG-125). It never has a
	// content nor a fiche, and nothing sends it.
	LinkOnly         bool
	ExtractionMode   *string
	ContentTruncated bool
	ReadingMinutes   *int64
	ContentOK        *bool
	ContentIssue     *string
	Language         *string
	Freshness        *string
	Model            *string
	PromptVersion    *int64
	SchemaVersion    *int64
	UserEdited       []string
	Annotations      *string
	IsPinned         bool
	ReadStatus       string
	ReadProgress     float64
	Attempts         int64
	LastError        *string
	// AnalysisCostMicroUSD is what the analyses of the item have cost, in millionths of a US dollar
	// (RG-105), nil when nothing was counted.
	AnalysisCostMicroUSD *int64
	// VoiceOutcome is how the voice of a reel was listened to (VoiceRead…), nil when it never was;
	// VoiceAt when that was written, and Transcript what was heard, of a voice read only (RG-106).
	VoiceOutcome *string
	VoiceAt      *time.Time
	Transcript   *string
	// ScreenOutcome is how the screen of a reel was read (ScreenRead…), nil when it never was;
	// ScreenAt when that was written, ScreenText and ScreenShown what was written and shown on it,
	// of a reading only (RG-107).
	ScreenOutcome *string
	ScreenAt      *time.Time
	ScreenText    *string
	ScreenShown   *string
	CreatedAt     time.Time
	UpdatedAt     time.Time
	ExtractedAt   *time.Time
	AnalyzedAt    *time.Time
	ReadAt        *time.Time
	// ReadProgressAt is the last write of the reading position or status (PUT /progress), nil
	// until then and after « non lu ».
	ReadProgressAt *time.Time
	ChangeSeq      int64
	// BatchID is the batch the item was last submitted with (batches.id), nil before its first
	// batch and after a batch that was not sent.
	BatchID *string
	// TypeKey is the key of the item's content type, nil until analysed or sorted.
	TypeKey *string
	// CategoryID is the item's main category, nil for À trier (RG-50, ADR-0052).
	CategoryID *int64
	// SecondaryCategoryIDs are its other categories, ascending, never the main one; none without a
	// main one; never nil.
	SecondaryCategoryIDs []int64
	// TagIDs are the ids of the item's non-deleted tags, ascending; never nil.
	TagIDs []int64
	// FicheJSON is the stored fiche, nil until analysed.
	FicheJSON json.RawMessage
	// EnvelopeVersion is the envelope version of the batch that wrote the fiche (RG-64).
	EnvelopeVersion *int64
	Assets          []Asset // never nil
	// Cover is the cover of a link, nil without one (RG-147). It never holds the path of its file.
	Cover *Cover
	// NoteLeftOut is what the capture note made the last analysis leave out of the fiche, and NoteAdded what
	// it adds to the content (RG-155), each on one line, nil for nothing. The review, which shows neither,
	// does not read them.
	NoteLeftOut, NoteAdded *string
	// GivenTitle is the title that Hippo gave, while the item has one of its user, nil otherwise (RG-163).
	// The review, which does not show it, does not read it.
	GivenTitle *string
	// Passages are what its user did to the passages of its fiche, in the order of their last write (RG-164),
	// nil without any. FicheJSON is the fiche of Hippo, without them. The review does not read them.
	Passages []fiche.Passage
	// Related are its links with other items, the one captured last first (RG-144), nil without any. The
	// review and the lists, which show none, do not read them.
	Related []RelatedItem
	// WebSupplement is what the AI found on the web about it (RG-143), nil without any. The review, which
	// shows none, does not read it.
	WebSupplement *WebSupplement
	// Requests are what its capture note asks to search or to compare, with the answers (RG-158), the search
	// first, nil without any. The list and the review, which answer none, leave it nil.
	Requests []NoteRequest
}

// CaptureItem stores a capture of userID, in one write transaction (RG-04, RG-08, RG-90):
//
//   - replay: a client id this user already sent returns the item it resolved to, and nothing
//     is written;
//   - duplicate: a normalised URL of an item of this user returns that item, after merge
//     computed its note and the privacy only tightened (RG-15); the item is written only when
//     one of them changed, and keeps its url, source, title and status;
//   - otherwise a new item is inserted.
//
// The client id, if any, is recorded with the item in every case but the replay. created is
// true only for a new item. The item returned is always the row read back, so that a 201 and a
// later 200 carry the same values.
func (s *Store) CaptureItem(ctx context.Context, userID string, in NewItem, merge NoteMerge) (item Item, created bool, err error) {
	return s.captureItem(ctx, userID, in, merge, true)
}

// captureItem is CaptureItem; lookups false skips the replay and duplicate lookups of the first
// attempt, so that a test reaches the safety net.
func (s *Store) captureItem(ctx context.Context, userID string, in NewItem, merge NoteMerge, lookups bool) (Item, bool, error) {
	item, created, err := s.captureTx(ctx, userID, in, merge, lookups)
	var violation *uniqueViolation
	if !errors.As(err, &violation) {
		return item, created, err
	}
	// Writers are serialised (BEGIN IMMEDIATE), so no other capture can commit the same client
	// id or link between the lookups and the inserts. Should one ever do, the unique indexes
	// refuse the insert, the transaction rolls back, and the statement that failed says what
	// the capture is: a taken client id is a replay; a taken normalised URL is a duplicate,
	// captured once more so that its note and privacy are merged rather than lost.
	switch violation.table {
	case "capture_ids":
		existing, lookupErr := itemByClientID(ctx, s.db, userID, *in.ClientID)
		if lookupErr != nil {
			return Item{}, false, errors.Join(err, lookupErr)
		}
		return existing, false, nil
	default:
		return s.captureTx(ctx, userID, in, merge, true)
	}
}

func (s *Store) captureTx(ctx context.Context, userID string, in NewItem, merge NoteMerge, lookups bool) (Item, bool, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Item{}, false, fmt.Errorf("capture item: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	now := s.now().UTC()
	item, created, err := s.resolveCapture(ctx, tx, userID, in, merge, lookups, now)
	if err != nil {
		return Item{}, false, err
	}
	if err := tx.Commit(); err != nil {
		return Item{}, false, fmt.Errorf("capture item: %w", err)
	}
	return item, created, nil
}

// resolveCapture runs the replay, duplicate and insert steps of CaptureItem inside tx.
func (s *Store) resolveCapture(ctx context.Context, tx *sql.Tx, userID string, in NewItem, merge NoteMerge, lookups bool, now time.Time) (Item, bool, error) {
	if lookups && in.ClientID != nil {
		existing, err := itemByClientID(ctx, tx, userID, *in.ClientID)
		switch {
		case err == nil:
			return existing, false, nil
		case !errors.Is(err, ErrNotFound):
			return Item{}, false, err
		}
	}

	if lookups && in.NormalizedURL != nil {
		existing, err := itemByNormalizedURL(ctx, tx, userID, *in.NormalizedURL)
		switch {
		case err == nil:
			item, err := s.mergeDuplicate(ctx, tx, existing, in, merge, now)
			if err != nil {
				return Item{}, false, err
			}
			if err := recordClientID(ctx, tx, userID, in.ClientID, item.ID, now); err != nil {
				return Item{}, false, err
			}
			return item, false, nil
		case !errors.Is(err, ErrNotFound):
			return Item{}, false, err
		}
	}

	id, err := s.insertItem(ctx, tx, userID, in, now)
	if err != nil {
		return Item{}, false, err
	}
	if in.Asset != nil {
		if err := insertAsset(ctx, tx, userID, id, *in.Asset, now); err != nil {
			return Item{}, false, err
		}
	}
	if err := recordClientID(ctx, tx, userID, in.ClientID, id, now); err != nil {
		return Item{}, false, err
	}
	item, err := itemByID(ctx, tx, userID, id)
	if err != nil {
		return Item{}, false, err
	}
	return item, true, nil
}

// mergeDuplicate applies a duplicate capture to the existing item: the note merge, and the
// privacy that only tightens (RG-04, RG-15), which cancels a queued reanalysis and removes the links
// of the item as SetPrivate does (madePrivate). Nothing is written when neither changes.
func (s *Store) mergeDuplicate(ctx context.Context, tx *sql.Tx, existing Item, in NewItem, merge NoteMerge, now time.Time) (Item, error) {
	note, noteChanged := existing.UserNote, false
	if merge != nil {
		note, noteChanged = merge(existing.UserNote, now)
	}
	becomesPrivate := in.IsPrivate && !existing.IsPrivate
	if !noteChanged && !becomesPrivate {
		return existing, nil
	}

	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return Item{}, err
	}
	if noteChanged {
		if _, err := tx.ExecContext(ctx,
			`UPDATE items SET `+replaceNote+`updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
			note, note, note, now.Format(TimeLayout), seq, existing.UserID, existing.ID); err != nil {
			return Item{}, fmt.Errorf("update item note: %w", err)
		}
	}
	if becomesPrivate {
		if err := setPrivate(ctx, tx, existing.UserID, existing.ID, true, now, seq); err != nil {
			return Item{}, err
		}
		if err := madePrivate(ctx, tx, existing.UserID, existing.ID, now); err != nil {
			return Item{}, fmt.Errorf("merge duplicate: %w", err)
		}
	}
	return itemByID(ctx, tx, existing.UserID, existing.ID)
}

func (s *Store) insertItem(ctx context.Context, tx *sql.Tx, userID string, in NewItem, now time.Time) (string, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return "", err
	}
	id, err := s.newID(now)
	if err != nil {
		return "", fmt.Errorf("capture item: %w", err)
	}
	date := now.Format(TimeLayout)
	title := in.Title
	if in.TitleAt != nil {
		title = in.TitleAt(now)
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO items (id, user_id, kind, source, url, normalized_url, user_note, is_private, status, title, created_at, updated_at, change_seq)
		 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		id, userID, in.Kind, in.Source, in.URL, in.NormalizedURL, in.UserNote, boolInt(in.IsPrivate), in.Status, title, date, date, seq,
	); err != nil {
		return "", asUniqueViolation("items", fmt.Errorf("insert item: %w", err))
	}
	return id, nil
}

// recordClientID remembers the client id of a capture with the item it resolved to (RG-08).
// capture_ids is not synced, so this write does not advance the sequence.
func recordClientID(ctx context.Context, tx *sql.Tx, userID string, clientID *string, itemID string, now time.Time) error {
	if clientID == nil {
		return nil
	}
	if _, err := tx.ExecContext(ctx,
		`INSERT INTO capture_ids (user_id, client_id, item_id, created_at) VALUES (?, ?, ?, ?)`,
		userID, *clientID, itemID, now.Format(TimeLayout)); err != nil {
		return asUniqueViolation("capture_ids", fmt.Errorf("record client id: %w", err))
	}
	return nil
}

// SetPrivate sets the privacy flag of the item id of userID, or returns ErrNotFound. It leaves
// the status and the fiche alone: making an analysed item private keeps its fiche, and the flag
// alone prevents any re-analysis (RG-12, RG-14). One exception: checked Privé, an extracted item
// that has a fiche (a queued reanalysis) goes back to analyzed with its fiche and its counters
// reset, so that it is never reanalysed (decision Q9, design D6 of analyze-and-retry). Its links go
// with the flag, on both sides, and do not come back when it is made public again (RG-144). No
// requeue is needed when an item is made public: the queue of the nightly batch is the
// extracted items that are not private, so an extracted item is back in it, while an analysed
// item keeps its fiche without reanalysis and a failed one waits for « Relancer » (RG-14 as made
// precise on 2026-11-05, RG-35). Nothing is written when the flag already has this value.
func (s *Store) SetPrivate(ctx context.Context, userID, id string, private bool) (Item, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Item{}, fmt.Errorf("set item privacy: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, err := itemByID(ctx, tx, userID, id)
	if err != nil {
		return Item{}, err
	}
	if item.IsPrivate != private {
		seq, err := nextChangeSeq(ctx, tx)
		if err != nil {
			return Item{}, err
		}
		if err := setPrivate(ctx, tx, userID, id, private, s.now().UTC(), seq); err != nil {
			return Item{}, err
		}
		if private {
			if err := madePrivate(ctx, tx, userID, id, s.now()); err != nil {
				return Item{}, fmt.Errorf("set item privacy: %w", err)
			}
		}
		if item, err = itemByID(ctx, tx, userID, id); err != nil {
			return Item{}, err
		}
	}
	if err := tx.Commit(); err != nil {
		return Item{}, fmt.Errorf("set item privacy: %w", err)
	}
	return item, nil
}

// RetryItem puts the item id of userID back in the queue of the nightly batch (« Relancer »,
// RG-35, design D8 of analyze-and-retry), in one write transaction: a failed or analysed public
// item becomes extracted without batch, with no attempt and no last error, a new updated_at and
// change_seq. Its cut-retry mark is kept, so that an item failed as too long gets one more try
// at the doubled cap (RG-36); its fiche, classification and analyzed_at are kept until its
// reanalysis. It returns the item as written, ErrNotFound for an unknown, deleted or another
// user's item, ErrPrivate for a private one (RG-14) and ErrNotRetryable for any other status;
// nothing is written then. It sends nothing.
func (s *Store) RetryItem(ctx context.Context, userID, id string) (Item, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return Item{}, fmt.Errorf("retry item: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	item, err := itemByID(ctx, tx, userID, id)
	if err != nil {
		return Item{}, err
	}
	if item.IsPrivate {
		return Item{}, ErrPrivate
	}
	if item.Status != "failed" && item.Status != "analyzed" {
		return Item{}, ErrNotRetryable
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return Item{}, err
	}
	if err := requeue(ctx, tx, userID, id, s.now().UTC(), seq); err != nil {
		return Item{}, fmt.Errorf("retry item: %w", err)
	}
	if item, err = itemByID(ctx, tx, userID, id); err != nil {
		return Item{}, err
	}
	if err := tx.Commit(); err != nil {
		return Item{}, fmt.Errorf("retry item: %w", err)
	}
	return item, nil
}

// setPrivate writes the privacy flag of an item inside tx, with the modification date and the
// change_seq the caller got from nextChangeSeq in the same transaction.
func setPrivate(ctx context.Context, tx *sql.Tx, userID, id string, private bool, now time.Time, seq int64) error {
	if _, err := tx.ExecContext(ctx,
		`UPDATE items SET is_private = ?, updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
		boolInt(private), now.Format(TimeLayout), seq, userID, id); err != nil {
		return fmt.Errorf("set item privacy: %w", err)
	}
	return nil
}

// Item returns the live item id of userID, or ErrNotFound, for an unknown, deleted or another
// user's item (RG-90). It reads in one read-only transaction, so that the item, its assets and
// its tags come from one state of the database and no write waits for it (read-api design D9).
func (s *Store) Item(ctx context.Context, userID, id string) (Item, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return Item{}, fmt.Errorf("read item: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit
	return itemByID(ctx, tx, userID, id)
}

// querier is what a read needs from a *sql.DB or a *sql.Tx.
type querier interface {
	QueryRowContext(ctx context.Context, query string, args ...any) *sql.Row
	QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error)
}

// itemColumns are read from itemsFrom: the items as i, with the key of their content type
// (content_types is shared by every user, ADR-0022).
const itemColumns = `i.id, i.user_id, i.kind, i.source, i.title, i.url, i.site_name, i.user_note, i.is_private, i.status,
	i.extraction_mode, i.content_truncated, i.reading_minutes, i.content_ok, i.content_issue, i.language, i.freshness, i.model,
	i.prompt_version, i.schema_version, i.user_edited, i.annotations, i.is_pinned, i.read_status, i.read_progress, i.attempts,
	i.last_error, i.created_at, i.updated_at, i.extracted_at, i.analyzed_at, i.read_at, i.change_seq, i.batch_id,
	ct.key, i.category_id, i.fiche_json, i.envelope_version, i.read_progress_at,
	i.analysis_cost_micro_usd, i.link_only, i.voice_outcome, i.voice_at, i.transcript,
	i.screen_outcome, i.screen_at, i.screen_text, i.screen_shown, i.web_supplement, i.web_searched_at,
	i.note_left_out, i.note_added, i.given_title, i.passages`

const itemsFrom = ` FROM items i LEFT JOIN content_types ct ON ct.id = i.type_id`

func itemByID(ctx context.Context, db querier, userID, id string) (Item, error) {
	row := db.QueryRowContext(ctx,
		`SELECT `+itemColumns+itemsFrom+` WHERE i.user_id = ? AND i.id = ? AND i.deleted_at IS NULL`, userID, id)
	return withParts(ctx, db, row)
}

// itemByClientID returns the item a capture of userID with clientID resolved to. Both tables
// are filtered by userID, so a client id never leads to another user's item (RG-90).
func itemByClientID(ctx context.Context, db querier, userID, clientID string) (Item, error) {
	row := db.QueryRowContext(ctx,
		`SELECT `+itemColumns+itemsFrom+`
		 WHERE i.user_id = ? AND i.deleted_at IS NULL
		   AND i.id = (SELECT item_id FROM capture_ids WHERE user_id = ? AND client_id = ?)`, userID, userID, clientID)
	return withParts(ctx, db, row)
}

// itemByNormalizedURL returns the item of userID with this normalised URL (RG-04). The
// predicate is the one of the unique index items_user_normalized_url. It needs no deleted_at
// filter: DeleteItem clears the normalised URL of a tombstone, which frees the index too.
func itemByNormalizedURL(ctx context.Context, db querier, userID, normalizedURL string) (Item, error) {
	row := db.QueryRowContext(ctx,
		`SELECT `+itemColumns+itemsFrom+` WHERE i.user_id = ? AND i.normalized_url = ?`, userID, normalizedURL)
	return withParts(ctx, db, row)
}

// withParts reads the item of row, its assets, its tags, its other categories, its cover, its links with
// other items and the requests of its note, so that every item read back carries them.
func withParts(ctx context.Context, db querier, row *sql.Row) (Item, error) {
	item, err := scanItem(row.Scan)
	if err != nil {
		return Item{}, err
	}
	if item.Assets, err = assetsOfItem(ctx, db, item.UserID, item.ID); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	if item.TagIDs, err = tagsOfItem(ctx, db, item.UserID, item.ID); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	if item.SecondaryCategoryIDs, err = secondaryCategoriesOf(ctx, db, item.UserID, item.ID); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	one := []Item{item}
	if err := loadCovers(ctx, db, item.UserID, one); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	if err := loadLinks(ctx, db, item.UserID, one); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	if err := loadRequests(ctx, db, item.UserID, one); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	return one[0], nil
}

// scanItem reads a row of itemColumns through scan (a *sql.Row or *sql.Rows Scan); a missing
// *sql.Row is ErrNotFound.
func scanItem(scan func(dest ...any) error) (Item, error) {
	var (
		item                                         Item
		url, siteName, userNote                      sql.Null[string]
		extractionMode, contentIssue, language       sql.Null[string]
		freshness, model, annotations, lastError     sql.Null[string]
		readingMinutes, promptVersion, schemaVersion sql.Null[int64]
		contentOK                                    sql.Null[bool]
		userEdited, createdAt, updatedAt             string
		extractedAt, analyzedAt, readAt              sql.Null[string]
		readProgressAt                               sql.Null[string]
		batchID, typeKey, ficheJSON                  sql.Null[string]
		categoryID, envelopeVersion, analysisCost    sql.Null[int64]
		voiceOutcome, voiceAt, transcript            sql.Null[string]
		screenOutcome, screenAt                      sql.Null[string]
		screenText, screenShown                      sql.Null[string]
		supplement, searchedAt                       sql.Null[string]
		noteLeftOut, noteAdded, givenTitle           sql.Null[string]
		passages                                     sql.Null[string]
	)
	err := scan(&item.ID, &item.UserID, &item.Kind, &item.Source, &item.Title, &url, &siteName, &userNote,
		&item.IsPrivate, &item.Status, &extractionMode, &item.ContentTruncated, &readingMinutes,
		&contentOK, &contentIssue, &language, &freshness, &model, &promptVersion, &schemaVersion, &userEdited,
		&annotations, &item.IsPinned, &item.ReadStatus, &item.ReadProgress, &item.Attempts, &lastError,
		&createdAt, &updatedAt, &extractedAt, &analyzedAt, &readAt, &item.ChangeSeq, &batchID,
		&typeKey, &categoryID, &ficheJSON, &envelopeVersion, &readProgressAt, &analysisCost, &item.LinkOnly,
		&voiceOutcome, &voiceAt, &transcript, &screenOutcome, &screenAt, &screenText, &screenShown,
		&supplement, &searchedAt, &noteLeftOut, &noteAdded, &givenTitle, &passages)
	if errors.Is(err, sql.ErrNoRows) {
		return Item{}, ErrNotFound
	}
	if err != nil {
		return Item{}, fmt.Errorf("read item: %w", err)
	}

	item.URL, item.SiteName, item.UserNote = ptr(url), ptr(siteName), ptr(userNote)
	item.ExtractionMode, item.ContentIssue, item.Language = ptr(extractionMode), ptr(contentIssue), ptr(language)
	item.Freshness, item.Model, item.Annotations, item.LastError = ptr(freshness), ptr(model), ptr(annotations), ptr(lastError)
	item.ReadingMinutes, item.PromptVersion, item.SchemaVersion = ptr(readingMinutes), ptr(promptVersion), ptr(schemaVersion)
	item.ContentOK, item.BatchID = ptr(contentOK), ptr(batchID)
	item.TypeKey, item.CategoryID, item.EnvelopeVersion = ptr(typeKey), ptr(categoryID), ptr(envelopeVersion)
	item.AnalysisCostMicroUSD, item.VoiceOutcome, item.Transcript = ptr(analysisCost), ptr(voiceOutcome), ptr(transcript)
	item.ScreenOutcome, item.ScreenText, item.ScreenShown = ptr(screenOutcome), ptr(screenText), ptr(screenShown)
	item.NoteLeftOut, item.NoteAdded, item.GivenTitle = ptr(noteLeftOut), ptr(noteAdded), ptr(givenTitle)
	if ficheJSON.Valid {
		item.FicheJSON = json.RawMessage(ficheJSON.V)
	}

	if err := json.Unmarshal([]byte(userEdited), &item.UserEdited); err != nil {
		return Item{}, fmt.Errorf("read item %s: user_edited: %w", item.ID, err)
	}
	if item.UserEdited == nil {
		item.UserEdited = []string{}
	}
	if item.CreatedAt, err = parseTime(createdAt); err != nil {
		return Item{}, fmt.Errorf("read item %s: created_at: %w", item.ID, err)
	}
	if item.UpdatedAt, err = parseTime(updatedAt); err != nil {
		return Item{}, fmt.Errorf("read item %s: updated_at: %w", item.ID, err)
	}
	for _, date := range []struct {
		raw  sql.Null[string]
		dest **time.Time
		name string
	}{
		{extractedAt, &item.ExtractedAt, "extracted_at"},
		{analyzedAt, &item.AnalyzedAt, "analyzed_at"},
		{readAt, &item.ReadAt, "read_at"},
		{readProgressAt, &item.ReadProgressAt, "read_progress_at"},
		{voiceAt, &item.VoiceAt, "voice_at"},
		{screenAt, &item.ScreenAt, "screen_at"},
	} {
		if !date.raw.Valid {
			continue
		}
		parsed, err := parseTime(date.raw.V)
		if err != nil {
			return Item{}, fmt.Errorf("read item %s: %s: %w", item.ID, date.name, err)
		}
		*date.dest = &parsed
	}
	if item.Passages, err = readPassages(passages); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	if item.WebSupplement, err = readSupplement(supplement, searchedAt); err != nil {
		return Item{}, fmt.Errorf("read item %s: %w", item.ID, err)
	}
	return item, nil
}

func parseTime(raw string) (time.Time, error) {
	parsed, err := time.Parse(TimeLayout, raw)
	if err != nil {
		return time.Time{}, fmt.Errorf("parse date: %w", err)
	}
	return parsed.UTC(), nil
}

// ptr returns a pointer to the value of a nullable column, nil for NULL.
func ptr[T any](value sql.Null[T]) *T {
	if !value.Valid {
		return nil
	}
	return &value.V
}

func boolInt(value bool) int {
	if value {
		return 1
	}
	return 0
}

// uniqueViolation is a unique constraint refused by the insert into table. The safety net of
// CaptureItem tells a replay from a duplicate by the statement that failed, not by the text of
// the SQLite message.
type uniqueViolation struct {
	table string
	err   error
}

func (e *uniqueViolation) Error() string { return e.err.Error() }

func (e *uniqueViolation) Unwrap() error { return e.err }

// asUniqueViolation marks err as a uniqueViolation of table when SQLite refused a unique
// constraint, and returns it unchanged otherwise.
func asUniqueViolation(table string, err error) error {
	var sqliteErr *sqlite.Error
	if errors.As(err, &sqliteErr) && (sqliteErr.Code() == sqlite3.SQLITE_CONSTRAINT_UNIQUE ||
		sqliteErr.Code() == sqlite3.SQLITE_CONSTRAINT_PRIMARYKEY) {
		return &uniqueViolation{table: table, err: err}
	}
	return err
}
