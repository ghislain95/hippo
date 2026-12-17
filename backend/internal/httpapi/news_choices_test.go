package httpapi_test

import (
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/news-sources/specs/news-choices/spec.md, one subtest per
// scenario, named after it, grouped by requirement: here reading and changing the choices. Finding a
// feed is in news_find_test.go, adding and correcting a source in news_sources_test.go, the users,
// the AI and the logs in news_guard_test.go.

// TestNewsChoicesRead follows « The choices are read in one answer ».
func TestNewsChoicesRead(t *testing.T) {
	t.Parallel()
	real := func(opts *news.ChoicesOptions, _ *extraction.FeedFinderOptions) {
		opts.Catalogue = news.DefaultCatalogue()
	}

	t.Run("A user who has just started sees the starting choices", func(t *testing.T) {
		f := newNewsFixture(t, real)
		f.start(t, f.userID)
		resp := f.get(t, "/api/news", testToken)
		if got := resp.Header.Get("Cache-Control"); got != "no-store" {
			t.Errorf("Cache-Control %q, want no-store", got)
		}
		b, _ := wantBody[choicesBody](t, resp, "NewsChoices")
		if len(b.Topics) != 5 || len(b.Feeds) != 44 || len(b.Catalogue.Topics) != 16 || len(b.Catalogue.General) != 16 {
			t.Fatalf("%d topics, %d sources, %d topics and %d general sources proposed; want 5, 44, 16 and 16",
				len(b.Topics), len(b.Feeds), len(b.Catalogue.Topics), len(b.Catalogue.General))
		}
		held := map[int64]feedBody{}
		for _, feed := range b.Feeds {
			held[feed.ID] = feed
			if feed.Status != "read" || feed.Section == "tech" && len(b.serves(feed.ID)) == 0 || feed.Section == "general" && len(b.serves(feed.ID)) != 0 {
				t.Errorf("source %+v serves %q, want it read, for a topic unless it is general", feed, b.serves(feed.ID))
			}
		}
		followed := map[string]string{}
		for _, topic := range b.Topics {
			if topic.Key == nil || topic.Text == "" || len(topic.FeedIDs) == 0 {
				t.Errorf("topic %+v, want its key, words and sources", topic)
				continue
			}
			followed[*topic.Key] = topic.Text
		}
		proposed, unticked := 0, []string{}
		for _, topic := range b.Catalogue.Topics {
			if text, isFollowed := followed[topic.Key]; isFollowed {
				proposed++
				if text != topic.Text {
					t.Errorf("topic %s: %q, want the words of the catalogue", topic.Key, text)
				}
			}
			for _, feed := range topic.Feeds {
				if !feed.Ticked {
					unticked = append(unticked, feed.Name)
				}
				if feed.FeedID != nil && held[*feed.FeedID].Name != feed.Name {
					t.Errorf("%s is said to be the source %+v", feed.Name, held[*feed.FeedID])
				}
			}
		}
		if proposed != 5 || !slices.Equal(unticked, []string{"Le Revenu"}) {
			t.Errorf("%d proposed topics followed, not ticked %q; want 5 and Le Revenu", proposed, unticked)
		}
		if b.Cost != 0 || b.Cap != 1.5 {
			t.Errorf("the editions cost %v of %v, want 0 of 1.50", b.Cost, b.Cap)
		}
	})

	t.Run("The cost is the one of the month in Paris", func(t *testing.T) {
		f := startedNews(t)
		f.clock.Set(inParis(t, "2027-01-31 12:00"))
		for at, cost := range map[string]float64{"2026-12-31 23:30": 0.40, "2027-01-01 00:10": 0.30} {
			storetest.AddEditionCall(t, f.store, f.userID, inParis(t, at), cost)
		}
		f.batchSpent(t, f.userID, "01JB8Z6Q4M1X2Y3Z4A5B6C7E01", inParis(t, "2027-01-01 00:20"), 1)
		storetest.AddEditionCall(t, f.store, f.otherID, inParis(t, "2027-01-01 00:15"), 0.20)
		for _, at := range []string{"2027-01-01 00:30", "2027-01-31 23:30"} {
			f.clock.Set(inParis(t, at))
			if b := f.choices(t); b.Cost != 0.30 || b.Cap != 1.5 {
				t.Errorf("at %s the editions cost %v of %v, want 0.30 of 1.50", at, b.Cost, b.Cap)
			}
		}
	})

	t.Run("A user without anything gets the catalogue alone", func(t *testing.T) {
		f := newNewsFixture(t, real)
		b := f.choices(t)
		if len(b.Topics) != 0 || len(b.Feeds) != 0 || len(b.Catalogue.Topics) != 16 || len(b.Catalogue.General) != 16 {
			t.Errorf("%d topics, %d sources, %d topics and %d general sources proposed; want 0, 0, 16 and 16",
				len(b.Topics), len(b.Feeds), len(b.Catalogue.Topics), len(b.Catalogue.General))
		}
	})

	t.Run("a source of the catalogue is shown with its pace, its note and the source it is", func(t *testing.T) {
		f := startedNews(t)
		garden := f.choices(t).proposed(t, "garden")
		octet, tulipe := garden.Feeds[0], garden.Feeds[2]
		if octet.Key != "octet" || octet.FeedID == nil || octet.ArticlesPerWeek != nil || octet.Note != nil || !octet.Ticked {
			t.Errorf("%+v, want octet, held, ticked, without pace nor note", octet)
		}
		if tulipe.FeedID != nil || tulipe.Ticked || tulipe.ArticlesPerWeek == nil || *tulipe.ArticlesPerWeek != 12 || tulipe.Note == nil || *tulipe.Note != "Vend aussi des bulbes" {
			t.Errorf("%+v, want tulipe, not held, not ticked, with its pace and note", tulipe)
		}
	})
}

// TestNewsSourceState follows « Each source tells its state and what it brings ».
func TestNewsSourceState(t *testing.T) {
	t.Parallel()

	t.Run("A source that no longer answers is failing after a day", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("octet.example/feed", "Octet", feedItem("a", inParis(t, "2026-12-15 04:00")))
		f.round(t, "2026-12-15 05:00")
		f.sites.status("octet.example/feed", http.StatusServiceUnavailable)
		check := func(at, status, attempt string) {
			t.Helper()
			f.clock.Set(inParis(t, at))
			feed := f.choices(t).source(t, "octet")
			if feed.Status != status || feed.FailingSince == nil || !feed.FailingSince.Equal(inParis(t, "2026-12-15 07:00")) ||
				feed.LastSuccessAt == nil || !feed.LastSuccessAt.Equal(inParis(t, "2026-12-15 05:00")) ||
				feed.LastAttemptAt == nil || !feed.LastAttemptAt.Equal(inParis(t, attempt)) || feed.Failure == nil || *feed.Failure != "status" {
				t.Errorf("at %s: %+v, want %s since 07:00, last asked at %s", at, feed, status, attempt)
			}
		}
		f.round(t, "2026-12-15 07:00")
		f.round(t, "2026-12-15 09:00")
		check("2026-12-15 09:30", "read", "2026-12-15 09:00")
		f.round(t, "2026-12-16 07:00")
		f.round(t, "2026-12-16 09:00") // asked once a day from now on
		check("2026-12-16 09:30", "failing", "2026-12-16 07:00")
	})

	t.Run("A source that publishes nothing is silent, not failing", func(t *testing.T) {
		f := startedNews(t)
		published := inParis(t, "2026-12-15 08:00").AddDate(0, 0, -99)
		f.sites.feed("octet.example/feed", "Octet", feedItem("a", published))
		f.round(t, "2026-12-15 09:00")
		feed := f.choices(t).source(t, "octet")
		if feed.Status != "silent" || feed.LastArticleAt == nil || !feed.LastArticleAt.Equal(published) || feed.FailingSince != nil || feed.Failure != nil {
			t.Errorf("%+v, want it silent since %s, without failure", feed, published)
		}
	})

	t.Run("A source whose last article is not known is not silent", func(t *testing.T) {
		f := startedNews(t)
		if _, err := f.store.SaveReading(t.Context(), f.userID, f.choices(t).source(t, "octet").ID, store.FeedReading{At: f.clock.Now().AddDate(0, 0, -60)}); err != nil {
			t.Fatal(err)
		}
		if feed := f.choices(t).source(t, "octet"); feed.Status != "read" || feed.LastArticleAt != nil || feed.LastSuccessAt == nil {
			t.Errorf("%+v, want it read, without a date of last article", feed)
		}
	})

	t.Run("A cut source is neither failing nor silent", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("le-marais.example/feed", "Le Marais", feedItem("a", inParis(t, "2026-10-01 08:00")))
		f.sites.status("octet.example/feed", http.StatusServiceUnavailable)
		f.round(t, "2026-12-12 09:00")
		f.clock.Set(inParis(t, "2026-12-15 09:30"))
		b := f.choices(t)
		for key, status := range map[string]string{"octet": "failing", "le-marais": "silent"} {
			feed := b.source(t, key)
			if feed.Status != status {
				t.Errorf("%s is %s, want %s", key, feed.Status, status)
			}
			if cut := f.patched(t, feed.ID, members{"active": false}); cut.Status != "cut" {
				t.Errorf("%s is %s once cut, want cut", key, cut.Status)
			}
		}
	})

	t.Run("A source just followed keeps its usual pace for a week", func(t *testing.T) {
		f := startedNews(t)
		f.followed(t, members{"key": "garden", "name": "Plantes et jardin", "text": "a", "catalogue_feeds": []string{"tulipe"}})
		f.sites.feed("tulipe.example/feed", "Tulipe", feedItem("a", inParis(t, "2026-12-15 04:00")))
		f.round(t, "2026-12-15 05:00")
		if feed := f.choices(t).source(t, "tulipe"); feed.ArticlesPerWeek != 12 {
			t.Errorf("%d a week on the first day, want the 12 of the catalogue", feed.ArticlesPerWeek)
		}
		f.clock.Set(inParis(t, "2026-12-22 04:59"))
		if feed := f.choices(t).source(t, "tulipe"); feed.ArticlesPerWeek != 12 {
			t.Errorf("%d a week before a whole week, want 12", feed.ArticlesPerWeek)
		}
		f.sites.feed("tulipe.example/feed", "Tulipe", feedItem("b", inParis(t, "2026-12-22 04:00")))
		f.round(t, "2026-12-22 05:00")
		if feed := f.choices(t).source(t, "tulipe"); feed.ArticlesPerWeek != 1 {
			t.Errorf("%d a week after a week, want its one article", feed.ArticlesPerWeek)
		}
		// Its articles are all gone: a usual pace would be a lie.
		f.clock.Set(inParis(t, "2027-02-01 09:30"))
		if feed := f.choices(t).source(t, "tulipe"); feed.Status != "silent" || feed.ArticlesPerWeek != 0 {
			t.Errorf("%s, %d a week without any article for 40 days; want silent, 0", feed.Status, feed.ArticlesPerWeek)
		}
	})

	t.Run("The articles that entered an edition are counted", func(t *testing.T) {
		f := startedNews(t)
		f.clock.Set(inParis(t, "2026-12-15 09:30"))
		b := f.choices(t)
		article := func(name string) store.FeedEntry {
			url := "https://articles.example/" + name
			return store.FeedEntry{URL: url + "?utm_source=a", NormalizedURL: url, Title: "Titre " + name, PublishedAt: f.clock.Now()}
		}
		save := func(key string, at time.Time, names ...string) {
			t.Helper()
			reading := store.FeedReading{At: at}
			for _, name := range names {
				reading.Entries = append(reading.Entries, article(name))
			}
			if _, err := f.store.SaveReading(t.Context(), f.userID, b.source(t, key).ID, reading); err != nil {
				t.Fatal(err)
			}
		}
		// Ten articles of octet, two of them collected more than a week ago and one 31 days ago.
		save("octet", f.clock.Now().AddDate(0, 0, -31), "vieux")
		save("octet", f.clock.Now().AddDate(0, 0, -8), "1", "2")
		save("octet", f.clock.Now().Add(-time.Hour), "3", "4", "5", "6", "7", "8", "9")
		save("le-marais", f.clock.Now().Add(-time.Hour), "3", "autre")
		save("turing", f.clock.Now().Add(-time.Hour), "seul")
		told := func(source string, names ...string) (articles []store.EditionArticle) {
			for _, name := range names {
				a := article(name)
				articles = append(articles, store.EditionArticle{Source: source, Media: source, Title: a.Title, URL: a.URL, NormalizedURL: a.NormalizedURL, PublishedAt: a.PublishedAt})
			}
			return articles
		}
		storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: "2026-12-15", MadeAt: f.clock.Now(), Stories: []store.EditionStory{
			{Section: "tech", Articles: told("Nom octet", "1", "4", "vieux")}, {Section: "general", Articles: told("Nom le-marais", "3")},
		}})
		b = f.choices(t)
		for key, want := range map[string][2]int{"octet": {3, 7}, "le-marais": {1, 2}, "turing": {0, 1}, "le-phare": {0, 0}} {
			if feed := b.source(t, key); feed.Retained != want[0] || feed.ArticlesPerWeek != want[1] {
				t.Errorf("%s: %d retained, %d this week; want %d and %d", key, feed.Retained, feed.ArticlesPerWeek, want[0], want[1])
			}
		}
	})
}

// TestFollowTopic follows « A topic is followed with its words and its sources ».
func TestFollowTopic(t *testing.T) {
	t.Parallel()

	t.Run("A proposed topic is followed without one of its sources", func(t *testing.T) {
		f := startedNews(t)
		before := f.choices(t)
		octet := before.source(t, "octet").ID
		topic := f.followed(t, members{
			"key": "garden", "name": "Mon jardin", "text": "Les semis.", "feed_ids": []int64{octet}, "catalogue_feeds": []string{"rose", "lilas", "iris"},
		})
		b := f.choices(t)
		if topic.Key == nil || *topic.Key != "garden" || topic.Name != "Mon jardin" || topic.Text != "Les semis." || len(topic.FeedIDs) != 4 || len(b.Feeds) != len(before.Feeds)+3 {
			t.Errorf("topic %+v, %d sources; want four sources, three of them new", topic, len(b.Feeds))
		}
		f.wantServes(t, "octet", "read", "Java et JVM", "IA pour le dev", "Mon jardin")
		f.wantServes(t, "rose", "read", "Mon jardin")
		for _, feed := range b.proposed(t, "garden").Feeds {
			if (feed.FeedID == nil) != (feed.Key == "tulipe") {
				t.Errorf("%s: source %v, want only tulipe left to take", feed.Key, feed.FeedID)
			}
		}
	})

	t.Run("A topic is created without any source", func(t *testing.T) {
		f := startedNews(t)
		topic := f.followed(t, members{"name": " Vélo  à Lille ", "text": "Les pistes,\n pas les courses.\t"})
		if topic.Key != nil || topic.Name != "Vélo à Lille" || topic.Text != "Les pistes, pas les courses." || len(topic.FeedIDs) != 0 {
			t.Errorf("topic %+v, want no key, words on one line and no source", topic)
		}
		if got := f.choices(t).topic(t, "Vélo à Lille"); got.ID != topic.ID || got.Text != topic.Text {
			t.Errorf("topic %+v, want %+v", got, topic)
		}
	})

	t.Run("A proposal cannot be followed twice", func(t *testing.T) {
		f := startedNews(t)
		garden := members{"key": "garden", "name": "Plantes et jardin", "text": "Les semis."}
		topic := f.followed(t, garden)
		wantBody[topicBody](t, f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", topic.ID), members{"name": "Mon potager"}), "NewsTopic")
		f.unchangedBy(t, func() { assertProblemType(t, f.follow(t, garden), http.StatusConflict, problemAlreadyFollowed) })
	})

	t.Run("Two topics cannot have the same name", func(t *testing.T) {
		f := startedNews(t)
		f.followed(t, members{"name": "Énergie et climat", "text": "Le vent."})
		other := f.followed(t, members{"name": "Vélo à Lille", "text": "Les pistes."})
		f.unchangedBy(t, func() {
			assertProblemType(t, f.follow(t, members{"name": "energie et CLIMAT", "text": "Le vent."}), http.StatusConflict, problemNameTaken)
			resp := f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", other.ID), members{"name": "energie et CLIMAT", "text": "Autre."})
			assertProblemType(t, resp, http.StatusConflict, problemNameTaken)
		})
	})

	t.Run("A topic outside its forms is refused", func(t *testing.T) {
		f := startedNews(t)
		long := func(n int) string { return strings.Repeat("é", n) }
		octet := f.choices(t).source(t, "octet").ID
		f.unchangedBy(t, func() {
			for what, body := range map[string]string{
				"a blank name":                   `{"name": " \n", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"a name that cannot be seen":     `{"name": "\u200b\u2060", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"a name with a control":          `{"name": "a\u0000b", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"a name of 41 characters":        members{"name": long(41), "text": "a", "feed_ids": []any{}, "catalogue_feeds": []any{}}.json(t),
				"no words":                       `{"name": "a", "text": "", "feed_ids": [], "catalogue_feeds": []}`,
				"words of 501 characters":        members{"name": "a", "text": long(501), "feed_ids": []any{}, "catalogue_feeds": []any{}}.json(t),
				"an undeclared member":           `{"name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": [], "color": "red"}`,
				"a missing member":               `{"name": "a", "text": "a", "feed_ids": []}`,
				"a null list":                    `{"name": "a", "text": "a", "feed_ids": null, "catalogue_feeds": []}`,
				"a null key":                     `{"key": null, "name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"an identifier below 1":          `{"name": "a", "text": "a", "feed_ids": [0], "catalogue_feeds": []}`,
				"a key no proposal has":          `{"key": "inconnu", "name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"an empty key":                   `{"key": "", "name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": []}`,
				"a general source of the user":   members{"name": "a", "text": "a", "feed_ids": []int64{f.choices(t).source(t, "le-marais").ID}, "catalogue_feeds": []any{}}.json(t),
				"a general one of the catalogue": `{"name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": ["le-marais"]}`,
				"null":                           `null`,
				"data after the body":            `{"name": "a", "text": "a", "feed_ids": [], "catalogue_feeds": []} {}`,
			} {
				t.Log(what)
				assertProblemType(t, f.do(t, http.MethodPost, "/api/news/topics", testToken, "application/json", body), http.StatusBadRequest, blankType)
			}
			for list, n := range map[string]int{"feed_ids": 121, "catalogue_feeds": 121} {
				values := []any{}
				for range n {
					values = append(values, map[string]any{"feed_ids": octet, "catalogue_feeds": "octet"}[list])
				}
				assertProblemType(t, f.follow(t, members{"name": "a", "text": "a", list: values}), http.StatusBadRequest, blankType)
			}
			for _, body := range []members{{"feed_ids": []int64{999999}}, {"catalogue_feeds": []string{"inconnue"}}, {"catalogue_feeds": []string{"rose", ""}}} {
				body["name"], body["text"] = "a", "a"
				assertProblemType(t, f.follow(t, body), http.StatusBadRequest, problemUnknownFeed)
			}
		})
		if topic := f.followed(t, members{"name": long(40), "text": long(500)}); topic.Name != long(40) || topic.Text != long(500) {
			t.Errorf("topic %+v, want 40 and 500 characters kept", topic)
		}
	})

	t.Run("A topic takes a link-only source only when it is proposed for it", func(t *testing.T) {
		f := startedNews(t)
		f.unchangedBy(t, func() {
			for _, body := range []members{
				{"key": "garden", "name": "Plantes et jardin", "text": "a", "catalogue_feeds": []string{"rose", "manchot"}},
				{"name": "Vélo à Lille", "text": "a", "catalogue_feeds": []string{"manchot"}},
				{"name": "Vélo à Lille", "text": "a", "feed_ids": []int64{f.choices(t).source(t, "turing").ID}},
			} {
				assertProblemType(t, f.follow(t, body), http.StatusConflict, problemAIRefused)
			}
		})
		f.followed(t, members{"key": "linux", "name": "Linux", "text": "a", "catalogue_feeds": []string{"manchot"}})
		f.wantServes(t, "manchot", "read", "Linux")
	})

	t.Run("A source already at the address of a proposed one serves the topic", func(t *testing.T) {
		f := startedNews(t)
		added := store.FeedSource{Key: "own-abcdefgh1234", Name: "Ma rose", Media: "Ma rose", Section: "tech", URL: "https://Rose.example/feed/?utm_source=a"}
		storetest.AddOwnFeed(t, f.store, f.userID, added)
		mine := f.choices(t)
		garden := mine.proposed(t, "garden")
		if i := slices.IndexFunc(garden.Feeds, func(p proposedFeed) bool { return p.Key == "rose" }); garden.Feeds[i].FeedID == nil || *garden.Feeds[i].FeedID != mine.source(t, "Ma rose").ID {
			t.Errorf("the catalogue proposes %+v, want the source of the user", garden.Feeds[i])
		}
		f.followed(t, members{"key": "garden", "name": "Plantes et jardin", "text": "a", "catalogue_feeds": []string{"rose"}})
		if b := f.choices(t); len(b.Feeds) != len(mine.Feeds) {
			t.Errorf("%d sources, want %d", len(b.Feeds), len(mine.Feeds))
		}
		f.wantServes(t, "Ma rose", "read", "Plantes et jardin")
	})

	t.Run("A refused topic leaves no source behind", func(t *testing.T) {
		f := startedNews(t)
		for i := range 18 {
			f.followed(t, members{"name": fmt.Sprint("Thème ", i), "text": "a"})
		}
		f.unchangedBy(t, func() {
			resp := f.follow(t, members{"key": "garden", "name": "Plantes et jardin", "text": "a", "catalogue_feeds": []string{"rose", "iris"}})
			assertProblemType(t, resp, http.StatusConflict, problemNewsLimit)
		})
	})

	t.Run("a source cut that a topic names is read again", func(t *testing.T) {
		f := startedNews(t)
		octet := f.choices(t).source(t, "octet").ID
		f.patched(t, octet, members{"active": false})
		f.followed(t, members{"name": "Vélo à Lille", "text": "a", "feed_ids": []int64{octet, octet}})
		f.wantServes(t, "octet", "read", "Java et JVM", "IA pour le dev", "Vélo à Lille")
	})
}

// TestChangeTopic follows « The words of a topic are changed, or the topic is forgotten ».
func TestChangeTopic(t *testing.T) {
	t.Parallel()

	t.Run("A topic forgotten twice takes no other one with it", func(t *testing.T) {
		f := startedNews(t)
		first := f.followed(t, members{"name": "Vélo à Lille", "text": "Les pistes."})
		path := numbered("/api/news/topics/{}", first.ID)
		wantStatus(t, f.write(t, http.MethodDelete, path, nil), http.StatusNoContent)
		second := f.followed(t, members{"name": "Train de nuit", "text": "Les lignes."})
		assertProblem(t, f.write(t, http.MethodDelete, path, nil), http.StatusNotFound)
		if got := f.choices(t).topic(t, "Train de nuit"); got.ID != second.ID || got.ID == first.ID {
			t.Errorf("topic %+v, want %+v, whose identifier no other one had", got, second)
		}
	})

	t.Run("New words are kept as given", func(t *testing.T) {
		f := startedNews(t)
		before := f.choices(t).topic(t, "Java et JVM")
		path := numbered("/api/news/topics/{}", before.ID)
		for _, c := range []struct {
			patch      members
			name, text string
		}{{members{"text": "Nouveautés,\npas de tutoriels."}, "Java et JVM", "Nouveautés, pas de tutoriels."}, {members{"name": "java et jvm"}, "java et jvm", "Nouveautés, pas de tutoriels."}} {
			topic, _ := wantBody[topicBody](t, f.write(t, http.MethodPatch, path, c.patch), "NewsTopic")
			for _, got := range []topicBody{topic, f.choices(t).topic(t, c.name)} {
				if got.ID != before.ID || got.Key == nil || *got.Key != "java" || got.Text != c.text || !slices.Equal(got.FeedIDs, before.FeedIDs) {
					t.Errorf("topic %+v, want %q with the sources %v", got, c.text, before.FeedIDs)
				}
			}
		}
		f.unchangedBy(t, func() {
			for _, body := range []string{`{}`, `{"name": null}`, `{"text": " "}`, `{"key": "ai"}`, `null`} {
				assertProblemType(t, f.do(t, http.MethodPatch, path, testToken, "application/json", body), http.StatusBadRequest, blankType)
			}
			assertProblem(t, f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", 999999), members{"name": "a"}), http.StatusNotFound)
			assertProblem(t, f.write(t, http.MethodDelete, numbered("/api/news/topics/{}", 999999), nil), http.StatusNotFound)
			assertProblem(t, f.write(t, http.MethodDelete, "/api/news/topics/java", nil), http.StatusBadRequest)
		})
	})

	t.Run("A topic no longer followed is proposed again in the words of Hippo", func(t *testing.T) {
		f := startedNews(t)
		f.sites.feed("turing.example/feed", "Turing", feedItem("a", inParis(t, "2026-12-15 04:00")))
		f.round(t, "2026-12-15 05:00")
		ai := f.choices(t).topic(t, "IA pour le dev")
		path := numbered("/api/news/topics/{}", ai.ID)
		wantBody[topicBody](t, f.write(t, http.MethodPatch, path, members{"name": "Mon IA", "text": "Mes mots."}), "NewsTopic")
		wantStatus(t, f.write(t, http.MethodDelete, path, nil), http.StatusNoContent)
		b := f.choices(t)
		if len(b.Topics) != 1 || b.proposed(t, "ai").Text != "Les mots de Hippo pour IA pour le dev." {
			t.Errorf("topics %+v, proposed %+v; want one followed, the other proposed in its first words", b.Topics, b.proposed(t, "ai"))
		}
		f.wantServes(t, "octet", "read", "Java et JVM") // shared
		f.wantServes(t, "turing", "unused")
		if feed := b.source(t, "turing"); feed.ArticlesPerWeek != 1 {
			t.Errorf("%+v, want its article still there", feed)
		}
		assertProblem(t, f.write(t, http.MethodDelete, path, nil), http.StatusNotFound)
		if len(storetest.Holding(t, f.dbPath, "Mes mots.")) != 0 {
			t.Error("the words of the user are still in the database")
		}
	})
}

// TestLinkFeed follows « A link is made and undone, whoever asks ».
func TestLinkFeed(t *testing.T) {
	t.Parallel()
	// followed is a user who also follows a topic of their own, with no source.
	followed := func(t *testing.T) (f newsFixture, b choicesBody, velo int64) {
		t.Helper()
		f = startedNews(t)
		velo = f.followed(t, members{"name": "Vélo à Lille", "text": "Les pistes."}).ID
		return f, f.choices(t), velo
	}

	t.Run("A source serves two topics, then one", func(t *testing.T) {
		f, b, velo := followed(t)
		octet, java, ai := b.source(t, "octet").ID, b.topic(t, "Java et JVM").ID, b.topic(t, "IA pour le dev").ID
		wantStatus(t, f.link(t, http.MethodDelete, ai, octet), http.StatusNoContent)
		for _, c := range []struct {
			method string
			topic  int64
		}{{http.MethodPut, velo}, {http.MethodPut, velo}, {http.MethodDelete, java}, {http.MethodDelete, java}} {
			wantStatus(t, f.link(t, c.method, c.topic, octet), http.StatusNoContent)
		}
		f.wantServes(t, "octet", "read", "Vélo à Lille")
	})

	t.Run("The last topic lets a source go", func(t *testing.T) {
		f, b, _ := followed(t)
		wantStatus(t, f.link(t, http.MethodDelete, b.topic(t, "IA pour le dev").ID, b.source(t, "turing").ID), http.StatusNoContent)
		f.wantServes(t, "turing", "unused")
	})

	t.Run("A cut source tied to a topic is read again", func(t *testing.T) {
		f, b, velo := followed(t)
		octet := b.source(t, "octet").ID
		f.patched(t, octet, members{"active": false})
		wantStatus(t, f.link(t, http.MethodDelete, velo, octet), http.StatusNoContent)
		f.wantServes(t, "octet", "cut", "Java et JVM", "IA pour le dev") // untying turns nothing on
		wantStatus(t, f.link(t, http.MethodPut, velo, octet), http.StatusNoContent)
		f.wantServes(t, "octet", "read", "Java et JVM", "IA pour le dev", "Vélo à Lille")
	})

	t.Run("A general source serves no topic", func(t *testing.T) {
		f, b, velo := followed(t)
		f.unchangedBy(t, func() {
			assertProblemType(t, f.link(t, http.MethodPut, velo, b.source(t, "le-marais").ID), http.StatusBadRequest, blankType)
			octet := b.source(t, "octet").ID
			for _, method := range []string{http.MethodPut, http.MethodDelete} {
				assertProblem(t, f.link(t, method, velo, 999999), http.StatusNotFound)
				assertProblem(t, f.link(t, method, 999999, octet), http.StatusNotFound)
			}
		})
	})

	t.Run("A link-only source goes back to its own topic only", func(t *testing.T) {
		f, b, velo := followed(t)
		turing, ai := b.source(t, "turing").ID, b.topic(t, "IA pour le dev").ID
		wantStatus(t, f.link(t, http.MethodDelete, ai, turing), http.StatusNoContent)
		f.unchangedBy(t, func() {
			assertProblemType(t, f.link(t, http.MethodPut, b.topic(t, "Java et JVM").ID, turing), http.StatusConflict, problemAIRefused)
			assertProblemType(t, f.link(t, http.MethodPut, velo, turing), http.StatusConflict, problemAIRefused)
		})
		wantStatus(t, f.link(t, http.MethodPut, ai, turing), http.StatusNoContent)
		f.wantServes(t, "turing", "read", "IA pour le dev")
	})
}

// TestCutSource follows « A source is cut everywhere and turned on again ».
func TestCutSource(t *testing.T) {
	t.Parallel()

	t.Run("A source that is read again does not wait for the next reading time", func(t *testing.T) {
		f := startedNews(t)
		b := f.choices(t)
		ai := b.topic(t, "IA pour le dev").ID
		f.round(t, "2026-12-15 07:00")
		f.clock.Set(inParis(t, "2026-12-15 07:20"))
		f.patched(t, b.source(t, "le-marais").ID, members{"active": false})
		wantStatus(t, f.link(t, http.MethodDelete, ai, b.source(t, "turing").ID), http.StatusNoContent)
		f.round(t, "2026-12-15 07:35")
		f.patched(t, b.source(t, "le-marais").ID, members{"active": true})
		wantStatus(t, f.link(t, http.MethodPut, ai, b.source(t, "turing").ID), http.StatusNoContent)
		before := len(f.sites.requests())
		f.round(t, "2026-12-15 07:50")
		if asked := f.sites.requests()[before:]; !slices.Equal(asked, []string{"le-marais.example/feed", "turing.example/feed"}) {
			t.Errorf("requests %q, want the one turned on and the one used again", asked)
		}
	})

	t.Run("A source cut during a round is not asked", func(t *testing.T) {
		f := startedNews(t)
		turing := f.choices(t).source(t, "turing").ID
		f.sites.handle("le-marais.example/feed", func(rw http.ResponseWriter, r *http.Request) { // the first asked
			f.patched(t, turing, members{"active": false})
			_, _ = rw.Write([]byte(feedOf("https://le-marais.example/", "Le Marais")))
		})
		f.round(t, "2026-12-15 05:00")
		if f.sites.count("turing.example/feed") != 0 || f.sites.count("octet.example/feed") != 1 {
			t.Errorf("requests %q, want none to the source cut", f.sites.requests())
		}
	})

	t.Run("A cut source stops for all its topics", func(t *testing.T) {
		f := startedNews(t)
		b := f.choices(t)
		octet, marais := b.source(t, "octet"), b.source(t, "le-marais")
		f.followed(t, members{"name": "Vélo à Lille", "text": "a", "feed_ids": []int64{octet.ID}})
		topics := []string{"Java et JVM", "IA pour le dev", "Vélo à Lille"}
		for _, id := range []int64{octet.ID, marais.ID} {
			if feed := f.patched(t, id, members{"active": false}); feed.Status != "cut" {
				t.Errorf("%+v, want it cut", feed)
			}
		}
		f.round(t, "2026-12-15 05:00")
		if n := f.sites.count("octet.example/feed") + f.sites.count("le-marais.example/feed"); n != 0 || f.sites.count("turing.example/feed") != 1 {
			t.Errorf("requests %q, want none of the two cut", f.sites.requests())
		}
		f.wantServes(t, "octet", "cut", topics...)
		if feed := f.patched(t, octet.ID, members{"active": true}); feed.Status != "read" {
			t.Errorf("%+v, want it read", feed)
		}
		f.wantServes(t, "octet", "read", topics...)
		f.unchangedBy(t, func() {
			path := numbered("/api/news/feeds/{}", octet.ID)
			for _, body := range []string{`{}`, `{"active": null}`, `{"active": "no"}`, `{"address": null}`, `{"Active": false}`, `null`} {
				assertProblemType(t, f.do(t, http.MethodPatch, path, testToken, "application/json", body), http.StatusBadRequest, blankType)
			}
			assertProblem(t, f.patchFeed(t, 999999, members{"active": true}), http.StatusNotFound)
		})
	})
}
