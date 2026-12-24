package extraction_test

import (
	"bytes"
	"context"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The covers of the links already there, looked for by night (RG-147, item-covers design D7): the
// scenarios of « Links already there are looked at once by night », and those of the other
// requirements that need a night, one subtest each, named after it. A night starts when the test says
// so, one day after the previous one, and its pauses end at once unless the test holds them.

// betweenLinks is the pause of a night between two links.
func (h *harness) betweenLinks() <-chan time.Time {
	h.rested.Add(1)
	if h.rest != nil {
		return h.rest
	}
	over := make(chan time.Time, 1)
	over <- time.Now()
	return over
}

// startNight starts the night of the next day.
func (h *harness) startNight() {
	h.t.Helper()
	h.days.Add(1)
	h.relay.mu.Lock()
	defer h.relay.mu.Unlock()
	h.relay.worker.CatchUp()
}

// night starts the night of the next day and waits for its end.
func (h *harness) night() {
	h.t.Helper()
	h.startNight()
	waitFor(h.t, h.nights, "the night never ended")
}

// already is a link of the owner extracted and analysed before the update that brought the covers: never
// looked at.
func (h *harness) already(rawURL string) string {
	h.t.Helper()
	id := h.extractedAs(h.pending(h.owner, rawURL, false), readBefore())
	analysed := time.Now().Add(-time.Hour)
	storetest.SetAnalysisState(h.t, h.dbPath, h.owner, id, "analyzed", &analysed, 0)
	return id
}

// readBefore is an extraction made without the worker.
func readBefore() store.Extraction {
	text := "Un ancien contenu"
	return store.Extraction{Mode: "full", ContentText: &text}
}

// pending is a link of userID still queued, of which the worker is not told.
func (h *harness) pending(userID, rawURL string, private bool) string {
	h.t.Helper()
	item, _, err := h.store.CaptureItem(context.Background(), userID, store.NewItem{
		Kind: "link", Source: "share", Status: "queued", Title: "Un ancien titre", URL: &rawURL, NormalizedURL: &rawURL, IsPrivate: private,
	}, nil)
	if err != nil {
		h.t.Fatal(err)
	}
	return item.ID
}

func (h *harness) captureOf(in store.NewItem) string {
	h.t.Helper()
	in.Status = "queued"
	item, _, err := h.store.CaptureItem(context.Background(), h.owner, in, nil)
	if err != nil {
		h.t.Fatal(err)
	}
	return item.ID
}

func (h *harness) extractedAs(id string, e store.Extraction) string {
	h.t.Helper()
	if written, err := h.store.WriteExtraction(context.Background(), h.owner, id, e); err != nil || !written {
		h.t.Fatalf("WriteExtraction = %t, %v", written, err)
	}
	return id
}

// illustrated is already for n links named name with a page and an image each, the oldest first.
func (h *harness) illustrated(name string, n int) (ids, pages []string) {
	h.t.Helper()
	for i := range n {
		page, picture := fmt.Sprintf("https://blog.example.com/%s/%d", name, i), fmt.Sprintf("https://img.example.com/%s/%d.jpg", name, i)
		h.web.withImage(page, picture)
		h.web.image(picture, imagetest.JPEG(300, 200))
		ids, pages = append(ids, h.already(page)), append(pages, page)
	}
	return ids, pages
}

// olderReels is already for the reels first to last with a cover each.
func (h *harness) olderReels(first, last int) (ids []string) {
	h.t.Helper()
	for i := first; i <= last; i++ {
		name := fmt.Sprintf("FAKEREEL%03d", i)
		cover := "https://scontent.example.com/v/" + name + ".jpg"
		h.web.embed(pagestest.Reel{ID: name, Caption: "Une légende", CoverURL: cover})
		h.web.image(cover, imagetest.JPEG(300, 200))
		ids = append(ids, h.already("https://www.instagram.com/reel/"+name+"/"))
	}
	return ids
}

// covered are the items of ids that have a cover.
func (h *harness) covered(ids []string) (found []string) {
	h.t.Helper()
	for _, id := range ids {
		if h.item(h.owner, id).Cover != nil {
			found = append(found, id)
		}
	}
	return found
}

// asked counts the requests whose address holds part.
func (h *harness) asked(part string) (n int) {
	for _, request := range h.web.requested() {
		if strings.Contains(request, part) {
			n++
		}
	}
	return n
}

func TestCoversByNight(t *testing.T) {
	t.Parallel()

	t.Run("Links already there are looked at once by night", func(t *testing.T) {
		t.Run("A night looks at the twenty newest links", func(t *testing.T) {
			h := newHarness(t)
			ids, pages := h.illustrated("p", 25)
			h.start()
			h.night()
			if got := h.covered(ids); !slices.Equal(got, ids[5:]) {
				t.Errorf("%d links have a cover after a night, want the 20 newest", len(got))
			}
			if n := h.rested.Load(); n != 19 {
				t.Errorf("%d pauses, want one between two links", n)
			}
			h.night()
			if got := h.covered(ids); len(got) != 25 {
				t.Errorf("%d links have a cover after two nights, want 25", len(got))
			}
			h.night()
			for _, page := range pages {
				if n := h.web.requestsTo(page); n != 1 {
					t.Errorf("%s was asked %d times, want once", page, n)
				}
			}
		})

		t.Run("A link without image is not looked at again", func(t *testing.T) {
			h := newHarness(t)
			const bare, missing, pdf = "https://blog.example.com/bare", "https://blog.example.com/404", "https://doc.example.com/a.pdf"
			h.web.page(bare, "text/html", fixture(t, "article.html"))
			var sent atomic.Int64
			h.web.handle(pdf, func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "application/pdf")
				chunk := bytes.Repeat([]byte("%PDF-1.7\n"), 8<<10)
				for range 1024 { // 72 MiB
					n, err := rw.Write(chunk)
					if err != nil {
						return
					}
					sent.Add(int64(n))
				}
			})
			ids := []string{h.already(bare), h.already(missing), h.already(pdf)}
			h.start()
			h.night()
			h.night()
			for _, address := range []string{bare, missing, pdf} {
				if n := h.web.requestsTo(address); n != 1 {
					t.Errorf("%s was asked %d times, want once", address, n)
				}
			}
			for _, id := range ids {
				h.wantNoCover(id, store.CoverNone)
			}
			if n := sent.Load(); n > 16<<20 {
				t.Errorf("%d bytes of the PDF were taken, want it left there", n)
			}
			h.wantNoFile()
		})

		t.Run("Only the cover of a link changes", func(t *testing.T) {
			h := newHarness(t)
			ids, _ := h.illustrated("p", 1)
			id := ids[0]
			analysed := time.Now().Add(-time.Hour).UTC().Truncate(time.Millisecond)
			storetest.SetAnalysisState(t, h.dbPath, h.owner, id, "analyzed", &analysed, 0)
			annotations := "Une annotation"
			storetest.SetAnnotations(t, h.dbPath, h.owner, id, &annotations)
			storetest.SetFicheJSON(t, h.dbPath, h.owner, id, `{"template":"tip","tip":"Une astuce.","steps":["Faire ceci."],"materials":[],"warnings":[]}`)
			if _, err := h.store.UpdateReading(t.Context(), h.owner, id, func(_ store.Reading, now time.Time) store.Reading {
				return store.Reading{Status: "read", Progress: 1, ReadAt: &now, ProgressAt: &now}
			}); err != nil {
				t.Fatal(err)
			}
			before, content := h.item(h.owner, id), *h.content(id)
			h.start()
			h.night()
			h.wantCover(id, 300, 200)
			after := h.item(h.owner, id)
			if after.ChangeSeq <= before.ChangeSeq {
				t.Error("the revision did not advance: the app would never get the cover")
			}
			after.Cover, after.ChangeSeq, after.UpdatedAt = before.Cover, before.ChangeSeq, before.UpdatedAt
			if !reflect.DeepEqual(after, before) || *h.content(id) != content {
				t.Errorf("item %+v\nwant %+v", after, before)
			}
		})

		t.Run("At most five Instagram links a night", func(t *testing.T) {
			h := newHarness(t)
			_, pages := h.illustrated("p", 3)
			reels := h.olderReels(1, 8)
			h.start()
			h.night()
			if n := h.asked("www.instagram.com/"); n != 5 {
				t.Errorf("Instagram was asked %d pages, want 5: one per reel", n)
			}
			if got := h.covered(reels); !slices.Equal(got, reels[3:]) {
				t.Errorf("%d reels have a cover, want the 5 newest", len(got))
			}
			for _, page := range pages {
				if n := h.web.requestsTo(page); n != 1 {
					t.Errorf("%s was asked %d times, want once", page, n)
				}
			}
		})

		t.Run("A refusal of Instagram ends its turn for the night", func(t *testing.T) {
			const login = "https://www.instagram.com/accounts/login/"
			for name, refuse := range map[string]func(h *harness, embed string){
				"429":            func(h *harness, embed string) { h.web.status(embed, http.StatusTooManyRequests) },
				"the login page": func(h *harness, embed string) { h.web.redirect(embed, login) },
			} {
				t.Run(name, func(t *testing.T) {
					h := newHarness(t)
					h.web.withImage(login, coverImage)
					h.web.image(coverImage, imagetest.JPEG(300, 200))
					pages, _ := h.illustrated("p", 1)
					reels := h.olderReels(1, 3)
					for i := range reels {
						refuse(h, fmt.Sprintf("https://www.instagram.com/reel/FAKEREEL%03d/embed/captioned/", i+1))
					}
					h.start()
					h.night()
					if n := h.asked("/embed/captioned/"); n != 1 {
						t.Errorf("Instagram was asked %d reels, want one", n)
					}
					if len(h.covered(pages)) != 1 || len(h.covered(reels)) != 0 {
						t.Errorf("covers of the page %v, of the reels %v; want the page's alone", h.covered(pages), h.covered(reels))
					}
					h.wantNoCover(reels[2], store.CoverLater)
					h.wantNoCover(reels[0], "")
					for i := range reels {
						name := fmt.Sprintf("FAKEREEL%03d", i+1)
						h.web.embed(pagestest.Reel{ID: name, Caption: "Une légende", CoverURL: "https://scontent.example.com/v/" + name + ".jpg"})
					}
					h.night()
					if got := h.covered(reels); len(got) != 3 {
						t.Errorf("%d reels have a cover the next night, want 3\n%s", len(got), h.logs)
					}
				})
			}
		})

		t.Run("A profile behind the login page does not end the turn of the reels", func(t *testing.T) {
			h := newHarness(t)
			const login = "https://www.instagram.com/accounts/login/"
			h.web.withImage(login, coverImage)
			h.web.image(coverImage, imagetest.JPEG(300, 200))
			reels := h.olderReels(1, 3)
			var profiles []string
			for i := range 2 {
				profile := fmt.Sprintf("https://www.instagram.com/un.profil.%d/", i)
				h.web.redirect(profile, login)
				profiles = append(profiles, h.already(profile))
			}
			h.start()
			h.night()
			if got := h.covered(reels); len(got) != 3 {
				t.Errorf("%d reels have a cover, want 3 the same night\n%s", len(got), h.logs)
			}
			for _, profile := range profiles {
				h.wantNoCover(profile, store.CoverNone)
			}
			h.night()
			if n := h.asked("/un.profil."); n != 2 {
				t.Errorf("the profiles were asked %d times in two nights, want once each", n)
			}
		})

		t.Run("a profile that answers 429 ends the turn of Instagram", func(t *testing.T) {
			h := newHarness(t)
			const profile = "https://www.instagram.com/un.profil/"
			reels := h.olderReels(1, 1)
			h.web.status(profile, http.StatusTooManyRequests)
			id := h.already(profile)
			h.start()
			h.night()
			h.wantNoCover(id, store.CoverLater)
			h.wantNoCover(reels[0], "")
		})

		t.Run("The reels that wait for their analysis go before the covers of Instagram", func(t *testing.T) {
			const reel = "https://www.instagram.com/reel/FAKEREEL009/"
			for name, wait := range map[string]func(h *harness) (id string){
				"for its analysis":   func(h *harness) string { return h.extractedAs(h.pending(h.owner, reel, false), readBefore()) },
				"for its extraction": func(h *harness) string { return h.pending(h.owner, reel, false) },
				"of another user": func(h *harness) string {
					id := h.pending(h.other, reel, false)
					if written, err := h.store.WriteExtraction(t.Context(), h.other, id, readBefore()); err != nil || !written {
						t.Fatalf("WriteExtraction = %t, %v", written, err)
					}
					return id
				},
			} {
				t.Run(name, func(t *testing.T) {
					h := newHarness(t)
					reels := h.olderReels(1, 2)
					pages, _ := h.illustrated("p", 1)
					h.start()
					waiting := wait(h)
					h.night()
					if n := h.asked("instagram.com"); n != 0 {
						t.Errorf("Instagram was asked %d times, want none while a reel waits", n)
					}
					if len(h.covered(pages)) != 1 {
						t.Errorf("the page has no cover\n%s", h.logs)
					}
					h.wantNoCover(reels[1], "")
					// Its batch left: it asks nothing of Instagram any more.
					user := h.owner
					if name == "of another user" {
						user = h.other
					}
					storetest.SetAnalysisState(t, h.dbPath, user, waiting, "submitted", nil, 1)
					h.night()
					if got := h.covered(reels); len(got) != 2 {
						t.Errorf("%d reels have a cover the next night, want 2\n%s", len(got), h.logs)
					}
				})
			}
		})

		t.Run("what asks nothing of Instagram does not hold its covers back", func(t *testing.T) {
			h := newHarness(t)
			reels := h.olderReels(1, 1)
			h.start()
			h.extractedAs(h.pending(h.owner, "https://blog.example.com/waiting", false), readBefore())
			h.extractedAs(h.pending(h.owner, "https://www.instagram.com/reel/FAKEREEL009/", true), readBefore()) // private: never analysed
			h.extractedAs(h.pending(h.owner, "https://www.instagram.com/un.profil/", false), readBefore())
			if _, err := h.store.DeleteItem(t.Context(), h.owner, h.pending(h.owner, "https://www.instagram.com/reel/FAKEREEL008/", false)); err != nil {
				t.Fatal(err)
			}
			h.night()
			if len(h.covered(reels)) != 1 {
				t.Errorf("the reel has no cover\n%s", h.logs)
			}
		})

		t.Run("An outage of the network ends the night", func(t *testing.T) {
			h := newHarness(t)
			ids, _ := h.illustrated("p", 5)
			sequence := h.sequence()
			h.start()
			h.web.failDNS.Store(true)
			h.night()
			for i, id := range ids {
				h.wantNoCover(id, map[bool]string{true: store.CoverLater, false: ""}[i >= 2])
			}
			if got := h.sequence(); got != sequence {
				t.Errorf("sequence %d, want %d: no item changed", got, sequence)
			}
			h.web.failDNS.Store(false)
			h.night()
			if got := h.covered(ids); len(got) != 5 {
				t.Errorf("%d links have a cover the next night, want 5", len(got))
			}
		})

		t.Run("A link that never answers does not hold back the others", func(t *testing.T) {
			h := newHarness(t)
			ids, _ := h.illustrated("p", 21)
			dead := h.already("https://dead.example.com/a")
			h.web.failHost("dead.example.com")
			h.start()
			for night, tries := range []int{1, 2, 3, 3} {
				h.night()
				if row := storetest.Cover(t, h.dbPath, h.owner, dead); row == nil || row.Tries != tries {
					t.Errorf("after the night %d: %+v, want %d tries", night+1, row, tries)
				}
			}
			if got := h.covered(ids); len(got) != 21 {
				t.Errorf("%d links have a cover, want 21", len(got))
			}
			h.wantNoCover(dead, store.CoverNone)
		})

		t.Run("What must not be looked at is not", func(t *testing.T) {
			h := newHarness(t)
			address := func(name string) *string {
				page := "https://blog.example.com/" + name
				h.web.withImage(page, coverImage)
				return &page
			}
			h.web.image(coverImage, imagetest.JPEG(300, 200))
			text := "Un contenu"
			full, none := store.Extraction{Mode: "full", ContentText: &text}, store.Extraction{Mode: "none"}
			linkOnly, news := address("link-only"), address("news")
			h.extractedAs(h.captureOf(store.NewItem{Kind: "link", Source: "rss", Title: "x", URL: linkOnly, NormalizedURL: linkOnly}),
				store.Extraction{Mode: "fallback", LinkOnly: true})
			h.extractedAs(h.captureOf(store.NewItem{Kind: "link", Source: "rss", Title: "x", URL: news, NormalizedURL: news}), full)
			if _, err := h.store.DeleteItem(t.Context(), h.owner, h.already(*address("deleted"))); err != nil {
				t.Fatal(err)
			}
			h.extractedAs(h.captureOf(store.NewItem{Kind: "note", Source: "share", Title: "x", UserNote: address("note")}), none)
			h.extractedAs(h.captureOf(store.NewItem{Kind: "image", Source: "share", Title: "x", UserNote: address("image")}), none)
			h.start()
			queued := h.captureOf(store.NewItem{Kind: "link", Source: "share", Title: "x", URL: address("queued"), NormalizedURL: address("queued")})
			h.night()
			if asked := h.web.requested(); len(asked) != 0 {
				t.Errorf("requests %v, want none", asked)
			}
			if got := h.item(h.owner, queued).Status; got != "queued" {
				t.Fatalf("the last link is %s, want queued: the test proves nothing of it", got)
			}
		})

		t.Run("A new capture goes before the links already there", func(t *testing.T) {
			h := newHarness(t)
			h.rest = make(chan time.Time)
			h.illustrated("p", 2)
			h.web.withImage(coverPage, "https://img.example.com/none.jpg")
			h.start()
			h.startNight()
			h.waitRest(1) // the first link was looked at, the night pauses before the next one
			id := h.captureLink(coverPage, false).ID
			h.waitPass()
			assertExtracted(t, h.item(h.owner, id), "fallback")
			h.rest <- time.Now()
			waitFor(t, h.nights, "the night never ended")
			h.wantAsked("blog.example.com/p/1", "img.example.com/p/1.jpg", "blog.example.com/a", "img.example.com/none.jpg",
				"blog.example.com/p/0", "img.example.com/p/0.jpg")
		})
	})

	t.Run("three links in a row that the store does not take end the night", func(t *testing.T) {
		for name, outcome := range map[string]string{"with an image": store.CoverKept, "without image": store.CoverNone} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				ids, pages := h.illustrated("p", 5)
				if outcome == store.CoverNone {
					for _, page := range pages {
						h.web.page(page, "text/html", fixture(t, "article.html"))
					}
				}
				allow := storetest.RefuseCovers(t, h.dbPath, "", outcome)
				h.start()
				h.night()
				for i, page := range pages {
					if n, want := h.web.requestsTo(page), map[bool]int{true: 1}[i >= 2]; n != want {
						t.Errorf("the page of the link %d was asked %d times, want %d", i, n, want)
					}
				}

				allow()
				h.night()
				if outcome == store.CoverKept {
					if got := h.covered(ids); len(got) != len(ids) {
						t.Errorf("%d links have a cover the next night, want %d", len(got), len(ids))
					}
					return
				}
				for _, id := range ids {
					h.wantNoCover(id, store.CoverNone)
				}
			})
		}
	})

	t.Run("one page is asked per link, the one its cover comes from", func(t *testing.T) {
		h := newHarness(t)
		// A reel without caption nor picture, and a video whose page gives no data: by day, a second page
		// is asked for their text.
		h.web.embed(pagestest.Reel{ID: "FAKEREEL001", NoCover: true})
		h.web.withImage("https://www.instagram.com/reel/FAKEREEL001/", coverImage)
		video := tuningTalk("").ID
		h.web.videoPage(video, metas("og:image", coverImage))
		h.web.image(coverImage, imagetest.JPEG(300, 200))
		reel, watched := h.already("https://www.instagram.com/reel/FAKEREEL001/?igsh=marqueur"), h.already("https://youtu.be/"+video+"?si=marqueur")
		h.start()
		h.night()
		h.wantNoCover(reel, store.CoverNone)
		h.wantCover(watched, 300, 200)
		h.wantAsked("www.youtube.com/watch", "img.example.com/a.jpg", "www.instagram.com/reel/FAKEREEL001/embed/captioned/")
		if n := h.asked("marqueur"); n != 0 {
			t.Error("a tracking parameter left the NAS")
		}
	})

	t.Run("a link deleted during the pause is never asked", func(t *testing.T) {
		h := newHarness(t)
		h.rest = make(chan time.Time)
		ids, pages := h.illustrated("p", 2)
		h.start()
		h.startNight()
		h.waitRest(1)
		if _, err := h.store.DeleteItem(t.Context(), h.owner, ids[0]); err != nil {
			t.Fatal(err)
		}
		h.rest <- time.Now()
		waitFor(t, h.nights, "the night never ended")
		if n := h.web.requestsTo(pages[0]); n != 0 {
			t.Errorf("the page of a deleted link was asked %d times", n)
		}
	})

	t.Run("a night comes even while the worker waits after an outage", func(t *testing.T) {
		h := newHarness(t)
		ids, _ := h.illustrated("p", 1)
		h.start()
		h.web.failHost("dead.example.com")
		h.captureLink("https://dead.example.com/a", false)
		h.waitPass() // postponed: the worker pauses
		h.night()
		if got := h.covered(ids); len(got) != 1 {
			t.Error("the link has no cover after the night")
		}
		h.endPause() // the pause goes on after the night
		h.waitPass()
	})

	t.Run("a stop ends a night at once", func(t *testing.T) {
		h := newHarness(t)
		h.rest = make(chan time.Time)
		ids, _ := h.illustrated("p", 3)
		stop := h.start()
		h.startNight()
		h.waitRest(1)
		stop()
		if got := h.covered(ids); !slices.Equal(got, ids[2:]) {
			t.Errorf("covers of %v, want the newest link's alone", got)
		}
	})

	t.Run("A cover never delays nor fails an extraction", func(t *testing.T) {
		t.Run("A cover that does not come is not asked again", func(t *testing.T) {
			h := newHarness(t)
			h.coverTime = 300 * time.Millisecond
			closed, err := new(net.ListenConfig).Listen(t.Context(), "tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			refusing := netip.MustParseAddrPort(closed.Addr().String())
			_ = closed.Close() // nobody listens there any more
			h.web.resolveTo("refusing.example.com", refusing)
			images := map[string]string{
				"missing": "https://img.example.com/404.jpg", "late": "https://img.example.com/late.jpg", "refusing": "https://refusing.example.com/a.jpg",
			}
			h.web.handle(images["late"], hang)
			ids := map[string]string{}
			for name, picture := range images {
				h.web.withImage("https://blog.example.com/"+name, picture)
				ids[name] = h.captureLink("https://blog.example.com/"+name, false).ID
			}
			h.start()
			h.night()
			for name, id := range ids {
				item := h.item(h.owner, id)
				assertExtracted(t, item, "fallback")
				if item.Title != "Une page" {
					t.Errorf("%s: title %q, want the one of its page", name, item.Title)
				}
				h.wantNoCover(id, store.CoverNone)
				if n := h.web.requestsTo("https://blog.example.com/" + name); n != 1 {
					t.Errorf("%s: the page was asked %d times, want once", name, n)
				}
			}
			for _, name := range []string{"missing", "late"} {
				if n := h.web.requestsTo(images[name]); n != 1 {
					t.Errorf("%s: the image was asked %d times, want once", name, n)
				}
			}
			dialled := 0
			for _, address := range h.policy.addresses() {
				if address == refusing {
					dialled++
				}
			}
			if dialled != 1 {
				t.Errorf("the site that refuses was dialled %d times, want once", dialled)
			}
			h.wantNoFile()
		})

		t.Run("A kept article has one look for its cover", func(t *testing.T) {
			const image = "https://img.example.com/news.jpg"
			for name, lose := range map[string]func(t *testing.T, h *harness) (id string){
				"an outage of the network": func(_ *testing.T, h *harness) string {
					h.web.failHost("img.example.com")
					h.start()
					id := h.keep(coverPage).ID
					h.waitPass()
					h.web.restoreHost("img.example.com")
					return id
				},
				"a stop": func(t *testing.T, h *harness) string {
					asked, _ := h.web.held(t, image, nil)
					stop := h.start()
					id := h.keep(coverPage).ID
					waitFor(t, asked, "the image was never asked")
					stop()
					h.web.image(image, imagetest.JPEG(300, 200))
					h.start()
					return id
				},
			} {
				t.Run(name, func(t *testing.T) {
					h := newHarness(t)
					h.web.withImage(coverPage, image)
					h.web.image(image, imagetest.JPEG(300, 200))
					h.edition(h.owner, article(coverPage, false))
					id := lose(t, h)
					assertExtracted(t, h.item(h.owner, id), "fallback")
					h.wantNoCover(id, store.CoverNone)
					asked := len(h.web.requested())
					h.night()
					h.wantNoCover(id, store.CoverNone)
					if again := h.web.requested()[asked:]; len(again) != 0 {
						t.Errorf("the night asked %v, want nothing", again)
					}
					h.wantNoFile()
				})
			}
		})

		t.Run("A stop during a cover leaves the link to the night", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			asked, _ := h.web.held(t, coverImage, nil)
			stop := h.start()
			id := h.captureLink(coverPage, false).ID
			waitFor(t, asked, "the image was never asked")
			stop()
			assertExtracted(t, h.item(h.owner, id), "fallback")
			h.wantNoCover(id, "")
			h.wantNoFile()

			h.web.image(coverImage, imagetest.JPEG(300, 200))
			h.start()
			h.wantNoCover(id, "") // extracted: a start alone looks for nothing
			h.night()
			h.wantCover(id, 300, 200)
		})
	})

	t.Run("Covers keep content out of the logs", func(t *testing.T) {
		t.Run("Cover logs hold no content", func(t *testing.T) {
			h := newHarness(t)
			const marker = "marqueur"
			pictures := map[string]func(address string){
				"kept":       func(a string) { h.web.image(a, imagetest.JPEG(300, 200)) },
				"missing":    func(string) {},
				"heavy":      func(a string) { h.web.image(a, make([]byte, extraction.MaxCoverSize+1)) },
				"unreadable": func(a string) { h.web.image(a, []byte(marker)) },
				"cut":        func(a string) { h.web.cut(a) },
			}
			page := func(name string) (address string) {
				address = "https://" + marker + ".example.com/" + marker + "/" + name
				picture := "https://" + marker + "-img.example.com/" + marker + "/" + name + ".jpg"
				h.web.page(address, "text/html", append(metas("og:image", picture), "<title>Un titre "+marker+"</title>"...))
				if serve := pictures[strings.TrimPrefix(name, "night-")]; serve != nil {
					serve(picture)
				}
				return address
			}
			h.web.failHost(marker + "-down.example.com")
			h.web.page("https://"+marker+".example.com/down", "text/html", metas("og:image", "https://"+marker+"-down.example.com/a.jpg"))
			h.web.page("https://"+marker+".example.com/refused", "text/html", metas("og:image", "https://192.168.1.10/"+marker+".jpg"))
			h.start()
			for name := range pictures {
				h.already(page("night-" + name))
				h.captureLink(page(name), false)
				h.waitPass()
			}
			for _, name := range []string{"down", "refused"} {
				h.captureLink("https://"+marker+".example.com/"+name, false)
				h.waitPass()
			}
			// Captured images: one copied, one that is no image, and one whose file is gone, by night.
			var captured []store.Item
			for _, content := range [][]byte{imagetest.PNG(300, 200), imagetest.HEIC("heic")} {
				captured = append(captured, h.captureNoted(content, "Une note "+marker))
				h.waitPass()
			}
			lost := h.olderImage(h.owner, imagetest.PNG(300, 200))
			if err := os.Remove(filepath.Join(h.covers.Path, filepath.FromSlash(lost.Assets[0].Path))); err != nil {
				t.Fatal(err)
			}
			h.night()
			logs := h.logs.String()
			secrets := []string{marker, "example.com", "192.168", "Un ancien titre", "Une ancienne image", h.covers.Path, ".jpg", ".png", ".heic", "https"}
			for _, item := range append(captured, lost) {
				secrets = append(secrets, item.Assets[0].ID)
			}
			for _, secret := range secrets {
				if strings.Contains(logs, secret) {
					t.Errorf("the logs hold %q:\n%s", secret, logs)
				}
			}
			for _, reason := range []string{"ok", "status", "too_large", "undecodable", "unreachable", "network", "blocked", "storage_unavailable"} {
				h.wantLogged(reason)
			}
			// By day 7 links and 2 images; by night the image and the 5 links already there, and the link of the
			// network that failed.
			if n := strings.Count(logs, `"msg":"item cover"`); n != 16 {
				t.Errorf("%d lines « item cover », want one per look, 16\n%s", n, logs)
			}
		})
	})
}

// waitRest waits until the worker pauses for the n-th time between two links of a night.
func (h *harness) waitRest(n int64) {
	h.t.Helper()
	for deadline := time.Now().Add(waitLimit); h.rested.Load() < n; time.Sleep(time.Millisecond) {
		if time.Now().After(deadline) {
			h.t.Fatal("the night never pauses")
		}
	}
}

// sequence is the revision of the last change of the database.
func (h *harness) sequence() int64 {
	h.t.Helper()
	page, err := h.store.ReadSync(context.Background(), h.owner, store.SyncWindow{Full: true, Limit: 1})
	if err != nil {
		h.t.Fatal(err)
	}
	return page.Bound
}
