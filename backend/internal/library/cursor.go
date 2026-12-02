package library

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// listCursorPrefix starts every list cursor: l for a list, then the version of its format
// (read-api design D6). A sync cursor starts with s1., a sync token with t1.
const listCursorPrefix = "l1."

// fingerprintSize is the number of bytes of SHA-256 a cursor keeps: enough to tell two
// requests apart, short enough for a URL.
const fingerprintSize = 12

// listCursor is the content of a list cursor: the fingerprint of the request that issued it,
// and the position after which the next page starts: a keyset without search, an offset with
// search (read-api design D6).
type listCursor struct {
	fingerprint string
	after       *store.ListPosition
	offset      int
}

// fingerprint is the fingerprint of the filters and q of req: the first bytes of SHA-256 over
// a canonical form, base64url. Tags are distinct and sorted, pinned and unsorted read as « true
// or not » (false filters nothing); limit and cursor are left out, so the limit may change
// between pages. It never carries q in clear.
func fingerprint(req ListRequest) string {
	var canonical strings.Builder
	// Each value is written with its length, or as absent: no two requests share a form.
	text := func(value *string) {
		if value == nil {
			canonical.WriteString("-;")
			return
		}
		canonical.WriteString(strconv.Itoa(len(*value)) + ":" + *value + ";")
	}
	text(req.Q)
	text(req.TypeKey)
	if req.CategoryID == nil {
		canonical.WriteString("-;")
	} else {
		canonical.WriteString(strconv.FormatInt(*req.CategoryID, 10) + ";")
	}
	for _, id := range distinct(req.TagIDs) {
		canonical.WriteString(strconv.FormatInt(id, 10) + ",")
	}
	canonical.WriteString(";")
	text(req.Status)
	text(req.ReadStatus)
	canonical.WriteString(strconv.FormatBool(isTrue(req.Pinned)) + ";" + strconv.FormatBool(isTrue(req.Unsorted)))
	sum := sha256.Sum256([]byte(canonical.String()))
	return base64.RawURLEncoding.EncodeToString(sum[:fingerprintSize])
}

// cursorBody is the JSON of a list cursor read back: f the fingerprint, then k the keyset
// [pinned, created_at, id] or o the offset.
type cursorBody struct {
	F string            `json:"f"`
	K []json.RawMessage `json:"k,omitempty"`
	O *int              `json:"o,omitempty"`
}

// encodeListCursor writes c as an opaque cursor: the prefix, then base64url of its JSON.
func encodeListCursor(c listCursor) (string, error) {
	body := struct {
		F string `json:"f"`
		K []any  `json:"k,omitempty"`
		O *int   `json:"o,omitempty"`
	}{F: c.fingerprint}
	if c.after != nil {
		body.K = []any{c.after.Pinned, c.after.CreatedAt, c.after.ID}
	} else {
		body.O = &c.offset
	}
	data, err := json.Marshal(body)
	if err != nil {
		return "", fmt.Errorf("encode a list cursor: %w", err)
	}
	return listCursorPrefix + base64.RawURLEncoding.EncodeToString(data), nil
}

// decodeListCursor reads a cursor written by encodeListCursor; anything else, a sync cursor or
// token included, is ErrBadCursor. The error never quotes the cursor.
func decodeListCursor(raw string) (listCursor, error) {
	encoded, ok := strings.CutPrefix(raw, listCursorPrefix)
	if !ok {
		return listCursor{}, ErrBadCursor
	}
	data, err := base64.RawURLEncoding.DecodeString(encoded)
	if err != nil {
		return listCursor{}, ErrBadCursor
	}
	var body cursorBody
	if err := decodeStrict(data, &body); err != nil || body.F == "" || (body.K == nil) == (body.O == nil) {
		return listCursor{}, ErrBadCursor
	}
	c := listCursor{fingerprint: body.F}
	if body.O != nil {
		if *body.O < 0 {
			return listCursor{}, ErrBadCursor
		}
		c.offset = *body.O
		return c, nil
	}
	var position store.ListPosition
	if len(body.K) != 3 ||
		json.Unmarshal(body.K[0], &position.Pinned) != nil ||
		json.Unmarshal(body.K[1], &position.CreatedAt) != nil ||
		json.Unmarshal(body.K[2], &position.ID) != nil ||
		position.ID == "" {
		return listCursor{}, ErrBadCursor
	}
	// The store compares created_at as its stored text: only that layout positions a page.
	if _, err := time.Parse(store.TimeLayout, position.CreatedAt); err != nil {
		return listCursor{}, ErrBadCursor
	}
	c.after = &position
	return c, nil
}

// decodeStrict decodes one JSON value into v: no unknown member, nothing after the value.
func decodeStrict(data []byte, v any) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(v); err != nil {
		return err
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return errors.New("data after the value")
	}
	return nil
}
