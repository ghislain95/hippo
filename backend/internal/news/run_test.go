package news_test

import (
	"net/http"
	"net/url"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestRun follows « Active sources are read at the odd hours of Paris » and the scenarios of the
// other requirements that the loop answers.
func TestRun(t *testing.T) {
	t.Parallel()

	t.Run("Every source is read at each reading time", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.serveFeed(octet, rss(entry("b")))
		h.start()
		h.advance("2026-12-15 05:01")
		for _, step := range []struct {
			at   string
			want int
		}{{"2026-12-15 05:01", 1}, {"2026-12-15 06:59:59", 1}, {"2026-12-15 07:00", 2}, {"2026-12-15 08:59", 2}} {
			h.advance(step.at)
			h.wantRequests(marais, step.want)
			h.wantRequests(octet, step.want)
		}
		if lines := h.logLines("news round"); len(lines) != 2 {
			t.Errorf("%d round lines, want none for the rounds without a due source", len(lines))
		}
	})

	t.Run("A restart between two reading times reads nothing", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 03:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		h.startAt("2026-12-15 04:10")
		h.advance("2026-12-15 04:59:59")
		h.wantRequests(marais, 1)
		h.wantRequests(octet, 1)
		h.advance("2026-12-15 05:00")
		h.wantRequests(marais, 2)
		h.wantRequests(octet, 2)
	})

	t.Run("A missed reading time is caught up at once", func(t *testing.T) {
		h := newHarness(t, "2026-12-14 21:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		h.startAt("2026-12-15 08:20")
		for _, step := range []struct {
			at   string
			want int
		}{{"2026-12-15 08:20", 2}, {"2026-12-15 08:59", 2}, {"2026-12-15 09:00", 3}} {
			h.advance(step.at)
			h.wantRequests(marais, step.want)
			h.wantRequests(octet, step.want)
		}
	})

	t.Run("a NAS that slept past a reading time reads once it wakes", func(t *testing.T) {
		h := newHarness(t, "2026-12-14 21:00", marais)
		h.sites.serveFeed(marais, rss())
		h.start()
		h.clock.Set(inParis(t, "2026-12-15 08:20")) // no round in between
		h.next = h.clock.Wait(t)
		h.wantRequests(marais, 2)
		h.wantRead(marais, "2026-12-15 08:20")
	})

	t.Run("A source read in the future is read again", func(t *testing.T) {
		h := newHarness(t, "2027-03-15 05:00", marais)
		h.serveConditional(marais, rss(entry("a"))) // too old for the wrong clock: not collected
		h.start()
		h.wantTitles()
		if f := h.feed(marais); f.ETag != `"v1"` {
			t.Fatalf("source %+v, want its validator", f)
		}
		h.stop()
		h.startAt("2026-12-15 06:10")
		h.wantRequests(marais, 2)
		h.wantRead(marais, "2026-12-15 06:10")
		h.wantTitles("Titre a")
		h.advance("2026-12-15 06:59")
		h.wantRequests(marais, 2)
		h.advance("2026-12-15 07:00") // the validators serve again
		if requests := h.sites.requests(marais); len(requests) != 3 || requests[1].Get("If-None-Match") != "" || requests[2].Get("If-None-Match") != `"v1"` {
			t.Errorf("requests %v, want the second without validator and the third with it", requests)
		}
	})

	t.Run("a source read in the future, then failing, is still asked in full", func(t *testing.T) {
		h := newHarness(t, "2027-03-15 05:00", marais)
		h.serveConditional(marais, rss(entry("a")))
		h.start()
		h.stop()
		h.sites.serveStatus(marais, http.StatusServiceUnavailable)
		h.startAt("2026-12-15 06:10")
		h.wantFailing(marais, "2026-12-15 06:10", "status")
		h.serveConditional(marais, rss(entry("a")))
		h.advance("2026-12-15 07:00")
		h.wantRead(marais, "2026-12-15 07:00")
		h.wantTitles("Titre a")
	})

	t.Run("Articles deleted by a wrong clock come back", func(t *testing.T) {
		for name, readAhead := range map[string]bool{"read by the wrong clock too": true, "not read by the wrong clock": false} {
			h := newHarness(t, "2026-12-15 05:00", marais)
			h.serveConditional(marais, rss(entry("a")))
			h.start()
			h.wantTitles("Titre a")
			h.stop()
			ahead := "2027-03-15 06:00"
			if n, err := h.st.PurgeFeedEntries(t.Context(), inParis(t, ahead).Add(-store.FeedEntryRetention)); err != nil || n != 1 {
				t.Fatalf("PurgeFeedEntries = %d, %v; want 1", n, err)
			}
			h.sites.setDown(!readAhead)
			h.startAt(ahead)
			h.stop()
			h.sites.setDown(false)
			h.startAt("2026-12-15 07:10")
			t.Log(name)
			h.wantTitles("Titre a")
			h.wantRead(marais, "2026-12-15 07:10")
		}
	})

	t.Run("A source failing for more than 24 hours is asked once a day", func(t *testing.T) {
		h := newHarness(t, "2026-12-14 07:00", marais)
		h.sites.serveStatus(marais, http.StatusServiceUnavailable)
		h.start()
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 13) // at each of the reading times of 24 hours, both ends included
		h.advance("2026-12-17 07:00")
		h.wantRequests(marais, 15)
		h.wantFailing(marais, "2026-12-14 07:00", "status")
		if f := h.feed(marais); !f.LastAttempt.Equal(inParis(t, "2026-12-17 07:00")) {
			t.Errorf("last attempt at %v, want at the same reading time each day", f.LastAttempt)
		}
	})

	t.Run("A source that answers again is read at every reading time", func(t *testing.T) {
		h := newHarness(t, "2026-12-12 07:00", marais)
		h.sites.serveStatus(marais, http.StatusServiceUnavailable)
		h.start()
		h.advance("2026-12-15 06:59")
		h.wantFailing(marais, "2026-12-12 07:00", "status")
		before := len(h.sites.requests(marais))
		h.sites.serveFeed(marais, rss(entry("a")))
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, before+1)
		h.wantRead(marais, "2026-12-15 07:00")
		h.advance("2026-12-15 09:00")
		h.wantRequests(marais, before+2)
		h.wantRead(marais, "2026-12-15 09:00")
	})

	t.Run("Without network, no source is failing", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.sites.setDown(true)
		h.advance("2026-12-15 07:20")
		h.wantRead(marais, "2026-12-15 05:00")
		h.wantRead(octet, "2026-12-15 05:00")
		h.sites.setDown(false)
		h.advance("2026-12-15 07:35")
		h.wantRead(marais, "2026-12-15 07:30")
		h.wantRead(octet, "2026-12-15 07:30")
		lines := h.logLines("news round")
		if len(lines) != 4 || lines[1]["outcome"] != "network" || lines[1]["level"] != "WARN" || lines[1]["failed"] != 0.0 || lines[3]["outcome"] != "ok" {
			t.Errorf("round lines %v, want two without network, at warn, then one ok", lines)
		}
	})

	t.Run("A reading whose articles are not saved is asked again in full", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss(entry("a")), "ETag", `"v1"`)
		h.sites.serveFeed(octet, rss())
		allow := storetest.RefuseFeedEntryWrites(t, h.path)
		h.start()
		if f := h.feed(marais); f.LastAttempt != nil || f.LastSuccess != nil || f.FailingSince != nil || f.ETag != "" {
			t.Errorf("source %+v, want nothing recorded", f)
		}
		h.wantRead(octet, "2026-12-15 05:00")
		if lines := h.logLines("news reading not saved"); len(lines) != 1 || lines[0]["level"] != "ERROR" || lines[0]["feed"] != "le-marais" {
			t.Errorf("log lines %v, want the refusal at error level, with the key", lines)
		}
		allow()
		h.advance("2026-12-15 05:15")
		requests := h.sites.requests(marais)
		if len(requests) != 2 || requests[1].Get("If-None-Match") != "" {
			t.Errorf("requests %v, want a second one without validator", requests)
		}
		h.wantRequests(octet, 1)
		h.wantTitles("Titre a")
		h.wantRead(marais, "2026-12-15 05:15")
	})

	t.Run("A stop during a reading leaves the source to read", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		asked := make(chan struct{})
		h.sites.handle(marais, func(_ http.ResponseWriter, r *http.Request) {
			close(asked)
			<-r.Context().Done()
		})
		h.launch()
		select {
		case <-asked:
		case <-time.After(10 * time.Second):
			t.Fatal("the source was never asked")
		}
		begin := time.Now()
		h.stop()
		if elapsed := time.Since(begin); elapsed > 5*time.Second { // the time limit of a reading is 15 s
			t.Errorf("the stop took %v, want it not to wait for the site", elapsed)
		}
		if f := h.feed(marais); f.LastAttempt != nil || f.FailingSince != nil {
			t.Errorf("source %+v, want no attempt and no failure", f)
		}
		if strings.Contains(h.logs.String(), "ERROR") || strings.Contains(h.logs.String(), "WARN") {
			t.Errorf("a stop is logged as a problem:\n%s", h.logs)
		}
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.wantRequests(marais, 2)
		h.wantTitles("Titre a")
	})
}

// TestStartingSources follows « Each user has the starting sources ».
func TestStartingSources(t *testing.T) {
	t.Parallel()

	t.Run("The first start gives the starting sources", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", news.StartingSources()...)
		h.sites.setDown(true)
		h.start()
		feeds := storetest.Feeds(t, h.path, h.userID)
		counts := map[string]int{}
		for _, f := range feeds {
			counts[f.Section]++
			if f.Active {
				counts["active"]++
			}
			if f.LinkOnly {
				counts["link-only"]++
			}
		}
		if len(feeds) != 44 || counts["active"] != 44 || counts["general"] != 16 || counts["tech"] != 28 || counts["link-only"] != 7 {
			t.Errorf("%d sources %v, want 44 active, 16 general, 28 tech, 7 link-only", len(feeds), counts)
		}
		if world, business := feeds["bbc-world"].Media, feeds["bbc-business"].Media; world != "BBC" || business != world {
			t.Errorf("media of the BBC sources: %q and %q, want the same one", world, business)
		}
		if lines := h.logLines("news sources synchronised"); len(lines) != 1 || lines[0]["added"] != 44.0 || lines[0]["changed"] != 0.0 || lines[0]["deactivated"] != 0.0 {
			t.Errorf("log lines %v, want 44 sources added", lines)
		}
	})

	t.Run("every starting source has a key of its own, a name, a media and an https address", func(t *testing.T) {
		keys, addresses := map[string]bool{}, map[string]bool{}
		for _, s := range news.StartingSources() {
			u, err := url.Parse(s.URL)
			if err != nil || u.Scheme != "https" || u.Host == "" {
				t.Errorf("%s: address %q, want an https one", s.Key, s.URL)
			}
			if s.Key == "" || s.Name == "" || s.Media == "" || keys[s.Key] || addresses[s.URL] {
				t.Errorf("source %+v: its key, name, media or address is missing or taken", s)
			}
			keys[s.Key], addresses[s.URL] = true, true
		}
	})

	t.Run("A restart neither duplicates nor reactivates a source", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		storetest.SetFeedActive(t, h.path, h.userID, "octet", false)
		h.startAt("2026-12-15 07:00")
		if feeds := storetest.Feeds(t, h.path, h.userID); len(feeds) != 2 || !feeds["le-marais"].Active || feeds["octet"].Active {
			t.Errorf("sources %+v, want the same two, octet inactive", feeds)
		}
		h.wantRequests(octet, 1)
	})

	t.Run("A new address in the starting list replaces the old one", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")), "ETag", `"v1"`)
		h.start()
		h.sites.serveStatus(marais, http.StatusGone)
		h.advance("2026-12-15 07:10")
		h.wantFailing(marais, "2026-12-15 07:00", "status")
		h.stop()

		moved := marais
		moved.URL = "http://nouveau-marais.example.com/feed"
		h.sources = []store.FeedSource{moved}
		h.sites.serveFeed(moved, rss(entry("b")))
		h.start()
		h.wantRequests(marais, 2)
		if requests := h.sites.requests(moved); len(requests) != 1 || requests[0].Get("If-None-Match") != "" {
			t.Errorf("requests to the new address %v, want one without validator", requests)
		}
		h.wantRead(moved, "2026-12-15 07:10")
		h.wantTitles("Titre a", "Titre b")
	})

	t.Run("A source gone from the starting list is no longer read", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		h.sources = []store.FeedSource{octet}
		h.start()
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 1)
		h.wantRequests(octet, 2)
		h.wantTitles("Titre a")
	})
}

// TestLogs follows « The logs of the readings hold no content ».
func TestLogs(t *testing.T) {
	t.Parallel()

	t.Run("The log lines name sources by key and hold no content", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet, phare)
		noDate := entry("sans-date")
		noDate.date = ""
		h.sites.serveFeed(marais, rss(entry("a"), entry("b"), noDate), "ETag", `"v1"`)
		whole := rss(entry("c"), entry("d"))
		h.sites.serveFeed(octet, whole[:strings.Index(whole, "Titre d")])
		h.sites.refuse(phare, true)
		h.start()

		h.sites.serveStatus(marais, http.StatusNotModified)
		changed := entry("c")
		changed.title = "Titre corrigé"
		h.sites.serveFeed(octet, rss(changed))
		h.sites.refuse(phare, false)
		h.sites.serveFeed(phare, rss(entry("e")))
		h.advance("2026-12-15 07:00")

		// wantLine checks the fields of a line, the time and the message aside.
		wantLine := func(line, want map[string]any) {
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
		if lines := h.logLines("news sources synchronised"); len(lines) != 1 {
			t.Errorf("%d lines for the starting list, want one at the start only", len(lines))
		} else {
			wantLine(lines[0], map[string]any{"level": "INFO", "added": 3.0, "changed": 0.0, "deactivated": 0.0})
		}
		rounds := h.logLines("news round")
		if len(rounds) != 2 {
			t.Fatalf("%d round lines, want 2", len(rounds))
		}
		wantLine(rounds[0], map[string]any{
			"level": "INFO", "outcome": "ok", "read": 1.0, "unchanged": 0.0, "partial": 1.0, "failed": 1.0,
			"added": 3.0, "updated": 0.0, "ignored": 1.0, "duration": 0.0,
		})
		wantLine(rounds[1], map[string]any{
			"level": "INFO", "outcome": "ok", "read": 2.0, "unchanged": 1.0, "partial": 0.0, "failed": 0.0,
			"added": 1.0, "updated": 1.0, "ignored": 0.0, "duration": 0.0,
		})
		for msg, want := range map[string]map[string]any{
			"news source failing":      {"level": "WARN", "feed": "le-phare", "reason": "unreachable", "status": 0.0},
			"news source recovered":    {"level": "INFO", "feed": "le-phare", "reason": "unreachable"},
			"news source read in part": {"level": "WARN", "feed": "octet"},
		} {
			lines := h.logLines(msg)
			if len(lines) != 1 {
				t.Errorf("%q: %d lines, want 1", msg, len(lines))
				continue
			}
			wantLine(lines[0], want)
		}
		for _, leak := range []string{"Titre", "Résumé", "example", "http", "127.0.0.1", "/feed", "refused", "dial", "Le Phare"} {
			if strings.Contains(h.logs.String(), leak) {
				t.Errorf("the logs hold %q:\n%s", leak, h.logs)
			}
		}
	})

	t.Run("a source that goes on failing is logged once", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveStatus(marais, http.StatusNotFound)
		h.start()
		h.advance("2026-12-15 11:00")
		h.wantRequests(marais, 4)
		if lines := h.logLines("news source failing"); len(lines) != 1 || lines[0]["status"] != 404.0 || lines[0]["reason"] != "status" {
			t.Errorf("log lines %v, want one with the status", lines)
		}
	})
}
