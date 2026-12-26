package extraction_test

import (
	"fmt"
	"net/http"
	"net/netip"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// What the extraction and the night do of a post of Reddit (RG-154, change reddit-posts): the scenarios of
// « A post of Reddit is read from its address and never opened » and of « The page of a post of Reddit is
// never asked for a cover », one subtest each, named after it. The addresses are fictional and the web is
// the one of worker_test.go: nothing asks Reddit.

const (
	redditLong = "https://www.reddit.com/r/example/comments/abc123/tuning_sqlite_on_a_small_nas/"
	// redditShort is a short address as it is shared, redditAsk the one asked in its place, and
	// redditAsked the request the web records for it.
	redditShort = "https://reddit.com/r/example/s/AbCdEf1234?share_id=x"
	redditAsk   = "https://www.reddit.com/r/example/s/AbCdEf1234"
	redditAsked = "www.reddit.com/r/example/s/AbCdEf1234?"

	redditTitle    = "Tuning sqlite on a small nas" // of redditLong
	redditUntitled = "Publication dans r/example"
)

// unfinished answers status, and location unless it is empty, then the beginning of a body that never
// ends: who reads it meets its own time limit.
func unfinished(status int, location string) http.HandlerFunc {
	return func(rw http.ResponseWriter, r *http.Request) {
		if location != "" {
			rw.Header().Set("Location", location)
		}
		rw.Header().Set("Content-Type", "text/html; charset=utf-8")
		rw.WriteHeader(status)
		_, _ = rw.Write([]byte("<html><head><title>Not the post</title>"))
		rw.(http.Flusher).Flush()
		<-r.Context().Done()
	}
}

// assertRedditPost checks a post of r/example extracted with title, from its address alone.
func assertRedditPost(t *testing.T, h *harness, id, title string) {
	t.Helper()
	item := h.item(h.owner, id)
	assertFallback(t, h, item, title)
	if item.SiteName == nil || *item.SiteName != "Reddit · r/example" {
		t.Errorf("site %q, want Reddit · r/example", deref(item.SiteName))
	}
	if content := h.content(id); content != nil {
		t.Errorf("content %q, want none", *content)
	}
}

// retriedUntilFallback has the links out of reach fail with the network until they fall back: each pass
// meets them first, then a link that answers, so that each outage counts.
func (h *harness) retriedUntilFallback(ids ...string) {
	h.t.Helper()
	other := func(n int) string {
		link := fmt.Sprintf("https://blog.example.com/other/%d", n)
		h.web.page(link, "text/html", fixture(h.t, "article.html"))
		return link
	}
	h.relay.mute(true)
	h.captureLink(other(0), false) // the network works, after the first outage
	for pass := 1; pass <= extraction.MaxNetworkRetries+1; pass++ {
		if pass == 1 {
			h.relay.wakeNow()
		} else {
			for _, id := range ids {
				if got := h.item(h.owner, id); got.Status != "queued" {
					h.t.Fatalf("before pass %d: status %q, want queued", pass, got.Status)
				}
			}
			h.captureLink(other(pass), false)
			h.endPause()
		}
		h.waitPass()
	}
	h.relay.mute(false)
}

func TestRedditPost(t *testing.T) {
	t.Parallel()

	t.Run("A long address asks nothing", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(redditLong, "text/html", fixture(t, "article.html"))
		id := h.extractLink(redditLong).ID
		assertRedditPost(t, h, id, redditTitle)
		h.assertRequested()
		if lookups := h.web.lookups.Load(); lookups != 0 {
			t.Errorf("%d host lookups, want none", lookups)
		}
		h.assertLogged(`"mode":"fallback","reason":"reddit_post","duration_ms"`)
		h.wantNoCover(id, store.CoverNone)
	})

	t.Run("A short address gives the title of its redirect", func(t *testing.T) {
		h := newHarness(t)
		h.timeout = 5 * time.Second
		h.web.handle(redditAsk, unfinished(http.StatusMovedPermanently, redditLong+"?share_id=y"))
		h.web.page(redditLong, "text/html", fixture(t, "article.html"))
		id := h.extractLink(redditShort).ID
		assertRedditPost(t, h, id, redditTitle)
		h.assertRequested(redditAsked)
		if addresses := h.policy.addresses(); len(addresses) != 1 {
			t.Errorf("addresses checked by the policy: %v, want the one of the short address alone", addresses)
		}
		h.assertLogged(`"mode":"fallback","reason":"reddit_post","http_status":301,"duration_ms"`)
		headers := h.web.headersOf(redditAsk)
		if headers.Get("User-Agent") != "Hippo/test (personal read-later)" || headers.Get("Cookie") != "" || headers.Get("Referer") != "" {
			t.Errorf("headers = %v", headers)
		}
		h.wantNoCover(id, store.CoverNone)
	})

	t.Run("A short address that leads to no post", func(t *testing.T) {
		for name, answer := range map[string]struct {
			status int
			target string
		}{
			"a page":                      {http.StatusOK, ""},
			"an error":                    {http.StatusNotFound, ""},
			"a login page":                {http.StatusFound, "https://www.reddit.com/login/?dest=%2Fr%2Fexample%2Fcomments%2Fabc123%2Fanother_title%2F"},
			"another site":                {http.StatusFound, "https://blog.example.com/r/example/comments/abc123/another_title/"},
			"a post of another community": {http.StatusFound, "https://www.reddit.com/r/other/comments/abc123/another_title/"},
			"another short address":       {http.StatusFound, "https://www.reddit.com/r/example/s/ZzZzZz9999"},
		} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				h.timeout = 5 * time.Second // reached by who reads the body: its reason would be timeout
				h.web.handle(redditAsk, unfinished(answer.status, answer.target))
				assertRedditPost(t, h, h.extractLink(redditShort).ID, redditUntitled)
				h.assertRequested(redditAsked)
				h.assertLogged(fmt.Sprintf(`"mode":"fallback","reason":"no_redirect","http_status":%d,"duration_ms"`, answer.status))
			})
		}
	})

	t.Run("A short address during a network outage", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, redditLong)
		h.web.failDNS.Store(true)
		h.start()
		id := h.captureLink(redditShort, false).ID
		h.waitPass()
		h.assertWaiting(id)
		h.assertLogged(`"msg":"item extraction postponed"`)
		h.web.failDNS.Store(false)
		h.endPause()
		h.waitPass()
		assertRedditPost(t, h, id, redditTitle)
		h.assertRequested(redditAsked)
	})

	t.Run("A kept news item of Reddit follows its own rules", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(redditLong, "text/html", fixture(t, "article.html"))
		h.web.robots("https://www.reddit.com", refusesClaude)
		h.edition(h.owner, article(redditLong, false))
		id := h.keep(redditLong).ID
		h.start()
		h.wantLinkOnly(id)
		if title := h.item(h.owner, id).Title; title != "Un titre d'édition" {
			t.Errorf("title %q, want the one of the edition", title)
		}
		h.wantAsked("www.reddit.com/robots.txt")
	})

	t.Run("A link that leads to a post stops before it", func(t *testing.T) {
		for name, tc := range map[string]struct {
			link, target string
			title        string
			asked        []string
		}{
			"another site":                 {"https://go.example.com/abc123", redditLong, redditTitle, []string{"go.example.com/abc123?"}},
			"a post without a short title": {"https://go.example.com/abc123", "https://www.reddit.com/r/example/comments/abc123/", "go.example.com", []string{"go.example.com/abc123?"}},
			"the short address of a post":  {"https://go.example.com/abc123", redditShort, "go.example.com", []string{"go.example.com/abc123?"}},
		} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				h.web.page(redditLong, "text/html", fixture(t, "article.html"))
				h.web.redirect(tc.link, tc.target)
				id := h.extractLink(tc.link).ID
				assertRedditPost(t, h, id, tc.title)
				h.assertRequested(tc.asked...)
				h.assertLogged(`"mode":"fallback","reason":"reddit_post","http_status":302,"duration_ms"`)
				h.wantNoCover(id, store.CoverNone)
			})
		}
	})

	t.Run("A kept news item that leads to a post follows the rules of Reddit", func(t *testing.T) {
		const link = "https://go.example.com/abc123"
		for name, tc := range map[string]struct {
			link, from string // the link kept, and the address asked for its redirect
			asked      []string
		}{
			"by the link of another site": {link, link, []string{"go.example.com/robots.txt", "go.example.com/abc123", "www.reddit.com/robots.txt"}},
			"by a short address":          {redditShort, redditAsk, []string{"www.reddit.com/robots.txt", "www.reddit.com/r/example/s/AbCdEf1234"}},
		} {
			for _, refused := range []bool{true, false} {
				t.Run(fmt.Sprintf("%s, refused %t", name, refused), func(t *testing.T) {
					h := newHarness(t)
					h.web.redirect(tc.from, redditLong)
					h.web.page(redditLong, "text/html", fixture(t, "article.html"))
					if refused {
						h.web.robots("https://www.reddit.com", "User-agent: *\nDisallow: /r/example/comments/\n")
					}
					h.edition(h.owner, article(tc.link, false))
					id := h.keep(tc.link).ID
					h.start()
					if refused {
						h.wantLinkOnly(id)
					} else {
						assertRedditPost(t, h, id, "Un titre d'édition")
					}
					h.wantAsked(tc.asked...)
				})
			}
		}
	})

	t.Run("a kept link that no edition holds takes the title of the post", func(t *testing.T) {
		h := newHarness(t)
		const link = "https://go.example.com/abc123"
		h.web.redirect(link, redditLong)
		id := h.keep(link).ID
		h.start()
		assertRedditPost(t, h, id, redditTitle)
	})

	t.Run("A post whose address does not say its community", func(t *testing.T) {
		const asked = "https://www.reddit.com/comments/abc123"
		for name, tc := range map[string]struct {
			link, target string
			title, site  string
			log          string
		}{
			"named by its redirect": {"https://redd.it/abc123", redditLong, redditTitle, "Reddit · r/example", `"reason":"reddit_post","http_status":301`},
			"without redirect":      {"https://www.reddit.com/gallery/abc123", "", "Publication Reddit", "Reddit · publication", `"reason":"no_redirect","http_status":200`},
		} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				h.timeout = 5 * time.Second // reached by who reads the body: its reason would be timeout
				status := http.StatusOK
				if tc.target != "" {
					status = http.StatusMovedPermanently
				}
				h.web.handle(asked, unfinished(status, tc.target))
				item := h.extractLink(tc.link)
				assertFallback(t, h, item, tc.title)
				if site := deref(item.SiteName); site != tc.site || h.content(item.ID) != nil {
					t.Errorf("site %q, want %q without content", site, tc.site)
				}
				h.assertRequested("www.reddit.com/comments/abc123?")
				h.assertLogged(tc.log)
			})
		}
	})

	t.Run("The other pages of Reddit are read as any page", func(t *testing.T) {
		h := newHarness(t)
		const community = "https://www.reddit.com/r/example/"
		h.web.page(community, "text/html", fixture(t, "article.html"))
		assertExtracted(t, h.extractLink(community), "full")
		h.assertRequested("www.reddit.com/r/example/?")
	})

	t.Run("a kept short address is judged on the address asked, and keeps the title of the edition", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, redditLong)
		h.edition(h.owner, article(redditShort, false))
		id := h.keep(redditShort).ID
		h.start()
		assertRedditPost(t, h, id, "Un titre d'édition")
		h.wantAsked("www.reddit.com/robots.txt", "www.reddit.com/r/example/s/AbCdEf1234")
	})

	t.Run("a kept short address that Reddit refuses to the AI is a link", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, redditLong)
		h.web.robots("https://www.reddit.com", "User-agent: *\nDisallow: /r/example/s/\n")
		id := h.keep(redditShort).ID
		h.start()
		h.wantLinkOnly(id)
		h.wantAsked("www.reddit.com/robots.txt")
	})

	t.Run("the community keeps the case of the address captured", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, "https://old.reddit.com/r/Example/comments/abc123/tuning_sqlite_on_a_small_nas/")
		assertRedditPost(t, h, h.extractLink(redditShort).ID, redditTitle)
		h.assertRequested(redditAsked)
	})

	t.Run("a redirect to a post without a short title leaves its community for title", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, "https://www.reddit.com/r/example/comments/abc123/")
		assertRedditPost(t, h, h.extractLink(redditShort).ID, redditUntitled)
		h.assertLogged(`"reason":"reddit_post","http_status":302`)
	})

	t.Run("a post still queued with its host for title gets the one of its address", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(redditAsk, redditLong)
		queued := func(address string) string {
			return h.captureOf(store.NewItem{Kind: "link", Source: "share", Title: "www.reddit.com", URL: &address, NormalizedURL: &address})
		}
		long, short := queued(redditLong), queued(redditAsk)
		h.start()
		assertRedditPost(t, h, long, redditTitle)
		assertRedditPost(t, h, short, redditTitle)
	})

	t.Run("a short address that fails keeps the name and the site of its post", func(t *testing.T) {
		for reason, fail := range map[string]func(h *harness){
			"timeout": func(h *harness) {
				h.timeout = 500 * time.Millisecond
				h.web.handle(redditAsk, func(_ http.ResponseWriter, r *http.Request) { <-r.Context().Done() }) // not even its headers
			},
			"unreachable": func(h *harness) { h.web.cut(redditAsk) },
			"blocked":     func(h *harness) { h.web.resolveTo("www.reddit.com", netip.MustParseAddrPort("192.168.1.10:443")) },
		} {
			t.Run(reason, func(t *testing.T) {
				h := newHarness(t)
				fail(h)
				assertRedditPost(t, h, h.extractLink(redditShort).ID, redditUntitled)
				h.assertLogged(`"mode":"fallback","reason":"` + reason + `"`)
			})
		}
	})

	t.Run("a post whose attempt never finished keeps the name of its address", func(t *testing.T) {
		h := newHarness(t)
		id := h.captureLink(redditLong, false).ID
		h.started(id)
		h.start()
		assertRedditPost(t, h, id, redditTitle)
		h.assertRequested()
	})

	t.Run("a stop while the short address is asked leaves the item queued", func(t *testing.T) {
		h := newHarness(t)
		asked, _ := h.web.held(t, redditAsk, nil)
		stop := h.start()
		id := h.captureLink(redditShort, false).ID
		waitFor(t, asked, "the short address was never asked")
		stop()
		h.assertWaiting(id)
	})

	t.Run("a long address is extracted during an outage, and says nothing of the network", func(t *testing.T) {
		h := newHarness(t)
		const dead = "https://unresolved.example.com/a"
		h.web.failDNS.Store(true)
		h.start()
		h.relay.mute(true)
		lost := h.captureLink(dead, false).ID
		// Two links more are the probes of the pass: a third host would end it.
		h.captureLink("https://un.example.com/a", false)
		h.captureLink("https://deux.example.com/a", false)
		for pass := 1; pass <= extraction.MaxNetworkRetries+1; pass++ {
			post := h.captureLink(fmt.Sprintf("https://www.reddit.com/r/example/comments/abc%d/tuning_sqlite/", pass), false).ID
			if pass == 1 {
				h.relay.wakeNow()
			} else {
				h.endPause()
			}
			h.waitPass()
			assertRedditPost(t, h, post, "Tuning sqlite")
		}
		queued := h.queued(h.owner)
		if len(queued) != 3 || queued[0].ID != lost {
			t.Fatalf("queued = %+v, want the three links out of reach", queued)
		}
		for _, item := range queued {
			if item.NetworkRetries != 0 {
				t.Errorf("%d outages counted, want none: no site answered", item.NetworkRetries)
			}
		}
	})

	t.Run("two short addresses are behind the same host", func(t *testing.T) {
		h := newHarness(t)
		h.web.failHost("www.reddit.com")
		h.captureLink(redditShort, false)
		h.captureLink("https://old.reddit.com/r/example/s/ZzZzZz9999", false)
		h.start()
		if lookups := h.web.lookups.Load(); lookups != 1 {
			t.Errorf("%d host lookups in a pass, want 1: the host just failed", lookups)
		}
	})
}

func TestRedditPostByNight(t *testing.T) {
	t.Parallel()

	t.Run("A night stops before a post", func(t *testing.T) {
		h := newHarness(t)
		const link = "https://go.example.com/abc123"
		h.web.withImage(redditLong, "https://img.example.com/reddit.jpg")
		h.web.redirect(link, redditLong)
		id := h.already(link)
		h.start()
		h.night()
		h.assertRequested("go.example.com/abc123?")
		h.wantNoCover(id, store.CoverNone)
	})

	t.Run("a post does not hide an outage of the network", func(t *testing.T) {
		h := newHarness(t)
		h.web.failDNS.Store(true)
		for n := range 8 {
			h.already(fmt.Sprintf("https://blog.example.com/%d", n))
			h.already(fmt.Sprintf("https://www.reddit.com/r/example/comments/abc%d/title/", n))
		}
		h.start()
		h.night()
		if lookups := h.web.lookups.Load(); lookups != 3 {
			t.Errorf("%d links tried without network, want 3", lookups)
		}
	})

	t.Run("A night asks nothing of Reddit", func(t *testing.T) {
		h := newHarness(t)
		const picture = "https://img.example.com/reddit.jpg"
		h.web.withImage(redditLong, picture)
		h.web.redirect(redditAsk, redditLong)
		h.web.image(picture, imagetest.JPEG(300, 200))
		before := []string{h.already(redditLong), h.already(redditAsk + "?share_id=before")} // before the update

		h.web.failHost("www.reddit.com")
		h.start()
		h.relay.mute(true)
		lost := h.captureLink(redditShort, false).ID
		h.retriedUntilFallback(lost)
		assertRedditPost(t, h, lost, redditUntitled)
		h.wantNoCover(lost, store.CoverLater) // left to the night by the outage
		h.web.restoreHost("www.reddit.com")

		h.night()
		h.night()
		if n := h.asked("reddit.com"); n != 0 {
			t.Errorf("Reddit was asked %d times, want never: %q", n, h.web.requested())
		}
		for _, id := range append(before, lost) {
			h.wantNoCover(id, store.CoverNone)
		}
		if n := h.asked(strings.TrimPrefix(picture, "https://")); n != 0 {
			t.Errorf("the image of the page was asked %d times, want never", n)
		}
	})
}
