package export

import (
	"encoding/json"
	"strings"
	"testing"
	"time"
)

func strPtr(s string) *string { return &s }

func TestFrontMatter(t *testing.T) {
	captured := time.Date(2026, 12, 1, 8, 15, 0, 123_000_000, time.UTC)
	analyzed := time.Date(2026, 12, 2, 3, 10, 0, 0, time.FixedZone("Paris", 3600))

	t.Run("holds every key in a fixed order", func(t *testing.T) {
		got := frontMatter(meta{
			Title: "Pâtes au citron et au parmesan", URL: strPtr("https://example.com/pates"),
			Type: strPtr("Recette"), TypeKey: strPtr("recipe"), Category: []string{"Cuisine"},
			OtherCategories: []string{"Maison › Menus: la semaine", "Santé"}, Tags: []string{"pates", "rapide"}, CapturedAt: captured, AnalyzedAt: &analyzed,
			ID: "01JF00000000000000000000AB", Private: false,
		})
		want := `---
title: "Pâtes au citron et au parmesan"
url: "https://example.com/pates"
type: "Recette"
type_key: "recipe"
category:
  - "Cuisine"
other_categories:
  - "Maison › Menus: la semaine"
  - "Santé"
tags:
  - "pates"
  - "rapide"
captured_at: 2026-12-01T08:15:00Z
analyzed_at: 2026-12-02T02:10:00Z
id: 01JF00000000000000000000AB
private: false
---`
		if got != want {
			t.Errorf("front matter =\n%s\nwant\n%s", got, want)
		}
	})

	t.Run("leaves out the keys without value and writes empty lists", func(t *testing.T) {
		got := frontMatter(meta{Title: "Une note", CapturedAt: captured, ID: "01JF00000000000000000000AC", Private: true})
		want := `---
title: "Une note"
category: []
tags: []
captured_at: 2026-12-01T08:15:00Z
id: 01JF00000000000000000000AC
private: true
---`
		if got != want {
			t.Errorf("front matter =\n%s\nwant\n%s", got, want)
		}
	})

	t.Run("a value cannot break the YAML", func(t *testing.T) {
		title := "Spring: \"le\" guide\n---\n<b>&amp;</b> \u2028 # pas un commentaire \\"
		got := frontMatter(meta{
			Title: title, Category: []string{"a: b", "- c"}, Tags: []string{}, CapturedAt: captured,
			ID: "01JF00000000000000000000AD",
		})
		lines := strings.Split(got, "\n")
		for i, line := range lines {
			if line == "---" && i != 0 && i != len(lines)-1 {
				t.Errorf("line %d closes the front matter early:\n%s", i, got)
			}
		}
		raw, ok := strings.CutPrefix(lines[1], "title: ")
		if !ok {
			t.Fatalf("second line %q, want the title", lines[1])
		}
		// A JSON string is a YAML 1.2 double-quoted scalar: reading it back as JSON is reading it
		// as YAML reads it.
		var back string
		if err := json.Unmarshal([]byte(raw), &back); err != nil || back != title {
			t.Errorf("title reads back as %q (%v), want %q", back, err, title)
		}
		for _, raw := range []string{"\u007f", "\u0085", "\u009f", "\ufffe", "\uffff"} {
			value := "a" + raw + "b"
			line := frontMatter(meta{Title: value, CapturedAt: captured, ID: "01JF00000000000000000000AE"})
			_, scalar, _ := strings.Cut(strings.Split(line, "\n")[1], "title: ")
			if strings.ContainsAny(scalar, "\u007f\u0085\u009f\ufffe\uffff") {
				t.Errorf("title %q written raw: %q, want escaped", value, scalar)
			}
			var back string
			if err := json.Unmarshal([]byte(scalar), &back); err != nil || back != value {
				t.Errorf("title %q reads back as %q (%v)", value, back, err)
			}
		}
		if !strings.Contains(got, "<b>&amp;</b>") {
			t.Errorf("HTML characters escaped by JSON, want them as they are:\n%s", got)
		}
		if !strings.Contains(got, "category:\n  - \"a: b\"\n  - \"- c\"\n") {
			t.Errorf("category list not quoted:\n%s", got)
		}
	})
}
