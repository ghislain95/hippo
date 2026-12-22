package classification

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Lengths of a category's name at most, in code points once trimmed (RG-74), as the AI's envelope
// bounds it, of the description of a category or a content type (RG-72, RG-74), and of a content
// type's name (RG-72).
const (
	MaxNameLength        = 50
	MaxDescriptionLength = 200
	MaxTypeNameLength    = 40
)

// statusActive is the only status a user gives: accepting a proposal (RG-72).
const statusActive = "active"

// colorPattern is the pattern of a colour in api/openapi.yaml, which the generated decoder does
// not check (RG-59).
var colorPattern = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)

// contentTypeKeyPattern is the pattern of ContentTypeKey in api/openapi.yaml, which the generated
// decoder does not check.
var contentTypeKeyPattern = regexp.MustCompile(`^[a-z][a-z0-9_]{1,30}$`)

// checkName returns name trimmed, its inner spaces kept (RG-09), or a *ValidationError: 1 to
// maxLength characters on one line, at least one of them visible (RG-72, RG-74). The normalised
// name must not be empty either: two such names would be the same one.
func checkName(name string, maxLength int) (string, error) {
	name = strings.TrimSpace(name)
	switch {
	case utf8.RuneCountInString(name) > maxLength:
		return "", &ValidationError{Field: "name", Reason: "too long"}
	case strings.ContainsFunc(name, func(r rune) bool { return unicode.IsControl(r) || isSeparator(r) }):
		return "", &ValidationError{Field: "name", Reason: "a line break or a control character"}
	case !strings.ContainsFunc(name, isVisible) || naming.CategoryKey(name) == "":
		return "", &ValidationError{Field: "name", Reason: "blank"}
	}
	return name, nil
}

// checkDescription returns c, the description of a category or a content type, with its value
// trimmed, a blank one clearing the member (RG-09, RG-72, RG-74), or a *ValidationError:
// MaxDescriptionLength characters at most, no control character but line breaks and tabs, no
// separator U+2028 nor U+2029, which the référentiel, a line per category and per type, would keep.
func checkDescription(c store.Change[string]) (store.Change[string], error) {
	if !c.Set || c.Value == nil {
		return c, nil
	}
	value := strings.TrimSpace(*c.Value)
	switch {
	case value == "":
		return store.Change[string]{Set: true}, nil
	case utf8.RuneCountInString(value) > MaxDescriptionLength:
		return c, &ValidationError{Field: "description", Reason: "too long"}
	case strings.ContainsFunc(value, func(r rune) bool {
		return isSeparator(r) || (unicode.IsControl(r) && r != '\n' && r != '\r' && r != '\t')
	}):
		return c, &ValidationError{Field: "description", Reason: "a control character"}
	}
	return store.Change[string]{Set: true, Value: &value}, nil
}

// checkColor returns c with its colour in upper case, or a *ValidationError unless it is # and
// six hexadecimal digits (RG-59).
func checkColor(c store.Change[string]) (store.Change[string], error) {
	if !c.Set || c.Value == nil {
		return c, nil
	}
	if !colorPattern.MatchString(*c.Value) {
		return c, &ValidationError{Field: "color", Reason: "not # and six hexadecimal digits"}
	}
	value := strings.ToUpper(*c.Value)
	return store.Change[string]{Set: true, Value: &value}, nil
}

// checkMergeTarget fails with a *ValidationError for a target no category has: a missing
// target_id decodes to 0.
func checkMergeTarget(targetID int64) error {
	if targetID < 1 {
		return &ValidationError{Field: "target_id", Reason: "missing or below 1"}
	}
	return nil
}

// checkArrangement fails with a *ValidationError unless a holds a list at least, nil being an absent
// one, its ids are from 1, no category is moved twice, no siblings are ordered twice, and each order
// lists one category at least, each once (category-order design D3).
func checkArrangement(a store.CategoryArrangement) error {
	if a.Moves == nil && a.Orders == nil {
		return &ValidationError{Field: "body", Reason: "no member"}
	}
	moved := map[int64]bool{}
	for _, move := range a.Moves {
		switch {
		case move.ID < 1:
			return &ValidationError{Field: "category_id", Reason: "missing or below 1"}
		case move.ParentID != nil && *move.ParentID < 1:
			return &ValidationError{Field: "parent_id", Reason: "below 1"}
		case moved[move.ID]:
			return &ValidationError{Field: "moves", Reason: "a category moved twice"}
		}
		moved[move.ID] = true
	}
	ordered := map[int64]bool{}
	for _, order := range a.Orders {
		var parent int64 // 0 for the roots: no category has this id
		if order.ParentID != nil {
			if parent = *order.ParentID; parent < 1 {
				return &ValidationError{Field: "parent_id", Reason: "below 1"}
			}
		}
		if ordered[parent] {
			return &ValidationError{Field: "orders", Reason: "siblings ordered twice"}
		}
		ordered[parent] = true
		if err := checkOrder(order.IDs); err != nil {
			return err
		}
	}
	return nil
}

// checkOrder fails with a *ValidationError unless ids holds one id at least, each from 1 and once.
func checkOrder(ids []int64) error {
	if len(ids) == 0 {
		return &ValidationError{Field: "category_ids", Reason: "empty"}
	}
	listed := make(map[int64]bool, len(ids))
	for _, id := range ids {
		switch {
		case id < 1:
			return &ValidationError{Field: "category_ids", Reason: "an id below 1"}
		case listed[id]:
			return &ValidationError{Field: "category_ids", Reason: "a category twice"}
		}
		listed[id] = true
	}
	return nil
}

// checkTypeKey fails with a *ValidationError naming field for a key outside the pattern of
// ContentTypeKey.
func checkTypeKey(field, key string) error {
	if !contentTypeKeyPattern.MatchString(key) {
		return &ValidationError{Field: field, Reason: "not a content type key"}
	}
	return nil
}

// checkTagName returns name normalised as a tag of the AI is (naming.Tag, RG-58), or
// ErrInvalidTag when it is empty or keeps another character than lower-case letters, digits and
// dashes.
func checkTagName(name string) (string, error) {
	tag := naming.Tag(name)
	if !naming.IsTag(tag) {
		return "", ErrInvalidTag
	}
	return tag, nil
}

// isSeparator tells the two Unicode line separators, which are no control characters.
func isSeparator(r rune) bool { return r == '\u2028' || r == '\u2029' }

// isVisible tells a character that shows on its own: neither white space, nor a mark (a lone
// accent), nor a format character (a zero-width space).
func isVisible(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsPunct(r) || unicode.IsSymbol(r)
}
