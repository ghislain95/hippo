package httpapi_test

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the choices of the watch keep to the user and out of the AI and the logs (news_choices_test.go).
// The sweep of every operation with two users is in isolation_sweep_test.go.

// newsCall is a call of an operation of the watch.
type newsCall struct{ method, path, body string }

// newsCalls calls each operation of the watch once, on the topic and the source given.
func newsCalls(topicID, feedID int64) map[string]newsCall {
	topic, feed := numbered("/api/news/topics/{}", topicID), numbered("/api/news/feeds/{}", feedID)
	link := numbered("/api/news/topics/{}/feeds/{}", topicID, feedID)
	return map[string]newsCall{
		"getNewsChoices": {http.MethodGet, "/api/news", ""},
		"followTopic":    {http.MethodPost, "/api/news/topics", `{"name": "Un thème", "text": "a", "feed_ids": [` + idKey(feedID) + `], "catalogue_feeds": []}`},
		"updateTopic":    {http.MethodPatch, topic, `{"name": "Autre"}`},
		"unfollowTopic":  {http.MethodDelete, topic, ""},
		"linkFeed":       {http.MethodPut, link, ""},
		"unlinkFeed":     {http.MethodDelete, link, ""},
		"lookupFeed":     {http.MethodPost, "/api/news/feeds/lookup", `{"address": "gazette.example/feed"}`},
		"addFeed":        {http.MethodPost, "/api/news/feeds", `{"url": "gazette.example/feed", "section": "tech", "topic_ids": [` + idKey(topicID) + `]}`},
		"updateFeed":     {http.MethodPatch, feed, `{"address": "gazette.example/feed"}`},
		"retryFeed":      {http.MethodPost, feed + "/retry", ""},
	}
}

func (f newsFixture) call(t *testing.T, token string, c newsCall) *http.Response {
	t.Helper()
	contentType := ""
	if c.body != "" {
		contentType = "application/json"
	}
	return f.do(t, c.method, c.path, token, contentType, c.body)
}

// TestNewsChoicesBelongToTheUser follows « The choices of a user are the user's own ».
func TestNewsChoicesBelongToTheUser(t *testing.T) {
	t.Parallel()

	t.Run("Another user's topics and sources are unknown", func(t *testing.T) {
		f := startedNews(t)
		f.start(t, f.otherID)
		f.sites.feed("gazette.example/feed", "La Gazette")
		f.sites.feed("zibeline.example/feed", "Source zibeline")
		f.sites.feed("hermine.example/feed", "Source hermine")
		own := func(token, word string) (topic topicBody, feed feedBody) {
			t.Helper()
			topic, _ = wantAnswer[topicBody](t, f.call(t, token, newsCall{
				http.MethodPost, "/api/news/topics",
				`{"name": "Thème ` + word + `", "text": "Mots ` + word + `.", "feed_ids": [], "catalogue_feeds": []}`,
			}), http.StatusCreated, "NewsTopic")
			feed, _ = wantAnswer[feedBody](t, f.call(t, token, newsCall{
				http.MethodPost, "/api/news/feeds",
				`{"url": "` + word + `.example/feed", "section": "tech", "topic_ids": [` + idKey(topic.ID) + `]}`,
			}), http.StatusCreated, "NewsFeed")
			return topic, feed
		}
		mine, mySource := own(testToken, "hermine")
		theirs, theirSource := own(otherToken, "zibeline")
		read := func(token string) string {
			t.Helper()
			_, raw := wantBody[choicesBody](t, f.get(t, "/api/news", token), "NewsChoices")
			return string(raw)
		}
		before, ownBefore := read(otherToken), read(testToken)
		if strings.Contains(ownBefore, "zibeline") || !strings.Contains(ownBefore, "hermine") || !strings.Contains(before, "zibeline") {
			t.Errorf("the choices of each user hold theirs and nothing else: %s", ownBefore)
		}
		asked := len(f.sites.requests())
		const nobody = int64(999999)
		for _, c := range []struct {
			what            string
			topicID, feedID int64
			unknown         [2]int64
			ops             []string
		}{
			{"the other's topic", theirs.ID, mySource.ID, [2]int64{nobody, mySource.ID}, []string{"updateTopic", "unfollowTopic", "linkFeed", "unlinkFeed", "addFeed"}},
			{"the other's source", mine.ID, theirSource.ID, [2]int64{mine.ID, nobody}, []string{"followTopic", "linkFeed", "unlinkFeed", "updateFeed", "retryFeed"}},
			{"both the other's", theirs.ID, theirSource.ID, [2]int64{nobody, nobody}, []string{"linkFeed", "unlinkFeed"}},
		} {
			for _, op := range c.ops {
				status, problemType := http.StatusNotFound, blankType
				switch op {
				case "addFeed":
					status, problemType = http.StatusBadRequest, problemUnknownTopic
				case "followTopic":
					status, problemType = http.StatusBadRequest, problemUnknownFeed
				}
				got := assertProblem(t, f.call(t, testToken, newsCalls(c.topicID, c.feedID)[op]), status)
				unknown := assertProblem(t, f.call(t, testToken, newsCalls(c.unknown[0], c.unknown[1])[op]), status)
				if got.Type != problemType || got.Type != unknown.Type || *got.Detail != *unknown.Detail {
					t.Errorf("%s with %s: %+v, want the answer of an unknown one, %+v", op, c.what, got, unknown)
				}
			}
		}
		if after := read(otherToken); after != before {
			t.Errorf("the choices of the other user changed:\n%s\n%s", before, after)
		}
		if after := read(testToken); after != ownBefore {
			t.Errorf("the choices of the user changed:\n%s\n%s", ownBefore, after)
		}
		// Only addFeed reads an address before it looks at its topics: twice, with its robots.txt.
		if n := len(f.sites.requests()) - asked; n != 4 {
			t.Errorf("requests %q, want none for a source that is unknown", f.sites.requests()[asked:])
		}
		// The address of the other's source is free for the user.
		if found := f.found(t, "zibeline.example/feed"); found.FeedID != nil {
			t.Errorf("found %+v, want no source of the user", found)
		}
	})

	t.Run("The choices need the token", func(t *testing.T) {
		f := startedNews(t)
		b := f.choices(t)
		for op, c := range newsCalls(b.topic(t, "Java et JVM").ID, b.source(t, "octet").ID) {
			for _, token := range []string{"", "wrong-" + testToken} {
				if resp := f.call(t, token, c); resp.StatusCode != http.StatusUnauthorized {
					t.Errorf("%s with the token %q: status %d, want 401", op, token, resp.StatusCode)
				}
			}
		}
		if n := f.sites.conns.Load(); n != 0 {
			t.Errorf("%d connections to the sites, want none", n)
		}
	})

	t.Run("Changing the choices sends nothing to the AI", func(t *testing.T) {
		f := newNewsFixtureWith(t, func(*analysis.PassConfig) {})
		f.start(t, f.userID)
		f.extracted(t, "public")
		private := linkTo("https://example.com/prive")
		private.IsPrivate = true
		f.extractedItem(t, f.userID, private)
		f.changeEverything(t)
		if bodies, batches := f.ai.MessageBodies(), f.ai.Bodies(); len(bodies) != 0 || len(batches) != 0 {
			t.Errorf("%d calls and %d batches sent to the AI, want none", len(bodies), len(batches))
		}
	})
}

// changeEverything follows, changes, adds, cuts, retries and forgets, each once, on a topic, a site and
// titles with a word of their own, and meets every way a site fails.
func (f newsFixture) changeEverything(t *testing.T) {
	t.Helper()
	topic := f.followed(t, members{"key": "garden", "name": "Thème zibeline", "text": "Mots belette.", "catalogue_feeds": []string{"rose"}})
	f.sites.page("hermine.example/", declaring("/feed"))
	f.sites.feed("hermine.example/feed", "Source loutre", feedItem("putois", f.clock.Now()))
	f.sites.page("rose.example/feed", declaring())
	f.found(t, "hermine.example")
	added := f.added(t, "hermine.example/feed", topic.ID)
	for _, address := range []string{"https://192.168.1.10/hermine", "hermine.example/absent", "hermine", "fouine.invalid/hermine", "rose.example/feed"} {
		for _, resp := range []*http.Response{f.lookup(t, address), f.add(t, address), f.patchFeed(t, added.ID, members{"address": address})} {
			if resp.StatusCode != http.StatusBadRequest && resp.StatusCode != http.StatusConflict {
				t.Errorf("%s: status %d, want a refusal", address, resp.StatusCode)
			}
		}
	}
	wantBody[topicBody](t, f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", topic.ID), members{"text": "Mots vison."}), "NewsTopic")
	wantBody[topicBody](t, f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", topic.ID), members{"weight": "more"}), "NewsTopic")
	wantBody[topicBody](t, f.write(t, http.MethodPatch, numbered("/api/news/topics/{}", topic.ID), members{"decline_less": true}), "NewsTopic")
	f.patched(t, added.ID, members{"active": false})
	f.patched(t, added.ID, members{"active": true, "address": "hermine.example/feed"})
	f.round(t, "2026-12-15 05:00") // rose fails
	rose := f.choices(t).source(t, "rose").ID
	assertProblemType(t, f.retryFeed(t, rose), http.StatusConflict, problemNoFeed)
	f.sites.feed("rose.example/feed", "Source martre")
	wantBody[feedBody](t, f.retryFeed(t, rose), "NewsFeed")
	wantStatus(t, f.link(t, http.MethodDelete, topic.ID, rose), http.StatusNoContent)
	wantStatus(t, f.link(t, http.MethodPut, topic.ID, rose), http.StatusNoContent)
	wantStatus(t, f.write(t, http.MethodDelete, numbered("/api/news/topics/{}", topic.ID), nil), http.StatusNoContent)
}

// TestNewsChoicesLogs follows « The logs of the choices hold no content ».
func TestNewsChoicesLogs(t *testing.T) {
	t.Parallel()

	t.Run("Changing the choices logs no content", func(t *testing.T) {
		f := startedNews(t)
		f.logLevel.Set(slog.LevelDebug)
		f.changeEverything(t)
		f.write(t, http.MethodDelete, "/api/news/topics/zibeline", nil)
		// A change that the database refuses, whose error is logged.
		storetest.RefuseTopicWrites(t, f.dbPath)
		resp := f.follow(t, members{"name": "Thème zibeline", "text": "Mots belette."})
		if raw, err := io.ReadAll(resp.Body); err != nil || resp.StatusCode != http.StatusInternalServerError || strings.Contains(string(raw), "zibeline") {
			t.Errorf("status %d, body %s; want 500 without any word", resp.StatusCode, raw)
		}
		logs := strings.ToLower(f.logs.String())
		for _, word := range []string{
			"zibeline", "belette", "vison", "hermine", "loutre", "putois", "fouine", "martre", "192.168", "127.0.0.1", ".example", "://", "nom rose", "gazette", "plantes",
		} {
			if strings.Contains(logs, word) {
				t.Errorf("the logs hold %q", word)
			}
		}
		for _, want := range []string{`"msg":"news source search"`, `"outcome":"not_public"`, `"msg":"news source added"`, `"feed":"own-`, `"msg":"handler failed"`} {
			if !strings.Contains(f.logs.String(), want) {
				t.Errorf("no log line holds %s:\n%s", want, f.logs)
			}
		}
	})
}

// TestAbandonedSearch covers a search whose caller leaves before its end.
func TestAbandonedSearch(t *testing.T) {
	t.Parallel()

	t.Run("a search the app gave up is no error of the service", func(t *testing.T) {
		f := startedNews(t)
		asked := make(chan struct{}, 1)
		f.sites.handle("gazette.example/", func(_ http.ResponseWriter, r *http.Request) {
			asked <- struct{}{}
			<-r.Context().Done()
		})
		ctx, leave := context.WithCancel(t.Context())
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, f.server.URL+"/api/news/feeds/lookup", strings.NewReader(`{"address": "gazette.example"}`))
		if err != nil {
			t.Fatal(err)
		}
		req.Header.Set("Authorization", "Bearer "+testToken)
		req.Header.Set("Content-Type", "application/json")
		done := make(chan error, 1)
		go func() {
			resp, err := http.DefaultClient.Do(req)
			if err == nil {
				_ = resp.Body.Close()
			}
			done <- err
		}()
		<-asked
		leave()
		if err := <-done; !errors.Is(err, context.Canceled) {
			t.Fatalf("the request ended with %v, want the departure of the client", err)
		}
		waitUntil(t, func() bool {
			return strings.Contains(f.logs.String(), `"route":"POST /api/news/feeds/lookup"`)
		}, "the line of the request")
		if logs := f.logs.String(); strings.Contains(logs, `"level":"ERROR"`) || !strings.Contains(logs, "request cancelled") {
			t.Errorf("logs %s\nwant the departure told, and no error", logs)
		}
	})
}
