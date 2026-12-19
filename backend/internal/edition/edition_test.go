package edition_test

import (
	"context"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/news-edition/spec.md on what an edition is
// made from and what it keeps; those that the loop of the collector answers are in internal/news.

// TestWindow follows « An edition covers the last 48 hours, without what was already given ».
func TestWindow(t *testing.T) {
	t.Parallel()

	t.Run("An article is in one edition only", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		a, b := e.entry(eventTitle(1), four), e.entry(eventTitle(1), four)
		e.announce(marais, fiveAM, a)
		e.announce(dune, fiveAM, b)
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.announce(marais, "2026-12-17 05:00", a, e.entry(eventTitle(2), "2026-12-17 04:00"))
		e.announce(dune, "2026-12-17 05:00", b, e.entry(eventTitle(2), "2026-12-17 04:00"))
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(2), eventTitle(2)})
	})

	t.Run("A page already given does not come back from another source", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, pixel)
		page := e.entry("Un compilateur sans pause", four)
		e.announce(octet, fiveAM, page)
		wantStories(t, e.today(), store.SectionTech, []string{page.Title})
		again := page
		again.URL, again.Title, again.PublishedAt = page.URL+"?utm_source=fil", "Sans pause : le compilateur", e.paris("2026-12-16 18:00")
		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.announce(pixel, "2026-12-17 05:00", again)
		wantStories(t, e.today(), store.SectionTech)
	})

	t.Run("An event announced on both sides of an edition enters the next one", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		const first, second = "Le barrage de Valdorme inquiète un ingénieur", "Valdorme : un ingénieur ausculte le barrage"
		e.announce(marais, fiveAM, e.entry(first, four))
		wantStories(t, e.today(), store.SectionGeneral)
		e.announce(dune, "2026-12-16 07:00", e.entry(second, "2026-12-16 06:00"))
		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.announce(marais, "2026-12-17 05:00")
		wantStories(t, e.today(), store.SectionGeneral, []string{first, second})
	})

	t.Run("An event without anything new does not come back", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		var entries []store.FeedEntry
		for n := range 12 {
			entries = append(entries, e.entry(eventTitle(n), time.Date(2026, 12, 15, 8+n, 0, 0, 0, time.UTC).Format("2006-01-02 15:04")))
		}
		e.announce(octet, fiveAM, entries...)
		if made := e.today(); len(made.Stories) != 10 {
			t.Fatalf("%d groups in the first edition, want 10 of the 12", len(made.Stories))
		}
		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.announce(octet, "2026-12-17 05:00", append(entries, e.entry(eventTitle(12), "2026-12-17 04:00"))...)
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(12)})
	})

	t.Run("a clock that was ahead costs its day and the events of that day, not the next ones", func(t *testing.T) {
		e := newEnv(t, "2026-12-17 05:00", octet) // one day ahead
		e.announce(octet, "2026-12-17 05:00", e.entry(eventTitle(0), four))
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(0)})
		e.clock.Set(e.paris(fiveAM)) // put right
		e.announce(octet, fiveAM, e.entry(eventTitle(1), four))
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(1)}) // what was given is not given again
		e.announce(octet, "2026-12-16 18:00", e.entry(eventTitle(2), "2026-12-16 17:00"))
		e.announce(octet, "2026-12-17 05:00")
		e.makeAt("2026-12-17 05:00")
		if made := e.editions(); len(made) != 2 {
			t.Fatalf("%d editions, want none more: the day has the one of the wrong clock", len(made))
		}
		e.clock.Set(e.paris("2026-12-18 05:00"))
		e.announce(octet, "2026-12-18 05:00", e.entry(eventTitle(3), "2026-12-18 04:00"))
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(3)})
	})

	t.Run("Several days without edition give 48 hours", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: "2026-12-12", MadeAt: e.paris("2026-12-12 05:00")})
		for _, s := range e.sources {
			e.announce(s, "2026-12-13 05:00", e.entry(eventTitle(1), "2026-12-13 04:00"))
			e.announce(s, "2026-12-15 05:00", e.entry(eventTitle(2), "2026-12-15 04:00"))
			e.announce(s, fiveAM)
		}
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(2), eventTitle(2)})
	})

	t.Run("An old article announced for the first time stays out", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), "2026-12-11 04:00"))
		}
		wantStories(t, e.today(), store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
	})
}

// TestCopy follows « An edition keeps its own copy of titles and links » and « A quiet day gives
// an empty edition ».
func TestCopy(t *testing.T) {
	t.Parallel()

	// told is an edition of one event, told by le-marais with a summary, then by a source of
	// another name than its media.
	told := func(t *testing.T) (e *env, first, second store.FeedEntry, want store.Edition) {
		t.Helper()
		bought := dune
		bought.Media = "Groupe des dunes"
		e = newEnv(t, fiveAM, marais, bought)
		first, second = e.entry("Le barrage de Valdorme inquiète un ingénieur", "2026-12-16 02:00"),
			e.entry("Valdorme : un ingénieur ausculte le barrage", "2026-12-16 03:00")
		first.Summary = "Une zibeline passe."
		second.URL += "?utm_source=fil" // the link as announced, not its normalised form
		e.announce(bought, four, second)
		e.announce(marais, fiveAM, first)
		return e, first, second, store.Edition{Date: "2026-12-16", MadeAt: e.paris(fiveAM), Stories: []store.EditionStory{{
			Section: store.SectionGeneral,
			Articles: []store.EditionArticle{
				{Source: "Le Marais", Media: "Le Marais", Title: first.Title, URL: first.URL, NormalizedURL: first.NormalizedURL, PublishedAt: first.PublishedAt},
				{Source: "La Dune", Media: "Groupe des dunes", Title: second.Title, URL: second.URL, NormalizedURL: second.NormalizedURL, PublishedAt: second.PublishedAt},
			},
		}}}
	}

	t.Run("A group lists its articles", func(t *testing.T) {
		e, _, _, want := told(t)
		if made := e.today(); !reflect.DeepEqual(made, want) { // a store.EditionArticle holds no summary
			t.Errorf("edition %+v, want %+v", made, want)
		}
	})

	t.Run("An edition does not change with its articles", func(t *testing.T) {
		e, first, _, want := told(t)
		e.today()
		first.Title = "Un autre titre"
		e.announce(marais, "2026-12-16 07:00", first)
		if n, err := e.st.PurgeFeedEntries(t.Context(), e.paris(fiveAM)); err != nil || n != 1 {
			t.Fatalf("PurgeFeedEntries = %d, %v; want 1", n, err)
		}
		if left := storetest.FeedEntries(t, e.path, e.userID); len(left) != 1 || left[0].Title != "Un autre titre" {
			t.Fatalf("articles %+v, want one, retitled", left)
		}
		if made := e.editions(); len(made) != 1 || !reflect.DeepEqual(made[0], want) {
			t.Errorf("editions %+v, want %+v unchanged", made, want)
		}
	})

	t.Run("An edition made without the AI holds no written text", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune, octet) // no Writer
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		made := e.today()
		if len(made.Stories) != 2 {
			t.Fatalf("edition %+v, want an event in each section", made)
		}
		for _, s := range made.Stories {
			if s.Title != "" || s.Importance != "" || s.Topic != "" || len(s.Sentences) != 0 {
				t.Errorf("event %+v, want its articles alone", s)
			}
		}
	})

	t.Run("A day with nothing to tell gives an empty edition", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announce(dune, fiveAM)
		if made := e.today(); len(made.Stories) != 0 || made.Unread {
			t.Errorf("edition %+v, want it empty, its sources read", made)
		}
	})
}

// TestUsers follows « Each user has an edition of their own ».
func TestUsers(t *testing.T) {
	t.Parallel()

	t.Run("Two users have their own editions", func(t *testing.T) {
		e := newEnv(t, "2026-12-16 04:59", marais, dune)
		otherID := e.user("other")
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(1), four))
		e.announceTo(otherID, marais, fiveAM, e.entry(eventTitle(1), four))
		e.makeAt(fiveAM)
		mine, others := e.editions(), storetest.Editions(t, e.path, otherID)
		if len(mine) != 1 || len(others) != 1 || len(others[0].Stories) != 0 {
			t.Fatalf("editions %+v and %+v, want one each, the second empty", mine, others)
		}
		wantStories(t, mine[0], store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
	})
}

// TestReadSources follows « Only the sources the user keeps feed an edition », without the AI.
func TestReadSources(t *testing.T) {
	t.Parallel()

	t.Run("A source cut in the evening is out of the next edition", func(t *testing.T) {
		e := newEnv(t, "2026-12-15 21:00", marais, dune, octet)
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, "2026-12-15 21:00", e.entry(eventTitle(1), "2026-12-15 20:00"))
		}
		e.announce(octet, "2026-12-15 21:00", e.entry(eventTitle(2), "2026-12-15 20:00"))
		e.clock.Set(e.paris("2026-12-15 23:00"))
		storetest.SetFeedActive(t, e.st, e.userID, dune.Key, false)
		e.announce(marais, fiveAM)
		e.clock.Set(e.paris(fiveAM))
		made := e.today()
		wantStories(t, made, store.SectionGeneral)
		wantStories(t, made, store.SectionTech, []string{eventTitle(2)})
	})

	t.Run("A source turned on again counts again", func(t *testing.T) {
		e := newEnv(t, "2026-12-15 21:00", marais, octet)
		e.announce(octet, "2026-12-15 20:30", e.entry(eventTitle(1), "2026-12-15 20:00"))
		storetest.SetFeedActive(t, e.st, e.userID, octet.Key, false)
		e.clock.Set(e.paris("2026-12-15 23:00"))
		storetest.SetFeedActive(t, e.st, e.userID, octet.Key, true)
		e.announce(marais, fiveAM)
		e.clock.Set(e.paris(fiveAM))
		wantStories(t, e.today(), store.SectionTech, []string{eventTitle(1)})
		if lines := e.logLines("news edition made"); len(lines) != 1 || lines[0]["considered"] != 1.0 {
			t.Errorf("log lines %v, want the article considered", lines)
		}
	})

	t.Run("a source that no topic uses any more is out, its user without any other gets no edition", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.announce(octet, fiveAM, e.entry(eventTitle(1), four))
		for _, topic := range storetest.FiveTopics {
			storetest.StopTopic(t, e.st, e.userID, topic.Name)
		}
		for _, at := range []string{fiveAM, "2026-12-16 06:30", "2026-12-16 11:59"} {
			e.makeAt(at)
		}
		if made := e.editions(); len(made) != 0 {
			t.Errorf("editions %+v, want none", made)
		}
	})
}

// TestDue checks when Make makes the edition of the day (design D2), beyond the scenarios the
// loop answers in internal/news.
func TestDue(t *testing.T) {
	t.Parallel()
	dates := func(e *env) string {
		names := []string{}
		for _, made := range e.editions() {
			names = append(names, made.Date)
		}
		return strings.Join(names, " ")
	}

	t.Run("from 05:00 to noon, once its sources were asked", func(t *testing.T) {
		for _, c := range []struct{ asked, at, want string }{
			{"2026-12-16 04:59", "2026-12-16 04:59", ""},
			{"2026-12-16 04:59", fiveAM, ""}, // it waits for the reading of 05:00
			{fiveAM, fiveAM, "2026-12-16"},
			{fiveAM, "2026-12-16 11:59", "2026-12-16"},
			{fiveAM, "2026-12-16 12:00", ""},
			{"2026-12-16 23:30", "2026-12-16 23:30", ""},
			{"2026-12-16 23:30", fiveAM, ""}, // asked by a clock that was wrong
		} {
			e := newEnv(t, c.at, marais)
			e.announce(marais, c.asked)
			e.makeAt(c.at)
			if got := dates(e); got != c.want {
				t.Errorf("asked at %s, at %s: editions %q, want %q", c.asked, c.at, got, c.want)
			}
		}
	})

	t.Run("without an answer, it waits one hour, and never so late that the next call comes after noon", func(t *testing.T) {
		for _, c := range []struct {
			calls []string // the edition is made at the last one only
		}{
			{[]string{"05:00", "05:15", "05:59", "06:00"}},
			{[]string{"10:50", "11:14", "11:15"}},
			{[]string{"11:16"}}, // the next call may come 15 minutes and a round of 30 minutes later
			{[]string{"11:59"}},
		} {
			e := newEnv(t, fiveAM, marais)
			for i, at := range c.calls {
				e.makeAt("2026-12-16 " + at)
				if made := len(e.editions()) == 1; made != (i == len(c.calls)-1) {
					t.Errorf("calls %v: made at %s: %v", c.calls, at, made)
				}
			}
			if made := e.editions(); len(made) != 1 || !made[0].Unread {
				t.Errorf("editions %+v, want one that says its sources could not be read", made)
			}
		}
	})

	t.Run("a wait starts again after a restart and on another morning", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais)
		e.makeAt(fiveAM)
		e.restart()
		e.makeAt("2026-12-16 06:00")
		e.makeAt("2026-12-17 05:00")
		if got := dates(e); got != "" {
			t.Errorf("editions %q, want none: each wait is under an hour", got)
		}
		e.makeAt("2026-12-17 09:00")
		if got := dates(e); got != "2026-12-17" {
			t.Errorf("editions %q, want the one of the second day, one hour after its first call", got)
		}
	})
}

// TestLogs follows « The logs of the edition hold no content ».
func TestLogs(t *testing.T) {
	t.Parallel()
	// wantLine checks the fields of a line, the time and the message aside.
	wantLine := func(t *testing.T, line, want map[string]any) {
		t.Helper()
		for name, value := range want {
			if line[name] != value {
				t.Errorf("line %v: %s = %v, want %v", line, name, line[name], value)
			}
		}
		if len(line) != len(want)+2 {
			t.Errorf("line %v, want the fields %v only", line, want)
		}
	}

	t.Run("The log line counts and holds no content", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune, octet)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(1), four))
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four), e.entry(eventTitle(3), four), e.entry(eventTitle(4), four))
		e.today()
		lines := e.logLines("news edition made")
		if len(lines) != 1 {
			t.Fatalf("%d lines, want 1", len(lines))
		}
		wantLine(t, lines[0], map[string]any{
			"level": "INFO", "date": "2026-12-16", "unread": false,
			"considered": 5.0, "general": 1.0, "tech": 3.0, "articles": 5.0, "told": 0.0, "cut": 0.0, "duration": 0.0,
			"followed": 0.0, "steps": 0.0, "quiet": 0.0, "stopped": 0.0, "close_general": 0.0, "close_tech": 0.0,
		})
		for _, leak := range []string{"brume", "example", "http", "Marais", "Dune", "Octet", "marais", "octet"} {
			if strings.Contains(e.logs.String(), leak) {
				t.Errorf("the logs hold %q:\n%s", leak, e.logs)
			}
		}
	})

	t.Run("an edition whose sources could not be read is logged at warn", func(t *testing.T) {
		e := newEnv(t, "2026-12-16 11:50", marais)
		e.today()
		lines := e.logLines("news edition made")
		if len(lines) != 1 || lines[0]["level"] != "WARN" || lines[0]["unread"] != true {
			t.Errorf("log lines %v, want one at warn", lines)
		}
	})

	t.Run("a failure is logged at error level without any content, a stop is not", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, fiveAM, e.entry(eventTitle(1), four))
		}
		storetest.RefuseEditionWrites(t, e.path)
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		e.maker.Make(ctx)
		if e.logs.Len() != 0 {
			t.Errorf("a stop is logged:\n%s", e.logs)
		}
		e.maker.Make(t.Context())
		lines := e.logLines("news edition failed")
		if len(lines) != 1 || lines[0]["level"] != "ERROR" || lines[0]["error"] == nil || strings.Contains(e.logs.String(), "brume") {
			t.Errorf("logs %s, want one failure without content", e.logs)
		}
		if made := e.editions(); len(made) != 0 {
			t.Errorf("editions %+v, want none", made)
		}
	})
}
