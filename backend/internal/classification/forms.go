package classification

import (
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Lengths of a category's name and description at most, in code points once trimmed (RG-74), as
// the AI's envelope bounds them.
const (
	MaxNameLength        = 50
	MaxDescriptionLength = 200
)

// statusActive is the only status a user gives: accepting a proposal (RG-72).
const statusActive = "active"

// colorPattern is the pattern of a colour in api/openapi.yaml, which the generated decoder does
// not check (RG-59).
var colorPattern = regexp.MustCompile(`^#[0-9A-Fa-f]{6}$`)

// checkName returns name trimmed, its inner spaces kept (RG-09), or a *ValidationError: 1 to
// MaxNameLength characters on one line, at least one of them visible (RG-74). The normalised
// name must not be empty either: two such names would be the same one.
func checkName(name string) (string, error) {
	name = strings.TrimSpace(name)
	switch {
	case utf8.RuneCountInString(name) > MaxNameLength:
		return "", &ValidationError{Field: "name", Reason: "too long"}
	case strings.ContainsFunc(name, func(r rune) bool { return unicode.IsControl(r) || isSeparator(r) }):
		return "", &ValidationError{Field: "name", Reason: "a line break or a control character"}
	case !strings.ContainsFunc(name, isVisible) || naming.CategoryKey(name) == "":
		return "", &ValidationError{Field: "name", Reason: "blank"}
	}
	return name, nil
}

// checkDescription returns c with its value trimmed, a blank one clearing the member (RG-09,
// RG-74), or a *ValidationError: MaxDescriptionLength characters at most, no control character
// but line breaks and tabs, no separator U+2028 nor U+2029, which the référentiel, a line per
// category, would keep.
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

// isSeparator tells the two Unicode line separators, which are no control characters.
func isSeparator(r rune) bool { return r == '\u2028' || r == '\u2029' }

// isVisible tells a character that shows on its own: neither white space, nor a mark (a lone
// accent), nor a format character (a zero-width space).
func isVisible(r rune) bool {
	return unicode.IsLetter(r) || unicode.IsNumber(r) || unicode.IsPunct(r) || unicode.IsSymbol(r)
}
