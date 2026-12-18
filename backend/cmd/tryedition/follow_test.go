package main

import (
	"net/http"
	"strings"
	"testing"
)

// TestFollow follows design D15: the events followed after the first morning, and what the next ones
// made of them. Every title is fictional (ADR-0027).
func TestFollow(t *testing.T) {
	t.Parallel()

	// panne is an article of the second morning near the event of the ferry, which the AI does not
	// join to it.
	const panne = "Le ferry électrique de Port-Corail tombe en panne"
	mornings := append(twoMornings, saved{"le-cap", panne, "Une avarie.", "2026-12-15T20:00:00.000Z"})

	t.Run("the events followed after the first morning are told, with their next steps and their near events", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		s.ai.replies["sort_general"] = func(w http.ResponseWriter, r request, n int) {
			sorting := usual(r)
			if n == 2 {
				for _, e := range sorting["events"].([]object) {
					for _, a := range r.Articles {
						if a.ID == e["articles"].([]int)[0] && strings.Contains(a.Title, "tempête") {
							e["follows"] = 1
						}
					}
				}
			}
			answer(w, r, sorting)
		}
		out, err := s.try("-follow", "2")
		if err != nil {
			t.Fatalf("run = %v\n%s", err, out)
		}
		var second request
		for _, r := range s.ai.received {
			if r.tool == "sort_general" {
				second = r
			}
		}
		if len(second.Followed) != 2 || second.Followed[0].ID != 1 || len(second.Followed[0].Sentences) == 0 {
			t.Fatalf("the second sorting is told %+v, want the two events followed, with their text", second.Followed)
		}
		wantLacks(t, "a request", second.raw, followID(1), followID(2))
		report := s.report()
		wantHolds(t, "report", report, "## Mardi 15 décembre 2026", "### Nouvelles suivies après ce matin", "- ",
			"## Mercredi 16 décembre 2026", "### Tu suis", "#### Suite de « ", " » : Titre rédigé : "+tempete, "- Phrase rédigée : "+tempete,
			"### Nouvelles suivies sans suite", "Titre rédigé : "+ferry, "dernière étape du 2026-12-15", "Articles de ce matin qui lui ressemblent", panne,
			"### Actualités")
		// The next step is in « Tu suis » alone.
		news := report[strings.LastIndex(report, "### Actualités"):]
		wantLacks(t, "the general news of the second morning", news[:strings.Index(news, "### Ta veille")], "Titre rédigé : "+tempete)
	})

	t.Run("a dry run follows events without their text, and contacts nothing", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		s.key = ""
		out, err := s.run("-articles", s.articles, "-mornings", "2026-12-15 2026-12-16", "-dry-run", "-follow", "3")
		if err != nil {
			t.Fatalf("run = %v\n%s", err, out)
		}
		if len(s.ai.received) != 0 || len(s.asked) != 0 || s.opened != 0 {
			t.Errorf("requests %d, sites %v, service opened %d times", len(s.ai.received), s.asked, s.opened)
		}
		wantHolds(t, "output", out, "2026-12-15", "sort general", "following 2 of the 3 events asked", "2026-12-16", "sort general", "total: likely $")
	})
}
