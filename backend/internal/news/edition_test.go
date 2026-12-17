package news_test

import (
	"fmt"
	"reflect"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/news-edition/spec.md on when the edition is
// made, answered by the loop of the collector with the real maker. What an edition holds is in
// internal/edition.

// Two events, whose titles share no word.
const (
	barrage = "Le barrage de Valdorme inquiète un ingénieur"
	ferry   = "Un ferry relie les Aravelles au phare"
)

// announceEvent has the sites of marais and phare, two media of general news, announce the event
// told by title, published at at in Paris, each on its own page.
func (h *harness) announceEvent(title, at string) {
	h.t.Helper()
	for _, source := range []store.FeedSource{marais, phare} {
		h.sites.serveFeed(source, rss(item{
			title: title, link: "https://" + source.Key + ".example.com/" + at[:10], date: published(h.t, at),
		}))
	}
}

// silent has the sites of marais and phare announce nothing.
func (h *harness) silent() {
	h.sites.serveFeed(marais, rss())
	h.sites.serveFeed(phare, rss())
}

// wantEditions checks when the editions of the user were made, in Paris and in order, and returns
// them.
func (h *harness) wantEditions(made ...string) []store.Edition {
	h.t.Helper()
	editions := storetest.Editions(h.t, h.path, h.userID)
	got := []string{}
	for _, e := range editions {
		at := e.MadeAt.In(paris(h.t)).Format("2006-01-02 15:04")
		if e.Date != at[:10] {
			h.t.Errorf("the edition made at %s is the one of %s", at, e.Date)
		}
		got = append(got, at)
	}
	if !reflect.DeepEqual(got, append([]string{}, made...)) {
		h.t.Fatalf("editions made at %v, want %v; logs:\n%s", got, made, h.logs)
	}
	return editions
}

// wantEvent checks that e holds one group, the two articles of the event told by title.
func wantEvent(t *testing.T, e store.Edition, title string) {
	t.Helper()
	if len(e.Stories) != 1 || len(e.Stories[0].Articles) != 2 || e.Stories[0].Articles[0].Title != title || e.Stories[0].Articles[1].Title != title {
		t.Errorf("edition %+v, want the event %q alone, with its two articles", e, title)
	}
	if e.Unread {
		t.Error("the edition says that its sources could not be read")
	}
}

// TestEditionTime follows « One edition is made each morning after the 5:00 reading ».
func TestEditionTime(t *testing.T) {
	t.Parallel()

	t.Run("The edition is made after the 5:00 reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 04:50", marais, phare)
		h.silent()
		h.start()
		h.announceEvent(barrage, "2026-12-16 04:55")
		h.advance("2026-12-16 04:59:59")
		h.wantEditions()
		h.advance("2026-12-16 05:00")
		wantEvent(t, h.wantEditions("2026-12-16 05:00")[0], barrage)
	})

	t.Run("A restart the same morning makes no second edition", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 05:00", marais, phare)
		h.announceEvent(barrage, "2026-12-16 04:00")
		h.start()
		before := h.wantEditions("2026-12-16 05:00")
		h.stop()
		for _, source := range h.sources {
			h.sites.serveFeed(source, rss(item{title: ferry, link: "https://" + source.Key + ".example.com/b", date: published(t, "2026-12-16 07:30")}))
		}
		h.startAt("2026-12-16 08:00")
		h.wantTitles(barrage, barrage, ferry, ferry)
		h.advance("2026-12-16 12:00")
		if after := h.wantEditions("2026-12-16 05:00"); !reflect.DeepEqual(after, before) {
			t.Errorf("editions %+v, want %+v unchanged", after, before)
		}
		if lines := h.logLines("news edition failed"); len(lines) != 0 {
			t.Errorf("log lines %v, want no second try", lines)
		}
	})

	t.Run("A service that wakes up in the morning makes the edition then", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 21:00", marais, phare)
		h.silent()
		h.start()
		h.stop()
		h.announceEvent(barrage, "2026-12-16 06:00")
		h.startAt("2026-12-16 08:20")
		wantEvent(t, h.wantEditions("2026-12-16 08:20")[0], barrage)
	})

	t.Run("A service that wakes up after noon makes no edition that day", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 21:00", marais, phare)
		h.silent()
		h.start()
		h.stop()
		h.announceEvent(barrage, "2026-12-16 10:00")
		h.startAt("2026-12-16 12:30")
		h.advance("2026-12-17 04:59:59")
		h.wantEditions()
		h.advance("2026-12-17 05:00")
		wantEvent(t, h.wantEditions("2026-12-17 05:00")[0], barrage)
	})

	t.Run("A change of clock gives one edition that day", func(t *testing.T) {
		for _, c := range []struct{ evening, day string }{{"2027-03-27", "2027-03-28"}, {"2027-10-30", "2027-10-31"}} {
			h := newHarness(t, c.evening+" 22:00", marais, phare)
			h.silent()
			h.start()
			h.advance(c.day + " 23:00")
			h.wantEditions(c.day + " 05:00")
			h.stop()
		}
	})

	t.Run("no edition is made before the starting sources are written", func(t *testing.T) {
		refused := marais
		refused.Section = "sport" // the database accepts two sections only
		h := newHarness(t, "2026-12-16 11:45", refused)
		h.start()
		h.wantEditions()
		if lines := h.logLines("news round failed"); len(lines) != 1 {
			t.Errorf("%d failed rounds, want 1", len(lines))
		}
	})
}

// TestEditionNetwork follows « The edition waits for the network, not for ever ».
func TestEditionNetwork(t *testing.T) {
	t.Parallel()

	t.Run("The edition waits for a network that comes back", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 03:00", marais, phare)
		h.silent()
		h.start()
		h.announceEvent(barrage, "2026-12-16 04:30")
		h.sites.setDown(true)
		h.advance("2026-12-16 05:20")
		h.wantEditions()
		h.sites.setDown(false)
		h.advance("2026-12-16 05:59")
		wantEvent(t, h.wantEditions("2026-12-16 05:30")[0], barrage)
	})

	t.Run("Without network, the edition is made from the articles of the night", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 03:00", marais, phare)
		h.announceEvent(barrage, "2026-12-16 02:00")
		h.start()
		h.advance("2026-12-16 04:00")
		h.sites.setDown(true)
		h.advance("2026-12-16 05:59:59")
		h.wantEditions()
		h.advance("2026-12-16 06:00")
		wantEvent(t, h.wantEditions("2026-12-16 06:00")[0], barrage)
	})

	t.Run("An edition whose sources could not be read says so", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, phare)
		h.announceEvent(barrage, "2026-12-15 04:00")
		h.start()
		h.wantEditions("2026-12-15 05:00")
		h.sites.setDown(true)
		h.advance("2026-12-16 06:00")
		if e := h.wantEditions("2026-12-15 05:00", "2026-12-16 06:00")[1]; len(e.Stories) != 0 || !e.Unread {
			t.Errorf("edition %+v, want no group and its sources not read", e)
		}
	})

	t.Run("A service that wakes up late without network still makes the edition before noon", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 21:00", marais, phare)
		h.silent()
		h.start()
		h.stop()
		h.sites.setDown(true)
		h.startAt("2026-12-16 11:30")
		h.advance("2026-12-16 11:59:59")
		h.wantEditions("2026-12-16 11:30")
	})

	// The most sources a user may have read (RG-127), without network: each takes 15 seconds.
	many := make([]store.FeedSource, 120)
	for n := range many {
		name := fmt.Sprintf("source-%03d", n)
		many[n] = store.FeedSource{Key: name, Name: name, Media: name, Section: store.SectionGeneral, URL: "http://" + name + ".example.com/feed"}
	}
	slow := func(h *harness) func() {
		return func() { h.clock.Set(h.clock.Now().Add(15 * time.Second)) }
	}

	t.Run("a round of 120 sources that all time out, started at 11:15, still gives an edition before noon", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 11:15", many...)
		h.sites.setDown(true)
		h.sites.onResolve = slow(h)
		h.start()
		h.wantEditions("2026-12-16 11:45")
	})

	t.Run("an edition does not wait at 11:15 for a round that could end after noon", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 11:15", many...)
		h.sites.setDown(true) // each site fails at once, this time
		h.start()
		h.sites.onResolve = slow(h)
		h.advance("2026-12-16 12:30")
		h.wantEditions("2026-12-16 11:15")
	})
}

// TestEditionRetry follows « An edition is saved whole or not at all ».
func TestEditionRetry(t *testing.T) {
	t.Parallel()

	t.Run("An edition that cannot be saved is made again", func(t *testing.T) {
		h := newHarness(t, "2026-12-16 05:00", marais, phare)
		h.announceEvent(barrage, "2026-12-16 04:00")
		allow := storetest.RefuseEditionWrites(t, h.path)
		h.start()
		h.wantEditions()
		if lines := h.logLines("news edition failed"); len(lines) != 1 || lines[0]["level"] != "ERROR" {
			t.Errorf("log lines %v, want the refusal at error level", lines)
		}
		allow()
		h.advance("2026-12-16 05:30")
		wantEvent(t, h.wantEditions("2026-12-16 05:15")[0], barrage)
	})
}
