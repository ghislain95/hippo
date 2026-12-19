package main

import (
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestDismiss follows dismiss-learns design D12: the events dismissed after the first morning, what
// the next ones were sent of them and what the AI and the code made of them. Every title is fictional
// (ADR-0027).
func TestDismiss(t *testing.T) {
	t.Parallel()

	// suite is a tech article of the second morning that continues the event of the compiler.
	const suite = "Le compilateur sans pause repart en version 2"
	mornings := append(slices.Clone(twoMornings), saved{"pixel", suite, "Une nouvelle version.", "2026-12-15T20:00:00.000Z"})

	// continuing has the second sorting of the tech watch mark the article of suite as the next step
	// of the dismissed event of the compiler.
	continuing := func(w http.ResponseWriter, r request, n int) {
		sorting := usual(r)
		if n == 2 {
			for _, e := range sorting["events"].([]object) {
				for _, a := range r.Articles {
					if a.ID != e["articles"].([]int)[0] || a.Title != suite {
						continue
					}
					for _, d := range r.Dismissed {
						if strings.Contains(d.Title+strings.Join(d.Titles, " "), "compilateur") {
							e["dismissed_like"] = object{"id": d.ID, "how": "continues"}
						}
					}
				}
			}
		}
		answer(w, r, sorting)
	}

	t.Run("the events dismissed after the first morning are sent, and what is close to them is told", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		s.ai.replies["sort_tech"] = continuing
		out, err := s.try("-dismiss", "2")
		if err != nil {
			t.Fatalf("run = %v\n%s", err, out)
		}
		wantHolds(t, "output", out, "dismissing 2 of the 2 events asked")
		var second []request
		for _, r := range s.ai.received {
			if strings.HasPrefix(r.tool, "sort_") && len(r.Dismissed) > 0 {
				second = append(second, r)
			}
		}
		if len(second) != 2 || second[0].Dismissed[0].Title != "Titre rédigé : "+ferry || second[1].Dismissed[1].Topic != "java" {
			t.Fatalf("the sortings of the second morning are sent %+v, want the two events dismissed in both", second)
		}
		report := s.report()
		wantHolds(t, "report", report,
			"## Mardi 15 décembre 2026", "### Écartés après ce matin", "- Actualités : Titre rédigé : "+ferry, "- Ta veille : Titre rédigé : "+compilateur,
			"## Mercredi 16 décembre 2026", "### Écarts", "**retrait à tort**", "**suite manquée**",
			"**Envoyés au tri** (2)", "1. Titre rédigé : "+ferry, "2. Titre rédigé : "+compilateur+" (Java et JVM)",
			"**Proches d'un écart, Actualités**", "Aucun.",
			"**Proches d'un écart, Ta veille**", "1. Ressemble à : Titre rédigé : "+compilateur, suite,
			"**Marques de l'IA** (1)", "« "+suite+" » en est la suite « Titre rédigé : "+compilateur+" ». Gardé comme proche.",
			"### Actualités")
		// The close event is not an event of the tech watch.
		tech := report[strings.LastIndex(report, "### Ta veille"):]
		wantLacks(t, "the tech watch of the second morning", tech[:strings.Index(tech, "### Ce qui")], "Titre rédigé : "+suite)
		wantLacks(t, "the report", report, "Estrival en Orvanie : douze villages évacués\n- Ta veille") // the trap is never dismissed
	})

	t.Run("an event followed is never dismissed", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		out, err := s.try("-follow", "2", "-dismiss", "2")
		if err != nil {
			t.Fatalf("run = %v\n%s", err, out)
		}
		wantHolds(t, "output", out, "following 2 of the 2 events asked", "dismissing 1 of the 2 events asked")
		report := s.report()
		chosen := report[strings.Index(report, "### Écartés après ce matin"):]
		chosen = chosen[:strings.Index(chosen, "\n\n#")]
		wantHolds(t, "the events dismissed", chosen, "- Ta veille : Titre rédigé : "+compilateur)
		wantLacks(t, "the events dismissed", chosen, "Actualités", ferry)
	})

	// A dry run writes no text and names no event: its tech watch is empty, and only events of the
	// general news may be dismissed.
	t.Run("a dry run dismisses events without their text, and contacts nothing", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		s.key = ""
		out, err := s.run("-articles", s.articles, "-mornings", "2026-12-15 2026-12-16", "-dry-run", "-follow", "1", "-dismiss", "6")
		if err != nil {
			t.Fatalf("run = %v\n%s", err, out)
		}
		if len(s.ai.received) != 0 || len(s.asked) != 0 || s.opened != 0 {
			t.Errorf("requests %d, sites %v, service opened %d times", len(s.ai.received), s.asked, s.opened)
		}
		wantHolds(t, "output", out, "2026-12-15", "following 1 of the 1 events asked", "dismissing 1 of the 6 events asked", "2026-12-16", "sort general", "total: likely $")
	})

	t.Run("a number of events out of its bounds, or a single morning, is refused", func(t *testing.T) {
		t.Parallel()
		s := newScene(t, mornings...)
		for _, args := range [][]string{
			{"-dismiss", "21"}, {"-dismiss", "-1"}, {"-dismiss", "2", "-mornings", "2026-12-15"},
		} {
			all := append([]string{"-articles", s.articles, "-mornings", "2026-12-15 2026-12-16", "-dry-run"}, args...)
			if out, err := s.run(all...); err == nil || !strings.Contains(err.Error(), "dismiss") {
				t.Errorf("%q: %v, want a refusal\n%s", args, err, out)
			}
		}
		if len(s.ai.received) != 0 {
			t.Errorf("%d requests, want none", len(s.ai.received))
		}
	})
}

// TestAlternate checks how the events to dismiss are chosen.
func TestAlternate(t *testing.T) {
	t.Parallel()
	event := func(section, title string, untold bool) trialDismissal {
		return trialDismissal{section: section, title: title, untold: untold}
	}
	g1, g2, g3 := event(store.SectionGeneral, "g1", false), event(store.SectionGeneral, "g2", false), event(store.SectionGeneral, "g3", true)
	t1, t2 := event(store.SectionTech, "t1", false), event(store.SectionTech, "t2", false)
	titles := func(chosen []trialDismissal) (got []string) {
		for _, c := range chosen {
			got = append(got, c.title)
		}
		return got
	}
	for _, c := range []struct {
		what          string
		general, tech []trialDismissal
		n             int
		want          []string
	}{
		{"the sections in turn, the general news first", []trialDismissal{g1, g2}, []trialDismissal{t1, t2}, 3, []string{"g1", "t1", "g2"}},
		{"one alone is of the tech watch", []trialDismissal{g1}, []trialDismissal{t1}, 1, []string{"t1"}},
		{"a section that runs out leaves the rest to the other", []trialDismissal{g1, g2}, nil, 3, []string{"g1", "g2"}},
		{"one without text is put in, never instead of the only tech one", []trialDismissal{g1, g2, g3}, []trialDismissal{t1}, 2, []string{"g3", "t1"}},
		{"one without text replaces the last one", []trialDismissal{g1, g2, g3}, []trialDismissal{t1, t2}, 4, []string{"g1", "t1", "g2", "g3"}},
	} {
		if got := titles(alternate(c.general, c.tech, c.n)); !slices.Equal(got, c.want) {
			t.Errorf("%s: %q, want %q", c.what, got, c.want)
		}
	}
}
