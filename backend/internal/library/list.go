package library

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"unicode"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// ListRequest is a page of the library as the client asked for it: every member nil or empty
// when absent.
type ListRequest struct {
	Q          *string
	TypeKey    *string
	CategoryID *int64
	TagIDs     []int64
	Status     *string
	ReadStatus *string
	Pinned     *bool
	Unsorted   *bool
	Cursor     *string
	Limit      *int
}

// ListPage is a page of the library: its items, never nil, and the cursor of the next page,
// nil on the last one.
type ListPage struct {
	Items      []store.Item
	NextCursor *string
}

// Bounds of a list request the generated code does not check (read-api design D8).
const (
	defaultLimit = 50
	maxLimit     = 100
)

// contentTypeKey is the pattern of a content type key in the contract (ContentTypeKey).
var contentTypeKey = regexp.MustCompile(`^[a-z][a-z0-9_]{1,30}$`)

// Values of ProcessingStatus and ReadStatus in the contract.
var (
	processingStatuses = []string{"queued", "extracted", "submitted", "analyzed", "failed"}
	readStatuses       = []string{"to_read", "in_progress", "read"}
)

// List returns a page of the library of userID, private items included (RG-11): newest first;
// pinned first within a category and without search (RG-77); by relevance, the title first,
// with q (RG-95). Each word of q must match, whole or as the start of a word; a q without any
// searchable word answers an empty page, as À trier with a category does, without reading the
// store. A cursor is bound to the filters and q of the request that issued it (RG-96).
//
// Errors: *ValidationError for a parameter out of its bounds, ErrBadCursor for a cursor that is
// not of this request; any other error is the store's, without q.
func (s *Service) List(ctx context.Context, userID string, req ListRequest) (ListPage, error) {
	limit, tags, err := validate(req)
	if err != nil {
		return ListPage{}, err
	}
	req.TagIDs = tags
	var words []string
	if req.Q != nil {
		words = searchWords(*req.Q)
	}
	search := len(words) > 0
	query := store.ListQuery{
		TypeKey: req.TypeKey, CategoryID: req.CategoryID, TagIDs: tags, Status: req.Status, ReadStatus: req.ReadStatus,
		Pinned: isTrue(req.Pinned), Unsorted: isTrue(req.Unsorted), Words: words, Limit: limit + 1,
	}
	bound := fingerprint(req)
	if req.Cursor != nil {
		cursor, err := decodeListCursor(*req.Cursor)
		if err != nil {
			return ListPage{}, err
		}
		// Another fingerprint is another request; the position must be the one of this order.
		if cursor.fingerprint != bound || search != (cursor.after == nil) {
			return ListPage{}, ErrBadCursor
		}
		query.After, query.Offset = cursor.after, cursor.offset
	}
	empty := ListPage{Items: []store.Item{}}
	// À trier is the items without category: none of them is in a category (RG-13). A q of
	// spaces or punctuation only has no word to match (read-api design D4).
	if (query.Unsorted && query.CategoryID != nil) || (req.Q != nil && !search) {
		return empty, nil
	}

	items, err := s.store.ListItems(ctx, userID, query)
	if err != nil {
		return ListPage{}, fmt.Errorf("list the library: %w", err)
	}
	if len(items) <= limit {
		return ListPage{Items: items}, nil
	}
	items = items[:limit]
	next := listCursor{fingerprint: bound}
	if search {
		next.offset = query.Offset + limit
	} else {
		position := store.PositionOf(items[len(items)-1])
		next.after = &position
	}
	cursor, err := encodeListCursor(next)
	if err != nil {
		return ListPage{}, err
	}
	return ListPage{Items: items, NextCursor: &cursor}, nil
}

// validate checks what the generated code does not (read-api design D8) and returns the page
// size and the distinct tag ids, ascending.
func validate(req ListRequest) (limit int, tags []int64, err error) {
	limit, err = pageLimit(req.Limit)
	if err != nil {
		return 0, nil, err
	}
	switch {
	case req.Q != nil && *req.Q == "":
		return 0, nil, &ValidationError{Field: "q", Reason: "empty"}
	case req.TypeKey != nil && !contentTypeKey.MatchString(*req.TypeKey):
		return 0, nil, &ValidationError{Field: "type", Reason: "not a content type key"}
	case req.Status != nil && !slices.Contains(processingStatuses, *req.Status):
		return 0, nil, &ValidationError{Field: "status", Reason: "not a processing status"}
	case req.ReadStatus != nil && !slices.Contains(readStatuses, *req.ReadStatus):
		return 0, nil, &ValidationError{Field: "read_status", Reason: "not a reading status"}
	}
	tags = distinct(req.TagIDs)
	if len(tags) > store.MaxListTags {
		return 0, nil, &ValidationError{Field: "tag", Reason: fmt.Sprintf("more than %d distinct tags", store.MaxListTags)}
	}
	return limit, tags, nil
}

// pageLimit is the page size asked, defaultLimit when absent, or a *ValidationError when it
// is not between 1 and maxLimit: the same rule for the list and the sync.
func pageLimit(asked *int) (int, error) {
	if asked == nil {
		return defaultLimit, nil
	}
	if *asked < 1 || *asked > maxLimit {
		return 0, &ValidationError{Field: "limit", Reason: fmt.Sprintf("not between 1 and %d", maxLimit)}
	}
	return *asked, nil
}

// searchWords splits q on white space and keeps its searchable words: those holding a letter
// or a digit, the characters the tokenizer indexes (read-api design D4). Never an empty word.
func searchWords(q string) []string {
	words := []string{}
	for _, word := range strings.Fields(q) {
		if strings.IndexFunc(word, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsNumber(r) }) >= 0 {
			words = append(words, word)
		}
	}
	return words
}

// distinct returns ids without repeat, ascending; nil when there are none.
func distinct(ids []int64) []int64 {
	if len(ids) == 0 {
		return nil
	}
	sorted := slices.Clone(ids)
	slices.Sort(sorted)
	return slices.Compact(sorted)
}

func isTrue(value *bool) bool { return value != nil && *value }
