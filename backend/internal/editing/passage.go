package editing

import (
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// The bounds of a passage, those of PassageChange in api/openapi.yaml, which the generated decoder does not
// check.
const (
	maxPassageText     = 10_000
	maxPassageQuantity = 200
	// maxHippoText is a technical bound: what Hippo wrote may be longer than what its user writes.
	maxHippoText = 50_000
)

var (
	passageIDPattern   = regexp.MustCompile(`^[0-9A-HJKMNP-TV-Z]{26}$`)
	passagePathPattern = regexp.MustCompile(`^[a-z_]+(/[0-9]{1,4}(/(body|note))?)?$`)
	passageChanges     = []string{fiche.Changed, fiche.Annotated, fiche.Added, fiche.Removed}
)

// cleanPassage returns p as it is kept (RG-164): its text without surrounding whitespace, its quantity on one
// line, none when blank, its date in UTC; or a *ValidationError. What it is about is not checked: a passage
// that this server does not know, or a fiche replaced meanwhile, loses no word.
func cleanPassage(p fiche.Passage) (*fiche.Passage, error) {
	refused := func(reason string) (*fiche.Passage, error) {
		return nil, &ValidationError{Field: "passage", Reason: reason}
	}
	switch {
	case !passageIDPattern.MatchString(p.ID):
		return refused("malformed id")
	case !slices.Contains(passageChanges, p.Change):
		return refused("unknown change")
	case !passagePathPattern.MatchString(p.Path):
		return refused("malformed path")
	case tooLong(&p.HippoText, maxHippoText), tooLong(p.HippoQuantity, maxHippoText):
		return refused("what Hippo wrote is too long")
	case p.Change == fiche.Removed && (p.Text != nil || p.Quantity != nil):
		return refused("a removal with words")
	case !strings.HasPrefix(p.Path, "ingredients/") && (p.Quantity != nil || p.HippoQuantity != nil):
		return refused("a quantity without an ingredient")
	}
	if p.AnalyzedAt = p.AnalyzedAt.UTC(); p.AnalyzedAt.Year() < 0 || p.AnalyzedAt.Year() > 9999 {
		return refused("a date that JSON cannot hold") // of an offset at the edge of the years it can
	}
	if p.Change == fiche.Removed {
		return &p, nil
	}
	if p.Text == nil {
		return refused("no text")
	}
	text := strings.TrimSpace(*p.Text)
	if text == "" || tooLong(&text, maxPassageText) {
		return refused("a text blank, or too long")
	}
	p.Text = &text
	if p.Quantity != nil {
		quantity := strings.Join(strings.Fields(*p.Quantity), " ")
		if tooLong(&quantity, maxPassageQuantity) {
			return refused("a quantity too long")
		}
		if p.Quantity = &quantity; quantity == "" {
			p.Quantity = nil
		}
	}
	return &p, nil
}

func tooLong(s *string, bound int) bool { return s != nil && utf8.RuneCountInString(*s) > bound }
