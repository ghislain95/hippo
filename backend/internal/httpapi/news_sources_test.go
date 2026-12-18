package httpapi_test

import (
	"context"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of news-choices about adding and correcting a source (news_choices_test.go).

// TestAddFeed follows « A source is added once, as its own site gives it ».
func TestAddFeed(t *testing.T) {
	t.Parallel()

	t.Run("A source is added to two topics", func(t *testing.T) {
		f := startedNews(t)
		f.round(t, "2026-12-15 07:00")
		before := len(f.sites.requests())
		f.sites.feed("gazette.example/feed", "La Gazette", feedItem("a", inParis(t, "2026-12-15 06:00")))
		b := f.choices(t)
		f.clock.Set(inParis(t, "2026-12-15 07:20"))
		feed := f.added(t, "gazette.example/feed", b.topic(t, "Java et JVM").ID, b.topic(t, "IA pour le dev").ID)
		if feed.Name != "La Gazette" || feed.Media != "La Gazette" || feed.URL != "https://gazette.example/feed" || feed.Site != "gazette.example" ||
			feed.Language == nil || *feed.Language != "fr" || feed.Section != "tech" || feed.LinkOnly || feed.Status != "read" || feed.LastAttemptAt != nil {
			t.Errorf("source %+v, want it as its site gives it, to read at once", feed)
		}
		added := f.sites.requests()[before:]
		f.round(t, "2026-12-15 07:35")
		f.wantServes(t, "La Gazette", "read", "Java et JVM", "IA pour le dev")
		if titles := storetest.FeedEntries(t, f.dbPath, f.userID); len(titles) != 1 || titles[0].Title != "Titre a" {
			t.Errorf("articles %+v, want the one of the new source", titles)
		}
		// « A source added between two reading times is read at once » (news-collection).
		if read := f.sites.requests()[before+len(added):]; !slices.Equal(read, []string{"gazette.example/feed"}) {
			t.Errorf("requests of the round %q, want the new source alone", read)
		}
	})

	t.Run("A source added between two reading times is read at once", func(t *testing.T) {
		f := startedNews(t)
		f.round(t, "2026-12-15 07:00")
		f.clock.Set(inParis(t, "2026-12-15 07:20"))
		// One of the catalogue is added without asking its site.
		before := len(f.sites.requests())
		resp := f.write(t, http.MethodPost, "/api/news/feeds", members{"catalogue_feed": "rose", "section": "tech", "topic_ids": []int64{f.choices(t).topic(t, "Java et JVM").ID}})
		if feed, _ := wantAnswer[feedBody](t, resp, http.StatusCreated, "NewsFeed"); feed.Name != "Nom rose" || feed.Status != "read" {
			t.Errorf("source %+v, want the one of the catalogue", feed)
		}
		if n := len(f.sites.requests()) - before; n != 0 {
			t.Errorf("%d requests to add a source of the catalogue, want none", n)
		}
		f.round(t, "2026-12-15 07:35")
		if asked := f.sites.requests()[before:]; !slices.Equal(asked, []string{"rose.example/feed"}) {
			t.Errorf("requests %q, want one, for the new source", asked)
		}
	})

	t.Run("The same feed cannot be added twice", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.added(t, "https://gazette.example/feed")
		f.sites.handle("raccourci.example/g", func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, "https://gazette.example/feed", http.StatusFound)
		})
		f.unchangedBy(t, func() {
			for _, address := range []string{"https://gazette.example/feed?utm_source=partage", "https://GAZETTE.example/feed#haut", "raccourci.example/g"} {
				assertProblemType(t, f.add(t, address), http.StatusConflict, problemAlreadyFollowed)
			}
			resp := f.write(t, http.MethodPost, "/api/news/feeds", members{"catalogue_feed": "octet", "section": "general", "topic_ids": []int64{}})
			assertProblemType(t, resp, http.StatusConflict, problemAlreadyFollowed)
		})
	})

	t.Run("A source added by hand is the one the catalogue proposes", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("rose.example/feed", "Roses et Cie")
		feed := f.added(t, "rose.example/feed", f.choices(t).topic(t, "Java et JVM").ID)
		if feed.Name != "Nom rose" || feed.Media != "Média rose" || feed.URL != "https://rose.example/feed" {
			t.Errorf("source %+v, want the one of the catalogue", feed)
		}
		before := len(f.choices(t).Feeds)
		f.followed(t, members{"key": "garden", "name": "Plantes et jardin", "text": "a", "catalogue_feeds": []string{"rose"}})
		if b := f.choices(t); len(b.Feeds) != before {
			t.Errorf("%d sources, want %d", len(b.Feeds), before)
		}
		f.wantServes(t, "rose", "read", "Java et JVM", "Plantes et jardin")
	})

	t.Run("Two feeds of one site are one media", func(t *testing.T) {
		f := startedNews(t)
		at := inParis(t, "2026-12-15 04:00")
		event := func(name string) string {
			return strings.Replace(feedItem(name, at), "Titre "+name, "Le barrage de Valdorme inquiète un ingénieur", 1)
		}
		f.sites.feed("le-marais.example/feed", "Le Marais", event("a"))
		f.sites.feed("sport.le-marais.example/feed", "Le Marais Sport", event("b"))
		if feed := f.added(t, "https://sport.le-marais.example/feed"); feed.Media != "Média le-marais" || feed.Name != "Le Marais Sport" {
			t.Errorf("source %+v, want the media of le-marais", feed)
		}
		made := func(day string) int {
			t.Helper()
			f.round(t, day+" 05:00")
			f.makeEdition(t, f.store, day+" 05:05")
			return len(f.edition(t, day).General)
		}
		if n := made("2026-12-15"); n != 0 {
			t.Errorf("%d events in the general news, want none told by one media", n)
		}
		// Another media tells it: the same articles would have entered.
		f.sites.feed("le-phare.example/feed", "Le Phare", event("c"))
		if n := made("2026-12-16"); n != 1 {
			t.Errorf("%d events in the general news, want the one told by two medias", n)
		}
	})

	t.Run("two sources of the user on one domain are one media", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.sites.feed("sport.gazette.example/feed", "La Gazette Sport")
		f.added(t, "gazette.example/feed")
		if feed := f.added(t, "sport.gazette.example/feed"); feed.Media != "La Gazette" || feed.Name != "La Gazette Sport" {
			t.Errorf("source %+v, want the media of the first", feed)
		}
	})

	t.Run("The limit of sources is told", func(t *testing.T) {
		f := newNewsFixture(t)
		var sources []store.FeedSource
		for i := range 121 {
			s := catalogueSource("gazette-"+idKey(int64(i)), store.SectionGeneral, true).FeedSource
			sources = append(sources, s)
		}
		storetest.StartNews(t, f.store, f.userID, sources...)
		cut := f.choices(t).source(t, sources[0].Key).ID
		f.patched(t, cut, members{"active": false})
		f.sites.feed("rose.example/feed", "Rose")
		f.unchangedBy(t, func() {
			assertProblemType(t, f.add(t, "rose.example/feed"), http.StatusConflict, problemNewsLimit)
			assertProblemType(t, f.patchFeed(t, cut, members{"active": true}), http.StatusConflict, problemNewsLimit)
		})
		f.patched(t, f.choices(t).source(t, sources[1].Key).ID, members{"active": false})
		f.patched(t, cut, members{"active": true})
	})

	t.Run("a source outside its forms is refused", func(t *testing.T) {
		f := startedNews(t)
		java := f.choices(t).topic(t, "Java et JVM").ID
		f.unchangedBy(t, func() {
			for _, body := range []members{
				{"section": "general", "topic_ids": []int64{}},
				{"url": "a.example", "catalogue_feed": "rose", "section": "general", "topic_ids": []int64{}},
				{"url": "a.example", "section": "general", "topic_ids": []int64{java}},
				{"url": "a.example", "section": "tech", "topic_ids": []int64{}},
				{"url": "a.example", "section": "sport", "topic_ids": []int64{}},
				{"url": "a.example", "topic_ids": []int64{}},
				{"url": "a.example", "section": "general"},
				{"url": "a.example", "section": "tech", "topic_ids": []int64{0}},
				{"url": nil, "catalogue_feed": "rose", "section": "general", "topic_ids": []int64{}},
				{"url": "a.example", "section": "general", "topic_ids": []int64{}, "name": "Mon nom"},
				{"url": "a.example", "section": "tech", "topic_ids": slices.Repeat([]int64{java}, 21)},
			} {
				assertProblemType(t, f.write(t, http.MethodPost, "/api/news/feeds", body), http.StatusBadRequest, blankType)
			}
			assertProblemType(t, f.write(t, http.MethodPost, "/api/news/feeds", members{"catalogue_feed": "inconnue", "section": "general", "topic_ids": []int64{}}),
				http.StatusBadRequest, problemUnknownFeed)
			assertProblemType(t, f.write(t, http.MethodPost, "/api/news/feeds", members{"catalogue_feed": "rose", "section": "tech", "topic_ids": []int64{java, 999999}}),
				http.StatusBadRequest, problemUnknownTopic)
		})
		if asked := f.sites.requests(); len(asked) != 0 {
			t.Errorf("requests %q, want none", asked)
		}
	})
}

// hookedStore is the store of a maker, with before run just before an edition is saved.
type hookedStore struct {
	*store.Store
	before func()
}

func (s hookedStore) SaveEdition(ctx context.Context, userID string, made store.Edition) (store.SavedEdition, error) {
	s.before()
	return s.Store.SaveEdition(ctx, userID, made)
}

// TestRetryFeed follows « A failing source is retried or given another address ».
func TestRetryFeed(t *testing.T) {
	t.Parallel()
	// failing is a user whose source octet fails since 12 December, last asked on 15 December at 09:00.
	failing := func(t *testing.T) (f newsFixture, octet feedBody) {
		t.Helper()
		f = startedNews(t)
		f.sites.handle("octet.example/feed", func(rw http.ResponseWriter, _ *http.Request) {
			rw.Header().Set("ETag", `"v1"`)
			_, _ = rw.Write([]byte(feedOf("https://octet.example/", "Octet", feedItem("a", inParis(t, "2026-12-12 06:00")), feedItem("b", inParis(t, "2026-12-12 06:30")))))
		})
		f.round(t, "2026-12-12 07:00")
		f.sites.status("octet.example/feed", http.StatusServiceUnavailable)
		for _, at := range []string{"2026-12-12 09:00", "2026-12-13 09:00", "2026-12-14 09:00", "2026-12-15 09:00"} {
			f.round(t, at)
		}
		f.clock.Set(inParis(t, "2026-12-15 10:00"))
		octet = f.choices(t).source(t, "octet")
		if octet.Status != "failing" || octet.LastAttemptAt == nil || !octet.LastAttemptAt.Equal(inParis(t, "2026-12-15 09:00")) {
			t.Fatalf("source %+v, want it failing, asked this morning", octet)
		}
		return f, octet
	}

	t.Run("A source that answers again is read without waiting for its day", func(t *testing.T) {
		f, octet := failing(t)
		f.sites.feed("octet.example/feed", "Octet", feedItem("nouveau", inParis(t, "2026-12-15 08:00")))
		feed, _ := wantBody[feedBody](t, f.retryFeed(t, octet.ID), "NewsFeed")
		if feed.Status != "read" || feed.FailingSince != nil || feed.Failure != nil || feed.LastAttemptAt != nil {
			t.Errorf("source %+v, want it read, to ask at once", feed)
		}
		if n := len(storetest.FeedEntries(t, f.dbPath, f.userID)); n != 2 {
			t.Errorf("%d articles, want the two of before: the answer saves none", n)
		}
		f.round(t, "2026-12-15 10:15")
		if entries := storetest.FeedEntries(t, f.dbPath, f.userID); len(entries) != 3 || entries[2].Title != "Titre nouveau" {
			t.Errorf("articles %+v, want the new one", entries)
		}
		if r := f.sites.last(t, "octet.example/feed"); r.Header.Get("If-None-Match") != "" {
			t.Error("the feed was asked with its former validator")
		}
	})

	t.Run("A retry without success changes nothing", func(t *testing.T) {
		f, octet := failing(t)
		f.unchangedBy(t, func() {
			assertProblemType(t, f.retryFeed(t, octet.ID), http.StatusConflict, problemSiteUnreachable)
			f.sites.page("octet.example/feed", declaring("/autre"))
			assertProblemType(t, f.retryFeed(t, octet.ID), http.StatusConflict, problemNoFeed)
			assertProblem(t, f.retryFeed(t, 999999), http.StatusNotFound)
		})
		if f.sites.count("octet.example/autre") != 0 || f.sites.count("octet.example/robots.txt") != 0 {
			t.Errorf("requests %q, want the feed alone", f.sites.requests())
		}
	})

	t.Run("A retry during a round is not undone by it", func(t *testing.T) {
		f, octet := failing(t)
		healthy := func(rw http.ResponseWriter, _ *http.Request) {
			_, _ = rw.Write([]byte(feedOf("https://octet.example/", "Octet", feedItem("nouveau", inParis(t, "2026-12-16 08:00")))))
		}
		f.sites.handle("octet.example/feed", func(rw http.ResponseWriter, _ *http.Request) { // asked by the round
			f.sites.handle("octet.example/feed", healthy)
			wantBody[feedBody](t, f.retryFeed(t, octet.ID), "NewsFeed")
			rw.WriteHeader(http.StatusServiceUnavailable) // the answer to the request of before
		})
		f.round(t, "2026-12-16 09:00")
		if feed := f.choices(t).source(t, "octet"); feed.Status != "read" || feed.FailingSince != nil {
			t.Errorf("source %+v, want it no longer failing", feed)
		}
		f.round(t, "2026-12-16 09:15")
		if entries := storetest.FeedEntries(t, f.dbPath, f.userID); len(entries) != 3 || entries[2].Title != "Titre nouveau" {
			t.Errorf("articles %+v, want the new one", entries)
		}
	})

	t.Run("A retry while the edition is made loses no article", func(t *testing.T) {
		f, octet := failing(t)
		f.sites.feed("le-marais.example/feed", "Le Marais")
		f.patched(t, f.choices(t).source(t, "le-marais").ID, members{"active": false})
		f.patched(t, f.choices(t).source(t, "le-marais").ID, members{"active": true}) // asked at the next round
		f.round(t, "2026-12-16 05:00")
		f.sites.feed("octet.example/feed", "Octet", feedItem("nouveau", inParis(t, "2026-12-16 04:00")))
		retried := false
		f.makeEdition(t, hookedStore{Store: f.store, before: func() {
			resp := f.retryFeed(t, octet.ID)
			retried = resp.StatusCode == http.StatusOK
		}}, "2026-12-16 05:05")
		if !retried || len(f.edition(t, "2026-12-16").Tech) != 0 {
			t.Fatalf("retried %t, edition %+v; want a retry during an empty edition", retried, f.edition(t, "2026-12-16"))
		}
		f.round(t, "2026-12-16 05:20")
		f.round(t, "2026-12-17 05:00")
		f.makeEdition(t, f.store, "2026-12-17 05:05")
		if tech := f.edition(t, "2026-12-17").Tech; len(tech) != 1 || tech[0].Articles[0].Title != "Titre nouveau" {
			t.Errorf("events %+v, want the article of the day before", tech)
		}
	})

	t.Run("A new address replaces a dead one", func(t *testing.T) {
		f, octet := failing(t)
		f.sites.page("gazette.example/", declaring("/flux"))
		f.sites.feed("gazette.example/flux", "La Gazette")
		feed := f.patched(t, octet.ID, members{"address": "gazette.example"})
		if feed.URL != "https://gazette.example/flux" || feed.Name != "Nom octet" || feed.Status != "read" || feed.FailingSince != nil || feed.ArticlesPerWeek != 2 {
			t.Errorf("source %+v, want its name and articles at the new address, no longer failing", feed)
		}
		f.wantServes(t, "octet", "read", "Java et JVM", "IA pour le dev")
		f.round(t, "2026-12-15 10:15")
		if f.sites.count("gazette.example/flux") != 2 || f.sites.last(t, "gazette.example/flux").Header.Get("If-None-Match") != "" {
			t.Errorf("requests %q, want the new address read once more, without the old validator", f.sites.requests())
		}
		// Hippo corrects the address it proposes, not the user's.
		if row := storetest.Feeds(t, f.dbPath, f.userID)["octet"]; !row.OwnAddress {
			t.Errorf("source %+v, want an address of the user", row)
		}
		f.sites.feed("octet.example/feed", "Octet")
		f.patched(t, octet.ID, members{"address": "https://octet.example/feed?utm_source=a"})
		if row := storetest.Feeds(t, f.dbPath, f.userID)["octet"]; row.OwnAddress || row.URL != "https://octet.example/feed" {
			t.Errorf("source %+v, want the address of the catalogue back", row)
		}
	})

	t.Run("A new address that refuses the AI is for a general source only", func(t *testing.T) {
		f := startedNews(t)
		for _, key := range []string{"le-marais", "octet"} {
			f.sites.feed(key+".example/feed", key, feedItem(key, inParis(t, "2026-12-15 04:00")))
		}
		f.round(t, "2026-12-15 05:00")
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.sites.refuseClaude("gazette.example")
		b := f.choices(t)
		octet, marais := b.source(t, "octet").ID, b.source(t, "le-marais").ID
		refused := func() {
			t.Helper()
			f.unchangedBy(t, func() {
				assertProblemType(t, f.patchFeed(t, octet, members{"address": "gazette.example/feed", "active": false}), http.StatusConflict, problemAIRefused)
			})
		}
		refused()
		for _, topic := range b.Topics { // nor once no topic uses it
			wantStatus(t, f.link(t, http.MethodDelete, topic.ID, octet), http.StatusNoContent)
		}
		refused()
		if feed := f.patched(t, marais, members{"address": "gazette.example/feed"}); !feed.LinkOnly || feed.Section != "general" {
			t.Errorf("source %+v, want it link-only", feed)
		}
		for _, e := range storetest.FeedEntries(t, f.dbPath, f.userID) {
			if (e.Summary == "") != (e.FeedKey == "le-marais") {
				t.Errorf("article %+v, want the summary of le-marais alone erased", e)
			}
		}
	})

	t.Run("a link-only address of the catalogue is refused while another topic uses the source", func(t *testing.T) {
		f := startedNews(t)
		turing := f.choices(t).source(t, "turing").ID
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.sites.feed("turing.example/feed", "Turing")
		f.patched(t, turing, members{"address": "gazette.example/feed"}) // a site that lets the AI read
		java := f.choices(t).topic(t, "Java et JVM").ID
		wantStatus(t, f.link(t, http.MethodPut, java, turing), http.StatusNoContent)
		f.unchangedBy(t, func() {
			assertProblemType(t, f.patchFeed(t, turing, members{"address": "turing.example/feed"}), http.StatusConflict, problemAIRefused)
		})
		wantStatus(t, f.link(t, http.MethodDelete, java, turing), http.StatusNoContent)
		if feed := f.patched(t, turing, members{"address": "turing.example/feed"}); !feed.LinkOnly {
			t.Errorf("source %+v, want it link-only, for the topic it is proposed for", feed)
		}
	})

	t.Run("An address changed while the old one is read keeps nothing of that reading", func(t *testing.T) {
		f := startedNews(t)
		octet := f.choices(t).source(t, "octet").ID
		f.sites.feed("gazette.example/flux", "La Gazette", feedItem("neuf", inParis(t, "2026-12-15 04:00")))
		f.sites.handle("octet.example/feed", func(rw http.ResponseWriter, _ *http.Request) {
			f.patched(t, octet, members{"address": "gazette.example/flux"})
			rw.Header().Set("ETag", `"v1"`)
			_, _ = rw.Write([]byte(feedOf("https://octet.example/", "Octet", feedItem("ancien", inParis(t, "2026-12-15 04:00")))))
		})
		f.round(t, "2026-12-15 05:00")
		if row := storetest.Feeds(t, f.dbPath, f.userID)["octet"]; row.ETag != "" || row.LastAttempt != nil || len(storetest.FeedEntries(t, f.dbPath, f.userID)) != 0 {
			t.Errorf("source %+v, want nothing kept of the former address", row)
		}
		f.round(t, "2026-12-15 05:15")
		if entries := storetest.FeedEntries(t, f.dbPath, f.userID); len(entries) != 1 || entries[0].Title != "Titre neuf" || f.sites.last(t, "gazette.example/flux").Header.Get("If-None-Match") != "" {
			t.Errorf("articles %+v, want the one of the new address, asked without validator", entries)
		}
		if strings.Contains(f.logs.String(), "not saved") {
			t.Error("the change was logged as an error")
		}
	})

	t.Run("An address another source has is refused", func(t *testing.T) {
		f := startedNews(t)
		b := f.choices(t)
		f.sites.feed("octet.example/feed", "Octet")
		f.unchangedBy(t, func() {
			resp := f.patchFeed(t, b.source(t, "le-marais").ID, members{"address": "octet.example/feed", "active": false})
			assertProblemType(t, resp, http.StatusConflict, problemAlreadyFollowed)
		})
		assertProblem(t, f.patchFeed(t, 999999, members{"address": "octet.example/feed"}), http.StatusNotFound)
		if n := f.sites.count("octet.example/feed"); n != 1 {
			t.Errorf("%d requests, want none for an unknown source", n)
		}
	})

	t.Run("a source of one's own takes the site of its new address", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.sites.feed("nouvelle.example/feed", "La Nouvelle Gazette")
		mine := f.added(t, "gazette.example/feed")
		f.clock.Advance(time.Minute)
		if feed := f.patched(t, mine.ID, members{"address": "nouvelle.example/feed"}); feed.Site != "nouvelle.example" || feed.Name != "La Gazette" {
			t.Errorf("source %+v, want the new site and its own name", feed)
		}
	})
}
