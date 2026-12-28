// Package fiche reads a stored fiche (docs/prompt/schemas/fiches), the one Hippo wrote, and lays on it what
// its user changed, annotated, added and removed (RG-164, ADR-0062): its flat text, its members in their
// order, and the fiche shown. It is pure and a leaf: it knows neither the database, the AI nor any other
// package of Hippo (depguard rule fiche-is-a-leaf).
//
// Two versions of a fiche exist, and each reader chooses: the one of Hippo for what leaves for an AI service
// or the web, the one of Show for what is shown, searched and exported (RG-12).
package fiche

import (
	"strings"
	"time"
)

// What the user did to a passage (Passage.Change).
const (
	Changed   = "changed"
	Annotated = "annotated"
	Added     = "added"
	Removed   = "removed"
)

// Passage is one thing the user did to one passage of a fiche, as items.passages holds it (fiche-passages
// design D1).
type Passage struct {
	ID     string `json:"id"` // a ULID chosen by the iPhone
	Change string `json:"change"`
	// AnalyzedAt and Path are the analysis and the place it was written on: steps/3, details/0/body, tldr.
	AnalyzedAt time.Time `json:"analyzed_at"`
	Path       string    `json:"path"`
	// HippoText is what Hippo had written there, the name of an ingredient, whose quantity is HippoQuantity;
	// for Added, the passage it comes after.
	HippoText     string  `json:"hippo_text"`
	HippoQuantity *string `json:"hippo_quantity"`
	// Text and Quantity are the words of the user, nil for Removed.
	Text     *string `json:"text"`
	Quantity *string `json:"quantity"`
}

// Same tells whether p and q are the same record, word for word.
func (p Passage) Same(q Passage) bool {
	return p.ID == q.ID && p.Change == q.Change && p.AnalyzedAt.Equal(q.AnalyzedAt) && p.Path == q.Path &&
		p.HippoText == q.HippoText && equal(p.HippoQuantity, q.HippoQuantity) && equal(p.Text, q.Text) && equal(p.Quantity, q.Quantity)
}

// SaysHippo tells whether p changes a passage into what Hippo wrote there, the edges aside: the text of a
// user is trimmed, that of Hippo may not be.
func (p Passage) SaysHippo() bool {
	return p.Change == Changed && strings.TrimSpace(value(p.Text)) == strings.TrimSpace(p.HippoText) &&
		strings.TrimSpace(value(p.Quantity)) == strings.TrimSpace(value(p.HippoQuantity))
}

// words are what Hippo wrote in a passage. An ingredient without a quantity has an empty one.
type words struct{ text, quantity string }

func (p Passage) hippo() words { return words{p.HippoText, value(p.HippoQuantity)} }

func value(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func equal(a, b *string) bool {
	if a == nil || b == nil {
		return a == b
	}
	return *a == *b
}

// kind is where the passages of a member of a fiche are.
type kind int

const (
	single      kind = iota // the member is one text
	list                    // each entry is one
	within                  // each entry is an object, that holds one in its member inner
	ingredients             // each entry is one of two fields, its name and its quantity
)

// field is a member of a fiche that holds passages.
type field struct {
	member   string
	kind     kind
	inner    string // of within
	nullable bool   // its schema lets the text be null
}

func one(member string) field       { return field{member: member} }
func oneOrNull(member string) field { return field{member: member, nullable: true} }
func entries(member string) field   { return field{member: member, kind: list} }
func bodies(member string) field    { return field{member: member, kind: within, inner: "body"} }
func (f field) named(m string) bool { return f.member == m }
func (f field) holds(path string) bool { // whether path is a passage of f, whatever its index
	parts := strings.Split(path, "/")
	switch {
	case !f.named(parts[0]):
		return false
	case f.kind == single:
		return len(parts) == 1
	case len(parts) < 2 || parts[1] == "" || strings.Trim(parts[1], "0123456789") != "":
		return false
	case f.kind == within:
		return len(parts) == 3 && parts[2] == f.inner
	default:
		return len(parts) == 2
	}
}

// passagesOf are the passages of each template (design D2): a value of prose, whole. Neither the headings,
// the code, the links nor the facts are.
func passagesOf(template string) []field {
	switch template {
	case "tech_article":
		return []field{one("tldr"), entries("key_changes"), bodies("details"), entries("pitfalls")}
	case "tutorial":
		return []field{
			one("goal"), entries("prerequisites"), bodies("steps"), oneOrNull("expected_result"), entries("troubleshooting"), bodies("extra_sections"),
		}
	case "tip":
		return []field{one("tip"), entries("steps"), entries("materials"), entries("warnings"), bodies("extra_sections")}
	case "recipe":
		return []field{{member: "ingredients", kind: ingredients}, entries("steps"), entries("tips"), bodies("extra_sections")}
	case "place":
		return []field{one("what_to_do"), entries("practical_info"), oneOrNull("best_time"), bodies("extra_sections")}
	case "resource":
		return []field{
			one("what_it_is"), entries("use_cases"), oneOrNull("when_to_use"),
			{member: "alternatives", kind: within, inner: "note", nullable: true},
			bodies("extra_sections"),
		}
	case "note":
		return []field{one("idea"), entries("key_points"), entries("leads"), bodies("extra_sections")}
	case "generic":
		return []field{one("summary"), bodies("sections"), entries("key_points")}
	default:
		return nil // shown by the fallback: nothing of it is a passage
	}
}
