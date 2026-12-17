package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of news-keeping that go through the API (RG-125): one subtest each, named after it,
// grouped by requirement. Those of the check of the sites are in internal/extraction/kept_test.go.

// TestMain runs the test binary as the child that reads a page when the extraction asks for it.
func TestMain(m *testing.M) {
	if len(os.Args) > 1 && os.Args[1] == extraction.ChildCommand {
		// syscall.Exit: under -race, os.Exit(0) waits a second for the race detector.
		syscall.Exit(extraction.RunChild(os.Stdin, os.Stdout))
	}
	os.Exit(m.Run())
}

// oneSite has every host resolve to one local server.
type oneSite struct{ addr netip.AddrPort }

func (s oneSite) Resolve(context.Context, string, uint16) ([]netip.AddrPort, error) {
	return []netip.AddrPort{s.addr}, nil
}

// extract runs the real extraction on f until the item id is extracted, every site being site.
func (f fixture) extract(t *testing.T, id string, site http.Handler) {
	t.Helper()
	server := httptest.NewServer(site)
	defer server.Close()
	addr := netip.MustParseAddrPort(server.Listener.Addr().String())
	tmp, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	worker := extraction.NewWorker(extraction.Options{
		Store: f.store, Policy: func(a netip.AddrPort) bool { return a == addr }, Resolver: oneSite{addr},
		Logger: slog.New(slog.NewJSONHandler(f.logs, nil)), Version: "test",
		ReaderCommand: []string{os.Args[0], extraction.ChildCommand}, TempDir: tmp,
	})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		worker.Run(ctx)
	}()
	defer func() {
		cancel()
		<-done
	}()
	worker.Wake()
	waitUntil(t, func() bool { return f.storedItem(t, f.userID, id).Status != "queued" }, "the extraction of the item")
}

// noSite fails the test when anything is asked of a site.
func noSite(t *testing.T) http.Handler {
	return http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { t.Errorf("a site was asked for %s", r.URL.Path) })
}

// editionOfToday gives userID an edition of the day of the clock, with one event per article.
func (f fixture) editionOfToday(t *testing.T, userID string, articles ...store.EditionArticle) string {
	t.Helper()
	now := f.clock.Now()
	made := store.Edition{Date: now.Format(time.DateOnly), MadeAt: now}
	for _, a := range articles {
		made.Stories = append(made.Stories, store.EditionStory{Section: store.SectionGeneral, Articles: []store.EditionArticle{a}})
	}
	storetest.AddEdition(t, f.store, userID, made)
	return made.Date
}

// articleAt is an article titled title at rawURL, told by media.
func articleAt(rawURL, media, title string, linkOnly bool) store.EditionArticle {
	return store.EditionArticle{
		Source: media, Media: media, Title: title, URL: rawURL, NormalizedURL: capture.Normalize(rawURL), PublishedAt: fixtureStart, LinkOnly: linkOnly,
	}
}

// keep captures rawURL for the owner as an article of an edition, and returns the new item.
func (f fixture) keep(t *testing.T, rawURL string) map[string]any {
	t.Helper()
	raw, item := capturedItem(t, f.capture(t, testToken, members{"url": rawURL, "source": "rss"}.json(t)), http.StatusCreated)
	wantItemSchema(t, raw)
	return item
}

// linkOnlyItem is the article « Un accord à Lorme » of « Le Cap » at rawURL, whose medium refuses the
// AI, kept from an edition of the owner and extracted.
func (f fixture) linkOnlyItem(t *testing.T, rawURL string) string {
	t.Helper()
	f.editionOfToday(t, f.userID, articleAt(rawURL, "Le Cap", "Un accord à Lorme", true))
	id, _ := f.keep(t, rawURL)["id"].(string)
	f.extract(t, id, noSite(t))
	return id
}

// itemJSON is the item id as GET /api/items/{id} answers it.
func (f fixture) itemJSON(t *testing.T, id string) map[string]any {
	t.Helper()
	raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
	wantItemSchema(t, raw)
	return item
}

func TestKeepNews(t *testing.T) {
	t.Parallel()
	const page = "https://octet.example.com/marais"

	t.Run("A kept article becomes an ordinary item", func(t *testing.T) {
		t.Run("An article kept from the edition gets its fiche the next night", func(t *testing.T) {
			// http, so that the local site needs no certificate.
			const link = "http://octet.example.com/marais"
			f := newAnalysisFixture(t)
			day := f.editionOfToday(t, f.userID, articleAt(link, "Octet", "Le marais gagne du terrain", false))
			before := f.edition(t, day)

			item := f.keep(t, link+"?utm_source=edition")
			assertMembers(t, item, map[string]any{"source": "rss", "title": "Le marais gagne du terrain", "status": "queued", "link_only": false, "is_private": false, "user_note": nil})
			id, _ := item["id"].(string)
			text := strings.Repeat("Le marais avance de trois mètres chaque année vers le village. ", 30)
			f.extract(t, id, http.HandlerFunc(func(rw http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/marais" {
					http.NotFound(rw, r)
					return
				}
				rw.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, _ = rw.Write(pagestest.Article("Le marais avance", text))
			}))
			assertMembers(t, f.itemJSON(t, id), map[string]any{"status": "extracted", "extraction_mode": "full", "link_only": false})
			f.nightRequest(t, id)
			if bodies := f.ai.Bodies(); len(bodies) != 1 || !reflect.DeepEqual(bodies[0].IDs(), []string{id}) || !bytes.Contains(bodies[0].Raw, []byte("trois mètres chaque année")) {
				t.Errorf("%d batches, want one with the item alone and its content", len(bodies))
			}
			if after := f.edition(t, day); !reflect.DeepEqual(after, before) {
				t.Errorf("edition %+v, want %+v unchanged", after, before)
			}
		})

		t.Run("A kept page that no edition holds is titled by its host", func(t *testing.T) {
			f := newFixture(t)
			f.editionOfToday(t, f.otherID, articleAt(page, "Octet", "Le marais gagne du terrain", false))
			assertMembers(t, f.keep(t, page), map[string]any{"title": "octet.example.com", "site_name": nil})
		})

		t.Run("A kept item outlives its edition", func(t *testing.T) {
			f := newFixture(t)
			article := articleAt(page, "Le Cap", "Le marais gagne du terrain", true)
			day := f.editionOfToday(t, f.userID, article)
			storetest.AddFeedEntry(t, f.store, f.userID, store.FeedEntry{
				URL: page, NormalizedURL: page, Title: article.Title, PublishedAt: f.clock.Now(),
			}, f.clock.Now())
			id, _ := f.keep(t, page)["id"].(string)
			f.extract(t, id, noSite(t))
			before := f.itemJSON(t, id)

			f.clock.Advance(31 * 24 * time.Hour)
			if n, err := f.store.PurgeEditions(t.Context(), f.clock.Now().Add(-store.EditionRetention)); err != nil || n != 1 {
				t.Fatalf("PurgeEditions = %d, %v; want the edition deleted", n, err)
			}
			if n, err := f.store.PurgeFeedEntries(t.Context(), f.clock.Now().Add(-store.EditionRetention)); err != nil || n != 1 {
				t.Fatalf("PurgeFeedEntries = %d, %v; want the article deleted", n, err)
			}
			assertProblem(t, f.get(t, editionPath(day), testToken), http.StatusNotFound)
			if after := f.itemJSON(t, id); !reflect.DeepEqual(after, before) || after["url"] != page {
				t.Errorf("item\n%v, want\n%v unchanged", after, before)
			}
		})
	})

	t.Run("A page already in the library is not kept twice", func(t *testing.T) {
		t.Run("A page already captured is answered as it is", func(t *testing.T) {
			f := newAnalysisFixture(t)
			_, captured := capturedItem(t, f.capture(t, testToken, `{"url": "https://octet.example.com/a?utm_source=x"}`), http.StatusCreated)
			id, _ := captured["id"].(string)
			if written, err := f.store.WriteExtraction(t.Context(), f.userID, id, store.Extraction{Mode: "full", ContentText: ptrTo("Un contenu.")}); err != nil || !written {
				t.Fatalf("WriteExtraction = %t, %v", written, err)
			}
			f.analyse(t, id, "tip", tipFiche, "go")
			before := f.itemJSON(t, id)
			f.editionOfToday(t, f.userID, articleAt("https://octet.example.com/a", "Octet", "Un autre titre", true))
			f.clock.Advance(time.Hour)

			_, answered := capturedItem(t, f.capture(t, testToken, `{"url": "https://octet.example.com/a#top", "source": "rss"}`), http.StatusOK)
			if !reflect.DeepEqual(answered, before) || before["source"] != "share" || before["fiche"] == nil {
				t.Errorf("answered\n%v, want\n%v unchanged", answered, before)
			}
		})
	})

	t.Run("A link-only item is its title, its medium and its link", func(t *testing.T) {
		t.Run("A link-only item is kept with what the edition said", func(t *testing.T) {
			const link = "https://le-cap.example.com/accord"
			f := newExportFixture(t)
			id := f.linkOnlyItem(t, link)
			category := f.categoryID(t, "Dev")
			f.patchOK(t, id, members{"category_id": category, "annotations": "À relire avant jeudi."}.json(t))

			item := f.itemJSON(t, id)
			assertMembers(t, item, map[string]any{
				"title": "Un accord à Lorme", "site_name": "Le Cap", "url": link, "source": "rss", "link_only": true, "status": "extracted",
				"extraction_mode": "fallback", "reading_minutes": nil, "content_truncated": false,
				"category_id": float64(category), "annotations": "À relire avant jeudi.",
			})
			if _, present := item["fiche"]; present {
				t.Errorf("fiche %v, want none", item["fiche"])
			}
			if found := f.search(t, "Lorme"); !reflect.DeepEqual(found.IDs, []string{id}) || found.Entries[0]["link_only"] != true {
				t.Errorf("the search answers %s, want the item, link-only", found.Raw)
			}
			pages, _ := f.fullSync(t)
			if len(pages) != 1 || len(pages[0].Items) != 1 || pages[0].Items[0]["link_only"] != true {
				t.Errorf("the synchronisation answers %+v, want the item, link-only", pages)
			}
			_, body := f.export(t).fileOf(t, id)
			wantContains(t, body, "Un accord à Lorme", link, "À relire avant jeudi.")
		})
	})

	t.Run("A link-only item never reaches the AI", func(t *testing.T) {
		const link = "https://le-cap.example.com/accord"
		t.Run("A link-only item stays out of the batch", func(t *testing.T) {
			f := newAnalysisFixture(t)
			refused := f.linkOnlyItem(t, link)
			ordinary := f.extracted(t, "ordinaire")
			f.nightRequest(t, ordinary)
			bodies := f.ai.Bodies()
			if len(bodies) != 1 || !reflect.DeepEqual(bodies[0].IDs(), []string{ordinary}) {
				t.Fatalf("%d batches, want one with the ordinary item alone", len(bodies))
			}
			for _, secret := range []string{refused, "Lorme", "le-cap.example.com", "Le Cap"} {
				if bytes.Contains(bodies[0].Raw, []byte(secret)) {
					t.Errorf("the batch holds %q of the link-only item", secret)
				}
			}
		})

		t.Run("Nothing the user does sends a link-only item", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.linkOnlyItem(t, link)
			for _, change := range []members{
				{"is_private": true},
				{"is_private": false},
				{"category_id": f.categoryID(t, "Dev")},
				{"tags": []string{"lorme"}},
				{"annotations": "Une annotation."},
				{"user_note": "Une note."},
			} {
				f.patchOK(t, id, change.json(t))
			}
			_, again := capturedItem(t, f.capture(t, testToken, members{"url": link, "user_note": "Une autre note."}.json(t)), http.StatusOK)
			assertMembers(t, again, map[string]any{"id": id, "source": "rss", "link_only": true, "status": "extracted"})

			assertProblemType(t, f.retry(t, testToken, id), http.StatusConflict, problemNotRetryable)
			assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusConflict, problemLinkOnlyItem)
			if f.nightCarries(t, id) || len(f.ai.Bodies()) != 0 || f.ai.Messages() != 0 {
				t.Errorf("%d batches and %d calls, want none", len(f.ai.Bodies()), f.ai.Messages())
			}
			assertMembers(t, f.itemJSON(t, id), map[string]any{"link_only": true, "status": "extracted", "attempts": float64(0)})
		})

		t.Run("The waiting items are counted without it", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.linkOnlyItem(t, link)
			if s := f.statsOf(t, testToken); s.QueueSize != 0 || s.ItemsByStatus.Extracted != 1 {
				t.Errorf("%d items in the queue and %d extracted, want 0 and 1", s.QueueSize, s.ItemsByStatus.Extracted)
			}
		})
	})
}

// TestKeepNewsProblem checks the words of the refusal, which the app shows as they are.
func TestKeepNewsProblem(t *testing.T) {
	t.Parallel()
	t.Run("the refusal of a link-only item says why, in French", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.linkOnlyItem(t, "https://le-cap.example.com/accord")
		resp := f.analyzeNow(t, testToken, id)
		raw, err := io.ReadAll(resp.Body)
		if err != nil {
			t.Fatal(err)
		}
		var problem struct{ Detail string }
		if err := json.Unmarshal(raw, &problem); err != nil || !strings.Contains(problem.Detail, "refuse l'IA") {
			t.Errorf("problem %s (%v), want a detail that says that the site refuses the AI", raw, err)
		}
	})
}
