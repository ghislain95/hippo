package edition_test

import (
	"context"
	"errors"
	"fmt"
	"math/rand/v2"
	"reflect"
	"slices"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The scenarios of openspec/changes/news-edition/specs/news-edition/spec.md on the groups, their
// order and their number. A title that must stay alone is told in the tech watch, where a group
// of one article is seen.

const (
	fiveAM = "2026-12-16 05:00"
	four   = "2026-12-16 04:00" // before it
)

// eventTitle is a title with three words of its own in three places, the same for every media
// that tells the event n: no two events share a word.
func eventTitle(n int) string {
	word := func(i int) string { return fmt.Sprintf("%c%cbrume", 'a'+i/26, 'a'+i%26) }
	return word(3*n) + " et " + word(3*n+1) + " et " + word(3*n+2)
}

// composed is the groups of an edition made from candidates.
func composed(t *testing.T, candidates []store.EditionCandidate) []store.EditionStory {
	t.Helper()
	stories, err := edition.Compose(t.Context(), candidates)
	if err != nil {
		t.Fatal(err)
	}
	return stories
}

// TestGroups follows « Articles about the same event are grouped by the words of their titles ».
func TestGroups(t *testing.T) {
	t.Parallel()

	t.Run("Two titles about the same event form one group", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		const a, b = "Un ingénieur alerte sur le barrage de VALDORME", "Barrages : Valdorme écoute ses ingenieurs"
		e.announce(marais, fiveAM, e.entry(a, "2026-12-16 03:00"))
		e.announce(dune, fiveAM, e.entry(b, four))
		wantStories(t, e.today(), store.SectionGeneral, []string{a, b})
	})

	t.Run("A name of several words counts once", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, pixel)
		const a, b = "Maelle Corvenna ouvre un festival de cerfs-volants", "Le festival de la soupe refuse Maelle Corvenna"
		e.announce(octet, fiveAM, e.entry(a, "2026-12-16 03:00"))
		e.announce(pixel, fiveAM, e.entry(b, four))
		wantStories(t, e.today(), store.SectionTech, []string{b}, []string{a})
	})

	t.Run("The usual words of the news do not make an event", func(t *testing.T) {
		for _, c := range []struct{ what, a, b string }{
			{"as listed", "La Valdorie signe un accord à 12 milliards en 2026", "Valdorie : 40 milliards de dettes, et un accord de pêche pour 2026"},
			{"in the plural", "Valdorie : les ministres vantent des accords mondiaux", "Des accords de pêche mondiaux fâchent les ministres de Valdorie"},
		} {
			e := newEnv(t, fiveAM, octet, pixel)
			e.announce(octet, fiveAM, e.entry(c.a, "2026-12-16 03:00"))
			e.announce(pixel, fiveAM, e.entry(c.b, four))
			t.Log(c.what)
			wantStories(t, e.today(), store.SectionTech, []string{c.b}, []string{c.a})
		}
	})

	t.Run("A group does not grow from one neighbour to the next", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, pixel, noyau, trame)
		const (
			a = "Le barrage de Valdorme inquiète un ingénieur"
			b = "Valdorme : un ingénieur ausculte le barrage"
			c = "Barrage de Valdorme : un ingénieur propose un tunnel, un viaduc ou un ferry"
			d = "Un ferry remplace le tunnel et le viaduc des Aravelles"
		)
		e.announce(octet, fiveAM, e.entry(a, "2026-12-16 01:00"))
		e.announce(pixel, fiveAM, e.entry(b, "2026-12-16 02:00"))
		e.announce(noyau, fiveAM, e.entry(c, "2026-12-16 03:00"))
		e.announce(trame, fiveAM, e.entry(d, four))
		if n := edition.Places(c, d); n < 3 {
			t.Fatalf("the fourth title shares %d places with the third, want a match", n)
		}
		wantStories(t, e.today(), store.SectionTech, []string{a, b, c}, []string{d})
	})

	t.Run("Two sections never share a group", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune, octet)
		title := eventTitle(1)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(title, four))
		}
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{title, title})
		wantStories(t, made, store.SectionTech, []string{title})
	})
}

// TestMedia follows « Media are counted, not sources nor pages ».
func TestMedia(t *testing.T) {
	t.Parallel()

	t.Run("Two sources of one media count for one", func(t *testing.T) {
		second := dune
		second.Media = marais.Media
		e := newEnv(t, fiveAM, marais, second)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announce(second, fiveAM, e.entry(eventTitle(1), four))
		wantStories(t, e.today(), store.SectionGeneral)
	})

	t.Run("A link-only source counts as a media", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, phare)
		full := e.entry(eventTitle(1), "2026-12-16 03:00")
		full.Summary = "Un résumé."
		e.announce(marais, fiveAM, full)
		e.announce(phare, fiveAM, e.entry(eventTitle(1), four))
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
	})

	t.Run("One page announced by two sources is one article", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, pixel, noyau, trame)
		page := e.entry("Un compilateur sans pause", "2026-12-16 03:30")
		again := page
		again.Title, again.PublishedAt = "Sans pause : le compilateur", e.paris("2026-12-16 04:30")
		// The second to announce it is read first: the publication counts, not the reading.
		e.announce(pixel, four, again)
		e.announce(octet, fiveAM, page)
		e.announce(noyau, fiveAM, e.entry(eventTitle(1), "2026-12-16 01:00"))
		e.announce(trame, fiveAM, e.entry(eventTitle(1), "2026-12-16 02:00"))
		made := e.today()
		wantStories(t, made, store.SectionTech, []string{eventTitle(1), eventTitle(1)}, []string{page.Title})
		if got := made.Stories[1].Articles[0].Source; got != octet.Name {
			t.Errorf("the page comes from %s, want %s", got, octet.Name)
		}
	})

	t.Run("A page announced in both sections stays in the general news", func(t *testing.T) {
		for _, published := range []string{"2026-12-16 01:00", "2026-12-16 02:00", "2026-12-16 03:00"} {
			second := octet
			second.Media = marais.Media
			e := newEnv(t, fiveAM, second, marais, dune) // the tech source is read first
			page := e.entry(eventTitle(1), "2026-12-16 02:00")
			again := page
			again.PublishedAt = e.paris(published)
			e.announce(second, four, again)
			e.announce(marais, fiveAM, page)
			e.announce(dune, fiveAM, e.entry(eventTitle(1), four))
			made := e.today()
			t.Logf("published in the tech watch at %s", published)
			wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
			wantStories(t, made, store.SectionTech)
		}
	})
}

// TestOrder follows « The general news hold the events told by several media » and « The tech
// watch holds the latest announcements ».
func TestOrder(t *testing.T) {
	t.Parallel()
	// at is n hours after midnight of the day before the edition.
	at := func(n int) string {
		return time.Date(2026, 12, 15, n, 0, 0, 0, time.UTC).Format("2006-01-02 15:04")
	}

	t.Run("An event told by one media is left out", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), "2026-12-16 02:00"), e.entry(eventTitle(2), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(1), "2026-12-16 03:00"))
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
	})

	t.Run("The ten events told by the most media are kept in order", func(t *testing.T) {
		sources := []store.FeedSource{marais, dune, phare, source("La Crique", store.SectionGeneral)}
		e := newEnv(t, fiveAM, sources...)
		// The event n is published at the hour n: the two told by the most media are the oldest.
		media := map[int]int{0: 3, 1: 4}
		entries := map[string][]store.FeedEntry{}
		for n := range 12 {
			for _, s := range sources[:max(media[n], 2)] {
				entries[s.Key] = append(entries[s.Key], e.entry(eventTitle(n), at(n)))
			}
		}
		for _, s := range sources {
			e.announce(s, fiveAM, entries[s.Key]...)
		}
		want := [][]string{}
		for _, n := range []int{1, 0, 11, 10, 9, 8, 7, 6, 5, 4} {
			want = append(want, slices.Repeat([]string{eventTitle(n)}, max(media[n], 2)))
		}
		wantStories(t, e.today(), store.SectionGeneral, want...)
	})

	t.Run("Announcements of one source fill the tech watch after the shared ones", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, pixel)
		entries := []store.FeedEntry{e.entry(eventTitle(0), at(0))}
		for n := 1; n <= 12; n++ {
			entries = append(entries, e.entry(eventTitle(n), at(n)))
		}
		e.announce(octet, fiveAM, entries...)
		e.announce(pixel, fiveAM, e.entry(eventTitle(0), at(0)))
		want := [][]string{{eventTitle(0), eventTitle(0)}}
		for n := 12; n > 3; n-- {
			want = append(want, []string{eventTitle(n)})
		}
		wantStories(t, e.today(), store.SectionTech, want...)
	})

	t.Run("the groups and their order do not depend on the order the articles are read in", func(t *testing.T) {
		published := time.Date(2026, 12, 16, 3, 0, 0, 0, time.UTC)
		var candidates []store.EditionCandidate
		for i, title := range []string{
			"Le barrage de Valdorme inquiète un ingénieur",
			"Valdorme : un ingénieur ausculte le barrage",
			"Barrage de Valdorme : un ingénieur propose un tunnel, un viaduc ou un ferry",
			"Un ferry remplace le tunnel et le viaduc des Aravelles",
			"Un compilateur sans pause", "Un noyau sans horloge", "Une trame sans fil",
		} {
			candidates = append(candidates, store.EditionCandidate{
				ID: int64(i + 1), Section: store.SectionTech, New: true, EditionArticle: store.EditionArticle{NormalizedURL: fmt.Sprintf("https://example.com/%d", i), Source: fmt.Sprint(i), Media: fmt.Sprint(i), Title: title, PublishedAt: published},
			})
		}
		want := composed(t, candidates)
		if len(want) != 5 || len(want[0].Articles) != 3 || want[1].Articles[0].Source != "3" || want[4].Articles[0].Source != "6" {
			t.Fatalf("groups %+v, want the three on the barrage, then the others by identifier", want)
		}
		random := rand.New(rand.NewPCG(1, 2))
		for range 50 {
			random.Shuffle(len(candidates), func(i, j int) { candidates[i], candidates[j] = candidates[j], candidates[i] })
			if got := composed(t, candidates); !reflect.DeepEqual(got, want) {
				t.Fatalf("groups %+v, want %+v", got, want)
			}
		}
	})

	t.Run("the media are counted, not the articles, and the lowest identifier settles a tie", func(t *testing.T) {
		var candidates []store.EditionCandidate
		for i, a := range []struct {
			id    int64
			event int
			media string
			hour  int
		}{
			{1, 0, "Octet", 4},
			{2, 0, "Octet", 4},
			{3, 0, "Octet", 4}, // three articles of one media, the latest
			{7, 1, "Octet", 1},
			{8, 1, "Pixel", 3},
			{5, 2, "Octet", 2},
			{9, 2, "Pixel", 3}, // begun later, with a lower identifier
		} {
			candidates = append(candidates, store.EditionCandidate{
				ID: a.id, Section: store.SectionTech, New: true, EditionArticle: store.EditionArticle{NormalizedURL: fmt.Sprint(i), Media: a.media, Title: eventTitle(a.event), PublishedAt: time.Date(2026, 12, 16, a.hour, 0, 0, 0, time.UTC)},
			})
		}
		var got []string
		for _, s := range composed(t, candidates) {
			got = append(got, s.Articles[0].Title)
		}
		if want := []string{eventTitle(2), eventTitle(1), eventTitle(0)}; !slices.Equal(got, want) {
			t.Errorf("groups %q, want %q", got, want)
		}
	})

	t.Run("an article joins the group whose titles it matches the most, from one half on", func(t *testing.T) {
		const (
			barrage = "Le barrage de Valdorme inquiète un ingénieur"
			both    = "Barrage de Valdorme : un ingénieur propose un tunnel, un viaduc ou un ferry"
			ferry   = "Un ferry remplace le tunnel et le viaduc des Aravelles"
		)
		for _, c := range []struct {
			titles []string
			want   string // the groups, as the places of their articles in titles
		}{
			{[]string{barrage, both, ferry}, "[[0 1 2]]"},                       // 1 of 2
			{[]string{barrage, barrage, both, ferry}, "[[0 1 2] [3]]"},          // 1 of 3
			{[]string{barrage, barrage, ferry, both, ferry}, "[[0 1 3] [2 4]]"}, // a tie goes to the first group
		} {
			var candidates []store.EditionCandidate
			for i, title := range c.titles {
				candidates = append(candidates, store.EditionCandidate{
					ID: int64(i + 1), Section: store.SectionTech, New: true, EditionArticle: store.EditionArticle{NormalizedURL: fmt.Sprint(i), Media: fmt.Sprint(i), Title: title},
				})
			}
			groups := [][]string{}
			for _, s := range composed(t, candidates) {
				places := []string{}
				for _, a := range s.Articles {
					places = append(places, a.Media)
				}
				groups = append(groups, places)
			}
			if fmt.Sprint(groups) != c.want {
				t.Errorf("%q: groups %v, want %s", c.titles, groups, c.want)
			}
		}
	})
}

// TestPlaces checks the rule of two titles (design D4).
func TestPlaces(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		what, a, b string
		want       int
	}{
		{"nothing in common", "Le barrage fuit", "Un ferry coule", 0},
		{"separate words", "barrage et ferry et tunnel", "tunnel puis ferry puis barrage", 3},
		{"neighbours in both titles", "Maelle Corvenna chante", "Le retour de Maelle Corvenna", 1},
		{"neighbours in the other order", "Maelle Corvenna chante", "Corvenna Maelle", 1},
		{"neighbours in one title only", "Maelle Corvenna chante", "Corvenna répond à Maelle", 2},
		{"three neighbours", "Grand barrage fluvial", "Le grand barrage fluvial fuit", 1},
		{"neighbours in a circle", "Barrage ferry tunnel barrage", "Barrage ferry tunnel barrage", 1},
		{"parted by a word left out, not neighbours", "barrage de Valdorme", "barrage de Valdorme", 2},
		{"a word repeated", "barrage sur barrage", "barrage contre barrage", 1},
		{"the first 6 letters", "constructeur", "construction", 1},
		{"a difference in the first 6 letters", "montagne", "montgolfière", 0},
		{"words of 3 letters left out", "Le lac gelé", "Un lac sec", 0},
		{"a word of 4 letters", "Le cerf court", "Un cerf dort", 1},
		{"a number of 3 digits", "Le vol 815 repart", "Retard pour 815", 1},
		{"a number of 2 digits", "Les 42 jours", "42 blessures", 0},
		{"thousands, not the same", "Une dette de 10 000", "Quelque 20 000 abeilles", 0},
		{"thousands, parted in other ways", "Vol de 10\u202f000 abeilles", "Un essaim de 10,000", 1},
		{"thousands, parted by a point", "Vol de 10.000 abeilles", "Un essaim de 10 000", 1},
		{"millions, not the thousands they start like", "Un gain de 1 000 000", "Une perte de 100.000", 0},
		{"a number after a year", "En 2031 815 cerfs", "Les 815 marches", 1},
		{"plurals of words left out", "Accords et ministres mondiaux", "Des ministres mondiaux, des accords", 0},
		{"a plural in -eaux", "De nouveaux cerfs", "Les nouveaux lacs", 0},
		{"elisions", "Aujourd’hui, lorsqu’il gèle, puisqu’il neige", "Aujourd'hui, lorsqu'elle dort, puisqu'elle rêve", 0},
		{"elisions of quelque and presque", "Quelqu’un, une presqu’île", "Quelqu'un sur la presqu'île", 0},
		{"English contractions", "It doesn’t rain, didn’t snow", "She doesn't sing and didn't dance", 0},
		{"years", "Un bilan de 1998", "Retour en 1998", 0},
		{"a number that is not a year", "Les 3000 marches", "3000 abeilles", 1},
		{"a ligature", "Une œuvre volée", "L'oeuvre retrouvée", 1},
		{"an apostrophe parts two words", "l’horloge", "Une horloge", 1},
	} {
		if got := edition.Places(c.a, c.b); got != c.want {
			t.Errorf("%s: %d places, want %d", c.what, got, c.want)
		}
		if got := edition.Places(c.b, c.a); got != c.want {
			t.Errorf("%s, the other way round: %d places, want %d", c.what, got, c.want)
		}
	}
}

// TestCommonWords checks that each word of the list is written as the words of a title are read:
// it would never be left out otherwise.
func TestCommonWords(t *testing.T) {
	t.Parallel()
	if len(edition.CommonList) == 0 {
		t.Fatal("the list is empty")
	}
	for _, word := range edition.CommonList {
		if got := edition.Words(word); !slices.Equal(got, []string{word}) || utf8.RuneCountInString(word) < 4 {
			t.Errorf("%q is read as %q, or left out for its length", word, got)
		}
	}
}

// TestLargeWindow checks that a busy window takes no noticeable time: every title is compared
// with every other of its section. In series: it measures a time.
func TestLargeWindow(t *testing.T) {
	var candidates []store.EditionCandidate
	for n := range 1000 {
		candidates = append(candidates, store.EditionCandidate{
			ID: int64(n + 1), Section: store.SectionTech, New: true, EditionArticle: store.EditionArticle{NormalizedURL: fmt.Sprint(n), Media: fmt.Sprint(n), Title: eventTitle(n%200) + " pour un barrage et un ferry"},
		})
	}
	begin := time.Now()
	stories := composed(t, candidates)
	if elapsed := time.Since(begin); elapsed > 20*time.Second { // -race, on a loaded machine
		t.Errorf("the grouping of %d articles took %v", len(candidates), elapsed)
	}
	if len(stories) != 10 || len(stories[0].Articles) != 5 {
		t.Errorf("%d groups, want 10 of 5 articles", len(stories))
	}
}

// TestStop checks that a stop of the service does not wait for the grouping of a busy window.
func TestStop(t *testing.T) {
	t.Parallel()
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	candidates := []store.EditionCandidate{{ID: 1, Section: store.SectionTech, New: true, EditionArticle: store.EditionArticle{Media: "Octet", Title: "Un cerf"}}}
	if stories, err := edition.Compose(ctx, candidates); !errors.Is(err, context.Canceled) || stories != nil {
		t.Errorf("Compose = %v, %v; want the cancellation", stories, err)
	}
}
