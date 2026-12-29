package export

import (
	"bytes"
	"encoding/json"
	"slices"
	"strconv"
	"strings"
)

// The structs below decode a stored fiche by its own template (design D5), at any x-schema-version of
// docs/prompt/schemas/fiches/ that the database may hold: version 2 only adds the free sections, which
// a fiche of version 1 lacks. A change of a fiche schema must change them, and the golden
// files of testdata/fiches/ (docs/prompt/README.md, « Modifier un schéma »).

type ficheCode struct {
	Language string  `json:"language"`
	Code     string  `json:"code"`
	Caption  *string `json:"caption"`
}

type ficheSection struct {
	Heading string      `json:"heading"`
	Body    string      `json:"body"`
	Code    []ficheCode `json:"code"`
}

type ficheLink struct {
	Label string `json:"label"`
	URL   string `json:"url"`
}

type techArticleFiche struct {
	Template   string         `json:"template"`
	TLDR       string         `json:"tldr"`
	KeyChanges []string       `json:"key_changes"`
	Details    []ficheSection `json:"details"`
	Versions   []struct {
		Name    string `json:"name"`
		Version string `json:"version"`
	} `json:"versions"`
	Pitfalls []string    `json:"pitfalls"`
	Links    []ficheLink `json:"links"`
}

type tutorialFiche struct {
	Template      string   `json:"template"`
	Goal          string   `json:"goal"`
	Prerequisites []string `json:"prerequisites"`
	Steps         []struct {
		Title string      `json:"title"`
		Body  string      `json:"body"`
		Code  []ficheCode `json:"code"`
	} `json:"steps"`
	ExpectedResult  *string        `json:"expected_result"`
	Troubleshooting []string       `json:"troubleshooting"`
	ExtraSections   []ficheSection `json:"extra_sections"`
}

type tipFiche struct {
	Template      string         `json:"template"`
	Tip           string         `json:"tip"`
	Steps         []string       `json:"steps"`
	Materials     []string       `json:"materials"`
	Warnings      []string       `json:"warnings"`
	ExtraSections []ficheSection `json:"extra_sections"`
}

type recipeFiche struct {
	Template      string             `json:"template"`
	Servings      *string            `json:"servings"`
	PrepMinutes   *int64             `json:"prep_minutes"`
	CookMinutes   *int64             `json:"cook_minutes"`
	Ingredients   []recipeIngredient `json:"ingredients"`
	Steps         []string           `json:"steps"`
	Tips          []string           `json:"tips"`
	ExtraSections []ficheSection     `json:"extra_sections"`
}

type recipeIngredient struct {
	Name     string  `json:"name"`
	Quantity *string `json:"quantity"`
	Group    *string `json:"group"`
	Note     *string `json:"note"`
}

// otherIngredients heads a run of ingredients without group in a recipe that has groups.
const otherIngredients = "Autres ingrédients"

// groupOf returns the group of an ingredient, false without one (null or blank).
func groupOf(ing recipeIngredient) (string, bool) {
	if ing.Group == nil || strings.TrimSpace(*ing.Group) == "" {
		return "", false
	}
	return *ing.Group, true
}

type placeFiche struct {
	Template      string         `json:"template"`
	Name          string         `json:"name"`
	PlaceKind     string         `json:"place_kind"`
	City          *string        `json:"city"`
	Address       *string        `json:"address"`
	WhatToDo      string         `json:"what_to_do"`
	PracticalInfo []string       `json:"practical_info"`
	BestTime      *string        `json:"best_time"`
	Website       *ficheLink     `json:"website"`
	MapsQuery     string         `json:"maps_query"`
	ExtraSections []ficheSection `json:"extra_sections"`
}

type resourceFiche struct {
	Template     string   `json:"template"`
	Name         string   `json:"name"`
	WhatItIs     string   `json:"what_it_is"`
	UseCases     []string `json:"use_cases"`
	WhenToUse    *string  `json:"when_to_use"`
	URL          *string  `json:"url"`
	Pricing      *string  `json:"pricing"`
	Alternatives []struct {
		Name string  `json:"name"`
		Note *string `json:"note"`
	} `json:"alternatives"`
	ExtraSections []ficheSection `json:"extra_sections"`
}

type noteFiche struct {
	Template      string         `json:"template"`
	Idea          string         `json:"idea"`
	KeyPoints     []string       `json:"key_points"`
	Leads         []string       `json:"leads"`
	ExtraSections []ficheSection `json:"extra_sections"`
}

type genericFiche struct {
	Template  string         `json:"template"`
	Summary   string         `json:"summary"`
	Sections  []ficheSection `json:"sections"`
	KeyPoints []string       `json:"key_points"`
}

// renderFiche returns the Markdown parts of a stored fiche, rendered by its own template, never
// by the item's current content type (RG-60, design D5), and true. A fiche of a template the
// generator does not know, or that does not decode into it (a member it does not know
// included), is a fenced json block of its raw JSON, so that nothing is lost, and false.
func renderFiche(raw json.RawMessage) ([]string, bool) {
	var head struct {
		Template string `json:"template"`
	}
	if err := json.Unmarshal(raw, &head); err != nil {
		return jsonBlock(raw), false
	}
	var (
		parts []string
		err   error
	)
	switch head.Template {
	case "tech_article":
		parts, err = render(raw, techArticle)
	case "tutorial":
		parts, err = render(raw, tutorial)
	case "tip":
		parts, err = render(raw, tip)
	case "recipe":
		parts, err = render(raw, recipe)
	case "place":
		parts, err = render(raw, place)
	case "resource":
		parts, err = render(raw, resource)
	case "note":
		parts, err = render(raw, note)
	case "generic":
		parts, err = render(raw, generic)
	default:
		return jsonBlock(raw), false
	}
	if err != nil {
		return jsonBlock(raw), false
	}
	return parts, true
}

// RenderFiche returns the Markdown of a stored fiche as an exported file holds it. The report of
// the prompt eval set uses it (internal/promptev): its reader scores the fiches as they read.
func RenderFiche(raw json.RawMessage) string {
	parts, _ := renderFiche(raw)
	return joinParts(parts)
}

// render decodes raw strictly into F and renders it.
func render[F any](raw json.RawMessage, write func(F) []string) ([]string, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	var f F
	if err := dec.Decode(&f); err != nil {
		return nil, err
	}
	return write(f), nil
}

// jsonBlock is the raw JSON of a fiche in a fenced json block, indented when it is valid.
func jsonBlock(raw json.RawMessage) []string {
	var indented bytes.Buffer
	text := string(raw)
	if err := json.Indent(&indented, raw, "", "  "); err == nil {
		text = indented.String()
	}
	return codeBlock("json", text, nil)
}

// labelled returns the label and its content, or nothing when the content is empty (RG-42).
func labelled(label, content string) []string {
	if content == "" {
		return nil
	}
	return []string{"## " + label, content}
}

func optionalParagraph(label string, s *string) []string {
	if s == nil {
		return nil
	}
	return labelled(label, paragraph(*s))
}

// sectionParts renders a section, or a step, under its own heading: its body, then its code
// blocks.
func sectionParts(heading, body string, code []ficheCode) []string {
	parts := []string{heading, paragraph(body)}
	for _, block := range code {
		parts = append(parts, codeBlock(block.Language, block.Code, block.Caption)...)
	}
	return parts
}

// field is a bullet "**Label** : value", nil without a value.
func field(label string, value *string) entry {
	if value == nil {
		return nil
	}
	if strings.TrimSpace(*value) == "" {
		return nil
	}
	e := entry(aiLinesAfter(strings.TrimSpace(*value)))
	e[0] = "**" + label + "** : " + e[0]
	return e
}

func minutes(n *int64) *string {
	if n == nil {
		return nil
	}
	s := strconv.FormatInt(*n, 10) + " min"
	return &s
}

// isEmptied tells whether nothing is left of a section or a step but its title: its user removed its text, which
// the schemas never let Hippo leave empty, and it has no code.
func isEmptied(body string, code []ficheCode) bool {
	return strings.TrimSpace(body) == "" && len(code) == 0
}

// sectionsParts renders each section of a list under its own level-2 heading. The free sections of a
// fiche (RG-103) close its template this way. One that its user emptied is left out.
func sectionsParts(sections []ficheSection) []string {
	var parts []string
	for _, s := range sections {
		if isEmptied(s.Body, s.Code) {
			continue
		}
		parts = append(parts, sectionParts("## "+aiHeading(s.Heading), s.Body, s.Code)...)
	}
	return parts
}

func techArticle(f techArticleFiche) []string {
	parts := labelled("En bref", paragraph(f.TLDR))
	parts = append(parts, labelled("Ce qui change", bulletList(f.KeyChanges))...)
	parts = append(parts, sectionsParts(f.Details)...)
	versions := make([]entry, 0, len(f.Versions))
	for _, v := range f.Versions {
		versions = append(versions, entry{aiLine(v.Name) + " " + aiInline(v.Version)})
	}
	parts = append(parts, labelled("Versions", list(versions, bullet))...)
	parts = append(parts, labelled("Pièges", bulletList(f.Pitfalls))...)
	links := make([]entry, 0, len(f.Links))
	for _, l := range f.Links {
		links = append(links, entry{link(l.Label, l.URL)})
	}
	return append(parts, labelled("Liens", list(links, bullet))...)
}

func tutorial(f tutorialFiche) []string {
	parts := labelled("Objectif", paragraph(f.Goal))
	parts = append(parts, labelled("Prérequis", bulletList(f.Prerequisites))...)
	var steps []string
	n := 0
	for _, s := range f.Steps {
		if isEmptied(s.Body, s.Code) {
			continue
		}
		n++
		steps = append(steps, sectionParts("### "+strconv.Itoa(n)+". "+aiHeading(s.Title), s.Body, s.Code)...)
	}
	if n > 0 {
		parts = append(append(parts, "## Étapes"), steps...)
	}
	parts = append(parts, optionalParagraph("Résultat attendu", f.ExpectedResult)...)
	parts = append(parts, labelled("Dépannage", bulletList(f.Troubleshooting))...)
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func tip(f tipFiche) []string {
	parts := labelled("Astuce", paragraph(f.Tip))
	parts = append(parts, labelled("Étapes", numberedList(f.Steps))...)
	parts = append(parts, labelled("Matériel", bulletList(f.Materials))...)
	parts = append(parts, labelled("Précautions", bulletList(f.Warnings))...)
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func recipe(f recipeFiche) []string {
	parts := []string{list([]entry{
		field("Portions", f.Servings), field("Préparation", minutes(f.PrepMinutes)), field("Cuisson", minutes(f.CookMinutes)),
	}, bullet)}
	if len(f.Ingredients) > 0 {
		parts = append(parts, "## Ingrédients")
		// Each run of consecutive ingredients of the same group goes under the group's heading.
		// Once the recipe has a group, a run without one gets its own heading too, so that it
		// is not read as part of the group above it (decided on 7 December 2026).
		grouped := slices.ContainsFunc(f.Ingredients, func(ing recipeIngredient) bool {
			_, ok := groupOf(ing)
			return ok
		})
		var (
			run     []entry
			current string
			inGroup bool
		)
		flush := func() {
			if len(run) > 0 {
				parts = append(parts, checklist(run))
			}
			run = nil
		}
		for i, ing := range f.Ingredients {
			name, ok := groupOf(ing)
			if i == 0 || ok != inGroup || name != current {
				flush()
				current, inGroup = name, ok
				switch {
				case ok:
					parts = append(parts, "### "+aiHeading(name))
				case grouped:
					parts = append(parts, "### "+otherIngredients)
				}
			}
			text := aiLine(ing.Name)
			if ing.Quantity != nil && strings.TrimSpace(*ing.Quantity) != "" {
				text = aiLine(*ing.Quantity) + " " + aiInline(ing.Name)
			}
			if ing.Note != nil && strings.TrimSpace(*ing.Note) != "" {
				text += " (" + aiInline(*ing.Note) + ")"
			}
			run = append(run, entry{text})
		}
		flush()
	}
	parts = append(parts, labelled("Étapes", numberedList(f.Steps))...)
	parts = append(parts, labelled("Conseils", bulletList(f.Tips))...)
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func place(f placeFiche) []string {
	parts := []string{list([]entry{
		field("Lieu", &f.Name), field("Type de lieu", &f.PlaceKind), field("Ville", f.City), field("Adresse", f.Address),
	}, bullet)}
	if strings.TrimSpace(f.MapsQuery) != "" {
		parts = append(parts, mapsLink(f.MapsQuery))
	}
	parts = append(parts, labelled("À faire", paragraph(f.WhatToDo))...)
	parts = append(parts, labelled("Infos pratiques", bulletList(f.PracticalInfo))...)
	parts = append(parts, optionalParagraph("Meilleur moment", f.BestTime)...)
	if f.Website != nil {
		parts = append(parts, labelled("Site", link(f.Website.Label, f.Website.URL))...)
	}
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func resource(f resourceFiche) []string {
	var url entry
	if f.URL != nil && strings.TrimSpace(*f.URL) != "" {
		url = entry{"**Lien** : " + link(*f.URL, *f.URL)}
	}
	parts := []string{list([]entry{field("Nom", &f.Name), url, field("Prix ou licence", f.Pricing)}, bullet)}
	parts = append(parts, labelled("C'est quoi", paragraph(f.WhatItIs))...)
	parts = append(parts, labelled("Cas d'usage", bulletList(f.UseCases))...)
	parts = append(parts, optionalParagraph("Quand l'utiliser", f.WhenToUse)...)
	alternatives := make([]entry, 0, len(f.Alternatives))
	for _, a := range f.Alternatives {
		e := entry{"**" + aiLine(a.Name) + "**"}
		if a.Note != nil {
			if strings.TrimSpace(*a.Note) != "" {
				note := aiLinesAfter(strings.TrimSpace(*a.Note))
				e = append(entry{e[0] + " : " + note[0]}, note[1:]...)
			}
		}
		alternatives = append(alternatives, e)
	}
	parts = append(parts, labelled("Alternatives", list(alternatives, bullet))...)
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func note(f noteFiche) []string {
	parts := labelled("L'idée", paragraph(f.Idea))
	parts = append(parts, labelled("Points clés", bulletList(f.KeyPoints))...)
	parts = append(parts, labelled("Pistes", bulletList(f.Leads))...)
	return append(parts, sectionsParts(f.ExtraSections)...)
}

func generic(f genericFiche) []string {
	parts := labelled("En bref", paragraph(f.Summary))
	parts = append(parts, sectionsParts(f.Sections)...)
	return append(parts, labelled("Points clés", bulletList(f.KeyPoints))...)
}
