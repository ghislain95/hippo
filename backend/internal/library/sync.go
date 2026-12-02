package library

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ErrBadToken is a sync token that cannot be read (→ 400).
var ErrBadToken = errors.New("sync token is not readable")

// ErrSyncExpired is a sync token or cursor that no longer matches the database: older than the
// retention, below the purge horizon, of another database epoch, ahead of the database, or of
// an unknown format version (→ 410 sync-expired; the app drops its cache and syncs everything,
// RG-98).
var ErrSyncExpired = errors.New("sync token or cursor expired")

// DefaultCategoryColor is the display colour of a category when neither it nor its root has a
// colour (RG-59 covers inheritance only; read-api design, Open Questions: the light accent of
// the app until the category palette is chosen).
const DefaultCategoryColor = "#3A5BC7"

// syncRetention is how long a sync token or cursor stays valid after its bound was fixed: the
// retention of tombstones (ADR-0035).
const syncRetention = 30 * 24 * time.Hour

// Prefixes of the sync token and cursor: a letter, then the version of the format (read-api
// design D13). A list cursor is l.
const (
	tokenLetter  = 't'
	cursorLetter = 's'
	syncVersion  = "1"
)

// SyncRequest is a page of a sync as the client asked for it: every member nil when absent.
type SyncRequest struct {
	Token  *string
	Cursor *string
	Limit  *int
}

// SyncCategory is a synced category with the colour to display.
type SyncCategory struct {
	store.SyncCategory
	DisplayColor string
}

// SyncResult is a page of a sync: each table's rows in modification order, the tombstones, the
// cursor of the next page (nil on the last one) and, on the last page only, the token of the
// next sync.
type SyncResult struct {
	Items        []store.Item
	Categories   []SyncCategory
	ContentTypes []store.SyncContentType
	Tags         []store.SyncTag
	Tombstones   []store.Tombstone
	NextCursor   *string
	Token        *string
}

// syncToken is the content of a sync token: the epoch of the database, the bound of the sync
// that returned it, and when that bound was fixed.
type syncToken struct {
	epoch   string
	bound   int64
	boundAt time.Time
}

// syncCursor is the content of a sync cursor: the token part of its sync, where the sync
// started (from, full) and the position of the last entry answered.
type syncCursor struct {
	syncToken
	from  int64
	full  bool
	after store.SyncPosition
}

// Sync returns a page of the sync of userID (ADR-0035, read-api design D11 to D13). Without
// token, a full sync of the user's live rows; with one, the rows written since. The first page
// fixes the bound of the sync; its cursor carries it to the next pages, and the last page
// carries the token of the next sync.
//
// Checks, in order: limit (*ValidationError); token and cursor readable (ErrBadToken,
// ErrBadCursor) and of a known version (ErrSyncExpired); the cursor consistent with the token
// (ErrBadCursor); then each against the database: same epoch, bound not ahead of the sequence,
// bound fixed at most 30 days ago (ErrSyncExpired); then, once the page is read, bound not below
// the purge horizon of the page's own snapshot (ErrSyncExpired), so that a purge committed
// between the two reads cannot let a token miss a tombstone. A bound dated in the future is
// accepted: a clock set back must not lock the app out. No error quotes the token or the cursor.
func (s *Service) Sync(ctx context.Context, userID string, req SyncRequest) (SyncResult, error) {
	limit, err := pageLimit(req.Limit)
	if err != nil {
		return SyncResult{}, err
	}
	var (
		token  *syncToken
		cursor *syncCursor
	)
	if req.Token != nil {
		decoded, err := decodeSyncToken(*req.Token)
		if err != nil {
			return SyncResult{}, err
		}
		token = &decoded
	}
	if req.Cursor != nil {
		decoded, err := decodeSyncCursor(*req.Cursor)
		if err != nil {
			return SyncResult{}, err
		}
		cursor = &decoded
	}
	if cursor != nil {
		// A cursor goes with the token its sync started from, a full sync's with none.
		if cursor.full != (token == nil) ||
			(token != nil && (token.bound != cursor.from || token.epoch != cursor.epoch)) {
			return SyncResult{}, ErrBadCursor
		}
	}

	state, err := s.store.SyncState(ctx)
	if err != nil {
		return SyncResult{}, fmt.Errorf("sync: %w", err)
	}
	now := s.now()
	for _, t := range []*syncToken{token, cursorToken(cursor)} {
		if t != nil && !t.valid(state, now) {
			return SyncResult{}, ErrSyncExpired
		}
	}

	window := store.SyncWindow{Full: token == nil, Limit: limit}
	boundAt := now
	switch {
	case cursor != nil:
		window.From, window.Full, window.Bound, boundAt = cursor.from, cursor.full, cursor.bound, cursor.boundAt
		after := cursor.after
		window.After = &after
	case token != nil:
		window.From = token.bound
	}
	page, err := s.store.ReadSync(ctx, userID, window)
	if err != nil {
		return SyncResult{}, fmt.Errorf("sync: %w", err)
	}
	for _, t := range []*syncToken{token, cursorToken(cursor)} {
		if t != nil && !t.seenPurged(page.PurgedThrough) {
			return SyncResult{}, ErrSyncExpired
		}
	}

	res := SyncResult{
		Items: page.Items, ContentTypes: page.ContentTypes, Tags: page.Tags, Tombstones: page.Tombstones,
		Categories: make([]SyncCategory, 0, len(page.Categories)),
	}
	for _, c := range page.Categories {
		res.Categories = append(res.Categories, SyncCategory{SyncCategory: c, DisplayColor: displayColor(c)})
	}
	bound := syncToken{epoch: state.Epoch, bound: page.Bound, boundAt: boundAt}
	if page.More {
		next, err := encodeSyncCursor(syncCursor{syncToken: bound, from: window.From, full: window.Full, after: *page.Last})
		if err != nil {
			return SyncResult{}, err
		}
		res.NextCursor = &next
	} else {
		next, err := encodeSyncToken(bound)
		if err != nil {
			return SyncResult{}, err
		}
		res.Token = &next
	}
	return res, nil
}

func cursorToken(c *syncCursor) *syncToken {
	if c == nil {
		return nil
	}
	return &c.syncToken
}

// valid tells whether t still matches the database (read-api design D13, checks 3 to 5).
func (t syncToken) valid(state store.SyncState, now time.Time) bool {
	return t.epoch == state.Epoch && t.bound <= state.Sequence && now.Sub(t.boundAt) <= syncRetention
}

// seenPurged tells whether t's bound is at or above the purge horizon purgedThrough
// (edit-and-delete design D8): such a bound saw every purged row, live or deleted, so no margin
// on dates is needed; one below it may have missed a tombstone purged since.
func (t syncToken) seenPurged(purgedThrough int64) bool {
	return t.bound >= purgedThrough
}

// displayColor is the colour of c, else its root's, else the default (RG-59).
func displayColor(c store.SyncCategory) string {
	switch {
	case c.Color != nil:
		return *c.Color
	case c.RootColor != nil:
		return *c.RootColor
	default:
		return DefaultCategoryColor
	}
}

// tokenBody is the JSON of a token, and the members a cursor shares with it: e the epoch, s
// the bound, t when it was fixed in Unix milliseconds. Pointers tell a missing member from a
// zero.
type tokenBody struct {
	E *string `json:"e"`
	S *int64  `json:"s"`
	T *int64  `json:"t"`
}

// syncCursorBody is the JSON of a sync cursor: the token's members, f where the sync started,
// full, and p the position [change_seq, table rank, id].
type syncCursorBody struct {
	E    *string           `json:"e"`
	S    *int64            `json:"s"`
	T    *int64            `json:"t"`
	F    *int64            `json:"f"`
	Full *bool             `json:"full"`
	P    []json.RawMessage `json:"p"`
}

func encodeSyncToken(t syncToken) (string, error) {
	return encodeSync(tokenLetter, tokenBody{E: &t.epoch, S: &t.bound, T: ptrTo(t.boundAt.UnixMilli())})
}

func encodeSyncCursor(c syncCursor) (string, error) {
	return encodeSync(cursorLetter, struct {
		E    string `json:"e"`
		S    int64  `json:"s"`
		T    int64  `json:"t"`
		F    int64  `json:"f"`
		Full bool   `json:"full"`
		P    []any  `json:"p"`
	}{c.epoch, c.bound, c.boundAt.UnixMilli(), c.from, c.full, []any{c.after.Seq, int(c.after.Rank), c.after.ID}})
}

// encodeSync writes body after the letter and the version: base64url of its JSON.
func encodeSync(letter byte, body any) (string, error) {
	data, err := json.Marshal(body)
	if err != nil {
		return "", fmt.Errorf("encode a sync %c: %w", letter, err)
	}
	return string(letter) + syncVersion + "." + base64.RawURLEncoding.EncodeToString(data), nil
}

// openSync reads the form <letter><digits>.<base64url> of raw: unreadable is bad, another
// version ErrSyncExpired, else the decoded JSON.
func openSync(raw string, letter byte, bad error) ([]byte, error) {
	head, encoded, ok := strings.Cut(raw, ".")
	if !ok || len(head) < 2 || head[0] != letter || encoded == "" ||
		strings.IndexFunc(head[1:], func(r rune) bool { return r < '0' || r > '9' }) >= 0 ||
		strings.IndexFunc(encoded, func(r rune) bool { return !isBase64URL(r) }) >= 0 {
		return nil, bad
	}
	if head[1:] != syncVersion {
		// A future format: an old app resyncs instead of failing.
		return nil, ErrSyncExpired
	}
	data, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return nil, bad
	}
	return data, nil
}

func isBase64URL(r rune) bool {
	return (r >= 'A' && r <= 'Z') || (r >= 'a' && r <= 'z') || (r >= '0' && r <= '9') || r == '-' || r == '_'
}

// readToken checks the members shared by a token and a cursor.
func (b tokenBody) readToken() (syncToken, bool) {
	if b.E == nil || *b.E == "" || b.S == nil || *b.S < 0 || b.T == nil {
		return syncToken{}, false
	}
	return syncToken{epoch: *b.E, bound: *b.S, boundAt: time.UnixMilli(*b.T)}, true
}

func decodeSyncToken(raw string) (syncToken, error) {
	data, err := openSync(raw, tokenLetter, ErrBadToken)
	if err != nil {
		return syncToken{}, err
	}
	var body tokenBody
	if err := decodeStrict(data, &body); err != nil {
		return syncToken{}, ErrBadToken
	}
	t, ok := body.readToken()
	if !ok {
		return syncToken{}, ErrBadToken
	}
	return t, nil
}

func decodeSyncCursor(raw string) (syncCursor, error) {
	data, err := openSync(raw, cursorLetter, ErrBadCursor)
	if err != nil {
		return syncCursor{}, err
	}
	var body syncCursorBody
	if err := decodeStrict(data, &body); err != nil {
		return syncCursor{}, ErrBadCursor
	}
	t, ok := tokenBody{E: body.E, S: body.S, T: body.T}.readToken()
	if !ok || body.F == nil || body.Full == nil || len(body.P) != 3 {
		return syncCursor{}, ErrBadCursor
	}
	c := syncCursor{syncToken: t, from: *body.F, full: *body.Full}
	var rank int
	if json.Unmarshal(body.P[0], &c.after.Seq) != nil || json.Unmarshal(body.P[1], &rank) != nil ||
		json.Unmarshal(body.P[2], &c.after.ID) != nil {
		return syncCursor{}, ErrBadCursor
	}
	c.after.Rank = store.SyncRank(rank)
	// The position of an answered entry: inside the window of its sync.
	if c.from < 0 || (c.full && c.from != 0) || c.from > c.bound || c.after.Seq <= c.from || c.after.Seq > c.bound ||
		c.after.Rank < store.RankContentType || c.after.Rank > store.RankItem || c.after.ID == "" {
		return syncCursor{}, ErrBadCursor
	}
	return c, nil
}

func ptrTo[T any](v T) *T { return &v }
