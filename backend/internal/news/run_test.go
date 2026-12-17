package news_test

import (
	"fmt"
	"net/http"
	"path/filepath"
	"reflect"
	"slices"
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

// TestStartingSources follows « Each user is given the starting sources once ».
func TestStartingSources(t *testing.T) {
	t.Parallel()

	// production is a service not started yet, whose catalogue is the one of production, without network.
	production := func(t *testing.T, now string) *harness {
		t.Helper()
		h := newHarness(t, now)
		h.feeds = new(store.FeedCatalogue)
		*h.feeds = news.DefaultCatalogue().Feeds()
		h.sites.setDown(true)
		return h
	}

	t.Run("The first start gives the starting sources", func(t *testing.T) {
		h := production(t, "2026-12-15 05:00")
		h.start()
		feeds, links := storetest.Feeds(t, h.path, h.userID), storetest.FeedTopics(t, h.path, h.userID)
		counts := map[string]int{}
		for _, f := range feeds {
			counts[f.Section]++
			if f.Active {
				counts["active"]++
			}
			if f.LinkOnly {
				counts["link-only"]++
			}
			if (f.Section == store.SectionTech) != (len(links[f.Key]) > 0) {
				t.Errorf("source %s of %s serves %v", f.Key, f.Section, links[f.Key])
			}
		}
		if len(feeds) != 44 || counts["active"] != 44 || counts["general"] != 16 || counts["tech"] != 28 || counts["link-only"] != 7 {
			t.Errorf("%d sources %v, want 44 active, 16 general, 28 tech, 7 link-only", len(feeds), counts)
		}
		if world, business := feeds["bbc-world"].Media, feeds["bbc-business"].Media; world != "BBC" || business != world {
			t.Errorf("media of the BBC sources: %q and %q, want the same one", world, business)
		}
		h.wantTopics("Java et JVM", "IA pour le dev", "Infra et DevOps", "Bases de données", "Entreprises et innovations")
		if lines := h.logLines("news choices started"); len(lines) != 1 || lines[0]["topics"] != 5.0 || lines[0]["added"] != 44.0 || lines[0]["links"] != 44.0 {
			t.Errorf("log lines %v, want 5 topics, 44 sources and their 44 links", lines)
		}
	})

	t.Run("A restart neither duplicates nor reactivates a source", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		storetest.SetFeedActive(t, h.st, h.userID, "octet", false)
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

	t.Run("A source gone from the starting list stays with its user", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.serveFeed(octet, rss())
		h.start()
		h.stop()
		h.sources = []store.FeedSource{octet}
		h.start()
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 2)
		h.wantRequests(octet, 2)
		h.wantTitles("Titre a")
	})

	t.Run("A database of before the choices keeps all it holds", func(t *testing.T) {
		// The real catalogue, each source on a site of the test.
		catalogue := news.DefaultCatalogue().Feeds()
		var known []store.FeedSource // as the version before had them
		for i := range catalogue.Known {
			s := &catalogue.Known[i]
			s.URL = "http://" + s.Key + ".example.com/feed"
			if slices.Contains(catalogue.Starting, s.Key) {
				before := *s
				before.Site, before.Language = "", ""
				known = append(known, before)
			}
		}
		h := newHarness(t, "2026-12-15 08:10")
		h.feeds = &catalogue
		h.path = filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeNewsChoices(t, h.path, known)
		h.userID = seed.UserID
		h.st = storetest.OpenAt(t, h.path, h.clock.Now)
		before, articles := storetest.Feeds(t, h.path, h.userID), h.articles()
		edition, err := h.st.KeptEdition(t.Context(), h.userID, "2026-12-15")
		if err != nil || len(before) != 44 || len(articles) != 44 {
			t.Fatalf("%d sources, %d articles, %v; want 44 of each and the edition", len(before), len(articles), err)
		}
		for _, s := range known {
			h.sites.serveFeed(s, rss())
		}

		h.start() // between two reading times: nothing is asked but what the update wants
		after := storetest.Feeds(t, h.path, h.userID)
		if len(after) != 44 {
			t.Errorf("%d sources, want the same 44", len(after))
		}
		for key, was := range before {
			is := after[key]
			if is.Site == "" || is.Language == "" {
				t.Errorf("source %+v, want the site and the language of the catalogue", is)
			}
			is.Site, is.Language = "", ""
			if !reflect.DeepEqual(is, was) {
				t.Errorf("source\n%+v, want\n%+v", is, was)
			}
		}
		if after[seed.Inactive].Active || after[seed.Failed].FailureReason != "status" {
			t.Errorf("sources %+v and %+v, want one inactive and the other failing", after[seed.Inactive], after[seed.Failed])
		}
		if got := h.articles(); !reflect.DeepEqual(got, articles) {
			t.Errorf("articles %+v, want %+v", got, articles)
		}
		topics, err := h.st.Topics(t.Context(), h.userID)
		if err != nil || len(topics) != 5 {
			t.Fatalf("topics %+v, %v; want the five", topics, err)
		}
		var texts strings.Builder // of the version before, each on its line
		for _, topic := range topics {
			fmt.Fprintf(&texts, "%s|%s|%s\n", topic.Key, topic.Name, topic.Text)
		}
		if texts.String() != topicsBefore {
			t.Errorf("topics\n%s, want\n%s", texts.String(), topicsBefore)
		}
		if kept, err := h.st.KeptEdition(t.Context(), h.userID, "2026-12-15"); err != nil || !reflect.DeepEqual(kept, edition) {
			t.Errorf("edition %+v, %v; want %+v", kept, err, edition)
		}
		for i, want := range []string{"Java et JVM", "IA pour le dev", "Infra et DevOps", "Bases de données", "Entreprises et innovations", ""} {
			if got := edition.Stories[i].TopicName; got != want {
				t.Errorf("topic of the event %d: %q, want %q", i+1, got, want)
			}
		}

		h.advance("2026-12-15 09:00")
		for _, s := range known {
			requests := h.sites.requests(s)
			if want := map[bool]int{false: 1}[s.Key == seed.Inactive]; len(requests) != want {
				t.Errorf("%s: %d requests, want %d", s.Key, len(requests), want)
			}
			for _, r := range requests {
				if r.Get("If-None-Match") != "" || r.Get("If-Modified-Since") != "" {
					t.Errorf("%s: a request for what changed, want the whole feed", s.Key)
				}
			}
		}
	})

	t.Run("A restart gives nothing again", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet, phare)
		h.topics = storetest.FiveTopics[:2]
		h.sites.setDown(true)
		h.start()
		h.stop()
		storetest.UnlinkFeed(t, h.st, h.userID, "octet", "Java et JVM")
		storetest.StopTopic(t, h.st, h.userID, "Java et JVM")
		storetest.StopTopic(t, h.st, h.userID, "IA pour le dev")
		storetest.SetFeedActive(t, h.st, h.userID, "le-phare", false)

		pixel := store.FeedSource{Key: "pixel", Name: "Pixel", Media: "Pixel", Section: "tech", URL: "http://pixel.example.com/feed"}
		h.sources, h.topics = append(h.sources, pixel), storetest.FiveTopics[:3]
		h.start()
		h.wantTopics()
		feeds := storetest.Feeds(t, h.path, h.userID)
		if len(feeds) != 3 || feeds["le-phare"].Active || !feeds["le-marais"].Active || !feeds["octet"].Active {
			t.Errorf("sources %+v, want the same three, le-phare cut", feeds)
		}
		if links := storetest.FeedTopics(t, h.path, h.userID); len(links) != 0 {
			t.Errorf("links %v, want none", links)
		}
		if n := len(h.logLines("news choices started")); n != 1 {
			t.Errorf("the choices were given %d times, want once", n)
		}
		h.wantRequests(pixel, 0)
	})

	t.Run("An address changed by the user is never taken back", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.setDown(true)
		h.start()
		h.stop()
		const own = "http://mon-marais.example.com/feed"
		storetest.SetOwnAddress(t, h.st, h.userID, "le-marais", own)
		moved, other := marais, octet
		moved.URL, other.URL = "http://nouveau-marais.example.com/feed", "http://nouvel-octet.example.com/feed"
		h.sources = []store.FeedSource{moved, other}
		h.start()
		if a, b := h.feed(marais).URL, h.feed(octet).URL; a != own || b != other.URL {
			t.Errorf("addresses %s and %s, want the one of the user and the new one", a, b)
		}
	})

	t.Run("An address followed before the first start is not given again", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		added := octet
		added.Key, added.Name, added.URL = "own-abcdefgh1234", "Mon Octet", octet.URL+"/?utm_source=a"
		storetest.AddOwnFeed(t, h.st, h.userID, added)
		h.sites.serveFeed(octet, rss(entry("a")))
		h.start()
		feeds := storetest.Feeds(t, h.path, h.userID)
		if _, twice := feeds[octet.Key]; twice || len(feeds) != 2 || feeds[added.Key].Name != "Mon Octet" {
			t.Errorf("sources %+v, want le-marais and the one of the user", feeds)
		}
		if links := storetest.FeedTopics(t, h.path, h.userID)[added.Key]; !slices.Equal(links, []string{"java"}) {
			t.Errorf("the source of the user serves %q, want java", links)
		}
		h.wantRequests(octet, 1)
	})

	t.Run("An address already followed is not taken by a second source", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss())
		h.start()
		h.stop()
		added := store.FeedSource{Key: "own-abcdefgh1234", Name: "Ajout", Media: "Ajout", Section: store.SectionGeneral, URL: "http://ajout.example.com/feed"}
		storetest.AddOwnFeed(t, h.st, h.userID, added)
		h.sites.serveFeed(added, rss())
		moved := marais
		moved.URL = added.URL + "/"
		h.sources = []store.FeedSource{moved}
		h.startAt("2026-12-15 07:00")
		if got := h.feed(marais).URL; got != marais.URL {
			t.Errorf("address %s, want the former one", got)
		}
		h.wantRequests(marais, 2) // one of them at 05:00
		h.wantRequests(added, 1)
	})
}

// topicsBefore are the key, name and text of the topics of the version before the choices.
const topicsBefore = `java|Java et JVM|Nouveautés de Java et de Spring, performance, pratiques de test ; pas de tutoriels pour débutants.
ai|IA pour le dev|Agents de code, nouveaux modèles, outils et retours d'expérience ; pas de levées de fonds.
infra|Infra et DevOps|Niveau débutant : conteneurs, Kubernetes, GitHub Actions, auto-hébergement sur un NAS ; expliquer les termes.
databases|Bases de données|PostgreSQL avant tout, aussi Kafka et Redis, modélisation et optimisation.
companies|Entreprises et innovations|Groupes industriels et entreprises technologiques, contrats, recherche devenue produit, informatique quantique, énergie, puces, espace ; pas de conseils boursiers, pas de compte rendu quotidien des marchés.
`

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
		if lines := h.logLines("news choices started"); len(lines) != 1 {
			t.Errorf("%d lines for the starting choices, want one at the start only", len(lines))
		} else {
			wantLine(lines[0], map[string]any{"level": "INFO", "topics": 1.0, "added": 3.0, "links": 1.0, "changed": 0.0})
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

	t.Run("A source added by the user is logged without its site", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss())
		h.start()
		own := store.FeedSource{
			Key: "own-k3v9x2m7q1zt", Name: "Le Goéland", Media: "Le Goéland", Section: store.SectionGeneral,
			URL: "http://le-goeland.example.com/flux", Site: "le-goeland.example.com",
		}
		storetest.AddOwnFeed(t, h.st, h.userID, own)
		h.sites.serveStatus(own, http.StatusServiceUnavailable)
		h.advance("2026-12-15 07:00")
		h.wantFailing(own, "2026-12-15 05:15", "status")
		if lines := h.logLines("news source failing"); len(lines) != 1 || lines[0]["feed"] != own.Key || lines[0]["status"] != 503.0 {
			t.Errorf("log lines %v, want one that names the source by its key", lines)
		}
		for _, leak := range []string{"oéland", "goeland", "example", "http", "flux"} {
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
