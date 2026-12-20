package edition_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestTurns checks which articles of the followed topics are kept first when a request cannot hold
// them all (news-sources design D5). The scenario runs with the real writer (internal/newswriting).
func TestTurns(t *testing.T) {
	t.Parallel()

	t.Run("new events first, then the most media, then each source in its turn, and the order sent does not change", func(t *testing.T) {
		links := linkOnly(noyau)
		e := newToldEnv(t, "2026-12-15 05:00", marais, octet, pixel, trame, links)
		e.announce(trame, "2026-12-15 05:00", e.entry(eventTitle(1), "2026-12-15 04:00"))
		e.today() // the AI retains nothing: event 1 stays, no longer new

		e.clock.Set(e.paris(fiveAM))
		for n, at := range []string{"2026-12-16 04:50", "2026-12-16 04:40", "2026-12-16 04:30"} {
			e.announce(octet, fiveAM, e.entry(eventTitle(2+n), at))
		}
		e.announce(pixel, fiveAM, e.entry(eventTitle(5), "2026-12-16 04:20"), e.entry(eventTitle(6), "2026-12-16 04:10"))
		e.announce(links, fiveAM, e.entry(eventTitle(7), "2026-12-16 04:05")) // never sent
		e.announce(trame, fiveAM, e.entry(eventTitle(8), "2026-12-15 18:00"))
		for _, s := range []store.FeedSource{octet, trame} { // two media, long before the others
			e.announce(s, fiveAM, e.entry(eventTitle(9), "2026-12-15 12:00"))
		}
		e.today()

		req := e.writer.sorts[len(e.writer.sorts)-1]
		titles := func(places []int) (titles []string) {
			for _, place := range places {
				titles = append(titles, req.Groups[place][0].Title)
			}
			return titles
		}
		sent := []string{eventTitle(9), eventTitle(2), eventTitle(3), eventTitle(4), eventTitle(5), eventTitle(6), eventTitle(8), eventTitle(1)}
		all := make([]int, len(req.Groups))
		for place := range all {
			all[place] = place
		}
		if got := titles(all); !slices.Equal(got, sent) {
			t.Errorf("groups %q, want the order of the edition %q", got, sent)
		}
		kept := []string{
			eventTitle(9),                               // two media
			eventTitle(2), eventTitle(5), eventTitle(8), // the latest of each source
			eventTitle(3), eventTitle(6), eventTitle(4),
			eventTitle(1), // nothing new, though only the second of its source
		}
		if got := titles(req.Keep); !slices.Equal(got, kept) {
			t.Errorf("kept first %q, want %q", got, kept)
		}
		number := 0
		for _, group := range req.Groups {
			for _, a := range group {
				if number++; a.ID != number {
					t.Errorf("article %d has the number %d", number, a.ID)
				}
			}
		}
	})

	t.Run("sources take their turns among the events of as many media", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet, pixel, trame)
		for n, at := range []string{"2026-12-16 04:50", "2026-12-16 04:40"} { // two events, the latest of both by octet
			e.announce(trame, fiveAM, e.entry(eventTitle(1+n), "2026-12-16 03:00"))
			e.announce(octet, fiveAM, e.entry(eventTitle(1+n), at))
		}
		e.announce(trame, fiveAM, e.entry(eventTitle(3), "2026-12-16 03:00"))
		e.announce(pixel, fiveAM, e.entry(eventTitle(3), "2026-12-16 04:30"), e.entry(eventTitle(5), "2026-12-16 04:10"), e.entry(eventTitle(6), "2026-12-16 04:05"))
		e.announce(octet, fiveAM, e.entry(eventTitle(4), "2026-12-16 04:20"))
		e.today()

		req := e.writer.sorts[0]
		var kept []string
		for _, place := range req.Keep {
			kept = append(kept, req.Groups[place][0].Title)
		}
		want := []string{
			eventTitle(1), eventTitle(3), eventTitle(2), // octet, pixel, then octet again
			eventTitle(4), eventTitle(5), eventTitle(6), // a first turn for octet here, whatever it had above
		}
		if !slices.Equal(kept, want) {
			t.Errorf("kept first %q, want %q", kept, want)
		}
	})

	t.Run("the general news keep their order", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.today()
		if req := e.writer.sorts[0]; req.Section != store.SectionGeneral || req.Keep != nil {
			t.Errorf("sorting %+v, want the general news without any other order", req)
		}
	})

	t.Run("a topic the user created has a key of the request, never an identifier", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		e.follow("Vélo à Lille", "Les pistes.")
		e.follow("Voile", "Les régates.")
		e.announce(octet, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), four))
		e.sorted(store.SectionTech, answer{events: []named{event("theme-2", eventTitle(1)), event("java", eventTitle(2))}})
		made := e.today()
		want := append(fiveTopics(), edition.Topic{Key: "theme-1", Name: "Vélo à Lille", Text: "Les pistes."},
			edition.Topic{Key: "theme-2", Name: "Voile", Text: "Les régates."})
		if got := sentTopics(e.writer.sorts[0].Topics); !slices.Equal(got, want) {
			t.Errorf("topics %+v, want %+v", got, want)
		}
		if s := made.Stories; len(s) != 2 || s[0].TopicName != "Voile" || s[1].TopicName != "Java et JVM" {
			t.Errorf("events %+v, want each with the name of its topic", s)
		}
	})
}
