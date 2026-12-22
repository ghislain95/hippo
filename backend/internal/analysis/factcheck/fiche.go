package factcheck

import (
	"bytes"
	"encoding/json"
	"errors"
	"maps"
	"slices"
	"strings"
)

// errFiche never quotes the fiche, unlike the errors of encoding/json.
var errFiche = errors.New("factcheck: the fiche is not a JSON object")

// ficheText is a fiche as the check reads it.
type ficheText struct {
	members map[string]any // top-level members, numbers as json.Number
	text    string         // every string and number, one per line; never a member name
	prose   string         // text without the links (linkMembers)
	code    []string       // the text of every code block
	flags   bool           // it holds a true or a false, which text does not tell
}

// linkMembers are the members of a fiche that are links, by the pattern of their schema; a test holds
// them to it.
var linkMembers = map[string]bool{"url": true}

func readFiche(raw json.RawMessage) (ficheText, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var fiche ficheText
	if err := dec.Decode(&fiche.members); err != nil || fiche.members == nil {
		return ficheText{}, errFiche
	}
	var text, prose strings.Builder
	var walk func(v any)
	walk = func(v any) {
		switch v := v.(type) {
		case string:
			text.WriteString(v + "\n")
			prose.WriteString(v + "\n")
		case bool:
			fiche.flags = true
		case json.Number:
			text.WriteString(v.String() + "\n")
			prose.WriteString(v.String() + "\n")
		case []any:
			for _, entry := range v {
				walk(entry)
			}
		case map[string]any:
			for _, key := range slices.Sorted(maps.Keys(v)) { // sorted: the same result every time
				if link, ok := v[key].(string); ok && linkMembers[key] {
					text.WriteString(link + "\n")
					continue
				}
				walk(v[key])
			}
			switch code := v["code"].(type) {
			case string:
				fiche.code = append(fiche.code, code)
			case []any: // the blocks of a section, or texts alone in a member that no schema names
				for _, entry := range code {
					if block, ok := entry.(string); ok {
						fiche.code = append(fiche.code, block)
					}
				}
			}
		}
	}
	walk(fiche.members)
	fiche.text, fiche.prose = text.String(), prose.String()
	return fiche, nil
}
