package edition_test

import (
	"context"
	"fmt"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The scenarios of openspec/changes/news-writing/specs/news-writing/spec.md that the rules of the
// edition answer, with a fake AI (news-writing design D6, D7, D10).

const (
	fiveAMNext = "2026-12-17 05:00"
	fourNext   = "2026-12-17 04:00"
)

// The titles of one event in two languages: they share no group.
const (
	barrageFR = "Le barrage de Valdorme inquiète un ingénieur"
	barrageEN = "Cracks found in Valdorme wall, engineer says"
)

// crique is a fourth media of general news.
var crique = source("La Crique", store.SectionGeneral)

// TestSortedEvents follows « The sorting joins the articles that tell one event ».
func TestSortedEvents(t *testing.T) {
	t.Parallel()

	t.Run("Articles in two languages become one event", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM, e.entry(barrageFR, "2026-12-16 03:00"))
		e.announce(dune, fiveAM, e.entry(barrageEN, four))
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", barrageEN, barrageFR)}})
		made := e.today()
		if n := len(e.writer.sorts[0].Groups); n != 2 {
			t.Fatalf("%d groups in the request, want two: the titles share no group", n)
		}
		wantStories(t, made, store.SectionGeneral, []string{barrageFR, barrageEN})
	})

	t.Run("An article named in two events stays in the first", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(3), four))
		e.sorted(store.SectionGeneral, answer{events: []named{
			event("important", eventTitle(1), eventTitle(2)), event("major", eventTitle(2), eventTitle(3)), event("major", eventTitle(1)),
		}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(3)}, []string{eventTitle(1), eventTitle(2)})
	})

	t.Run("A link-only title follows its group", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, phare)
		const linked = "Valdorme : un ingénieur ausculte le barrage"
		e.announce(marais, fiveAM, e.entry(barrageFR, "2026-12-16 02:00"))
		e.announce(phare, fiveAM, e.entry(linked, "2026-12-16 03:00"))
		e.announce(dune, fiveAM, e.entry(barrageEN, four))
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", barrageFR, barrageEN)}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{barrageFR, linked, barrageEN})
		if n := mediaOf(made.Stories[0]); n != 3 {
			t.Errorf("%d media, want 3", n)
		}
	})

	t.Run("An article the answer forgets joins the only event of its group", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, crique)
		const second, third = "Valdorme : un ingénieur ausculte le barrage", "Valdorme : l'ingénieur du barrage alerte"
		e.announce(marais, fiveAM, e.entry(barrageFR, "2026-12-16 01:00"))
		e.announce(dune, fiveAM, e.entry(second, "2026-12-16 02:00"))
		e.announce(crique, fiveAM, e.entry(third, "2026-12-16 03:00"))
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", barrageFR)}})
		wantStories(t, e.today(), store.SectionGeneral, []string{barrageFR, second, third})
		if n := len(e.writer.sorts[0].Groups); n != 1 {
			t.Fatalf("%d groups in the request, want one", n)
		}
		if n := len(e.writer.writes[0].Events); n != 1 {
			t.Errorf("%d events told, want the event once", n)
		}
	})

	t.Run("an article forgotten in a group the answer splits stays apart, as info", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, crique)
		const second, third = "Valdorme : un ingénieur ausculte le barrage", "Valdorme : l'ingénieur du barrage alerte"
		e.announce(marais, fiveAM, e.entry(barrageFR, "2026-12-16 01:00"))
		e.announce(dune, fiveAM, e.entry(second, "2026-12-16 02:00"))
		e.announce(crique, fiveAM, e.entry(third, "2026-12-16 03:00"), e.entry(third, "2026-12-16 04:00"))
		e.announce(marais, fiveAM, e.entry(third, "2026-12-16 04:30"))
		e.sorted(store.SectionGeneral, answer{events: []named{event("major", barrageFR), event("important", second)}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{barrageFR}, []string{second}, []string{third, third, third})
		if got := made.Stories[2].Importance; got != store.ImportanceInfo {
			t.Errorf("importance %q, want info", got)
		}
	})

	t.Run("a number the request does not hold and an unknown importance break nothing", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		e.writer.sort[store.SectionGeneral] = scripted(edition.Sorting{
			Events:   []edition.SortedEvent{{Articles: []int{0, 99}, Importance: "major"}, {Articles: []int{99, 2, 1, 2}, Importance: "urgent"}},
			SetAside: []int{-1, 99}, LeftOut: []int{99},
		})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		if got := made.Stories[0].Importance; got != store.ImportanceInfo {
			t.Errorf("importance %q, want info", got)
		}
	})

	t.Run("a topic in the general news and an importance in the tech watch are not kept", func(t *testing.T) {
		e := bothSections(t, fiveAM)
		both := func(_ context.Context, req edition.SortRequest) (edition.Sorting, error) {
			var s edition.Sorting
			for _, g := range req.Groups {
				sorted := edition.SortedEvent{Importance: "major", Topic: "java"}
				for _, a := range g {
					sorted.Articles = append(sorted.Articles, a.ID)
				}
				s.Events = append(s.Events, sorted)
			}
			return s, nil
		}
		e.writer.sort[store.SectionGeneral], e.writer.sort[store.SectionTech] = both, both
		made := e.today()
		if len(made.Stories) != 3 {
			t.Fatalf("%d events, want 3", len(made.Stories))
		}
		for _, s := range made.Stories {
			if general := s.Section == store.SectionGeneral; (s.Importance == "major") != general || (s.Topic == "java") == general {
				t.Errorf("event of %s: importance %q, topic %q", s.Section, s.Importance, s.Topic)
			}
		}
	})

	t.Run("a link-only title follows most of its group, the event named first on a tie", func(t *testing.T) {
		// Five titles of one group, the last one of a link-only source.
		titles := []string{
			"Barrage et ferry et tunnel, un", "Barrage et ferry et tunnel, deux", "Barrage et ferry et tunnel, six", "Barrage et ferry et tunnel, dix",
			"Barrage et ferry et tunnel, lien",
		}
		for _, c := range []struct {
			events []named
			want   int // the event the link-only title joins
		}{
			{[]named{event("major", titles[0]), event("important", titles[1], titles[2], titles[3])}, 1},
			{[]named{event("major", titles[2], titles[3]), event("important", titles[0], titles[1])}, 0},
			{[]named{event("major", titles[0]), event("important", titles[1])}, 2}, // the two others stay together, not named
		} {
			e := newToldEnv(t, fiveAM, marais, phare)
			var entries []store.FeedEntry
			for i, title := range titles[:4] {
				entries = append(entries, e.entry(title, fmt.Sprintf("2026-12-16 02:0%d", i)))
			}
			e.announce(marais, fiveAM, entries...)
			e.announce(phare, fiveAM, e.entry(titles[4], "2026-12-16 02:30"))
			e.sorted(store.SectionGeneral, answer{events: c.events})
			made := e.today()
			if len(made.Stories) <= c.want || made.Stories[c.want].Articles[len(made.Stories[c.want].Articles)-1].Title != titles[4] {
				t.Errorf("events %+v: edition %+v, want the link-only title in the event %d", c.events, made.Stories, c.want)
			}
		}
	})
}

// TestToldEvents follows « An event already told does not come back without a new fact », and the
// forecasts of RG-120.
func TestToldEvents(t *testing.T) {
	t.Parallel()

	// nextDay is an env whose edition of the day before told an event of two media, which announce
	// two new pages of it.
	nextDay := func(t *testing.T) *env {
		t.Helper()
		e := newToldEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		e.writer.write[store.SectionGeneral] = written(edition.Text{Event: 1, Title: "Le barrage fuit", Sentences: []edition.Sentence{
			{Text: "Le barrage de Valdorme fuit.", Sources: []int{1}}, {Text: "La vallée attend.", Sources: []int{2}},
		}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		e.clock.Set(e.paris(fiveAMNext))
		for _, s := range e.sources {
			e.announce(s, fiveAMNext, e.entry(eventTitle(2), fourNext))
		}
		return e
	}
	// wantTold checks that the last sorting of the general news held what the day before told.
	wantTold := func(t *testing.T, e *env) {
		t.Helper()
		i := len(e.writer.sorts) - 1
		for e.writer.sorts[i].Section != store.SectionGeneral {
			i--
		}
		want := []store.ToldStory{{Title: "Le barrage fuit", Sentences: []string{"Le barrage de Valdorme fuit.", "La vallée attend."}}}
		if got := e.writer.sorts[i].Told; !reflect.DeepEqual(got, want) {
			t.Errorf("told %+v, want %+v", got, want)
		}
	}

	t.Run("New pages that repeat an event do not bring it back", func(t *testing.T) {
		e := nextDay(t)
		e.sorted(store.SectionGeneral, answer{aside: []string{eventTitle(2)}})
		wantStories(t, e.today(), store.SectionGeneral)
		wantTold(t, e)
	})

	t.Run("A new fact brings an event back", func(t *testing.T) {
		e := nextDay(t)
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(2))}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(2), eventTitle(2)})
		wantTold(t, e)
	})

	t.Run("An event that comes back is told with its new fact", func(t *testing.T) {
		sources := []store.FeedSource{marais, dune}
		for n := range 8 {
			sources = append(sources, source(fmt.Sprintf("Media %d", n), store.SectionGeneral))
		}
		e := newToldEnv(t, fiveAM, sources...)
		for _, s := range sources[:2] {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		e.writer.write[store.SectionGeneral] = written(edition.Text{Event: 1, Title: "Le barrage fuit", Sentences: []edition.Sentence{
			{Text: "Le barrage de Valdorme fuit.", Sources: []int{1}},
		}})
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})

		// The day after, six media repeat it.
		e.clock.Set(e.paris(fiveAMNext))
		for _, s := range sources[2:8] {
			e.announce(s, fiveAMNext, e.entry(eventTitle(2), fourNext))
		}
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(2))}, aside: []string{eventTitle(2)}})
		wantStories(t, e.today(), store.SectionGeneral)

		// The day after that, two others bring the new fact. That try starts a little later in the
		// morning than the first one: more than 48 hours.
		const third = "2026-12-18 05:00"
		e.clock.Set(e.paris(third).Add(10 * time.Second))
		for _, s := range sources[8:] {
			e.announce(s, third, e.entry(eventTitle(3), "2026-12-18 04:00"))
		}
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(2), eventTitle(3))}, aside: []string{eventTitle(2)}})
		e.writer.write[store.SectionGeneral] = nil
		made := e.today()
		wantStories(t, made, store.SectionGeneral, append(slices.Repeat([]string{eventTitle(2)}, 6), eventTitle(3), eventTitle(3)))
		asked := e.writer.writes[len(e.writer.writes)-1]
		var titles []string
		for _, a := range asked.Events[0].Articles {
			titles = append(titles, a.Title)
		}
		if want := append(slices.Repeat([]string{eventTitle(2)}, 4), eventTitle(3), eventTitle(3)); !slices.Equal(titles, want) {
			t.Errorf("articles of the writing %q, want %q", titles, want)
		}
		want := []store.ToldStory{{Title: "Le barrage fuit", Sentences: []string{"Le barrage de Valdorme fuit."}}}
		if !reflect.DeepEqual(asked.Told, want) {
			t.Errorf("the writing is told %+v, want %+v", asked.Told, want)
		}
	})

	t.Run("A forecast alone does not bring an event in", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, crique)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		e.sorted(store.SectionGeneral, answer{aside: []string{eventTitle(1)}})
		wantStories(t, e.today(), store.SectionGeneral)
	})

	t.Run("what an event has of new decides, not what is set aside nor what is old", func(t *testing.T) {
		const old, fresh, again, linked = "Barrage et ferry et tunnel, un", "Barrage et ferry et tunnel, deux", "Barrage et ferry et tunnel, six", "Barrage et ferry et tunnel, lien"
		for _, c := range []struct {
			what    string
			titles  []string // announced this morning, with old announced the day before
			aside   []string
			entered bool
		}{
			{"nothing new", nil, nil, false},
			{"a new page set aside", []string{again}, []string{again}, false},
			{"a new page set aside and another one", []string{again, fresh}, []string{again}, true},
			{"a new link-only title of an event not set aside", []string{linked}, nil, true},
			{"a new link-only title beside a new page set aside", []string{again, linked}, []string{again}, false},
			{"a new link-only title of an event all set aside, its page being old", []string{linked}, []string{old}, false},
			{"a new link-only title of an event all set aside", []string{again, linked}, []string{old, again}, false},
		} {
			e := newToldEnv(t, fiveAM, marais, phare)
			// The answer of the first day keeps the old page out: one media, and no importance.
			e.announce(marais, fiveAM, e.entry(old, four))
			wantStories(t, e.today(), store.SectionGeneral)
			e.clock.Set(e.paris(fiveAMNext))
			e.announce(marais, fiveAMNext)
			for _, title := range c.titles {
				from := marais
				if title == linked {
					from = phare
				}
				e.announce(from, fiveAMNext, e.entry(title, fourNext))
			}
			e.sorted(store.SectionGeneral, answer{
				events: []named{event("major", append([]string{old}, c.titles...)...)}, aside: c.aside,
			})
			if made := e.today(); (len(made.Stories) == 1) != c.entered {
				t.Errorf("%s: edition %+v, want the event in it: %t", c.what, made.Stories, c.entered)
			}
		}
	})
}

// TestImportance follows « The importance of an event brings it into the general news ».
func TestImportance(t *testing.T) {
	t.Parallel()

	t.Run("An important event of one media enters", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(2), four))
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(2)), event("important", eventTitle(1))}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1)})
		if got := made.Stories[0].Importance; got != store.ImportanceImportant {
			t.Errorf("importance %q, want important", got)
		}
	})

	t.Run("The general news are ordered by importance", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, crique, source("Le Cap", store.SectionGeneral))
		// told has the first media of the env announce the event n at at.
		told := func(n, media int, at string) {
			for _, s := range e.sources[:media] {
				e.announce(s, fiveAM, e.entry(eventTitle(n), at))
			}
		}
		told(1, 4, four)
		told(2, 1, "2026-12-16 01:00")
		told(3, 2, "2026-12-16 02:00")
		told(4, 2, "2026-12-16 03:00")
		told(5, 2, "2026-12-16 03:30")
		e.sorted(store.SectionGeneral, answer{events: []named{
			event("notable", eventTitle(1)), event("important", eventTitle(2)), event("major", eventTitle(3)),
			event("info", eventTitle(4)), event("info", eventTitle(5)),
		}})
		wantStories(t, e.today(), store.SectionGeneral,
			slices.Repeat([]string{eventTitle(3)}, 2), []string{eventTitle(2)}, slices.Repeat([]string{eventTitle(1)}, 4),
			slices.Repeat([]string{eventTitle(5)}, 2), slices.Repeat([]string{eventTitle(4)}, 2))
	})

	t.Run("An event of link-only sources ranks with the notable ones, without text", func(t *testing.T) {
		second, third := linkOnly(source("Le Cap", store.SectionGeneral)), linkOnly(source("La Baie", store.SectionGeneral))
		e := newToldEnv(t, fiveAM, marais, dune, phare, second, third)
		for _, s := range []store.FeedSource{phare, second, third} {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, fiveAM, e.entry(eventTitle(2), four), e.entry(eventTitle(3), four), e.entry(eventTitle(4), four))
		}
		e.sorted(store.SectionGeneral, answer{events: []named{
			event("info", eventTitle(4)), event("notable", eventTitle(3)), event("important", eventTitle(2)),
		}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, slices.Repeat([]string{eventTitle(2)}, 2),
			slices.Repeat([]string{eventTitle(1)}, 3), slices.Repeat([]string{eventTitle(3)}, 2), slices.Repeat([]string{eventTitle(4)}, 2))
		if s := made.Stories[1]; s.Importance != "" || s.Title != "" || len(s.Sentences) != 0 {
			t.Errorf("event %+v, want no importance and no text", s)
		}
		if s := made.Stories[2]; s.Importance != "notable" || len(s.Sentences) != 1 {
			t.Errorf("event %+v, want it told", s)
		}
	})

	t.Run("An event the answer forgets is kept as info", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), "2026-12-16 01:00"))
		}
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(2))}})
		made := e.today()
		wantStories(t, made, store.SectionGeneral, slices.Repeat([]string{eventTitle(2)}, 2), slices.Repeat([]string{eventTitle(1)}, 2))
		if got := made.Stories[1].Importance; got != store.ImportanceInfo {
			t.Errorf("importance %q, want info", got)
		}
	})

	t.Run("ten events at most, and what did not fit in the request ranks without importance", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		a := answer{leftOut: []string{eventTitle(0)}}
		for n := range 12 {
			for _, s := range e.sources {
				e.announce(s, fiveAM, e.entry(eventTitle(n), four))
			}
			if n > 0 {
				a.events = append(a.events, event("info", eventTitle(n)))
			}
		}
		e.sorted(store.SectionGeneral, a)
		made := e.today()
		if len(made.Stories) != 10 || made.Stories[0].Articles[0].Title != eventTitle(0) || made.Stories[0].Importance != "" || len(made.Stories[0].Sentences) != 0 {
			t.Errorf("edition %+v, want ten events, the one left out first and without text", made.Stories)
		}
		for _, w := range e.writer.writes[0].Events {
			if w.Articles[0].Title == eventTitle(0) {
				t.Error("the writing holds an event that the AI did not sort")
			}
		}
	})
}

// TestTopics follows « The tech watch holds what is relevant to a followed topic ».
func TestTopics(t *testing.T) {
	t.Parallel()

	t.Run("A topic holds two events at most", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		var a answer
		for n := range 5 {
			e.announce(octet, fiveAM, e.entry(eventTitle(n), fmt.Sprintf("2026-12-16 0%d:30", n)))
			a.events = append(a.events, event(map[bool]string{true: "java", false: "infra"}[n < 4], eventTitle(n)))
		}
		e.sorted(store.SectionTech, a)
		made := e.today()
		wantStories(t, made, store.SectionTech, []string{eventTitle(0)}, []string{eventTitle(1)}, []string{eventTitle(4)})
		for i, want := range []string{"java", "java", "infra"} {
			if s := made.Stories[i]; s.Topic != want || s.Importance != "" {
				t.Errorf("event %d: topic %q, importance %q; want %q and none", i, s.Topic, s.Importance, want)
			}
		}
	})

	t.Run("A day without anything relevant leaves the tech watch empty", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet, linkOnly(pixel))
		for n := range 12 {
			e.announce(octet, fiveAM, e.entry(eventTitle(n), four))
		}
		e.announce(pixel, fiveAM, e.entry(eventTitle(12), four)) // nothing tells whether it is relevant
		wantStories(t, e.today(), store.SectionTech)
		if n := len(slices.Concat(e.writer.sorts[0].Groups...)); n != 12 {
			t.Errorf("%d articles sorted, want 12", n)
		}
	})

	t.Run("An unknown topic keeps its event out", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		e.announce(octet, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), four), e.entry(eventTitle(3), four))
		e.sorted(store.SectionTech, answer{events: []named{event("jardin", eventTitle(1)), event("", eventTitle(2)), event("ai", eventTitle(3))}})
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(3)})
	})

	t.Run("An event of both sections is told once", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, phare, octet)
		const linked = "Valdorme : un ingénieur ausculte le barrage"
		e.announce(phare, fiveAM, e.entry(linked, "2026-12-16 02:00")) // published first, never sent
		e.announce(marais, fiveAM, e.entry(barrageFR, "2026-12-16 03:00"))
		e.announce(octet, fiveAM, e.entry("La même chose en détail", four))
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", barrageFR)}})
		e.sorted(store.SectionTech, answer{aside: []string{"La même chose en détail"}})
		made := e.today()
		if told, want := e.writer.sorts[1].Told, []store.ToldStory{{Title: barrageFR}}; !reflect.DeepEqual(told, want) {
			t.Errorf("told %+v, want %+v", told, want)
		}
		wantStories(t, made, store.SectionGeneral, []string{linked, barrageFR})
		wantStories(t, made, store.SectionTech)
	})

	t.Run("a topic whose first events have nothing new keeps its places for the next ones", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, octet)
		var a answer
		for n := range 4 {
			e.announce(octet, fiveAM, e.entry(eventTitle(n), four))
			a.events = append(a.events, event("java", eventTitle(n)))
		}
		a.aside = []string{eventTitle(0)}
		e.sorted(store.SectionTech, a)
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(1)}, []string{eventTitle(2)})
	})

	t.Run("the topics are those of the prompt contract", func(t *testing.T) {
		raw, err := os.ReadFile("../../../docs/prompt/edition/README.md")
		if err != nil {
			t.Fatal(err)
		}
		_, section, _ := strings.Cut(string(raw), "\n### Les cinq sujets\n")
		section, _, _ = strings.Cut(section, "\n## ")
		var documented []edition.Topic
		for line := range strings.Lines(section) {
			cells := strings.Split(strings.Trim(strings.TrimSpace(line), "|"), "|")
			if len(cells) != 3 {
				continue
			}
			for i := range cells {
				cells[i] = strings.TrimSpace(cells[i])
			}
			if key := strings.Trim(cells[0], "`"); key != "key" && !strings.HasPrefix(key, "-") {
				documented = append(documented, edition.Topic{Key: key, Name: cells[1], Text: cells[2]})
			}
		}
		if len(documented) != 5 || !reflect.DeepEqual(documented, edition.Topics()) {
			t.Errorf("topics %+v, want those documented %+v", edition.Topics(), documented)
		}
	})
}

// wordsOf is the number of words of the titles and sentences of made.
func wordsOf(made store.Edition) int {
	n := 0
	for _, s := range made.Stories {
		n += len(strings.Fields(s.Title))
		for _, sentence := range s.Sentences {
			n += len(strings.Fields(sentence.Text))
		}
	}
	return n
}

// sentence is a sentence of n words that says its place in its event.
func sentence(place, n int) edition.Sentence {
	return edition.Sentence{Text: fmt.Sprint(place) + strings.Repeat(" a", n-1), Sources: []int{1}}
}

// TestLength follows « An edition reads in six minutes at most ».
func TestLength(t *testing.T) {
	t.Parallel()

	// tellAll is an env of ten events in each section, whose event i of a section is told by a title
	// of five words and the sentences of text(i).
	tellAll := func(t *testing.T, general, tech func(i int) []edition.Sentence) *env {
		t.Helper()
		e := newToldEnv(t, fiveAM, marais, octet)
		var a, b answer
		for n := range 10 {
			e.announce(marais, fiveAM, e.entry(eventTitle(n), four))
			e.announce(octet, fiveAM, e.entry(eventTitle(n+10), four))
			a.events = append(a.events, event("major", eventTitle(n)))
			b.events = append(b.events, event(edition.Topics()[n%5].Key, eventTitle(n+10)))
		}
		e.sorted(store.SectionGeneral, a)
		e.sorted(store.SectionTech, b)
		for section, sentences := range map[string]func(int) []edition.Sentence{store.SectionGeneral: general, store.SectionTech: tech} {
			e.writer.write[section] = func(_ context.Context, req edition.WriteRequest) (texts []edition.Text, err error) {
				for i, w := range req.Events {
					text := edition.Text{Event: w.ID, Title: "Un titre de cinq mots", Sentences: sentences(i)}
					for j := range text.Sentences {
						text.Sentences[j].Sources = []int{w.Articles[0].ID}
					}
					texts = append(texts, text)
				}
				return texts, nil
			}
		}
		return e
	}
	// of is n sentences of words words.
	of := func(n, words int) (sentences []edition.Sentence) {
		for i := range n {
			sentences = append(sentences, sentence(i+1, words))
		}
		return sentences
	}
	// kept is the number of sentences of each event of made.
	kept := func(t *testing.T, made store.Edition) (counts []int) {
		t.Helper()
		for _, s := range made.Stories {
			counts = append(counts, len(s.Sentences))
			for i, sentence := range s.Sentences {
				if !strings.HasPrefix(sentence.Text, fmt.Sprint(i+1)) {
					t.Errorf("the sentence %d is %q, want the last ones removed", i+1, sentence.Text)
				}
			}
		}
		return counts
	}

	t.Run("An edition too long loses its last sentences", func(t *testing.T) {
		// 10 events of 65 words and 10 of 85: 1,500. The first one has a fourth sentence.
		e := tellAll(t, func(i int) []edition.Sentence {
			if i == 0 {
				return of(4, 20)
			}
			return of(3, 20)
		}, func(int) []edition.Sentence { return of(4, 20) })
		made := e.today()
		if n := wordsOf(made); n != 1380 {
			t.Errorf("%d words, want 1,380", n)
		}
		want := slices.Concat(slices.Repeat([]int{3}, 10), slices.Repeat([]int{4}, 4), slices.Repeat([]int{3}, 6))
		if got := kept(t, made); !slices.Equal(got, want) {
			t.Errorf("sentences of the events %v, want %v", got, want)
		}
		if line := e.logLines("news edition made")[0]; line["cut"] != 7.0 || line["told"] != 20.0 {
			t.Errorf("log line %v, want 7 sentences cut and 20 events told", line)
		}
	})

	t.Run("it goes round the events again, and never takes the only sentence of one", func(t *testing.T) {
		// 3,350 words, of which 1,100 for the titles and the first sentences: 5 others of 50 fit.
		e := tellAll(t, func(i int) []edition.Sentence { return of(1+i%2, 50) }, func(int) []edition.Sentence { return of(5, 50) })
		made := e.today()
		if n := wordsOf(made); n != 1350 {
			t.Errorf("%d words, want 1,350", n)
		}
		want := slices.Concat(slices.Repeat([]int{1}, 10), slices.Repeat([]int{2}, 5), slices.Repeat([]int{1}, 5))
		if got := kept(t, made); !slices.Equal(got, want) {
			t.Errorf("sentences of the events %v, want %v", got, want)
		}
	})

	t.Run("the title an event is shown with counts: its own, or the one of its first article", func(t *testing.T) {
		// 10 events of 75 words, whose own title has 15, and 10 of 85 that show the one of their article,
		// of five words.
		e := tellAll(t, func(int) []edition.Sentence { return of(3, 20) }, func(int) []edition.Sentence { return of(4, 20) })
		for section, title := range map[string]string{store.SectionGeneral: strings.Repeat("mot ", 14) + "mot", store.SectionTech: ""} {
			write := e.writer.write[section]
			e.writer.write[section] = func(ctx context.Context, req edition.WriteRequest) ([]edition.Text, error) {
				texts, err := write(ctx, req)
				for i := range texts {
					texts[i].Title = title
				}
				return texts, err
			}
		}
		made := e.today()
		shown := wordsOf(made)
		for _, s := range made.Stories {
			if s.Title == "" {
				shown += len(strings.Fields(s.Articles[0].Title))
			}
		}
		if shown > 1380 || shown <= 1380-20 {
			t.Errorf("%d words shown, want just under 1,380", shown)
		}
	})

	t.Run("first sentences alone stay, however long", func(t *testing.T) {
		long := func(int) []edition.Sentence { return of(1, 100) }
		made := tellAll(t, long, long).today()
		if got := kept(t, made); !slices.Equal(got, slices.Repeat([]int{1}, 20)) {
			t.Errorf("sentences of the events %v, want one each", got)
		}
	})
}
