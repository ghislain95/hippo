package extraction_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the extraction does of an article kept from an edition (RG-125, news-keep design D3): the
// scenarios of « The refusal of a medium is checked before its page is read » and of « Keeping an
// article logs none of its content » of news-keeping, one subtest each, named after it.

// keptDay is the day of the editions of these tests.
var keptDay = time.Date(2026, 12, 16, 4, 5, 0, 0, time.UTC)

// article is an article of an edition at rawURL, told by « Octet ».
func article(rawURL string, linkOnly bool) store.EditionArticle {
	return store.EditionArticle{
		Source: "Octet", Media: "Octet", Title: "Un titre d'édition", URL: rawURL, NormalizedURL: capture.Normalize(rawURL),
		PublishedAt: keptDay, LinkOnly: linkOnly,
	}
}

// edition gives userID an edition of one event per article.
func (h *harness) edition(userID string, articles ...store.EditionArticle) {
	h.t.Helper()
	made := store.Edition{Date: keptDay.Format(time.DateOnly), MadeAt: keptDay}
	for _, a := range articles {
		made.Stories = append(made.Stories, store.EditionStory{Section: store.SectionTech, Articles: []store.EditionArticle{a}})
	}
	storetest.AddEdition(h.t, h.store, userID, made)
}

// keep captures rawURL for the owner as an article kept from an edition; a running worker is woken.
func (h *harness) keep(rawURL string) store.Item {
	h.t.Helper()
	source := "rss"
	result, err := h.capture.Capture(context.Background(), h.owner, capture.Request{URL: &rawURL, Source: &source})
	if err != nil || !result.Created || result.Item.Status != "queued" {
		h.t.Fatalf("Capture = %+v, %v; want a new queued item", result, err)
	}
	return result.Item
}

// wantLinkOnly checks that the kept item is a link and nothing more.
func (h *harness) wantLinkOnly(id string) {
	h.t.Helper()
	item := h.item(h.owner, id)
	if item.Status != "extracted" || !item.LinkOnly || mode(item) != "fallback" || item.ReadingMinutes != nil {
		h.t.Errorf("item status %q, link-only %t, mode %q, reading %v; want an extracted link-only fallback",
			item.Status, item.LinkOnly, mode(item), item.ReadingMinutes)
	}
	if content := h.content(id); content != nil {
		h.t.Errorf("content %q, want none", *content)
	}
}

// wantRead checks that the kept item was extracted as any link.
func (h *harness) wantRead(id string) {
	h.t.Helper()
	item := h.item(h.owner, id)
	assertExtracted(h.t, item, "full")
	if content := h.content(id); item.LinkOnly || content == nil || *content == "" {
		h.t.Errorf("link-only %t, content %v; want an ordinary item with its content", item.LinkOnly, content)
	}
}

// wantAsked checks every request the sites received, in order, as « host/path ».
func (h *harness) wantAsked(want ...string) {
	h.t.Helper()
	got := []string{}
	for _, request := range h.web.requested() {
		path, _, _ := strings.Cut(request, "?")
		got = append(got, path)
	}
	if !slices.Equal(got, want) {
		h.t.Errorf("requests %q, want %q", got, want)
	}
}

// started records an attempt that never finished, as a crash of the backend leaves it.
func (h *harness) started(id string) {
	h.t.Helper()
	if err := h.store.StartExtractionAttempt(context.Background(), h.owner, id); err != nil {
		h.t.Fatalf("StartExtractionAttempt: %v", err)
	}
}

func (w *web) status(rawURL string, code int) {
	w.handle(rawURL, func(rw http.ResponseWriter, _ *http.Request) { rw.WriteHeader(code) })
}

// restoreHost undoes failHost.
func (w *web) restoreHost(host string) {
	w.mu.Lock()
	defer w.mu.Unlock()
	delete(w.failing, host)
}

// cut has rawURL close the connection instead of answering.
func (w *web) cut(rawURL string) {
	w.handle(rawURL, func(http.ResponseWriter, *http.Request) { panic(http.ErrAbortHandler) })
}

func (w *web) redirect(rawURL, to string) {
	w.handle(rawURL, func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, to, http.StatusFound) })
}

func TestKeptArticle(t *testing.T) {
	t.Parallel()
	const page = "https://octet.example.com/a"

	t.Run("A page of a link-only source is never loaded", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.edition(h.owner, article(page, true))
		item := h.keep(page + "?utm_source=edition")
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked()
	})

	t.Run("A link-only article of the watch is enough", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.edition(h.owner, article(page, false))
		phare := store.FeedSource{Key: "le-phare", Name: "Le Phare", Media: "Le Phare", Section: "general", URL: "https://le-phare.example.com/feed", LinkOnly: true}
		if _, err := h.store.SyncFeeds(t.Context(), h.owner, []store.FeedSource{phare}); err != nil {
			t.Fatal(err)
		}
		id := storetest.Feeds(t, h.dbPath, h.owner)[phare.Key].ID
		if _, err := h.store.SaveReading(t.Context(), h.owner, id, store.FeedReading{At: keptDay, Entries: []store.FeedEntry{
			{URL: page, NormalizedURL: page, Title: "Un titre", PublishedAt: keptDay},
		}}); err != nil {
			t.Fatal(err)
		}
		item := h.keep(page)
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked()
	})

	t.Run("A site that refuses the AI is only asked for its robots.txt", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.web.robots("https://octet.example.com", refusesClaude)
		h.edition(h.owner, article(page, false))
		item := h.keep(page)
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked("octet.example.com/robots.txt")
	})

	t.Run("A redirect to a site that refuses the AI keeps nothing of the page", func(t *testing.T) {
		h := newHarness(t)
		h.web.robots("https://refus.example.com", refusesClaude)
		h.web.page("https://refus.example.com/a", "text/html", fixture(t, "article.html"))
		h.web.status("https://refus.example.com/b", http.StatusForbidden)
		h.web.cut("https://refus.example.com/c")
		var items []store.Item
		for _, path := range []string{"/a", "/b", "/c"} { // answered, forbidden, cut
			h.web.redirect("https://octet.example.com"+path, "https://refus.example.com"+path)
			items = append(items, h.keep("https://octet.example.com"+path))
		}
		h.start()
		for _, item := range items {
			h.wantLinkOnly(item.ID)
		}
		if n := h.web.requestsTo("https://refus.example.com/c"); n != 1 {
			t.Errorf("the page that is cut was asked %d times, want once", n)
		}
	})

	t.Run("An unreadable robots.txt is a refusal", func(t *testing.T) {
		h := newHarness(t)
		h.web.status("https://un.example.com/robots.txt", http.StatusForbidden)
		h.web.status("https://deux.example.com/robots.txt", http.StatusInternalServerError)
		h.web.page("https://trois.example.com/robots.txt", "text/html", []byte("<!DOCTYPE html><html><body>Accueil</body></html>"))
		var items []store.Item
		for _, site := range []string{"un", "deux", "trois"} {
			link := "https://" + site + ".example.com/a"
			h.web.page(link, "text/html", fixture(t, "article.html"))
			items = append(items, h.keep(link))
		}
		h.start()
		for _, item := range items {
			h.wantLinkOnly(item.ID)
		}
		h.wantAsked("un.example.com/robots.txt", "deux.example.com/robots.txt", "trois.example.com/robots.txt")
	})

	t.Run("A network outage of the NAS decides nothing", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.web.failDNS.Store(true)
		h.start()
		item := h.keep(page)
		h.waitPass()
		if got := h.item(h.owner, item.ID); got.Status != "queued" || got.LinkOnly {
			t.Fatalf("during the outage: status %q, link-only %t; want queued", got.Status, got.LinkOnly)
		}
		if queued := h.queued(h.owner); len(queued) != 1 || queued[0].AttemptStarted {
			t.Fatalf("queued = %+v, want the item without an unfinished attempt", queued)
		}
		h.web.failDNS.Store(false)
		h.endPause()
		h.waitPass()
		h.wantRead(item.ID)
	})

	t.Run("A site that alone stays out of reach ends as a link", func(t *testing.T) {
		h := newHarness(t)
		const dead = "https://unresolved.example.com/a"
		h.web.failHost("unresolved.example.com")
		other := func(n int) string {
			link := fmt.Sprintf("https://blog.example.com/%d", n)
			h.web.page(link, "text/html", fixture(t, "article.html"))
			return link
		}
		h.start()
		h.captureLink(other(0), false) // the network works
		h.waitPass()

		h.relay.mute(true)
		item := h.keep(dead)
		for pass := 1; pass <= 3; pass++ {
			h.captureLink(other(pass), false) // succeeds after the dead one, so that each outage counts
			if pass == 1 {
				h.relay.wakeNow()
			} else {
				if got := h.item(h.owner, item.ID); got.Status != "queued" {
					t.Fatalf("before pass %d: status %q, want queued", pass, got.Status)
				}
				h.endPause()
			}
			h.waitPass()
		}
		h.wantLinkOnly(item.ID)
	})

	t.Run("A short link to a video is judged on the site of the video", func(t *testing.T) {
		h := newHarness(t)
		h.web.robots("https://www.youtube.com", refusesClaude)
		item := h.keep("https://youtu.be/AbCdEfGhIj0")
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked("www.youtube.com/robots.txt")
	})

	t.Run("A link to a reel is judged on Instagram", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		h.web.robots("https://www.instagram.com", refusesClaude)
		item := h.keep("https://instagram.com/example.user/reel/" + reelA)
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked("www.instagram.com/robots.txt")
	})

	t.Run("An extraction cut by a crash does not skip the check", func(t *testing.T) {
		h := newHarness(t)
		const allowing = "https://pixel.example.com/a" // where its page led before the crash is unknown
		h.web.robots("https://octet.example.com", refusesClaude)
		var items []store.Item
		for _, link := range []string{page, allowing} {
			h.web.page(link, "text/html", fixture(t, "article.html"))
			item := h.keep(link)
			h.started(item.ID)
			items = append(items, item)
		}
		h.start()
		for _, item := range items {
			h.wantLinkOnly(item.ID)
		}
		h.wantAsked()
	})

	t.Run("The mark of another user decides nothing", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.edition(h.other, article(page, true))
		item := h.keep(page)
		h.start()
		h.wantRead(item.ID)
	})

	t.Run("A page shared by hand is read as before", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.web.robots("https://octet.example.com", refusesClaude)
		h.edition(h.owner, article(page, true))
		item := h.captureLink(page, false)
		h.start()
		h.wantRead(item.ID)
		h.wantAsked("octet.example.com/a")
	})

	t.Run("a page that the site allows is asked after its robots.txt, once", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		h.edition(h.owner, article(page, false))
		item := h.keep(page)
		h.start()
		h.wantRead(item.ID)
		h.wantAsked("octet.example.com/robots.txt", "octet.example.com/a")
	})

	t.Run("its medium is the one of the user's edition, its host without any, never another user's", func(t *testing.T) {
		h := newHarness(t)
		h.web.robots("https://octet.example.com", refusesClaude)
		h.edition(h.owner, article(page, false))
		h.edition(h.other, article("https://octet.example.com/b", true))
		told, alone := h.keep(page), h.keep("https://octet.example.com/b")
		h.start()
		for id, want := range map[string][2]string{told.ID: {"Un titre d'édition", "Octet"}, alone.ID: {"octet.example.com", "octet.example.com"}} {
			h.wantLinkOnly(id)
			if item := h.item(h.owner, id); item.Title != want[0] || item.SiteName == nil || *item.SiteName != want[1] {
				t.Errorf("title %q, medium %v; want %q", item.Title, item.SiteName, want)
			}
		}
	})

	t.Run("a failure of the database leaves the item queued, and the next pass reads it", func(t *testing.T) {
		h := newHarness(t)
		h.web.page(page, "text/html", fixture(t, "article.html"))
		item := h.keep(page)
		storetest.ExecWithoutSequence(t, h.dbPath, `ALTER TABLE edition_articles RENAME TO edition_articles_away`)
		h.start()
		if queued := h.queued(h.owner); len(queued) != 1 || queued[0].AttemptStarted {
			t.Fatalf("queued = %+v, want the item without an unfinished attempt", queued)
		}
		if !strings.Contains(h.logs.String(), `"msg":"read kept article"`) {
			t.Errorf("the logs do not tell the failure:\n%s", h.logs.String())
		}
		h.wantAsked()
		storetest.ExecWithoutSequence(t, h.dbPath, `ALTER TABLE edition_articles_away RENAME TO edition_articles`)
		h.relay.wakeNow()
		h.waitPass()
		h.wantRead(item.ID)
	})

	t.Run("a site it redirects to that cannot be resolved leaves the item queued", func(t *testing.T) {
		h := newHarness(t)
		h.web.redirect(page, "https://ailleurs.example.com/a")
		h.web.handle("https://ailleurs.example.com/a", func(rw http.ResponseWriter, _ *http.Request) {
			h.web.failHost("ailleurs.example.com") // its robots.txt is out of reach
			rw.WriteHeader(http.StatusForbidden)
		})
		h.web.failHost("jamais.example.com") // neither its page
		h.web.redirect("https://octet.example.com/b", "https://jamais.example.com/b")
		items := []store.Item{h.keep(page), h.keep("https://octet.example.com/b")}
		h.start()
		h.endPause() // the first outage keeps the pass from the other link of its host
		h.waitPass()
		for _, item := range items {
			if got := h.item(h.owner, item.ID); got.Status != "queued" || got.LinkOnly {
				t.Errorf("status %q, link-only %t; want queued", got.Status, got.LinkOnly)
			}
		}
	})

	t.Run("a page whose body fails on a site that refuses the AI is a link", func(t *testing.T) {
		h := newHarness(t)
		h.web.robots("https://refus.example.com", refusesClaude)
		h.web.redirect(page, "https://refus.example.com/a")
		h.web.handle("https://refus.example.com/a", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("Content-Type", "text/html")
			rw.Header().Set("Content-Length", "5000")
			_, _ = rw.Write([]byte("<html>"))
		})
		item := h.keep(page)
		h.start()
		h.wantLinkOnly(item.ID)
	})

	t.Run("a video that redirects to a site that refuses the AI is a link", func(t *testing.T) {
		h := newHarness(t)
		const id = "AbCdEfGhIj0"
		h.web.robots("https://consent.example.com", refusesClaude)
		h.web.video(id, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://consent.example.com/m", http.StatusFound)
		})
		h.web.oembedAnswer(id, http.StatusOK, "Une vidéo", "Une chaîne")
		item := h.keep("https://www.youtube.com/watch?v=" + id)
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked("www.youtube.com/robots.txt", "www.youtube.com/watch", "consent.example.com/m", "consent.example.com/robots.txt")
	})

	t.Run("a video that redirects to a site that refuses the AI and cuts the connection is a link", func(t *testing.T) {
		h := newHarness(t)
		const id = "AbCdEfGhIj0"
		h.web.robots("https://consent.example.com", refusesClaude)
		h.web.cut("https://consent.example.com/m")
		h.web.video(id, func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://consent.example.com/m", http.StatusFound)
		})
		h.web.oembedAnswer(id, http.StatusOK, "Une vidéo", "Une chaîne")
		item := h.keep("https://youtu.be/" + id)
		h.start()
		h.wantLinkOnly(item.ID)
		h.wantAsked("www.youtube.com/robots.txt", "www.youtube.com/watch", "consent.example.com/m", "consent.example.com/robots.txt")
	})

	t.Run("a reel that Instagram lets the AI read keeps its caption", func(t *testing.T) {
		h := newHarness(t)
		h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
		item := h.keep("https://instagram.com/reel/" + reelA)
		h.start()
		h.wantRead(item.ID)
		h.wantAsked("www.instagram.com/robots.txt", "www.instagram.com/reel/"+reelA+"/embed/captioned/")
	})

	t.Run("a reel whose embed page or whose page alone is refused is a link", func(t *testing.T) {
		for _, rule := range []string{"Disallow: /reel/*/embed/", "Disallow: /reel/*/$"} {
			h := newHarness(t)
			h.web.embed(pagestest.Reel{ID: reelA, Caption: "A tip.", Seconds: 20})
			h.web.robots("https://www.instagram.com", "User-agent: *\n"+rule+"\n")
			item := h.keep("https://www.instagram.com/reel/" + reelA)
			h.start()
			h.wantLinkOnly(item.ID)
			h.wantAsked("www.instagram.com/robots.txt")
		}
	})

	t.Run("a reel whose embed page leads to a site that refuses the AI is a link", func(t *testing.T) {
		const embed = "www.instagram.com/reel/" + reelA + "/embed/captioned/"
		for _, cut := range []bool{false, true} {
			h := newHarness(t)
			h.web.robots("https://refus.example.com", refusesClaude)
			h.web.redirect("https://"+embed, "https://refus.example.com/a")
			if cut {
				h.web.cut("https://refus.example.com/a")
			}
			item := h.keep("https://www.instagram.com/reel/" + reelA)
			h.start()
			h.wantLinkOnly(item.ID)
			h.wantAsked("www.instagram.com/robots.txt", embed, "refus.example.com/a", "refus.example.com/robots.txt")
		}
	})

	t.Run("a reel whose page alone stays out of reach ends as a link", func(t *testing.T) {
		h := newHarness(t)
		h.web.handle("https://www.instagram.com/robots.txt", func(rw http.ResponseWriter, _ *http.Request) {
			h.web.failHost("www.instagram.com") // its pages cannot be resolved any more
			rw.WriteHeader(http.StatusNotFound)
		})
		other := func(n int) string {
			link := fmt.Sprintf("https://blog.example.com/%d", n)
			h.web.page(link, "text/html", fixture(t, "article.html"))
			return link
		}
		h.captureLink(other(0), false) // the network works
		h.start()
		h.relay.mute(true)
		item := h.keep("https://www.instagram.com/reel/" + reelA)
		for pass := 1; pass <= 3; pass++ {
			if got := h.item(h.owner, item.ID); got.Status != "queued" {
				t.Fatalf("before pass %d: status %q, want queued", pass, got.Status)
			}
			h.web.restoreHost("www.instagram.com")
			h.captureLink(other(pass), false) // succeeds after the reel, so that each outage counts
			if pass == 1 {
				h.relay.wakeNow()
			} else {
				h.endPause()
			}
			h.waitPass()
		}
		h.wantLinkOnly(item.ID)
		if n := h.web.requestsTo("https://www.instagram.com/robots.txt"); n != 3 {
			t.Errorf("the robots.txt was asked %d times, want once a pass: the pages must be what fails", n)
		}
	})

	t.Run("a page cut on a site that allows the AI falls back as any link", func(t *testing.T) {
		h := newHarness(t)
		h.web.cut(page)
		item := h.keep(page)
		h.start()
		got := h.item(h.owner, item.ID)
		assertExtracted(t, got, "fallback")
		if got.LinkOnly {
			t.Error("the item is link-only, want the fallback of any link")
		}
	})

	t.Run("a stop while the robots.txt is asked leaves the item queued", func(t *testing.T) {
		h := newHarness(t)
		arrived, release := make(chan struct{}, 1), make(chan struct{})
		t.Cleanup(func() { close(release) })
		h.web.handle("https://octet.example.com/robots.txt", func(_ http.ResponseWriter, r *http.Request) {
			arrived <- struct{}{}
			select {
			case <-r.Context().Done():
			case <-release:
			}
		})
		stop := h.start()
		item := h.keep(page)
		select {
		case <-arrived:
		case <-time.After(waitLimit):
			t.Fatal("the robots.txt was never asked")
		}
		stop()
		if got := h.item(h.owner, item.ID); got.Status != "queued" || got.LinkOnly {
			t.Errorf("status %q, link-only %t; want queued", got.Status, got.LinkOnly)
		}
		if queued := h.queued(h.owner); len(queued) != 1 || queued[0].AttemptStarted {
			t.Errorf("queued = %+v, want the item without an unfinished attempt", queued)
		}
	})
}

func TestKeptArticleLogs(t *testing.T) {
	t.Parallel()
	t.Run("A kept article leaves no content in the logs", func(t *testing.T) {
		h := newHarness(t)
		markers := []string{"zibeline", "loutre", "hermine"} // kept with its page, refused by its site, marked
		var articles []store.EditionArticle
		for i, marker := range markers {
			link := "https://" + marker + ".example.com/" + marker
			h.web.page(link, "text/html", fixture(t, "article.html"))
			a := article(link, i == 2)
			a.Title, a.Media = "Une "+marker, "Le journal de la "+marker
			articles = append(articles, a)
		}
		h.web.robots("https://loutre.example.com", refusesClaude)
		h.edition(h.owner, articles...)
		reasons := map[string]string{}
		for i, a := range articles {
			reasons[h.keep(a.URL).ID] = []string{"ok", "link_only", "link_only"}[i]
		}
		h.start()

		logs := h.logs.String()
		for _, marker := range markers {
			if strings.Contains(strings.ToLower(logs), marker) {
				t.Errorf("the logs hold %q:\n%s", marker, logs)
			}
		}
		for raw := range strings.Lines(logs) {
			var line struct {
				Msg    string `json:"msg"`
				ItemID string `json:"item_id"`
				Reason string `json:"reason"`
			}
			if err := json.Unmarshal([]byte(raw), &line); err != nil {
				t.Fatalf("log line %q: %v", raw, err)
			}
			if line.Msg != "item extracted" {
				continue
			}
			if want := reasons[line.ItemID]; line.Reason != want {
				t.Errorf("reason %q of %s, want %q", line.Reason, line.ItemID, want)
			}
			delete(reasons, line.ItemID)
		}
		if len(reasons) != 0 {
			t.Errorf("no line for %v", reasons)
		}
	})
}
