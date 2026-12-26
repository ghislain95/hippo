package analysis

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"unicode"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// pathSeparator joins the names of the path of a category, root first, in the référentiel.
const pathSeparator = " › "

// maxReferentielTags is the number of tags the référentiel lists at most (RG-52,
// system-prompt.md).
const maxReferentielTags = 300

// The titles of a category in the référentiel: how many at most, and of how many characters
// (analysis-prompt-13 design D1).
const (
	shownTitles   = 3
	maxShownTitle = 100
)

// oneLine replaces the line breaks of a value written on one line of the prompt by spaces.
var oneLine = strings.NewReplacer("\r\n", " ", "\n", " ", "\r", " ")

// UserReferentiel is the référentiel of a user as the requests carry it.
type UserReferentiel struct {
	Text string
	// ShownItems are the ids of the items whose titles Text holds: each is read again just before a
	// send, since it may have become private (RG-12, analysis-prompt-13 design D2).
	ShownItems []string
}

// LoadReferentiel reads the content types, the categories, their items and the tags of userID and
// returns their référentiel, with the titles of some items when titles is set. It is built once per
// batch, so that every request of the batch carries the same bytes (RG-52, prompt cache).
func LoadReferentiel(ctx context.Context, catalog Catalog, userID string, titles bool) (UserReferentiel, error) {
	types, err := catalog.ContentTypes(ctx)
	if err != nil {
		return UserReferentiel{}, fmt.Errorf("build référentiel: %w", err)
	}
	categories, err := catalog.Categories(ctx, userID)
	if err != nil {
		return UserReferentiel{}, fmt.Errorf("build référentiel: %w", err)
	}
	filed, err := catalog.FiledItems(ctx, userID, shownTitles)
	if err != nil {
		return UserReferentiel{}, fmt.Errorf("build référentiel: %w", err)
	}
	var shown []string
	for id, items := range filed {
		if !titles {
			filed[id] = store.FiledItems{Count: items.Count}
			continue
		}
		for _, item := range items.Shown {
			shown = append(shown, item.ID)
		}
	}
	// Only tags carried by a public, non-deleted item: a tag of a private item never reaches
	// the AI (RG-12, decision 5 of apply-batch-results).
	tags, err := catalog.ReferentielTags(ctx, userID, maxReferentielTags)
	if err != nil {
		return UserReferentiel{}, fmt.Errorf("build référentiel: %w", err)
	}
	return UserReferentiel{Text: Referentiel(types, categories, filed, tags), ShownItems: shown}, nil
}

// Referentiel writes the <referentiel> block of the system prompt (docs/prompt/system-prompt.md,
// RG-52) from the types and the categories that are not deleted, the items filed in each category by
// its id, and the tags in their order:
//
//   - <types>: one line per type by id: "key | name | status | description" for a type the user
//     described, else "key | name", " | proposed" added for a proposed type. The reason of a
//     proposal is never written: it speaks of an item that may be private since (RG-12);
//   - <categories>: one "id | path | status | number of items | description" line per category, the
//     roots by id, each category followed by all those below it, by id within a parent, at any depth
//     (RG-51); the path joins every name from the root down with " › "; a line without description
//     ends with "|". Below it, one "  - title" line per item it shows (titleLine). A category no
//     listed root reaches (its parent is deleted, or a loop) is not listed;
//   - <tags>: one line of the tag names joined by ", ", in the order given (most carried first,
//     then by name: store.ReferentielTags); an empty block when there is none.
//
// A line break inside a name or a description becomes a space: one entry stays one line. The
// text ends with </referentiel>, without a line break.
func Referentiel(types []store.ContentType, categories []store.Category, filed map[int64]store.FiledItems, tags []string) string {
	var b strings.Builder
	b.WriteString("<referentiel>\n<types>\n")
	for _, t := range slices.SortedFunc(slices.Values(types), func(x, y store.ContentType) int { return cmp.Compare(x.ID, y.ID) }) {
		writeType(&b, t)
	}
	b.WriteString("</types>\n<categories>\n")
	writeCategories(&b, categories, filed)
	b.WriteString("</categories>\n<tags>\n")
	if len(tags) > 0 {
		for i, tag := range tags {
			if i > 0 {
				b.WriteString(", ")
			}
			b.WriteString(oneLine.Replace(tag))
		}
		b.WriteByte('\n')
	}
	b.WriteString("</tags>\n</referentiel>")
	return b.String()
}

// writeType writes the line of t. A type without description keeps the line it had before a type
// could have one, so that the request of a user who describes none is unchanged, byte for byte
// (content-type-create design D6).
func writeType(b *strings.Builder, t store.ContentType) {
	b.WriteString(oneLine.Replace(t.Key))
	b.WriteString(" | ")
	b.WriteString(oneLine.Replace(t.Name))
	if description := descriptionLine(t.Description); description != "" {
		b.WriteString(" | ")
		b.WriteString(t.Status)
		b.WriteString(" | ")
		b.WriteString(description)
	} else if t.Status == "proposed" {
		b.WriteString(" | proposed")
	}
	b.WriteByte('\n')
}

// descriptionLine is a description on one line, trimmed; empty when there is none.
func descriptionLine(description *string) string {
	if description == nil {
		return ""
	}
	return strings.TrimSpace(oneLine.Replace(*description))
}

// titleLine is the title of an item as data of the system block: it comes from a page, so its line
// breaks and control characters become spaces, a < cannot open nor close a tag, nor a name say a choice of
// the user (withoutChoices), and it is cut.
func titleLine(title string) string {
	title = strings.Map(func(r rune) rune {
		switch {
		case r == '<':
			return '‹'
		case unicode.IsControl(r), r == '\u2028', r == '\u2029': // the line and paragraph separators
			return ' '
		}
		return r
	}, oneLine.Replace(title))
	title = withoutChoices(strings.TrimSpace(title))
	if runes := []rune(title); len(runes) > maxShownTitle {
		return string(runes[:maxShownTitle])
	}
	return title
}

// numberOfItems is n items in words: « 0 élément », « 1 élément », « 2 éléments ».
func numberOfItems(n int) string {
	if n < 2 {
		return strconv.Itoa(n) + " élément"
	}
	return strconv.Itoa(n) + " éléments"
}

// writeCategories writes the line of each category reached from a root, each parent before those
// under it, by id within a parent. A category has one parent, so a walk from the roots writes it
// once and ends.
func writeCategories(b *strings.Builder, categories []store.Category, filed map[int64]store.FiledItems) {
	var roots []store.Category
	under := map[int64][]store.Category{}
	for _, c := range slices.SortedFunc(slices.Values(categories), func(x, y store.Category) int { return cmp.Compare(x.ID, y.ID) }) {
		if c.ParentID == nil {
			roots = append(roots, c)
		} else {
			under[*c.ParentID] = append(under[*c.ParentID], c)
		}
	}
	var write func(siblings []store.Category, prefix string)
	write = func(siblings []store.Category, prefix string) {
		for _, c := range siblings {
			path := prefix + oneLine.Replace(c.Name)
			writeCategory(b, c, path, filed[c.ID])
			write(under[c.ID], path+pathSeparator)
		}
	}
	write(roots, "")
}

func writeCategory(b *strings.Builder, c store.Category, path string, filed store.FiledItems) {
	b.WriteString(strconv.FormatInt(c.ID, 10))
	b.WriteString(" | ")
	b.WriteString(path)
	b.WriteString(" | ")
	b.WriteString(c.Status)
	b.WriteString(" | ")
	b.WriteString(numberOfItems(filed.Count))
	b.WriteString(" |")
	if description := descriptionLine(c.Description); description != "" {
		b.WriteByte(' ')
		b.WriteString(description)
	}
	b.WriteByte('\n')
	for _, item := range filed.Shown {
		b.WriteString("  - ")
		b.WriteString(titleLine(item.Title))
		b.WriteByte('\n')
	}
}
