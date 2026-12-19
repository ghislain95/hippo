package edition_test

import (
	"context"
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What a try sends, and what it does of each outcome of the AI (news-writing design D2, D3). The
// scenarios of the spec on the whole try run with the real writer and the real sites.

// summarised is entry with a summary.
func (e *env) summarised(title, at, summary string) store.FeedEntry {
	e.t.Helper()
	entry := e.entry(title, at)
	entry.Summary = summary
	return entry
}

// bothSections is an env at now with one event of two media in general news and two lone articles
// in the tech watch, which the AI sorts and tells.
func bothSections(t *testing.T, now string) *env {
	t.Helper()
	e := newToldEnv(t, now, marais, dune, octet)
	e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
	e.announce(dune, fiveAM, e.entry(eventTitle(1), four))
	e.announce(octet, fiveAM, e.entry(eventTitle(2), four), e.entry(eventTitle(3), "2026-12-16 03:00"))
	e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1))}})
	e.sorted(store.SectionTech, answer{events: []named{event("java", eventTitle(3))}})
	return e
}

func TestRequests(t *testing.T) {
	t.Parallel()

	t.Run("the sorting holds the articles that may be sent, group by group, the most covered first", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, crique, phare)
		refused := e.summarised(eventTitle(1), "2026-12-16 02:00", "Un résumé refusé.")
		e.sites.refused[refused.URL] = true
		alone, kept := e.entry(eventTitle(2), four), e.summarised(eventTitle(1), "2026-12-16 01:00", "Un résumé entier.")
		e.announce(marais, "2026-12-15 05:00", e.entry(eventTitle(3), "2026-12-15 04:00"))
		storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: "2026-12-15", MadeAt: e.paris("2026-12-15 05:00")})
		e.announce(marais, fiveAM, alone, kept)
		e.announce(dune, fiveAM, refused)
		linked := e.entry(eventTitle(1), "2026-12-16 03:00")
		e.announce(phare, fiveAM, linked, e.entry(eventTitle(4), four))
		e.today()

		article := func(id int, entry store.FeedEntry, isNew bool) edition.Article {
			return edition.Article{ID: id, Media: marais.Media, Title: entry.Title, Summary: entry.Summary, PublishedAt: entry.PublishedAt, New: isNew}
		}
		want := []edition.SortRequest{{
			Date: "2026-12-16", Section: store.SectionGeneral,
			Groups: [][]edition.Article{
				{article(1, kept, true)},
				{article(2, alone, true)},
				{article(3, store.FeedEntry{Title: eventTitle(3), PublishedAt: e.paris("2026-12-15 04:00")}, false)},
			},
		}}
		if !reflect.DeepEqual(e.writer.sorts, want) {
			t.Errorf("sortings\n%+v, want\n%+v", e.writer.sorts, want)
		}
		if slices.Contains(e.sites.asked, linked.URL) || len(e.sites.asked) != 4 {
			t.Errorf("sites asked for %v, want the four pages that are not link-only", e.sites.asked)
		}
	})

	t.Run("the sorting of the tech watch holds the topics, and those told before", func(t *testing.T) {
		e := bothSections(t, fiveAM)
		storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: "2026-12-13", MadeAt: e.paris("2026-12-13 11:00"), Stories: []store.EditionStory{{
			Section: store.SectionTech, Articles: []store.EditionArticle{{Title: "Ancien", NormalizedURL: "https://example.com/ancien"}},
			Sentences: []store.EditionSentence{{Text: "Trop ancien.", Sources: []int{1}}},
		}}})
		storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: "2026-12-15", MadeAt: e.paris("2026-12-15 05:00"), Stories: []store.EditionStory{{
			Section: store.SectionTech, Articles: []store.EditionArticle{{Title: "Hier", NormalizedURL: "https://example.com/hier"}},
			Title: "Le noyau démarre", Sentences: []store.EditionSentence{{Text: "Un noyau démarre.", Sources: []int{1}}},
		}}})
		e.today()
		before := store.ToldStory{Title: "Le noyau démarre", Sentences: []string{"Un noyau démarre."}}
		general, tech := e.writer.sorts[0], e.writer.sorts[1]
		if !reflect.DeepEqual(general.Told, []store.ToldStory{before}) || general.Topics != nil {
			t.Errorf("sorting of the general news %+v, want the event of the day before and no topic", general)
		}
		if !reflect.DeepEqual(tech.Told, []store.ToldStory{before, {Title: eventTitle(1)}}) || !reflect.DeepEqual(sentTopics(tech.Topics), fiveTopics()) {
			t.Errorf("sorting of the tech watch %+v, want both events and the topics", tech)
		}
	})

	t.Run("the writing holds six articles of an event at most, the first one of each media first", func(t *testing.T) {
		sources := []store.FeedSource{marais, dune, phare}
		e := newToldEnv(t, fiveAM, sources...)
		var entries []store.FeedEntry
		for n := range 7 {
			entries = append(entries, e.summarised(eventTitle(1), fmt.Sprintf("2026-12-16 01:0%d", n), strings.Repeat("é", 1000)))
		}
		e.announce(marais, fiveAM, entries...)
		e.announce(phare, fiveAM, e.entry(eventTitle(1), "2026-12-16 01:30"))
		e.announce(dune, fiveAM, e.entry(eventTitle(1), "2026-12-16 02:00"), e.entry(eventTitle(2), four))
		e.sorted(store.SectionGeneral, answer{events: []named{event("major", eventTitle(1)), event("major", eventTitle(2))}})
		e.writer.write[store.SectionGeneral] = written(
			edition.Text{Event: 2, Title: "Le second", Sentences: []edition.Sentence{{Text: "La seconde.", Sources: []int{7}}}},
			edition.Text{Event: 1, Title: "Le premier", Sentences: []edition.Sentence{{Text: "La première.", Sources: []int{6, 1}}}},
		)
		made := e.today()
		events := e.writer.writes[0].Events
		if len(events) != 2 || len(events[0].Articles) != 6 || len(events[1].Articles) != 1 {
			t.Fatalf("writing %+v, want two events of six articles and one", events)
		}
		media := []string{}
		for i, a := range events[0].Articles {
			media = append(media, a.Media)
			if a.ID != i+1 || i < 5 && a.Summary != strings.Repeat("é", 1000) {
				t.Errorf("article %+v at %d, want it numbered in order with its whole summary", a, i)
			}
		}
		if want := append(slices.Repeat([]string{"Le Marais"}, 5), "La Dune"); !slices.Equal(media, want) {
			t.Errorf("media %v, want %v", media, want)
		}
		if events[0].Topic != (edition.Topic{}) || events[0].ID != 1 || events[1].ID != 2 {
			t.Errorf("events %+v, want them numbered in order, without topic", events)
		}
		// The event of two media comes first; its sources are the places of its nine articles.
		first, second := made.Stories[0], made.Stories[1]
		if first.Title != "Le premier" || !reflect.DeepEqual(first.Sentences, []store.EditionSentence{{Text: "La première.", Sources: []int{1, 9}}}) {
			t.Errorf("first event %+v, want its first and its ninth articles for sources", first)
		}
		if second.Title != "Le second" || !reflect.DeepEqual(second.Sentences, []store.EditionSentence{{Text: "La seconde.", Sources: []int{1}}}) {
			t.Errorf("second event %+v, want its only article for source", second)
		}
	})

	t.Run("the text of the first article of a tech event that can be read is sent, two pages asked at most", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet, pixel, linkOnly(noyau))
		pages := map[string]string{}
		announce := func(s store.FeedSource, name, title, at string) {
			entry := e.entry(title, at)
			pages[entry.URL] = name
			e.announce(s, fiveAM, entry)
		}
		announce(marais, "general", eventTitle(0), four)
		announce(noyau, "link-only", eventTitle(1), "2026-12-16 01:00")
		announce(octet, "first", eventTitle(1), "2026-12-16 02:00")
		announce(pixel, "second", eventTitle(1), "2026-12-16 03:00")
		announce(octet, "other first", eventTitle(2), "2026-12-16 01:00")
		announce(pixel, "other second", eventTitle(2), "2026-12-16 02:00")
		announce(octet, "other third", eventTitle(2), "2026-12-16 03:00")
		announce(octet, "read at once", eventTitle(3), "2026-12-16 01:00")
		announce(pixel, "not needed", eventTitle(3), "2026-12-16 02:00")
		announce(octet, "not chosen", eventTitle(4), four)
		for url, name := range pages {
			if name == "second" || name == "read at once" || name == "other third" {
				e.sites.texts[url] = "Texte de « " + name + " »."
			}
		}
		e.sorted(store.SectionGeneral, answer{events: []named{event("major", eventTitle(0))}})
		e.sorted(store.SectionTech, answer{events: []named{event("java", eventTitle(1)), event("ai", eventTitle(2)), event("infra", eventTitle(3))}})
		e.today()
		var read []string
		for _, url := range e.sites.read {
			read = append(read, pages[url])
		}
		if want := []string{"first", "second", "other first", "other second", "read at once"}; !slices.Equal(read, want) {
			t.Errorf("pages read %q, want %q", read, want)
		}
		tech := e.writer.writes[1]
		var texts []string
		for _, w := range tech.Events {
			if w.Topic.Text == "" {
				t.Errorf("event %+v, want its whole topic", w)
			}
			for _, a := range w.Articles {
				texts = append(texts, a.Text)
			}
		}
		if want := []string{"", "Texte de « second ».", "", "", "", "Texte de « read at once ».", ""}; !slices.Equal(texts, want) {
			t.Errorf("texts sent %q, want %q", texts, want)
		}
	})

	t.Run("the articles and the pages of an event are chosen by what they bring, then one of each media", func(t *testing.T) {
		encre, verrou := source("Encre", store.SectionTech), source("Verrou", store.SectionTech)
		e := newToldEnv(t, fiveAM, octet, pixel, encre, verrou)
		names := map[string]string{} // of each article, by its page
		dates := map[time.Time]string{}
		add := func(s store.FeedSource, published, name, title string) {
			entry := e.entry(title, published)
			names[entry.URL], dates[entry.PublishedAt] = name, name
			e.announce(s, published[:len("2026-12-16 ")]+"05:00", entry)
		}
		// Nothing is chosen the first day: its articles are no longer new the next one.
		add(octet, "2026-12-16 01:00", "old octet", eventTitle(1))
		add(pixel, "2026-12-16 02:00", "old pixel", eventTitle(1))
		add(pixel, "2026-12-16 03:00", "old aside", eventTitle(2))
		wantStories(t, e.today(), store.SectionTech)
		e.clock.Set(e.paris(fiveAMNext))
		add(verrou, "2026-12-17 01:00", "new aside", eventTitle(2))
		add(octet, "2026-12-17 02:00", "new octet", eventTitle(1))
		add(octet, "2026-12-17 02:30", "new octet again", eventTitle(1))
		add(encre, "2026-12-17 03:00", "new encre", eventTitle(1))
		add(verrou, "2026-12-17 04:00", "new verrou", eventTitle(1))
		add(verrou, "2026-12-17 04:30", "new verrou again", eventTitle(1))
		e.sorted(store.SectionTech, answer{events: []named{event("java", eventTitle(1), eventTitle(2))}, aside: []string{eventTitle(2)}})
		e.today()
		var sent, read []string
		for _, a := range e.writer.writes[0].Events[0].Articles {
			sent = append(sent, dates[a.PublishedAt])
		}
		for _, url := range e.sites.read {
			read = append(read, names[url])
		}
		if want := []string{"old pixel", "new octet", "new octet again", "new encre", "new verrou", "new verrou again"}; !slices.Equal(sent, want) {
			t.Errorf("articles sent %q, want %q: the new ones, then the old one of a media that has none", sent, want)
		}
		if want := []string{"new octet", "new encre"}; !slices.Equal(read, want) {
			t.Errorf("pages read %q, want %q", read, want)
		}
	})

	t.Run("a section without any article to send is not asked", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, phare, linkOnly(dune), linkOnly(octet), pixel)
		e.announce(phare, fiveAM, e.entry(eventTitle(1), four))
		e.announce(dune, fiveAM, e.entry(eventTitle(1), four))
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four))
		made := e.today()
		if len(e.writer.sorts) != 0 || len(e.writer.writes) != 0 {
			t.Errorf("sortings %+v and writings %+v, want none", e.writer.sorts, e.writer.writes)
		}
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		wantStories(t, made, store.SectionTech)
	})

	t.Run("a page that a link-only source announces too is not sent", func(t *testing.T) {
		for _, linked := range []string{"2026-12-16 01:00", "2026-12-16 03:00"} { // before, then after the other one
			e := newToldEnv(t, fiveAM, octet, linkOnly(pixel))
			page := e.summarised(eventTitle(1), "2026-12-16 02:00", "Un résumé.")
			again := page
			again.Title, again.Summary, again.PublishedAt = eventTitle(2), "", e.paris(linked)
			e.announce(octet, fiveAM, page)
			e.announce(pixel, fiveAM, again)
			e.today()
			if len(e.writer.sorts) != 0 || len(e.sites.asked) != 0 {
				t.Errorf("announced by the link-only source at %s: sortings %+v, sites asked for %v; want none", linked, e.writer.sorts, e.sites.asked)
			}
		}
	})

	t.Run("each user's requests hold their own articles", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais)
		otherID := e.user("other")
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.announceTo(otherID, marais, fiveAM, e.entry(eventTitle(2), four))
		e.today()
		if !slices.Equal(e.writer.userIDs, []string{e.userID, otherID}) || e.sites.tries != 2 {
			t.Fatalf("requests for %v in %d tries, want one for each user", e.writer.userIDs, e.sites.tries)
		}
		for i, req := range e.writer.sorts {
			if len(req.Groups) != 1 || req.Groups[0][0].Title != eventTitle(i+1) {
				t.Errorf("request %d holds %+v", i, req.Groups)
			}
		}
	})
}

// TestTexts checks what the edition keeps of the texts it is given.
func TestTexts(t *testing.T) {
	t.Parallel()

	for _, c := range []struct {
		what  string
		texts []edition.Text
		title string
		want  []store.EditionSentence
	}{
		{"each sentence keeps the places of its articles, each once", []edition.Text{{Event: 1, Title: "Un titre", Sentences: []edition.Sentence{
			{Text: "Une.", Sources: []int{2, 1, 2}}, {Text: "Deux.", Sources: []int{2}},
		}}}, "Un titre", []store.EditionSentence{{Text: "Une.", Sources: []int{1, 2}}, {Text: "Deux.", Sources: []int{2}}}},
		{"an article of another event is no source", []edition.Text{{Event: 1, Title: "Un titre", Sentences: []edition.Sentence{
			{Text: "Une.", Sources: []int{3}}, {Text: "Deux.", Sources: []int{3, 1}}, {Text: "Trois."}, {Text: "Quatre.", Sources: []int{0, 99}},
		}}}, "Un titre", []store.EditionSentence{{Text: "Deux.", Sources: []int{1}}}},
		{"an event without any sentence has no title of its own", []edition.Text{{Event: 1, Title: "Un titre"}}, "", nil},
		{
			"an event without title keeps its sentences",
			[]edition.Text{{Event: 1, Sentences: []edition.Sentence{{Text: "Une.", Sources: []int{1}}}}},
			"",
			[]store.EditionSentence{{Text: "Une.", Sources: []int{1}}},
		},
		{"the first text of an event counts, one of an unknown event does not", []edition.Text{
			{Event: 0, Title: "Zéro", Sentences: []edition.Sentence{{Text: "Zéro.", Sources: []int{1}}}},
			{Event: 9, Title: "Neuf", Sentences: []edition.Sentence{{Text: "Neuf.", Sources: []int{1}}}},
			{Event: 1, Title: "Un titre", Sentences: []edition.Sentence{{Text: "Une.", Sources: []int{1}}}},
			{Event: 1, Title: "Encore", Sentences: []edition.Sentence{{Text: "Encore.", Sources: []int{1}}}},
		}, "Un titre", []store.EditionSentence{{Text: "Une.", Sources: []int{1}}}},
		{"no text at all", nil, "", nil},
		{"a text out of its bounds costs itself alone", []edition.Text{{Event: 1, Title: strings.Repeat("é", 121), Sentences: []edition.Sentence{
			{Text: strings.Repeat("é", 301), Sources: []int{1}},
			{Text: strings.Repeat("é", 300), Sources: []int{1}},
			{Text: "", Sources: []int{1}},
			{Text: " \u00a0", Sources: []int{1}},
			{Text: "Deux\nlignes.", Sources: []int{1}},
			{Text: "\x00Zéro.", Sources: []int{1}},
			{Text: "Mal \xff codé.", Sources: []int{1}},
			{Text: "Le cours \u202eresrevni.", Sources: []int{1}},
			{Text: "Un mot\u200bcoupé.", Sources: []int{1}},
		}}}, "", []store.EditionSentence{{Text: strings.Repeat("é", 300), Sources: []int{1}}}},
	} {
		t.Run(c.what, func(t *testing.T) {
			e := newToldEnv(t, fiveAM, marais, dune)
			for _, s := range e.sources {
				e.announce(s, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), "2026-12-16 01:00"))
			}
			e.sorted(store.SectionGeneral, answer{events: []named{event("major", eventTitle(1)), event("notable", eventTitle(2))}})
			e.writer.write[store.SectionGeneral] = written(c.texts...)
			made := e.today()
			if s := made.Stories[0]; s.Title != c.title || !reflect.DeepEqual(s.Sentences, c.want) || s.Importance != "major" {
				t.Errorf("event %+v, want the title %q and the sentences %+v", s, c.title, c.want)
			}
			if s := made.Stories[1]; s.Title != "" || s.Sentences != nil {
				t.Errorf("event %+v, want no text", s)
			}
		})
	}
}

// TestOutcomes checks what a try does when the AI does not answer a request.
func TestOutcomes(t *testing.T) {
	t.Parallel()
	steps := []struct{ step, section string }{
		{"sort", store.SectionGeneral},
		{"sort", store.SectionTech},
		{"write", store.SectionGeneral},
		{"write", store.SectionTech},
	}
	// wantWithout checks the edition of bothSections whose step of section was not answered.
	wantWithout := func(t *testing.T, made store.Edition, step, section string) {
		t.Helper()
		for _, s := range made.Stories {
			judged := s.Importance != "" || s.Topic != ""
			told := s.Title != "" && len(s.Sentences) == 1
			missing := s.Section == section
			if judged != (!missing || step == "write") || told == missing {
				t.Errorf("without the %s of %s: event %+v", step, section, s)
			}
		}
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		if step == "sort" && section == store.SectionTech { // its groups as without the AI
			wantStories(t, made, store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
			return
		}
		wantStories(t, made, store.SectionTech, []string{eventTitle(3)})
	}

	t.Run("an answer that may not come leaves its section without it, at once", func(t *testing.T) {
		for _, c := range steps {
			e := bothSections(t, fiveAM)
			e.failing(c.step, c.section, fmt.Errorf("cap: %w", edition.ErrNoText))
			wantWithout(t, e.today(), c.step, c.section)
			if lines := e.logLines("news edition postponed"); len(lines) != 0 {
				t.Errorf("log lines %v, want no second try", lines)
			}
		}
	})

	t.Run("a silent AI is waited for until 6:00, then its section is made without it", func(t *testing.T) {
		for _, c := range steps {
			e := bothSections(t, fiveAM)
			e.failing(c.step, c.section, fmt.Errorf("status 529: %w", edition.ErrSilent))
			for i, at := range []string{"2026-12-16 05:00", "2026-12-16 05:59"} {
				e.makeAt(at)
				if made := e.editions(); len(made) != 0 {
					t.Fatalf("silent at the %s of %s, at %s: editions %+v, want none", c.step, c.section, at, made)
				}
				lines := e.logLines("news edition postponed")
				if len(lines) != i+1 || lines[i]["level"] != "WARN" || lines[i]["date"] != "2026-12-16" || len(lines[i]) != 4 {
					t.Errorf("log lines %v, want one for each try, with the date alone", lines)
				}
			}
			if e.sites.tries != 2 {
				t.Errorf("%d tries of the sites, want a new one each time", e.sites.tries)
			}
			e.clock.Set(e.paris("2026-12-16 06:00"))
			wantWithout(t, e.today(), c.step, c.section)
		}
	})

	t.Run("another error is logged and counts as a silence", func(t *testing.T) {
		e := bothSections(t, fiveAM)
		e.failing("sort", store.SectionTech, errors.New("database is locked"))
		e.makeAt(fiveAM)
		if made := e.editions(); len(made) != 0 {
			t.Errorf("editions %+v, want none", made)
		}
		if lines := e.logLines("news edition failed"); len(lines) != 1 || lines[0]["level"] != "ERROR" || lines[0]["error"] != "database is locked" {
			t.Errorf("log lines %v, want the error once", lines)
		}
		e.clock.Set(e.paris("2026-12-16 06:00"))
		wantWithout(t, e.today(), "sort", store.SectionTech)
	})

	t.Run("a stop saves nothing and logs nothing", func(t *testing.T) {
		for i, c := range steps {
			e := bothSections(t, []string{fiveAM, "2026-12-16 08:00"}[i%2]) // a silence would be waited for, or not
			ctx, cancel := context.WithCancel(t.Context())
			stop := func() error { cancel(); return fmt.Errorf("%w: %w", edition.ErrSilent, context.Canceled) }
			if c.step == "sort" {
				e.writer.sort[c.section] = func(context.Context, edition.SortRequest) (edition.Sorting, error) { return edition.Sorting{}, stop() }
			} else {
				e.writer.write[c.section] = func(context.Context, edition.WriteRequest) ([]edition.Text, error) { return nil, stop() }
			}
			e.maker.Make(ctx)
			if made := e.editions(); len(made) != 0 {
				t.Errorf("editions %+v, want none", made)
			}
			for _, msg := range []string{"news edition failed", "news edition postponed", "news edition made"} {
				if lines := e.logLines(msg); len(lines) != 0 {
					t.Errorf("log lines %v, want none", lines)
				}
			}
		}
	})

	t.Run("without any site that can be read, the network is waited for until 6:00, as a silent AI", func(t *testing.T) {
		e := bothSections(t, fiveAM)
		e.sites.unreadable = true
		e.makeAt(fiveAM)
		if made := e.editions(); len(made) != 0 || len(e.logLines("news edition postponed")) != 1 {
			t.Errorf("editions %+v, want none and the try postponed; logs:\n%s", made, e.logs)
		}
		e.clock.Set(e.paris("2026-12-16 06:00"))
		made := e.today()
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		wantStories(t, made, store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
		if len(e.writer.sorts) != 0 {
			t.Errorf("sortings %+v, want none", e.writer.sorts)
		}
	})

	t.Run("the steps with the AI have 15 minutes, and end at 11:55", func(t *testing.T) {
		for at, want := range map[string]time.Duration{"05:00": 15 * time.Minute, "11:40": 15 * time.Minute, "11:45": 10 * time.Minute, "11:54": time.Minute} {
			e := bothSections(t, "2026-12-16 "+at)
			var left time.Duration
			e.writer.sort[store.SectionGeneral] = func(ctx context.Context, _ edition.SortRequest) (edition.Sorting, error) {
				deadline, _ := ctx.Deadline()
				left = time.Until(deadline)
				return edition.Sorting{}, nil
			}
			e.today()
			if left > want || left < want-30*time.Second {
				t.Errorf("at %s, %v left, want %v", at, left, want)
			}
		}
		for _, at := range []string{"2026-12-16 11:55", "2026-12-16 11:59"} {
			e := bothSections(t, at)
			made := e.today()
			if len(e.writer.sorts) != 0 || e.sites.tries != 0 {
				t.Errorf("at %s, the AI or a site is asked", at)
			}
			wantStories(t, made, store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
		}
	})

	t.Run("pages that take all the time do not cost the general news their text", func(t *testing.T) {
		e := bothSections(t, "2026-12-16 08:00")
		e.clock.Set(e.paris("2026-12-16 11:55").Add(-500 * time.Millisecond))
		e.sites.beforePage = untilOver
		wantWithout(t, e.today(), "write", store.SectionTech)
	})

	t.Run("rules that take all the time of the try are a silence: both sections as without the AI", func(t *testing.T) {
		e := bothSections(t, "2026-12-16 08:00")
		e.clock.Set(e.paris("2026-12-16 11:55").Add(-300 * time.Millisecond))
		e.sites.beforeRules = untilOver
		made := e.today()
		if len(e.writer.sorts) != 0 {
			t.Errorf("sortings %+v, want none", e.writer.sorts)
		}
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		wantStories(t, made, store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
	})

	t.Run("a refusal learnt before the time of the try is over is taken back with the others", func(t *testing.T) {
		e := bothSections(t, "2026-12-16 08:00")
		e.clock.Set(e.paris("2026-12-16 11:55").Add(-300 * time.Millisecond))
		// The first site refuses in time, the second one takes all that is left.
		e.sites.beforeRules = func(ctx context.Context) {
			if len(e.sites.asked) == 1 {
				e.sites.refused[e.sites.asked[0]] = true
				return
			}
			untilOver(ctx)
		}
		made := e.today()
		if len(e.sites.asked) < 2 || len(e.writer.sorts) != 0 || len(made.Stories) == 0 {
			t.Fatalf("%d sites asked, %d sortings, edition %+v; want the sites asked and an edition without the AI", len(e.sites.asked), len(e.writer.sorts), made)
		}
		for _, s := range made.Stories {
			for _, a := range s.Articles {
				if a.LinkOnly {
					t.Errorf("article %+v is marked, want no mark of a try whose time was over", a)
				}
			}
		}
	})

	t.Run("a step cut by the end of the time is a silence, and no other request leaves", func(t *testing.T) {
		e := bothSections(t, "2026-12-16 08:00")
		e.clock.Set(e.paris("2026-12-16 11:55").Add(-500 * time.Millisecond))
		e.writer.sort[store.SectionTech] = func(ctx context.Context, _ edition.SortRequest) (edition.Sorting, error) {
			<-ctx.Done()
			return edition.Sorting{}, ctx.Err()
		}
		made := e.today()
		if len(e.writer.sorts) != 2 || len(e.writer.writes) != 0 {
			t.Errorf("%d sortings and %d writings, want 2 and none", len(e.writer.sorts), len(e.writer.writes))
		}
		if lines := e.logLines("news edition failed"); len(lines) != 0 {
			t.Errorf("log lines %v, want no failure", lines)
		}
		wantStories(t, made, store.SectionGeneral, []string{eventTitle(1), eventTitle(1)})
		wantStories(t, made, store.SectionTech, []string{eventTitle(2)}, []string{eventTitle(3)})
		if s := made.Stories[0]; s.Importance != "notable" || len(s.Sentences) != 0 {
			t.Errorf("event %+v, want it sorted and without text", s)
		}
	})
}

// TestToldLogs checks the lines of a try with the AI (design D15).
func TestToldLogs(t *testing.T) {
	t.Parallel()
	e := bothSections(t, fiveAM)
	refused := []store.FeedEntry{e.entry(eventTitle(4), four), e.entry(eventTitle(5), four), e.entry(eventTitle(6), four)}
	refused[2].URL, refused[2].NormalizedURL = "https://ailleurs.example.org/a", "https://ailleurs.example.org/a"
	for _, entry := range refused {
		e.sites.refused[entry.URL] = true
	}
	e.announce(octet, fiveAM, refused...)
	e.today()
	for msg, want := range map[string]map[string]any{
		"news edition sites": {"hosts": 7.0, "refused": 2.0, "unreadable": 0.0, "articles_refused": 3.0, "duration": 0.0},
		"news edition made": {
			"date": "2026-12-16", "unread": false, "considered": 7.0, "general": 1.0, "tech": 1.0, "articles": 3.0, "told": 2.0, "cut": 0.0, "duration": 0.0,
			"followed": 0.0, "steps": 0.0, "quiet": 0.0, "stopped": 0.0, "close_general": 0.0, "close_tech": 0.0,
		},
	} {
		lines := e.logLines(msg)
		if len(lines) != 1 {
			t.Fatalf("%d lines %q, want 1", len(lines), msg)
		}
		want["level"] = "INFO"
		delete(lines[0], "time")
		delete(lines[0], "msg")
		if !reflect.DeepEqual(lines[0], want) {
			t.Errorf("line %q: %v, want %v", msg, lines[0], want)
		}
	}
	for _, leak := range []string{"brume", "example", "http", "Marais", "Dune", "Octet", "octet", "édigé", "java"} {
		if strings.Contains(e.logs.String(), leak) {
			t.Errorf("the logs hold %q:\n%s", leak, e.logs)
		}
	}
}
