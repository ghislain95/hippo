package schema

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"unicode/utf8"
)

// This file moves a useful member that the model wrote in the wrong place to the free sections of the
// fiche (RG-35, RG-103, free-sections design D15).

// extraSections is the member of the free sections in a fiche.
const extraSections = "extra_sections"

// Bounds of the free sections. The schema only says the number, so that a model that writes five is not
// rejected for it; Repair never goes over it.
const (
	maxExtraSections = 4
	maxHeading       = 120 // in characters
)

// sectionHeadings are the members of a fiche that another type may keep as a free section, with the
// heading that tells what they are. A member whose sections have their own headings has none here. The
// others do not stand alone as a text: a figure, a city, the steps, the main text of a type.
var sectionHeadings = map[string]string{
	"key_points":      "Points clés",
	"pitfalls":        "Pièges",
	"summary":         "En bref",
	"tldr":            "En bref",
	"warnings":        "Attention",
	"tips":            "Astuces",
	"key_changes":     "Ce qui change",
	"practical_info":  "Infos pratiques",
	"prerequisites":   "Prérequis",
	"troubleshooting": "Dépannage",
	"use_cases":       "Cas d'usage",
	"when_to_use":     "Quand l'utiliser",
	"details":         "",
	"sections":        "",
}

// section is a free section as it is compared and bounded; raw is what is stored.
type section struct {
	heading string
	raw     json.RawMessage
}

// sectionsOf returns the free sections that m, a member of no use where it stands, becomes; none when its
// name is not in sectionHeadings or its value is neither a text, nor texts, nor sections. Texts go under
// the heading of the member, one a line, as the app and the export show the lines of a section. Every
// text is kept word for word.
func sectionsOf(m member) ([]section, error) {
	heading, known := sectionHeadings[m.key]
	if !known {
		return nil, nil
	}
	var entries []json.RawMessage // decoded into a new slice: Unmarshal writes over the entries of another
	if list := bytes.HasPrefix(m.value, []byte("[")); !list {
		entries = append(entries, m.value)
	} else if err := json.Unmarshal(m.value, &entries); err != nil {
		return nil, err
	}
	var (
		texts    []string
		sections []section
	)
	for _, entry := range entries {
		var text string
		switch {
		case bytes.HasPrefix(entry, []byte(`"`)):
			if err := json.Unmarshal(entry, &text); err != nil {
				return nil, err
			}
			if strings.TrimSpace(text) != "" {
				texts = append(texts, text)
			}
		case bytes.HasPrefix(entry, []byte("{")) && len(m.value) > len(entry):
			s, ok, err := readSection(entry)
			if err != nil || !ok {
				return nil, err
			}
			sections = append(sections, s)
		default:
			return nil, nil
		}
	}
	if len(sections) > 0 {
		if len(texts) > 0 {
			return nil, nil
		}
		return sections, nil
	}
	body := strings.Join(texts, "\n")
	if heading == "" || len(strings.Fields(body)) < 2 { // « none » or « ignore » would make a section
		return nil, nil
	}
	raw, err := encode(struct {
		Heading string `json:"heading"`
		Body    string `json:"body"`
	}{heading, body})
	return []section{{heading: heading, raw: raw}}, err
}

// readSection reads raw, an object, as a section with a heading and a text; false when it is none. Its
// code is left to Validate.
func readSection(raw json.RawMessage) (section, bool, error) {
	members, err := readMembers(raw)
	if err != nil {
		return section{}, false, err
	}
	texts := map[string]string{}
	for _, m := range members {
		var text string
		switch m.key {
		case "code":
			continue
		case "heading", "body":
			if !bytes.HasPrefix(m.value, []byte(`"`)) {
				return section{}, false, nil
			}
			if err := json.Unmarshal(m.value, &text); err != nil {
				return section{}, false, err
			}
			texts[m.key] = strings.TrimSpace(text)
		default:
			return section{}, false, nil
		}
	}
	heading := texts["heading"]
	return section{heading: heading, raw: raw}, heading != "" && texts["body"] != "", nil
}

// withSections returns fiche, whose schema is nodes, with the members moved at the end of its free
// sections, in their order; false when one of them cannot be moved, or when the fiche would have more
// than maxExtraSections, a heading over maxHeading or twice the same: all of them move, or none.
func (t *tree) withSections(nodes []*node, fiche, moved []member) ([]member, bool, error) {
	schema := property(nodes, extraSections)
	if len(schema) == 0 {
		return nil, false, nil // tech_article and generic have sections of their own
	}
	var raws []json.RawMessage
	at := slices.IndexFunc(fiche, func(m member) bool { return m.key == extraSections })
	if at >= 0 {
		if !bytes.HasPrefix(fiche[at].value, []byte("[")) {
			return nil, false, nil // for Validate
		}
		if err := json.Unmarshal(fiche[at].value, &raws); err != nil {
			return nil, false, err
		}
	}
	headings := make([]string, 0, maxExtraSections)
	for _, raw := range raws {
		if !bytes.HasPrefix(raw, []byte("{")) {
			return nil, false, nil // for Validate
		}
		s, ok, err := readSection(raw)
		if err != nil || !ok {
			return nil, false, err
		}
		headings = append(headings, s.heading)
	}
	for _, m := range moved {
		sections, err := sectionsOf(m)
		if err != nil || len(sections) == 0 {
			return nil, false, err
		}
		for _, s := range sections {
			if utf8.RuneCountInString(s.heading) > maxHeading || len(raws) == maxExtraSections ||
				slices.ContainsFunc(headings, func(of string) bool { return strings.EqualFold(of, s.heading) }) {
				return nil, false, nil
			}
			headings, raws = append(headings, s.heading), append(raws, s.raw)
		}
	}
	// The sections that the model wrote elsewhere were not repaired there: their empty caption is null.
	value, _, err := t.repair(joinArray(raws), schema, below)
	if err != nil {
		return nil, false, err
	}
	fiche = slices.Clone(fiche)
	if at < 0 {
		return append(fiche, member{key: extraSections, value: value}), true, nil
	}
	fiche[at].value = value
	return fiche, true, nil
}
