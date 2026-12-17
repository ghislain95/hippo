package extraction_test

import (
	"fmt"
	"net/http"
	"net/netip"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// reelD is a third fictional reel.
	reelD = "DDDDDDDDDD4"
	// reelLink is the address of reelA as it is shared, with a tracking parameter.
	reelLink = "https://www.instagram.com/reel/" + reelA + "/?abcd=x1"
	// embedA and reelPageA are the two pages of reelA, and the requests the web records for them.
	embedA         = "https://www.instagram.com/reel/" + reelA + "/embed/captioned/"
	reelPageA      = "https://www.instagram.com/reel/" + reelA + "/"
	embedAsked     = "www.instagram.com/reel/" + reelA + "/embed/captioned/?"
	reelPageAsked  = "www.instagram.com/reel/" + reelA + "/?"
	provisionalIG  = "www.instagram.com"
	reelOGTitle    = "Example User on Instagram"
	embedNoCaption = `"embed_reason":"no_caption","embed_status":200`
)

// reelCaption is a caption of exactly 900 characters on 12 lines, with hashtags and emojis.
func reelCaption() string {
	lines := make([]string, 12)
	lines[0] = "Three settings of Grivelle nobody turns on 👇"
	for i := 1; i < 11; i++ {
		words, _ := pagestest.Words(80)
		lines[i] = strings.TrimSpace(string([]rune(fmt.Sprintf("%d️⃣ %s", i%10, words))[:70]))
	}
	lines[11] = "#dev #cli "
	caption := strings.Join(lines, "\n")
	caption += strings.Repeat("x", 900-len([]rune(caption)))
	if len([]rune(caption)) != 900 || strings.Count(caption, "\n") != 11 {
		panic("want a caption of 900 characters on 12 lines")
	}
	return caption
}

// embed serves reel as the answer to its embed page.
func (w *web) embed(reel pagestest.Reel) {
	w.page("https://www.instagram.com/reel/"+reel.ID+"/embed/captioned/", "text/html; charset=utf-8", pagestest.ReelPage(reel))
}

// assertReel checks a reel written with its caption.
func assertReel(t *testing.T, h *harness, item store.Item, title, content string, minutes int64) {
	t.Helper()
	assertExtracted(t, item, "full")
	if item.Title != title || item.SiteName == nil || *item.SiteName != "Instagram" {
		t.Errorf("title %q site %v, want %q and Instagram", item.Title, deref(item.SiteName), title)
	}
	if got := h.content(item.ID); got == nil || *got != content {
		t.Errorf("content %q, want %q", deref(got), content)
	}
	if item.ReadingMinutes == nil || *item.ReadingMinutes != minutes || item.ContentTruncated {
		t.Errorf("reading %v truncated %v, want %d, not truncated", deref(item.ReadingMinutes), item.ContentTruncated, minutes)
	}
}

func (h *harness) assertRequested(want ...string) {
	h.t.Helper()
	if got := h.web.requested(); !slices.Equal(got, want) {
		h.t.Errorf("requests %q, want %q", got, want)
	}
}

func (h *harness) assertLogged(want ...string) {
	h.t.Helper()
	for _, text := range want {
		if !strings.Contains(h.logs.String(), text) {
			h.t.Errorf("logs lack %s:\n%s", text, h.logs.String())
		}
	}
}

// assertWaiting checks that the item id is still queued, without an unfinished attempt.
func (h *harness) assertWaiting(id string) {
	h.t.Helper()
	if item := h.item(h.owner, id); item.Status != "queued" || item.ExtractionMode != nil {
		h.t.Fatalf("status %q mode %q, want queued", item.Status, mode(item))
	}
	if queued := h.queued(h.owner); len(queued) != 1 || queued[0].AttemptStarted {
		h.t.Fatalf("queued = %+v, want the item without an unfinished attempt", queued)
	}
}

// TestInstagramExtractionWorker is not parallel: two of its scenarios time the embed page and the
// page of the reel within fractions of a 900 ms limit, which a loaded process misses.
func TestInstagramExtractionWorker(t *testing.T) {
	// Requirement: The caption of an Instagram reel or post is its content.

	t.Run("Reel with a caption", func(t *testing.T) {
		h := newHarness(t)
		caption := reelCaption()
		h.web.embed(pagestest.Reel{ID: reelA, Caption: caption, Seconds: 64.2})
		item := h.extractLink(reelLink)
		assertReel(t, h, item, "Three settings of Grivelle nobody turns on 👇", caption, 2)
		h.assertRequested(embedAsked)
		if item.URL == nil || *item.URL != reelLink {
			t.Errorf("url %v, want it as sent", deref(item.URL))
		}
		h.assertLogged(`"mode":"full","reason":"ok","format":"instagram","http_status":200,"duration_ms"`)
		headers := h.web.headersOf(embedA)
		if headers.Get("User-Agent") != "Hippo/test (personal read-later)" || headers.Get("Cookie") != "" || headers.Get("Referer") != "" {
			t.Errorf("headers = %v", headers)
		}
	})

	t.Run("Forms of the address of a reel", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		h.start()
		for _, link := range []string{
			"https://www.instagram.com/reels/" + reelA + "/", "https://instagram.com/example.user/reel/" + reelA,
			"https://m.instagram.com/reel/" + reelA + "/?abcd=x1",
		} {
			captured := h.captureLink(link, false)
			h.waitPass()
			assertReel(t, h, h.item(h.owner, captured.ID), "A tip.", "A tip.", 1)
		}
		h.assertRequested(embedAsked, embedAsked, embedAsked)
	})

	t.Run("Address of a post", func(t *testing.T) {
		h := newHarness(t)
		const embed = "https://www.instagram.com/p/" + reelA + "/embed/captioned/"
		h.web.page(embed, "text/html", pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: "Photos of a place.\nOpen on Sundays."}))
		item := h.extractLink("https://www.instagram.com/p/" + reelA + "/?img_index=2")
		assertReel(t, h, item, "Photos of a place.", "Photos of a place.\nOpen on Sundays.", 1)
		h.assertRequested("www.instagram.com/p/" + reelA + "/embed/captioned/?")
	})

	t.Run("Post without video", func(t *testing.T) {
		h := newHarness(t)
		caption := "Word" + strings.Repeat(" word", 459)
		h.web.page("https://www.instagram.com/p/"+reelA+"/embed/captioned/", "text/html", pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: caption}))
		item := h.extractLink("https://www.instagram.com/p/" + reelA + "/")
		assertExtracted(t, item, "full")
		if item.ReadingMinutes == nil || *item.ReadingMinutes != 2 {
			t.Errorf("reading %v, want 2 for 460 words", deref(item.ReadingMinutes))
		}
	})

	t.Run("Caption that starts with emojis", func(t *testing.T) {
		h := newHarness(t)
		second := strings.Repeat("abcdefghi ", 10)[:99] + "z"
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "🍪🍪👇\n" + second, Seconds: 30})
		assertReel(t, h, h.extractLink(reelLink), second[:80]+"…", "🍪🍪👇\n"+second, 1)
	})

	t.Run("Very long caption", func(t *testing.T) {
		h := newHarness(t)
		caption, _ := pagestest.Words(130_000)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: caption, Seconds: 64.2})
		item := h.extractLink(reelLink)
		assertExtracted(t, item, "full")
		content := h.content(item.ID)
		if content == nil || !item.ContentTruncated {
			t.Fatalf("content %v truncated %v, want the caption cut", content != nil, item.ContentTruncated)
		}
		fields := strings.Fields(*content)
		if n := len([]rune(*content)); n > extraction.MaxContentLength || !pagestest.IsWord(fields[len(fields)-1]) {
			t.Errorf("content of %d code points, want at most %d ending on a whole word", n, extraction.MaxContentLength)
		}
	})

	// Requirement: Only the address of a reel or post is read through the embed page.

	t.Run("Other Instagram addresses are read as web pages", func(t *testing.T) {
		h := newHarness(t)
		h.start()
		var want []string
		for _, path := range []string{"/example.user/", "/share/reel/BBBBBBBBB2", "/reels/audio/1234567890123/", "/reel/short/"} {
			h.web.page("https://www.instagram.com"+path, "text/html", pagestest.MetaOnly("Page "+path, "A page."))
			captured := h.captureLink("https://www.instagram.com"+path, false)
			h.waitPass()
			item := h.item(h.owner, captured.ID)
			assertExtracted(t, item, "fallback")
			if item.Title != "Page "+path {
				t.Errorf("title %q, want the one of the page %s", item.Title, path)
			}
			want = append(want, "www.instagram.com"+path+"?")
		}
		h.assertRequested(want...)
		if strings.Contains(h.logs.String(), `"format":"instagram"`) {
			t.Errorf("a web page is logged as a reel:\n%s", h.logs.String())
		}
	})

	t.Run("A look-alike host is not Instagram", func(t *testing.T) {
		h := newHarness(t)
		const link = "https://www.instagram.com.example.com/reel/" + reelA + "/"
		h.web.page(link, "text/html", pagestest.MetaOnly("Look-alike", "Not Instagram."))
		item := h.extractLink(link)
		assertFallback(t, h, item, "Look-alike")
		h.assertRequested("www.instagram.com.example.com/reel/" + reelA + "/?")
	})

	// Requirement: A reel whose caption cannot be read falls back on its page.

	t.Run("Reel without caption", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Seconds: 64.2})
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		h.assertRequested(embedAsked, reelPageAsked)
		h.assertLogged(`"mode":"fallback","reason":"short","format":"instagram","http_status":200,` + embedNoCaption)
	})

	t.Run("Embed page without its data", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(embedA, "text/html", pagestest.EmbedPage())
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, "The first line\nThe second line"))
		item := h.extractLink(reelLink)
		assertFallback(t, h, item, reelOGTitle)
		if content := h.content(item.ID); content == nil || *content != "The first line\nThe second line" {
			t.Errorf("content %q, want the two lines", deref(content))
		}
		h.assertLogged(embedNoCaption)
	})

	t.Run("Data of another reel are ignored", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(embedA, "text/html", pagestest.ReelPage(pagestest.Reel{ID: reelC, Caption: "Another reel.", Seconds: 30}))
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, "Its own words."))
		item := h.extractLink(reelLink)
		assertFallback(t, h, item, reelOGTitle)
		if content := h.content(item.ID); content == nil || *content != "Its own words." {
			t.Errorf("content %q, want the one of the page", deref(content))
		}
		h.assertRequested(embedAsked, reelPageAsked)
	})

	t.Run("Embed page redirected to the login page", func(t *testing.T) {
		h := newHarness(t)
		const login = "https://www.instagram.com/accounts/login/"
		h.web.handle(embedA, func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, login, http.StatusFound) })
		h.web.page(login, "text/html", pagestest.MetaOnly("Login", "Log in to see it."))
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, "Its own words."))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		h.assertRequested(embedAsked, "www.instagram.com/accounts/login/?", reelPageAsked)
		h.assertLogged(embedNoCaption)
	})

	t.Run("Embed page redirected off Instagram", func(t *testing.T) {
		h := newHarness(t)
		h.web.handle(embedA, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://example.com/", http.StatusFound)
		})
		h.web.page("https://example.com/", "text/html", pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: "Not Instagram's.", Seconds: 30}))
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, "Its own words."))
		item := h.extractLink(reelLink)
		assertFallback(t, h, item, reelOGTitle)
		if content := h.content(item.ID); content == nil || *content != "Its own words." {
			t.Errorf("content %q, want the one of the page", deref(content))
		}
		h.assertRequested(embedAsked, "example.com/?", reelPageAsked)
		h.assertLogged(embedNoCaption)
	})

	t.Run("Embed page refused", func(t *testing.T) {
		h := newHarness(t)
		h.web.handle(embedA, func(rw http.ResponseWriter, _ *http.Request) {
			http.Error(rw, "Too Many Requests", http.StatusTooManyRequests)
		})
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		h.assertRequested(embedAsked, reelPageAsked)
		h.assertLogged(`"http_status":200,"embed_reason":"status","embed_status":429`)
	})

	t.Run("Oversized embed page", func(t *testing.T) {
		h := newHarness(t)
		caption, _ := pagestest.Words(extraction.MaxBodySize)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: caption, Seconds: 64.2})
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		h.assertRequested(embedAsked, reelPageAsked)
		h.assertLogged(`"embed_reason":"too_large"`)
	})

	t.Run("Neither page answers in time", func(t *testing.T) {
		h := newHarness(t)
		h.timeout = 900 * time.Millisecond // the 15 s of production, shortened: 600 ms for the embed page, 300 for the page
		embed, embedLasted := timedHang()
		page, pageLasted := timedHang()
		h.web.handle(embedA, embed)
		h.web.handle(reelPageA, page)
		begin := time.Now()
		item := h.extractLink("https://www.instagram.com/reel/" + reelA + "/")
		elapsed := time.Since(begin)
		assertFallback(t, h, item, provisionalIG)
		assertLasted(t, "the embed page", embedLasted, h.timeout, 0.4, 0.8)
		assertLasted(t, "the page", pageLasted, h.timeout, 0.05, 0.5)
		if elapsed > h.timeout*3/2 {
			t.Errorf("extracted after %v, want within the %v timeout", elapsed, h.timeout)
		}
		h.assertRequested(embedAsked, reelPageAsked)
		h.assertLogged(`"mode":"fallback","reason":"timeout","format":"instagram","embed_reason":"timeout","duration_ms"`)
	})

	t.Run("A NAS network outage leaves a reel queued", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		h.web.failDNS.Store(true)
		h.start()
		captured := h.captureLink(reelLink, false)
		h.waitPass()
		h.assertWaiting(captured.ID)
		if lookups := h.web.lookups.Load(); lookups != 1 {
			t.Errorf("%d host lookups, want 1: the page is not asked after an outage", lookups)
		}
		h.web.failDNS.Store(false)
		h.endPause()
		h.waitPass()
		assertReel(t, h, h.item(h.owner, captured.ID), "A tip.", "A tip.", 1)
		h.assertRequested(embedAsked)
	})

	t.Run("A reel that crashed the backend is not fetched again", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		captured := h.captureLink(reelLink, false)
		if err := h.store.StartExtractionAttempt(t.Context(), h.owner, captured.ID); err != nil {
			t.Fatalf("StartExtractionAttempt: %v", err)
		}
		h.start()
		assertFallback(t, h, h.item(h.owner, captured.ID), provisionalIG)
		if got, lookups := h.web.requested(), h.web.lookups.Load(); len(got)+int(lookups) != 0 {
			t.Errorf("requests %q, %d lookups; want none", got, lookups)
		}
		h.assertLogged(`"reason":"crashed_before"`)
	})

	// Requirement: Reel extraction keeps content out of the logs.

	t.Run("Reel extraction logs no content", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "Private thought", Seconds: 64.2})
		h.web.page("https://www.instagram.com/reel/"+reelD+"/embed/captioned/", "text/html", pagestest.EmbedPage())
		h.web.page("https://www.instagram.com/reel/"+reelD+"/", "text/html", pagestest.MetaOnly("Private thought", "Private thought"))
		h.start()
		first := h.captureLink("https://www.instagram.com/secret.user/reel/"+reelA+"/?abcd=x1", false)
		h.waitPass()
		second := h.captureLink("https://www.instagram.com/secret.user/reel/"+reelD+"/?abcd=x1", false)
		h.waitPass()
		for _, id := range []string{first.ID, second.ID} {
			if item := h.item(h.owner, id); item.Title != "Private thought" {
				t.Fatalf("title = %q, want the caption or the title of the page", item.Title)
			}
		}
		logs := h.logs.String()
		for _, secret := range []string{reelA, reelD, "instagram.com", "secret.user", "Private thought", "abcd", "captioned"} {
			if strings.Contains(logs, secret) {
				t.Errorf("logs contain %q", secret)
			}
		}
		for line := range strings.Lines(logs) {
			switch {
			case strings.Contains(line, first.ID) && strings.Contains(line, "embed_"):
				t.Errorf("the caption was read, want no embed_reason: %s", line)
			case strings.Contains(line, second.ID) && strings.Contains(line, "item extracted") && !strings.Contains(line, embedNoCaption):
				t.Errorf("the line of the second reel lacks %s: %s", embedNoCaption, line)
			}
		}
		h.assertLogged(first.ID, second.ID, `"duration_ms"`)
	})

	// Beyond the scenarios: the checks of design.md (D5, D6).

	t.Run("an embed page that does not answer in time leaves the page its third of the time", func(t *testing.T) {
		h := newHarness(t)
		h.timeout = 900 * time.Millisecond
		embed, embedLasted := timedHang()
		h.web.handle(embedA, embed)
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		assertLasted(t, "the embed page", embedLasted, h.timeout, 0.4, 0.8)
		h.assertLogged(`"reason":"short","format":"instagram","http_status":200,"embed_reason":"timeout","duration_ms"`)
	})

	t.Run("an embed page of another type is not read", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(embedA, "application/json", []byte(`{"contextJSON":""}`))
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), reelOGTitle)
		h.assertLogged(`"embed_reason":"not_html","embed_status":200`)
	})

	t.Run("an embed page served by another host of Instagram is read", func(t *testing.T) {
		h := newHarness(t)
		const elsewhere = "https://instagram.com/reel/" + reelA + "/embed/captioned/"
		h.web.handle(embedA, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, elsewhere, http.StatusMovedPermanently)
		})
		h.web.page(elsewhere, "text/html", pagestest.ReelPage(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20}))
		assertReel(t, h, h.extractLink(reelLink), "A tip.", "A tip.", 1)
	})

	t.Run("both pages refused by the address policy fall back without a request", func(t *testing.T) {
		h := newHarness(t)
		h.policy.policy = func(netip.AddrPort) bool { return false }
		assertFallback(t, h, h.extractLink(reelLink), provisionalIG)
		h.assertRequested()
		h.assertLogged(`"reason":"blocked","format":"instagram","embed_reason":"blocked"`)
	})

	t.Run("a network outage on the page leaves the reel queued", func(t *testing.T) {
		h := newHarness(t)
		h.web.handle(embedA, func(rw http.ResponseWriter, _ *http.Request) {
			h.web.failDNS.Store(true) // the network of the NAS goes down after the embed page
			rw.Header().Set("Content-Type", "text/html")
			_, _ = rw.Write(pagestest.EmbedPage())
		})
		h.start()
		captured := h.captureLink(reelLink, false)
		h.waitPass()
		h.assertWaiting(captured.ID)
		h.assertLogged(`"reason":"network"`)
	})

	t.Run("a reel whose site keeps failing on the network falls back and says why", func(t *testing.T) {
		h := newHarness(t)
		h.web.failHost("www.instagram.com")
		for i := range 3 {
			h.web.page(fmt.Sprintf("https://blog.example.com/%d", i), "text/html", fixture(t, "article.html"))
		}
		h.start()
		h.relay.mute(true)
		reel := h.captureLink(reelLink, false)
		// Each pass meets the reel, then a link that reaches its site: every outage after the first
		// one counts, so that the fourth pass is the last one.
		for i := range 3 {
			h.captureLink(fmt.Sprintf("https://blog.example.com/%d", i), false)
			if i == 0 {
				h.relay.wakeNow()
			} else {
				h.endPause()
			}
			h.waitPass()
		}
		h.assertWaiting(reel.ID)
		h.endPause()
		h.waitPass()
		assertFallback(t, h, h.item(h.owner, reel.ID), provisionalIG)
		h.assertLogged(`"mode":"fallback","reason":"network","format":"instagram","embed_reason":"network","duration_ms"`)
	})

	t.Run("a stop during either page leaves the reel queued", func(t *testing.T) {
		for _, page := range []string{embedA, reelPageA} {
			h := newHarness(t)
			arrived := make(chan struct{}, 1)
			h.web.page(embedA, "text/html", pagestest.EmbedPage())
			h.web.handle(page, func(rw http.ResponseWriter, r *http.Request) {
				arrived <- struct{}{}
				hang(rw, r)
			})
			stop := h.start()
			captured := h.captureLink(reelLink, false)
			select {
			case <-arrived:
			case <-time.After(waitLimit):
				t.Fatalf("%s was never asked", page)
			}
			stop()
			h.assertWaiting(captured.ID)
		}
	})

	t.Run("a page reader that cannot start leaves the reel queued", func(t *testing.T) {
		h := newHarness(t)
		h.reader = []string{filepath.Join(t.TempDir(), "missing-reader"), extraction.ChildCommand}
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		h.start()
		captured := h.captureLink(reelLink, false)
		h.waitPass()
		h.assertWaiting(captured.ID)
		h.assertRequested(embedAsked)
		h.assertLogged(`"reason":"reader_unavailable"`)
	})

	t.Run("a reader that fails on the embed page is told by its reason", func(t *testing.T) {
		h := newHarness(t)
		h.reader = childArgv(crashChild)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		h.web.page(reelPageA, "text/html", pagestest.MetaOnly(reelOGTitle, ""))
		assertFallback(t, h, h.extractLink(reelLink), provisionalIG)
		h.assertLogged(`"reason":"reading_failed","format":"instagram","http_status":200,"embed_reason":"reading_failed","embed_status":200`)
	})

	t.Run("every form of a reel counts as one host after an outage", func(t *testing.T) {
		h := newHarness(t)
		h.web.failHost("www.instagram.com")
		h.web.page("https://blog.example.com/post", "text/html", fixture(t, "article.html"))
		h.start()
		h.relay.mute(true)
		first := h.captureLink(reelLink, false)
		second := h.captureLink("https://m.instagram.com/reel/"+reelC+"/", false)
		post := h.captureLink("https://blog.example.com/post", false)
		h.relay.wakeNow()
		h.waitPass()
		for _, id := range []string{first.ID, second.ID} {
			if item := h.item(h.owner, id); item.Status != "queued" {
				t.Errorf("reel %s: status %q, want queued", id, item.Status)
			}
		}
		assertExtracted(t, h.item(h.owner, post.ID), "full")
		if lookups := h.web.lookups.Load(); lookups != 2 {
			t.Errorf("%d host lookups, want 2: the first reel and the other host, not the second reel", lookups)
		}
	})
}
