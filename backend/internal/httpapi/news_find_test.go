package httpapi_test

import (
	"compress/gzip"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of news-choices about finding a feed (news_choices_test.go). The cases of the search
// itself are in internal/extraction/feedfind_test.go.

// declaring is a page that declares the feeds at hrefs.
func declaring(hrefs ...string) string {
	var b strings.Builder
	b.WriteString("<!DOCTYPE html><html><head><title>Accueil</title>")
	for _, href := range hrefs {
		fmt.Fprintf(&b, `<link rel="alternate" type="application/rss+xml" href="%s">`, href)
	}
	b.WriteString("</head><body>Bonjour</body></html>")
	return b.String()
}

// homeServer is a server of the home network, that no policy accepts.
func homeServer(t *testing.T) *newsSites {
	t.Helper()
	return newNewsSites(t)
}

// TestLookupFeed follows « The address of a site is enough to find its feed ».
func TestLookupFeed(t *testing.T) {
	t.Parallel()

	t.Run("A site given by its name is found", func(t *testing.T) {
		f := startedNews(t)
		now := f.clock.Now()
		var items []string // seven a day for ten days, the latest first
		for i := range 70 {
			items = append(items, feedItem(fmt.Sprint(i), now.Add(-time.Hour-time.Duration(i)*24*time.Hour/7)))
		}
		slices.Reverse(items) // the order of the feed is not the one of the dates
		f.sites.page("gazette.example/", declaring("/flux"))
		f.sites.feed("gazette.example/flux", "La Gazette des dunes", items...)
		f.unchangedBy(t, func() {
			found := f.found(t, " gazette.example ")
			want := foundBody{URL: "https://gazette.example/flux", Name: "La Gazette des dunes", Site: "gazette.example", ArticlesPerWeek: 49, Titles: []string{"Titre 0", "Titre 1", "Titre 2"}}
			if found.Language == nil || *found.Language != "fr" || found.FeedID != nil || found.LinkOnly {
				t.Errorf("found %+v, want a feed in French, not refused, that the user has not", found)
			}
			found.Language = nil
			if fmt.Sprintf("%+v", found) != fmt.Sprintf("%+v", want) {
				t.Errorf("found %+v, want %+v", found, want)
			}
		})
	})

	t.Run("The address of a feed is taken as it is", func(t *testing.T) {
		f := startedNews(t)
		f.sites.handle("gazette.example/atom", func(rw http.ResponseWriter, _ *http.Request) {
			_, _ = rw.Write([]byte(`<feed xmlns="http://www.w3.org/2005/Atom"><title>La Gazette</title><link href="https://gazette.example/"/>
				<entry><title>Une dune</title><link href="https://gazette.example/a"/><updated>2026-10-27T08:00:00Z</updated></entry></feed>`))
		})
		found := f.found(t, "https://gazette.example/atom")
		if found.URL != "https://gazette.example/atom" || found.Name != "La Gazette" || found.Language != nil || !slices.Equal(found.Titles, []string{"Une dune"}) || found.ArticlesPerWeek != 7 {
			t.Errorf("found %+v, want that feed, whose article of the day makes 7 a week", found)
		}
		if asked := f.sites.requests(); !slices.Equal(asked, []string{"gazette.example/atom", "gazette.example/robots.txt"}) {
			t.Errorf("requests %q, want the feed and robots.txt", asked)
		}
	})

	t.Run("A page that declares nothing is asked at the usual addresses", func(t *testing.T) {
		f := startedNews(t)
		f.sites.page("gazette.example/blog", declaring())
		f.sites.feed("gazette.example/rss.xml", "La Gazette")
		if found := f.found(t, "gazette.example/blog"); found.URL != "https://gazette.example/rss.xml" || len(found.Titles) != 0 || found.ArticlesPerWeek != 0 {
			t.Errorf("found %+v, want the feed of /rss.xml, without any article", found)
		}
	})

	t.Run("A site without a feed says so", func(t *testing.T) {
		f := startedNews(t)
		for _, path := range []string{"/", "/feed", "/rss.xml", "/feed.xml", "/atom.xml"} {
			f.sites.page("gazette.example"+path, declaring())
		}
		assertProblemType(t, f.lookup(t, "gazette.example"), http.StatusConflict, problemNoFeed)
		if asked := f.sites.requests(); len(asked) != 5 {
			t.Errorf("requests %q, want the page and the four usual addresses", asked)
		}
	})

	t.Run("A source already there is told", func(t *testing.T) {
		f := startedNews(t)
		octet := f.choices(t).source(t, "octet").ID
		f.patched(t, octet, members{"active": false})
		f.sites.page("octet.example/", declaring("/feed?utm_source=page"))
		f.sites.feed("octet.example/feed", "Octet")
		if found := f.found(t, "octet.example"); found.FeedID == nil || *found.FeedID != octet {
			t.Errorf("found %+v, want the source %d", found, octet)
		}
		// Its address is now the user's own: the feed of the catalogue is still that source.
		storetest.SetOwnAddress(t, f.store, f.userID, "octet", "https://autre.example/feed")
		if found := f.found(t, "octet.example"); found.FeedID == nil || *found.FeedID != octet {
			t.Errorf("found %+v, want the source %d, the one of the catalogue", found, octet)
		}
	})

	t.Run("a feed found can be added, however its address was typed", func(t *testing.T) {
		f := startedNews(t)
		const path = "/le-caf%C3%A9"
		f.sites.page("xn--caf-dma.example/", declaring("/le-café"))
		f.sites.feed("xn--caf-dma.example/le-café", "Le Café")
		found := f.found(t, "Café.example")
		if found.URL != "https://xn--caf-dma.example"+path || found.Site != "xn--caf-dma.example" && found.Site != "café.example" {
			t.Errorf("found %+v, want the address as it is asked", found)
		}
		feed := f.added(t, found.URL)
		f.unchangedBy(t, func() {
			for _, again := range []string{"café.example" + path, "https://CAFÉ.example:443/le-café", "xn--caf-dma.example./le-café"} {
				assertProblemType(t, f.add(t, again), http.StatusConflict, problemAlreadyFollowed)
			}
		})
		// What is too long once encoded is refused everywhere: kept, it could never be asked again.
		long := "gazette.example/" + strings.Repeat("é", 900)
		for _, resp := range []*http.Response{f.lookup(t, long), f.add(t, long), f.patchFeed(t, feed.ID, members{"address": long})} {
			assertProblemType(t, resp, http.StatusBadRequest, problemInvalidURL)
		}
	})

	t.Run("An address that is not one is refused", func(t *testing.T) {
		f := startedNews(t)
		marais := f.choices(t).source(t, "le-marais").ID
		for _, address := range []string{"", " \n", "mailto:a@b.fr", "ftp://site.example.com", "https://nom:secret@gazette.example/", "gazette.example/" + strings.Repeat("a", 2001-len("gazette.example/"))} {
			assertProblemType(t, f.lookup(t, address), http.StatusBadRequest, problemInvalidURL)
			assertProblemType(t, f.add(t, address), http.StatusBadRequest, problemInvalidURL)
			assertProblemType(t, f.patchFeed(t, marais, members{"address": address}), http.StatusBadRequest, problemInvalidURL)
		}
		for _, body := range []string{`{"address": null}`, `{"address": 3}`, `{"address": "gazette.example", "url": "a"}`} {
			assertProblemType(t, f.do(t, http.MethodPost, "/api/news/feeds/lookup", testToken, "application/json", body), http.StatusBadRequest, blankType)
		}
		if n := f.sites.conns.Load(); n != 0 {
			t.Errorf("%d connections, want none", n)
		}
	})
}

// TestLookupSafety follows « Looking for a feed reaches the public internet only, for a bounded time »,
// its time aside (TestLookupTime).
func TestLookupSafety(t *testing.T) {
	t.Parallel()

	t.Run("A local address is never contacted", func(t *testing.T) {
		f, home := startedNews(t), homeServer(t)
		local := home.addr.String()
		home.feed(local+"/feed", "Le NAS")
		f.sites.local["maison.example"] = home.addr
		f.sites.handle("redirige.example/", func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://"+local+"/feed", http.StatusFound)
		})
		f.sites.page("declare.example/", declaring("https://"+local+"/feed", "https://maison.example/feed"))
		marais := f.choices(t).source(t, "le-marais").ID
		f.unchangedBy(t, func() {
			for _, address := range []string{"https://" + local + "/feed", "http://" + local, "https://maison.example/feed", "maison.example", "redirige.example", "declare.example", "https://[::1]:5001/", "192.168.1.10:5001"} {
				t.Log(address)
				assertProblemType(t, f.lookup(t, address), http.StatusBadRequest, problemNotPublic)
				assertProblemType(t, f.patchFeed(t, marais, members{"address": address}), http.StatusBadRequest, problemNotPublic)
				if address != "declare.example" { // to add takes a feed, not a page
					assertProblemType(t, f.add(t, address), http.StatusBadRequest, problemNotPublic)
				}
			}
		})
		// A source whose site now leads home.
		f.sites.handle("le-marais.example/feed", func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://"+local+"/feed", http.StatusFound)
		})
		f.unchangedBy(t, func() { assertProblemType(t, f.retryFeed(t, marais), http.StatusBadRequest, problemNotPublic) })
		if n := home.conns.Load(); n != 0 {
			t.Errorf("the server of the home network received %d connections, want none", n)
		}
	})

	t.Run("A page that declares a thousand feeds costs six requests", func(t *testing.T) {
		f := startedNews(t)
		var hrefs []string
		for i := range 1000 {
			path := fmt.Sprintf("/flux-%d", i)
			hrefs = append(hrefs, path)
			f.sites.page("gazette.example"+path, declaring())
		}
		f.sites.page("gazette.example/", declaring(hrefs...))
		assertProblemType(t, f.lookup(t, "gazette.example"), http.StatusConflict, problemNoFeed)
		want := []string{"/", "/flux-0", "/flux-1", "/flux-2", "/flux-3", "/flux-4"}
		if asked := f.sites.requests(); strings.Join(asked, " ") != "gazette.example"+strings.Join(want, " gazette.example") {
			t.Errorf("requests %q, want %q", asked, want)
		}
	})

	t.Run("A hostile feed is bounded and shown as text", func(t *testing.T) {
		f := startedNews(t)
		f.sites.handle("gazette.example/feed", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Encoding", "gzip")
			gz, err := gzip.NewWriterLevel(rw, gzip.BestSpeed)
			if err != nil {
				return
			}
			_, _ = gz.Write([]byte(`<rss><channel><title>&lt;h1&gt;La Gazette&lt;/h1&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title><language>&lt;b&gt;</language>`))
			for i, title := range []string{
				`&lt;b onclick="alert(1)"&gt;Une dune&lt;/b&gt;`, `<![CDATA[<script>alert(1)</script>Un marais<img src=x onerror=alert(1)>]]>`, strings.Repeat("dune ", 2000),
			} {
				fmt.Fprintf(gz, `<item><title>%s</title><link>https://gazette.example/%d</link><pubDate>%02d Dec 2026 08:00:00 +0000</pubDate></item>`, title, i, 9-i)
			}
			filler := []byte(strings.Repeat("<!-- mot -->", 1<<16))
			for range 200 << 20 / len(filler) {
				if _, err := gz.Write(filler); err != nil {
					return
				}
			}
			_ = gz.Close()
		})
		found := f.found(t, "gazette.example/feed")
		if len(found.Titles) != 3 || found.Titles[0] != "Une dune" || found.Titles[1] != "Un marais" || found.Name != "La Gazette" || found.Language != nil {
			t.Errorf("found %+v, want three titles, the first two of which are plain words", found)
		}
		for _, text := range append(found.Titles, found.Name) {
			if n := utf8.RuneCountInString(text); n > 300 || strings.ContainsAny(text, "<>") || strings.Contains(text, "alert") {
				t.Errorf("%d characters, %.80q; want 300 at most, without any tag", n, text)
			}
		}
	})
}

// TestLookupTime depends on short time limits: it is not parallel.
func TestLookupTime(t *testing.T) {
	t.Run("A site that never ends its answer is given up", func(t *testing.T) {
		// One request could last an hour: the search ends by the time it is allowed, or never.
		f := newNewsFixture(t, func(_ *news.ChoicesOptions, finder *extraction.FeedFinderOptions) {
			finder.Timeout, finder.RequestTimeout = 2*time.Second, time.Hour
		})
		f.start(t, f.userID)
		asked := make(chan struct{}, 1)
		f.sites.handle("gazette.example/", func(rw http.ResponseWriter, r *http.Request) {
			asked <- struct{}{}
			for r.Context().Err() == nil {
				_, _ = rw.Write([]byte("<"))
				rw.(http.Flusher).Flush()
				time.Sleep(50 * time.Millisecond)
			}
		})
		done := make(chan *http.Response, 1)
		go func() { done <- f.lookup(t, "gazette.example") }()
		<-asked
		// The API answers meanwhile, the writes of the choices included.
		f.patched(t, f.choices(t).source(t, "le-marais").ID, members{"active": false})
		wantStatus(t, f.get(t, "/api/stats", testToken), http.StatusOK)
		select {
		case <-done:
			t.Error("the search was over before the API answered")
		default:
		}
		assertProblemType(t, <-done, http.StatusConflict, problemSiteUnreachable)
	})
}

// TestLookupRobots follows « The user is told whether the AI may read a source ».
func TestLookupRobots(t *testing.T) {
	t.Parallel()

	t.Run("A site that refuses the AI enters the general news only", func(t *testing.T) {
		f := startedNews(t)
		f.sites.page("gazette.example/", declaring("/feed"))
		f.sites.feed("gazette.example/feed", "La Gazette", `<item><title>Une dune</title><link>https://gazette.example/a</link><pubDate>Tue, 15 Dec 2026 04:00:00 +0100</pubDate><description>Le sable.</description></item>`)
		f.sites.refuseClaude("gazette.example")
		if found := f.found(t, "gazette.example"); !found.LinkOnly {
			t.Errorf("found %+v, want it refused", found)
		}
		java := f.choices(t).topic(t, "Java et JVM").ID
		f.unchangedBy(t, func() {
			assertProblemType(t, f.add(t, "https://gazette.example/feed", java), http.StatusConflict, problemAIRefused)
		})
		if feed := f.added(t, "https://gazette.example/feed"); !feed.LinkOnly || feed.Section != "general" {
			t.Errorf("source %+v, want it link-only in the general news", feed)
		}
		f.round(t, "2026-12-15 05:00")
		entries := storetest.FeedEntries(t, f.dbPath, f.userID)
		if len(entries) != 1 || entries[0].Title != "Une dune" || entries[0].Summary != "" || !entries[0].LinkOnly {
			t.Errorf("articles %+v, want one without summary", entries)
		}
	})

	t.Run("A refusal of the AI seen once stays after an update", func(t *testing.T) {
		f := startedNews(t)
		article := func(host string) string {
			return strings.ReplaceAll(feedItem("a", inParis(t, "2026-12-15 04:00")), "articles.example", host)
		}
		for _, host := range []string{"rose.example", "gazette.example"} {
			f.sites.feed(host+"/feed", "La Rose", article(host))
			f.sites.refuseClaude(host)
		}
		if feed := f.added(t, "rose.example/feed"); !feed.LinkOnly || feed.Name != "Nom rose" {
			t.Errorf("source %+v, want the one of the catalogue, link-only", feed)
		}
		rose := f.choices(t).source(t, "rose").ID
		restart := func(url string) {
			t.Helper()
			catalogue := testCatalogue()
			catalogue.Sources[4].URL = url // rose
			if _, err := f.store.ApplyCatalogue(t.Context(), f.userID, catalogue.Feeds()); err != nil {
				t.Fatal(err)
			}
		}
		restart("https://rose.example/feed")
		f.round(t, "2026-12-15 05:00")
		restart("https://rose.example/nouveau") // the mark stays with another address of the catalogue
		if feed := f.choices(t).source(t, "rose"); !feed.LinkOnly || feed.URL != "https://rose.example/nouveau" {
			t.Errorf("source %+v, want it link-only still, at the new address", feed)
		}
		for _, e := range storetest.FeedEntries(t, f.dbPath, f.userID) {
			if e.FeedKey == "rose" && e.Summary != "" {
				t.Errorf("article %+v, want no summary", e)
			}
		}
		// The user may look again: its site then says.
		f.sites.status("rose.example/robots.txt", http.StatusNotFound)
		if feed := f.patched(t, rose, members{"address": "rose.example/feed"}); feed.LinkOnly {
			t.Errorf("source %+v, want what its site says now", feed)
		}
	})

	t.Run("An address given again on a day its rules cannot be read keeps the refusal seen before", func(t *testing.T) {
		f := startedNews(t)
		for _, host := range []string{"gazette.example", "nouvelle.example"} {
			f.sites.feed(host+"/feed", "La Gazette")
		}
		f.sites.refuseClaude("gazette.example")
		gazette := f.added(t, "gazette.example/feed").ID
		unreadable := func(host string) { f.sites.status(host+"/robots.txt", http.StatusServiceUnavailable) }
		unreadable("gazette.example")
		if feed := f.patched(t, gazette, members{"address": "gazette.example/feed?utm_source=a"}); !feed.LinkOnly {
			t.Errorf("source %+v, want it link-only still", feed)
		}
		f.sites.status("gazette.example/robots.txt", http.StatusNotFound) // its site answers, and accepts
		if feed := f.patched(t, gazette, members{"address": "gazette.example/feed"}); feed.LinkOnly {
			t.Errorf("source %+v, want what its site says now", feed)
		}
		f.sites.refuseClaude("gazette.example")
		f.patched(t, gazette, members{"address": "gazette.example/feed"})
		unreadable("nouvelle.example")
		if feed := f.patched(t, gazette, members{"address": "nouvelle.example/feed"}); feed.LinkOnly {
			t.Errorf("source %+v, want nothing of the refusal of another site", feed)
		}
	})

	t.Run("An unreadable robots.txt is not a refusal for good", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("gazette.example/feed", "La Gazette", feedItem("a", f.clock.Now()))
		for _, host := range []string{"gazette.example", "articles.example"} {
			f.sites.status(host+"/robots.txt", http.StatusServiceUnavailable)
		}
		if feed := f.added(t, "https://gazette.example/feed", f.choices(t).topic(t, "Java et JVM").ID); feed.LinkOnly {
			t.Errorf("source %+v, want it not link-only", feed)
		}
	})

	t.Run("what the catalogue knows to refuse the AI does, whatever its rules say that day", func(t *testing.T) {
		f := newNewsFixture(t)
		f.sites.feed("turing.example/feed", "Turing")
		if found := f.found(t, "turing.example/feed"); !found.LinkOnly {
			t.Errorf("found %+v, want it refused", found)
		}
		velo := f.followed(t, members{"name": "Vélo à Lille", "text": "a"}).ID
		ai := f.followed(t, members{"key": "ai", "name": "IA", "text": "a"}).ID
		f.unchangedBy(t, func() {
			assertProblemType(t, f.add(t, "https://turing.example/feed", ai, velo), http.StatusConflict, problemAIRefused)
		})
		if feed := f.added(t, "https://turing.example/feed", ai); !feed.LinkOnly || feed.Name != "Nom turing" {
			t.Errorf("source %+v, want the one of the catalogue, for the topic it is proposed for", feed)
		}
	})
}
