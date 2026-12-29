package editing

import (
	"context"
	"errors"
	"log/slog"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// MaxManualTags is the most tags an item carries by hand, once normalised (RG-58, RG-60): the
// AI gives 2 to 5, the user 0 to 5.
const MaxManualTags = 5

// maxSecondaryCategories is maxItems of ItemPatch.secondary_category_ids in api/openapi.yaml, which the
// generated decoder does not check: a bound against an absurd body, not a rule of the product, which
// sets no limit (RG-50).
const maxSecondaryCategories = 50

// maxNoteBases bounds the notes a change may have started from (ItemPatch.user_note_bases), which the
// generated decoder does not check either.
const maxNoteBases = 20

// contentTypeKeyPattern is the pattern of ContentTypeKey in api/openapi.yaml, which the
// generated decoder does not check.
var contentTypeKeyPattern = regexp.MustCompile(`^[a-z][a-z0-9_]{1,30}$`)

// Patch is the edit of an item as the user sent it (ItemPatch): a nil pointer, or a Change not
// Set, is an absent member; a Change Set with a nil Value is an explicit null.
type Patch struct {
	ContentType          *string
	CategoryID           store.Change[int64]
	SecondaryCategoryIDs *[]int64
	Tags                 *[]string
	Title                store.Change[string]
	IsPinned             *bool
	Annotations          store.Change[string]
	UserNote             store.Change[string]
	// UserNoteBases are the notes that UserNote may have been written from, nil for none, in the order of the
	// changes; refused without it.
	UserNoteBases *[]*string
	IsPrivate     *bool
	// Passage is one thing the user did to one passage of the fiche, written whole; RemovedPassage the id of
	// one to remove (RG-164).
	Passage        *fiche.Passage
	RemovedPassage *string
}

// members are the names of the members the patch carries, in the order of the contract.
func (p Patch) members() []string {
	var names []string
	for _, m := range []struct {
		name    string
		present bool
	}{
		{"content_type", p.ContentType != nil},
		{"category_id", p.CategoryID.Set},
		{"secondary_category_ids", p.SecondaryCategoryIDs != nil},
		{"tags", p.Tags != nil},
		{"title", p.Title.Set},
		{"is_pinned", p.IsPinned != nil},
		{"annotations", p.Annotations.Set},
		{"user_note", p.UserNote.Set},
		{"user_note_bases", p.UserNoteBases != nil},
		{"is_private", p.IsPrivate != nil},
		{"passage", p.Passage != nil},
		{"removed_passage", p.RemovedPassage != nil},
	} {
		if m.present {
			names = append(names, m.name)
		}
	}
	return names
}

// Edit applies p to the item itemID of userID, all or nothing (E4-03, edit-and-delete design
// D2, D4), and returns the item as stored. The shape is checked first (*ValidationError: no
// member, no base, too many, or one without a note, malformed content type key, too many other categories
// or an id below 1 among them, a title blank or longer than extraction.MaxTitleLength once on one line,
// RG-163, a passage outside its form or its bounds, RG-164, cleanPassage), then the tags (ErrInvalidTag, ErrTooManyTags); the annotations and the note
// are trimmed, blank clearing them (RG-09, RG-78). The store refuses an unknown item (store.ErrNotFound),
// content type (store.ErrUnknownContentType) or category (store.ErrUnknownCategory), other categories
// without a main one (store.ErrNoMainCategory) and a note emptied (ErrEmptyNote), and records the
// corrections (RG-60). With the notes it may have been written from, a new note keeps after it what sharing the link
// again added since (RG-04, capture.RebaseNote). Until the item is first analysed, a new
// note recomputes the provisional title of Hippo (RG-26), never the one of the user (RG-163). A new note
// that no longer says what the former one added, or that loses a word of it, takes it away (RG-155). Nothing is queued for analysis (RG-63).
func (s *Service) Edit(ctx context.Context, userID, itemID string, p Patch) (store.Item, error) {
	members := p.members()
	if len(members) == 0 {
		return store.Item{}, &ValidationError{Field: "body", Reason: "no member"}
	}
	if p.UserNoteBases != nil {
		if n := len(*p.UserNoteBases); n == 0 || n > maxNoteBases {
			return store.Item{}, &ValidationError{Field: "user_note_bases", Reason: "none, or too many"}
		}
		if !p.UserNote.Set {
			return store.Item{}, &ValidationError{Field: "user_note_bases", Reason: "without user_note"}
		}
	}
	if p.ContentType != nil && !contentTypeKeyPattern.MatchString(*p.ContentType) {
		return store.Item{}, &ValidationError{Field: "content_type", Reason: "malformed key"}
	}
	if p.SecondaryCategoryIDs != nil {
		if len(*p.SecondaryCategoryIDs) > maxSecondaryCategories {
			return store.Item{}, &ValidationError{Field: "secondary_category_ids", Reason: "too many"}
		}
		// A null in the list is decoded as 0.
		if slices.ContainsFunc(*p.SecondaryCategoryIDs, func(id int64) bool { return id < 1 }) {
			return store.Item{}, &ValidationError{Field: "secondary_category_ids", Reason: "an id below 1"}
		}
	}
	if p.Title.Value != nil {
		title := strings.Join(strings.Fields(*p.Title.Value), " ")
		if n := utf8.RuneCountInString(title); n == 0 || n > extraction.MaxTitleLength {
			return store.Item{}, &ValidationError{Field: "title", Reason: "blank, or too long"}
		}
		p.Title.Value = &title
	}
	if p.RemovedPassage != nil && !passageIDPattern.MatchString(*p.RemovedPassage) {
		return store.Item{}, &ValidationError{Field: "removed_passage", Reason: "malformed id"}
	}
	if p.Passage != nil {
		var err error
		if p.Passage, err = cleanPassage(*p.Passage); err != nil {
			return store.Item{}, err
		}
	}
	edit := store.ItemEdit{
		ContentType:          p.ContentType,
		CategoryID:           p.CategoryID,
		SecondaryCategoryIDs: p.SecondaryCategoryIDs,
		Title:                p.Title,
		IsPinned:             p.IsPinned,
		Annotations:          trimmed(p.Annotations),
		UserNote:             trimmed(p.UserNote),
		IsPrivate:            p.IsPrivate,
		Passage:              p.Passage,
		RemovedPassage:       p.RemovedPassage,
		ProvisionalTitle: func(kind string, note *string, createdAt time.Time) (string, bool) {
			return ProvisionalTitle(kind, note, createdAt, s.paris)
		},
		SaysAddition: factcheck.StillSays,
		StillAsks:    factcheck.StillAsks,
	}
	if p.UserNoteBases != nil {
		note, bases := edit.UserNote.Value, make([]*string, len(*p.UserNoteBases))
		for i, base := range *p.UserNoteBases {
			bases[i] = trimmed(store.Change[string]{Set: true, Value: base}).Value
		}
		edit.RebaseNote = func(stored *string, now time.Time) *string {
			return capture.RebaseNote(stored, bases, note, capture.DayIn(now, s.paris))
		}
	}
	if p.Tags != nil {
		tags, err := NormalizeTags(*p.Tags)
		if err != nil {
			return store.Item{}, err
		}
		edit.Tags = &tags
	}
	item, err := s.store.EditItem(ctx, userID, itemID, edit)
	if errors.Is(err, store.ErrTooManyPassages) {
		return store.Item{}, &ValidationError{Field: "passage", Reason: "too many"}
	}
	if err != nil {
		return store.Item{}, err
	}
	s.logger.DebugContext(ctx, "edit item", slog.String("item_id", item.ID), slog.Any("members", members))
	return item, nil
}

// NormalizeTags returns the tags named names as the item will carry them (RG-58): each name
// normalised as the AI's tags are (naming.Tag), duplicates merged in their first order. A name
// empty or still malformed once normalised is ErrInvalidTag; more than MaxManualTags distinct
// tags is ErrTooManyTags. The count is taken after normalisation: seven names that are five
// tags are accepted. Never nil.
func NormalizeTags(names []string) ([]string, error) {
	tags := make([]string, 0, len(names))
	seen := map[string]bool{}
	for _, name := range names {
		tag := naming.Tag(name)
		if !naming.IsTag(tag) {
			return nil, ErrInvalidTag
		}
		if seen[tag] {
			continue
		}
		seen[tag] = true
		tags = append(tags, tag)
	}
	if len(tags) > MaxManualTags {
		return nil, ErrTooManyTags
	}
	return tags, nil
}

// ProvisionalTitle is the title of an item never analysed after its note changed to note, as a
// capture computes it (RG-26, edit-and-delete design D3): the first line of a note's text; the
// first line of an image's capture note, or else « Image du <day> » of its capture day createdAt
// in paris. A link's title never follows its note, nor does a note without text: false keeps
// the current title.
func ProvisionalTitle(kind string, note *string, createdAt time.Time, paris *time.Location) (string, bool) {
	switch kind {
	case capture.KindNote:
		if note == nil {
			return "", false
		}
		return capture.NoteTitle(*note), true
	case capture.KindImage:
		return capture.ImageTitle(note, createdAt, paris), true
	default:
		return "", false
	}
}

// trimmed is c without surrounding whitespace, inner whitespace kept; a blank value clears the
// member (RG-09).
func trimmed(c store.Change[string]) store.Change[string] {
	if !c.Set || c.Value == nil {
		return c
	}
	value := strings.TrimSpace(*c.Value)
	if value == "" {
		return store.Change[string]{Set: true}
	}
	return store.Change[string]{Set: true, Value: &value}
}
