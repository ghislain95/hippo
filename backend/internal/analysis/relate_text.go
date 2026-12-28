package analysis

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// namedMembers are the members of a fiche whose value says nothing without its name, as the export
// writes them; a test holds them to the schemas.
var namedMembers = map[string]string{
	"servings":     "Portions : %s",
	"prep_minutes": "Préparation : %s min",
	"cook_minutes": "Cuisson : %s min",
}

// linkMembers are the members of a fiche that are links, whole: their label names a site.
var linkMembers = map[string]bool{"url": true, "website": true, "links": true}

// comparedText is the text of a stored fiche that a comparison sends, and that checks the sentence of a
// link (related-items design D6): that of the search (SearchText) with its numbers, named, and without
// any address (RG-92). A time that the AI service did not see would pass for something the other fiche
// brings.
func comparedText(raw json.RawMessage) (string, error) {
	var lines []string
	err := fiche.Values(raw, func(at []fiche.Frame, value json.Token) {
		if len(at) == 0 || slices.ContainsFunc(at, func(f fiche.Frame) bool { return f.Object && linkMembers[f.Key] }) {
			return
		}
		var text string
		switch v := value.(type) {
		case string:
			if text = v; fiche.Unsearched(at) || strings.TrimSpace(v) == "" {
				return
			}
		case json.Number:
			text = v.String()
		default: // null; the fiches have no boolean
			return
		}
		if last := at[len(at)-1]; last.Object && namedMembers[last.Key] != "" {
			text = fmt.Sprintf(namedMembers[last.Key], text)
		}
		lines = append(lines, factcheck.WithoutAddresses(text))
	})
	if err != nil {
		return "", err
	}
	return strings.Join(lines, "\n"), nil
}
