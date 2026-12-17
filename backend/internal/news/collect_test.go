package news_test

import (
	"compress/gzip"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/news-collection/spec.md that a round
// answers, one subtest per scenario, named after it, grouped by requirement. Those of the
// parsing alone are in internal/extraction/feedparse_test.go.

// TestCollectArticles follows « An article is kept as its source announces it », « An article is
// kept once per source », « A link-only source keeps no summary », and what is kept after a
// deletion.
func TestCollectArticles(t *testing.T) {
	t.Parallel()

	t.Run("a network down is told as such when a source is cut during the round", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.setDown(true)
		h.sites.onResolve = sync.OnceFunc(func() { storetest.SetFeedActive(t, h.st, h.userID, octet.Key, false) })
		h.start()
		if f := h.feed(marais); f.FailingSince != nil || f.LastAttempt != nil || h.feed(octet).Active {
			t.Errorf("source %+v, want no failure of its own, and octet cut", f)
		}
		if lines := h.logLines("news round"); len(lines) != 1 || lines[0]["outcome"] != "network" {
			t.Errorf("log lines %v, want one round without network", lines)
		}
	})

	t.Run("An entry without title, link or date is ignored", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		noTitle, noLink, notWeb, noDate := entry("b"), entry("c"), entry("d"), entry("e")
		noTitle.title, noLink.link, notWeb.link, noDate.date = "", "", "mailto:redaction@example.com", "hier matin"
		h.sites.serveFeed(marais, rss(entry("a"), noTitle, noLink, notWeb, noDate))
		h.start()
		h.wantTitles("Titre a")
		if lines := h.logLines("news round"); len(lines) != 1 || lines[0]["ignored"] != 4.0 || lines[0]["added"] != 1.0 {
			t.Errorf("log lines %v, want 4 entries ignored and 1 added", lines)
		}
	})

	t.Run("An article older than 7 days is ignored", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		six, eight := entry("six"), entry("huit")
		six.date, eight.date = published(t, "2026-12-09 05:00"), published(t, "2026-12-07 05:00")
		h.sites.serveFeed(marais, rss(six, eight))
		h.start()
		h.wantTitles("Titre six")
		if lines := h.logLines("news round"); len(lines) != 1 || lines[0]["ignored"] != 0.0 {
			t.Errorf("log lines %v, want an old article not counted as ignored", lines)
		}
	})

	t.Run("A future publication date becomes the time of the reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 07:00", marais)
		future := entry("a")
		future.date = published(t, "2026-12-17 07:00")
		h.sites.serveFeed(marais, rss(future))
		h.start()
		h.advance("2026-12-15 09:00")
		h.wantRequests(marais, 2)
		if a := h.articles(); len(a) != 1 || !a[0].Published.Equal(inParis(t, "2026-12-15 07:00")) {
			t.Errorf("articles %+v, want one published at 07:00", a)
		}
	})

	t.Run("The same article read twice is kept once", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 07:00", marais)
		first, again := entry("a"), entry("a")
		first.link, again.link = "https://example.com/a?utm_source=matin&id=1", "https://EXAMPLE.com/a/?id=1&utm_source=soir#haut"
		h.sites.serveFeed(marais, rss(first))
		h.start()
		// Twice in the same feed too.
		h.sites.serveFeed(marais, rss(again, first))
		h.advance("2026-12-15 09:00")
		a := h.articles()
		if len(a) != 1 || a[0].URL != first.link || a[0].NormalizedURL != "https://example.com/a?id=1" {
			t.Errorf("articles %+v, want one with its first link", a)
		}
	})

	t.Run("two entries of one feed with the same link are the first one", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 07:00", marais)
		second := entry("a")
		second.title = "Une reprise"
		h.sites.serveFeed(marais, rss(entry("a"), second))
		h.start()
		h.wantTitles("Titre a")
		if lines := h.logLines("news round"); len(lines) != 1 || lines[0]["added"] != 1.0 || lines[0]["updated"] != 0.0 {
			t.Errorf("log lines %v, want 1 article added and none updated", lines)
		}
	})

	t.Run("A changed title updates the article and not its dates", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 07:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		changed := entry("a")
		changed.title, changed.summary, changed.date = "Un titre corrigé", "Un résumé corrigé.", published(t, "2026-12-15 08:30")
		h.sites.serveFeed(marais, rss(changed))
		h.advance("2026-12-15 09:00")
		a := h.articles()
		if len(a) != 1 || a[0].Title != "Un titre corrigé" || a[0].Summary != "Un résumé corrigé." {
			t.Fatalf("articles %+v, want one with its new title and summary", a)
		}
		if !a[0].Published.Equal(inParis(t, "2026-12-15 04:00")) || !a[0].Collected.Equal(inParis(t, "2026-12-15 07:00")) {
			t.Errorf("published %v, collected %v; want the dates of the first reading", a[0].Published, a[0].Collected)
		}
	})

	t.Run("The same link in two sources is kept for each", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.serveFeed(octet, rss(entry("a")))
		h.start()
		a := h.articles()
		if len(a) != 2 || a[0].FeedKey != "le-marais" || a[1].FeedKey != "octet" || a[0].NormalizedURL != a[1].NormalizedURL {
			t.Errorf("articles %+v, want one for each source", a)
		}
	})

	t.Run("A link-only source keeps titles and links only", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", phare)
		h.sites.serveFeed(phare, `<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>`+entry("a").xml()+
			strings.Replace(entry("b").xml(), "<description>", "<content:encoded>Un long contenu.</content:encoded><description>", 1)+`</channel></rss>`)
		h.start()
		a := h.articles()
		if len(a) != 2 {
			t.Fatalf("%d articles, want 2", len(a))
		}
		for i, name := range []string{"a", "b"} {
			if a[i].Title != "Titre "+name || a[i].URL != "https://example.com/"+name || a[i].Summary != "" || !a[i].LinkOnly ||
				!a[i].Published.Equal(inParis(t, "2026-12-15 04:00")) || !a[i].Collected.Equal(inParis(t, "2026-12-15 05:00")) {
				t.Errorf("article %+v, want its title, link and dates, without summary", a[i])
			}
		}
	})

	t.Run("the date of the latest article announced is kept, even of one too old to be collected", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet, phare)
		old, older, undated, ahead := entry("vieux"), entry("plus-vieux"), entry("sans-date"), entry("demain")
		old.date, older.date = published(t, "2026-09-07 10:00"), published(t, "2026-09-01 10:00")
		undated.date, ahead.date = "", published(t, "2026-12-16 10:00")
		h.sites.serveFeed(marais, rss(older, old, undated))
		h.sites.serveFeed(octet, rss(ahead))
		h.sites.serveFeed(phare, rss(undated))
		h.start()
		h.wantTitles("Titre demain")
		if at := h.feed(marais).LatestArticle; at == nil || !at.Equal(inParis(t, "2026-09-07 10:00")) {
			t.Errorf("latest article of le-marais %v, want the one of 7 September", at)
		}
		if at := h.feed(octet).LatestArticle; at == nil || !at.Equal(inParis(t, "2026-12-15 05:00")) {
			t.Errorf("latest article of octet %v, want the time of the reading", at)
		}
		if at := h.feed(phare).LatestArticle; at != nil {
			t.Errorf("latest article of le-phare %v, want none", at)
		}
	})

	t.Run("A source that becomes link-only loses its summaries", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		if a := h.articles(); len(a) != 1 || a[0].Summary != "Résumé a." {
			t.Fatalf("articles %+v, want one with its summary", a)
		}
		h.stop()
		links := marais
		links.LinkOnly = true
		h.sources = []store.FeedSource{links}
		h.sites.serveFeed(marais, rss(entry("b"), entry("a")))
		h.start()
		h.wantTitles("Titre a", "Titre b")
		for _, a := range h.articles() {
			if a.Summary != "" {
				t.Errorf("article %+v, want no summary", a)
			}
		}
	})

	t.Run("A deleted article still announced is not collected again", func(t *testing.T) {
		h := newHarness(t, "2026-11-14 05:00", marais)
		old := entry("ancien")
		old.date = published(t, "2026-11-14 04:00")
		h.sites.serveFeed(marais, rss(old))
		h.start()
		h.wantTitles("Titre ancien")
		h.stop()
		if n, err := h.st.PurgeFeedEntries(t.Context(), inParis(t, "2026-12-15 05:00").Add(-store.FeedEntryRetention)); err != nil || n != 1 {
			t.Fatalf("PurgeFeedEntries = %d, %v; want 1", n, err)
		}
		h.startAt("2026-12-15 05:00")
		h.wantRequests(marais, 2)
		h.wantTitles()
	})
}

// TestCollectUsers follows « The sources and articles of a user are the user's own » and the
// inactive source of « Active sources are read at the odd hours of Paris ».
func TestCollectUsers(t *testing.T) {
	t.Parallel()

	t.Run("A source without a followed topic is not read", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.wantRequests(octet, 1)
		storetest.StopTopic(t, h.st, h.userID, "Java et JVM")
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 2)
		h.wantRequests(octet, 1)

		// A source that becomes to read is read within 15 minutes.
		storetest.AddTopic(t, h.st, h.userID, "Vélo à Lille", "Les pistes.")
		storetest.LinkFeed(t, h.st, h.userID, "octet", "Vélo à Lille")
		h.advance("2026-12-15 07:15")
		h.wantRequests(marais, 2)
		h.wantRequests(octet, 2)
	})

	t.Run("An inactive source is not read", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		storetest.SetFeedActive(t, h.st, h.userID, "octet", false)
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 2)
		h.wantRequests(octet, 1)
	})

	t.Run("Two users keep their own sources and articles", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais, octet)
		otherID := h.user("other")
		h.sites.serveFeed(marais, rss())
		h.sites.serveFeed(octet, rss())
		h.start()
		h.wantRequests(marais, 2) // once for each user
		storetest.SetFeedActive(t, h.st, h.userID, "octet", false)
		before := h.feed(octet)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.serveFeed(octet, rss(entry("b")))
		h.advance("2026-12-15 07:00")
		h.wantRequests(marais, 4)
		h.wantRequests(octet, 3)
		h.wantTitles("Titre a")
		if f := h.feed(octet); !f.LastAttempt.Equal(*before.LastAttempt) {
			t.Errorf("the inactive source of the first user was asked at %v", f.LastAttempt)
		}
		other := storetest.FeedEntries(t, h.path, otherID)
		if len(other) != 2 || other[0].Title != "Titre a" || other[1].Title != "Titre b" {
			t.Errorf("articles of the second user %+v, want a and b", other)
		}
		if lines := h.logLines("news round"); len(lines) != 4 {
			t.Errorf("%d round lines, want one for each user and round", len(lines))
		}
	})
}

// TestCollectFailures follows « A failed reading is recorded and the source asked again », « A
// network failure of the NAS is not a failure of the sources », « A source is asked only for what
// changed », « A damaged or hostile feed never costs more than itself » and the local address
// of « The reading of a source reaches its site alone and says nothing of the user ».
func TestCollectFailures(t *testing.T) {
	t.Parallel()

	t.Run("An error status is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.sites.serveStatus(marais, http.StatusServiceUnavailable)
		h.advance("2026-12-15 08:59")
		h.wantRequests(marais, 2)
		h.advance("2026-12-15 10:59")
		h.wantRequests(marais, 3)
		h.wantFailing(marais, "2026-12-15 07:00", "status")
		if f := h.feed(marais); !f.LastSuccess.Equal(inParis(t, "2026-12-15 05:00")) || !f.LastAttempt.Equal(inParis(t, "2026-12-15 09:00")) {
			t.Errorf("source %+v, want its last success at 05:00 and its last attempt at 09:00", f)
		}
		h.wantTitles("Titre a")
	})

	t.Run("A page that is not a feed is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, "<!DOCTYPE html><html><head><title>Accueil</title></head><body><p>Bonjour</p></body></html>")
		h.start()
		h.wantFailing(marais, "2026-12-15 05:00", "not_feed")
	})

	t.Run("A connection cut in the middle of an answer is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.handle(marais, func(rw http.ResponseWriter, _ *http.Request) {
			whole := rss(entry("a"), entry("b"))
			rw.Header().Set("Content-Length", fmt.Sprint(len(whole)))
			_, _ = rw.Write([]byte(whole[:strings.Index(whole, "Titre b")])) // the server then closes the connection
		})
		h.start()
		h.wantFailing(marais, "2026-12-15 05:00", "unreachable")
		h.wantTitles()
	})

	t.Run("A silent site among others is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", octet, marais)
		h.sites.serveFeed(marais, rss(entry("a")))
		h.sites.refuse(octet, true) // asked first: held until a site answers
		h.start()
		h.wantFailing(octet, "2026-12-15 05:00", "unreachable")
		h.wantRead(marais, "2026-12-15 05:00")
	})

	t.Run("A source that leads to a local address is never read", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", octet, marais)
		var asked atomic.Int64
		home := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { asked.Add(1) }))
		t.Cleanup(home.Close)
		h.sites.handle(octet, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, home.URL+"/feed", http.StatusFound)
		})
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.wantFailing(octet, "2026-12-15 05:00", "blocked")
		h.wantRead(marais, "2026-12-15 05:00")
		if n := asked.Load(); n != 0 {
			t.Errorf("the local address received %d requests, want none", n)
		}
	})

	t.Run("A feed broken halfway keeps the articles before the break", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		whole := rss(entry("a"), entry("b"), entry("c"))
		h.sites.serveFeed(marais, whole[:strings.Index(whole, "Titre c")+3])
		h.start()
		h.wantTitles("Titre a", "Titre b")
		h.wantRead(marais, "2026-12-15 05:00")
	})

	t.Run("A feed over 2 MB keeps the articles of its beginning", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		const limit = extraction.MaxFeedSize
		items := make([]item, 300)
		size := len(rss()) - len("</channel></rss>")
		within := 0
		for i := range items {
			items[i] = entry(fmt.Sprint(i))
			items[i].summary = strings.Repeat("mot ", 2500) // 10,000 bytes an entry
			if size += len(items[i].xml()); size <= limit {
				within++
			}
		}
		h.sites.handle(marais, func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Encoding", "gzip")
			gz := gzip.NewWriter(rw)
			_, _ = gz.Write([]byte(rss(items...)))
			_ = gz.Close()
		})
		h.start()
		a := h.articles()
		if within == 0 || within == len(items) || len(a) != within || a[within-1].Title != fmt.Sprintf("Titre %d", within-1) {
			t.Errorf("%d articles, want the %d that end before 2 MB", len(a), within)
		}
		h.wantRead(marais, "2026-12-15 05:00")
	})

	t.Run("A feed nested beyond reason is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", octet, marais)
		h.sites.serveFeed(octet, "<rss>"+strings.Repeat("<a>", extraction.MaxFeedSize/3))
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.wantFailing(octet, "2026-12-15 05:00", "not_feed")
		h.wantRead(marais, "2026-12-15 05:00")
		h.wantTitles("Titre a")
	})

	t.Run("An entry left open is dropped and the feed asked again in full", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.serveConditional(marais, strings.Replace(rss(entry("a"), entry("b"), entry("c")), "</item>", "", 1))
		h.start()
		h.wantTitles("Titre b", "Titre c")
		h.serveConditional(marais, rss(entry("a"), entry("b"), entry("c")))
		h.advance("2026-12-15 07:00")
		h.wantTitles("Titre b", "Titre c", "Titre a")
	})

	t.Run("A feed with a tag beyond reason keeps the articles before it", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", octet, marais)
		h.serveConditional(octet, strings.Replace(rss(entry("x"), entry("y")), "</item><item>", "</item><item "+strings.Repeat("a ", extraction.MaxFeedSize/4)+">", 1))
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.wantRead(octet, "2026-12-15 05:00")
		h.wantRead(marais, "2026-12-15 05:00")
		h.wantTitles("Titre x", "Titre a")
		if f := h.feed(octet); f.ETag != "" {
			t.Errorf("source %+v, want no validator after a reading in part", f)
		}
	})

	t.Run("A feed of more than 5,000 entries keeps the first 5,000", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		items := make([]item, 5001)
		for i := range items {
			items[i] = entry(fmt.Sprint(i))
			items[i].summary = ""
		}
		h.serveConditional(marais, rss(items...))
		h.start()
		if a := h.articles(); len(a) != 5000 || a[4999].Title != "Titre 4999" {
			t.Errorf("%d articles, want the first 5,000", len(a))
		}
		if f := h.feed(marais); f.ETag != "" || f.FailingSince != nil {
			t.Errorf("source %+v, want no validator and no failure", f)
		}
	})

	const modified = "Tue, 15 Dec 2026 03:30:00 GMT"
	// wantValidators checks the validators of the request n of the site, from 0.
	wantValidators := func(t *testing.T, h *harness, n int, etag, lastModified string) {
		t.Helper()
		requests := h.sites.requests(marais)
		if len(requests) != n+1 {
			t.Fatalf("%d requests, want %d", len(requests), n+1)
		}
		if got := requests[n]; got.Get("If-None-Match") != etag || got.Get("If-Modified-Since") != lastModified {
			t.Errorf("request %d carries %q and %q, want %q and %q", n, got.Get("If-None-Match"), got.Get("If-Modified-Since"), etag, lastModified)
		}
	}

	t.Run("An unchanged source is a successful reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")), "ETag", `"v1"`, "Last-Modified", modified)
		h.start()
		before := h.articles()
		wantValidators(t, h, 0, "", "")
		h.sites.serveStatus(marais, http.StatusNotModified)
		h.advance("2026-12-15 07:00")
		wantValidators(t, h, 1, `"v1"`, modified)
		h.wantRead(marais, "2026-12-15 07:00")
		if after := h.articles(); len(before) != 1 || fmt.Sprint(after) != fmt.Sprint(before) {
			t.Errorf("articles %+v, want %+v unchanged", after, before)
		}
		// An unchanged reading, then a failure, leave the validators of the articles kept.
		h.sites.serveStatus(marais, http.StatusServiceUnavailable)
		h.advance("2026-12-15 09:00")
		wantValidators(t, h, 2, `"v1"`, modified)
		h.advance("2026-12-15 11:00")
		wantValidators(t, h, 3, `"v1"`, modified)
	})

	t.Run("A feed read in part is asked again in full", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", marais)
		h.sites.serveFeed(marais, rss(entry("a")), "ETag", `"v1"`, "Last-Modified", modified)
		h.start()
		whole := rss(entry("b"), entry("c"))
		h.sites.serveFeed(marais, whole[:strings.Index(whole, "Titre c")], "ETag", `"v2"`, "Last-Modified", modified)
		h.advance("2026-12-15 07:00")
		wantValidators(t, h, 1, `"v1"`, modified)
		h.wantTitles("Titre a", "Titre b")
		h.advance("2026-12-15 09:00")
		wantValidators(t, h, 2, "", "")
	})
}

// TestCollectSlowSite depends on a short time limit: it is not parallel (docs/dev/testing.md).
func TestCollectSlowSite(t *testing.T) {
	t.Run("A site too slow is a failed reading", func(t *testing.T) {
		h := newHarness(t, "2026-12-15 05:00", octet, marais)
		h.timeout = time.Second
		h.sites.handle(octet, func(rw http.ResponseWriter, r *http.Request) {
			whole := rss(entry("lent"))
			_, _ = rw.Write([]byte(strings.TrimSuffix(whole, "</channel></rss>")))
			rw.(http.Flusher).Flush()
			<-r.Context().Done()
		})
		h.sites.serveFeed(marais, rss(entry("a")))
		h.start()
		h.wantFailing(octet, "2026-12-15 05:00", "timeout")
		h.wantRead(marais, "2026-12-15 05:00")
		h.wantTitles("Titre a")
	})
}
