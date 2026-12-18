package main

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/specs/news-collection/spec.md and
// openspec/specs/news-edition/spec.md that the service answers: the switch,
// and the deletion at start-up (the one before the nightly backup is in TestNightlyPurge). The
// tests that turn the switch on start the service without network: no test reaches the real sites.

// articlesAgo gives the owner of testToken, in the database at path, one watch article collected
// 31 days before now and one collected 29 days before.
func articlesAgo(t *testing.T, path string, now time.Time) (userID string) {
	t.Helper()
	st := storetest.OpenAt(t, path, time.Now)
	userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	for title, age := range map[string]time.Duration{"31 jours": 31 * day, "29 jours": 29 * day} {
		url := "https://example.com/" + strings.ReplaceAll(title, " ", "-")
		storetest.AddFeedEntry(t, st, userID, store.FeedEntry{URL: url, NormalizedURL: url, Title: title, PublishedAt: now.Add(-age)}, now.Add(-age))
	}
	return userID
}

// editionsAgo gives the owner of testToken, in the database at path, one edition made 31 days
// before now and one made 29 days before, each with one article and one sentence named after its
// age.
func editionsAgo(t *testing.T, path string, now time.Time) (userID string) {
	t.Helper()
	st := storetest.OpenAt(t, path, time.Now)
	userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	for title, age := range map[string]time.Duration{"31 jours": 31 * day, "29 jours": 29 * day} {
		at := now.Add(-age)
		storetest.AddEdition(t, st, userID, store.Edition{Date: at.Format(time.DateOnly), MadeAt: at, Stories: []store.EditionStory{{
			Section: store.SectionTech,
			Articles: []store.EditionArticle{
				{Source: "Octet", Media: "Octet", Title: title, URL: "https://example.com/a", PublishedAt: at},
			},
			Sentences: []store.EditionSentence{{Text: title, Sources: []int{1}}},
		}}})
	}
	return userID
}

// wantYoungEdition checks that the edition made 29 days ago is the only one left in the database
// at path, whole. The cascade to all the other held is pinned in store.
func wantYoungEdition(t *testing.T, path, userID string) {
	t.Helper()
	editions := storetest.Editions(t, path, userID)
	if len(editions) != 1 || len(editions[0].Stories) != 1 || editions[0].Stories[0].Articles[0].Title != "29 jours" ||
		len(editions[0].Stories[0].Sentences) != 1 || editions[0].Stories[0].Sentences[0].Text != "29 jours" {
		t.Errorf("editions %+v, want the one made 29 days ago", editions)
	}
}

func TestNewsSwitch(t *testing.T) {
	t.Run("Without the switch, no source is created nor read", func(t *testing.T) {
		for name, value := range map[string]string{"absent": "", "false": "false"} {
			env := serviceEnv(t)
			if value != "" {
				env["NEWS_ENABLED"] = value
			}
			stop, logs := startServiceWith(t, env, func(context.Context, newsOptions) (func(), error) { // it answers its healthcheck
				t.Errorf("%s: the reading is started", name)
				return func() {}, nil
			})
			stop()
			path := filepath.Join(env["DATA_DIR"], "hippo.db")
			if feeds := storetest.Feeds(t, path, onlyUser(t, path)); len(feeds) != 0 {
				t.Errorf("%s: %d sources, want none", name, len(feeds))
			}
			for _, msg := range []string{"news sources synchronised", "news round"} {
				if strings.Contains(logs.String(), msg) {
					t.Errorf("%s: the logs hold %q:\n%s", name, msg, logs)
				}
			}
		}
	})

	t.Run("Without the switch, no edition is made", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		paris, err := capture.LoadParis()
		if err != nil {
			t.Fatal(err)
		}
		// Today, since the start-up deletes the old articles by the real clock, at an hour when
		// an edition without network is made at once.
		year, month, date := time.Now().In(paris).Date()
		morning := time.Date(year, month, date, 11, 45, 0, 0, paris)
		userID := eventAt(t, path, morning.Add(-time.Hour))
		inTheMorning := func(ctx context.Context, opts newsOptions) (func(), error) {
			opts.Feeds.Resolver = noNetwork{}
			opts.Clock = scheduletest.NewClock(morning)
			return startNews(ctx, opts)
		}
		stop, logs := startServiceWith(t, env, inTheMorning) // it answers its healthcheck
		stop()
		if editions := storetest.Editions(t, path, userID); len(editions) != 0 || strings.Contains(logs.String(), "news edition made") {
			t.Errorf("editions %+v, want none; logs:\n%s", editions, logs)
		}

		// The same morning with the switch: the edition was there to be made.
		env["NEWS_ENABLED"] = "true"
		stop, logs = startServiceWith(t, env, inTheMorning)
		waitFor(t, func() bool { return strings.Contains(logs.String(), `"msg":"news edition made"`) }, "the edition")
		stop()
		if editions := storetest.Editions(t, path, userID); len(editions) != 1 || len(editions[0].Stories) != 1 || len(editions[0].Stories[0].Articles) != 2 {
			t.Errorf("editions %+v, want one with the event of two media", editions)
		}
	})

	t.Run("The editions made stay readable without the switch", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		st := storetest.OpenAt(t, path, time.Now)
		userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
		if err != nil {
			t.Fatal(err)
		}
		paris, err := capture.LoadParis()
		if err != nil {
			t.Fatal(err)
		}
		now := time.Now()
		date := now.In(paris).Format(time.DateOnly) // the real clock: the list holds it for seven days
		storetest.AddEdition(t, st, userID, store.Edition{Date: date, MadeAt: now})
		stop, _ := startServiceWithLogs(t, env)
		defer stop()
		for _, c := range []struct{ method, path string }{
			{http.MethodGet, "/api/editions"}, {http.MethodGet, "/api/editions/" + date}, {http.MethodPut, "/api/editions/" + date + "/read"},
		} {
			if status, body := askService(t, env, c.method, c.path); status != http.StatusOK || !strings.Contains(body, date) {
				t.Errorf("%s %s: status %d, body %s; want the edition of %s", c.method, c.path, status, body, date)
			}
		}
	})

	t.Run("the choices are read, and an address checked, with the switch on or off", func(t *testing.T) {
		for _, value := range []string{"false", "true"} {
			env := serviceEnv(t)
			env["NEWS_ENABLED"] = value
			stop, _ := startServiceWith(t, env, func(context.Context, newsOptions) (func(), error) { return func() {}, nil })
			if status, body := askService(t, env, http.MethodGet, "/api/news"); status != http.StatusOK || !strings.Contains(body, `"editions_cap_usd":1.5`) || !strings.Contains(body, `"key":"garden"`) {
				t.Errorf("NEWS_ENABLED=%s: status %d, body %.200s; want the catalogue and the cap", value, status, body)
			}
			// The policy of production: the port is one this machine listens on, the service's own.
			status, body := sendToService(t, env, http.MethodPost, "/api/news/feeds/lookup", `{"address": "http://`+env["HTTP_ADDR"]+`/healthz"}`)
			if status != http.StatusBadRequest || !strings.Contains(body, "address-not-public") {
				t.Errorf("NEWS_ENABLED=%s: status %d, body %s; want the local address refused", value, status, body)
			}
			stop()
		}
	})

	t.Run("An invalid switch refuses the start-up", func(t *testing.T) {
		env := serviceEnv(t)
		env["NEWS_ENABLED"] = "maybe"
		err := run(context.Background(), nil, func(name string) string { return env[name] }, &syncBuffer{})
		if err == nil || !strings.Contains(err.Error(), "NEWS_ENABLED") {
			t.Errorf("run() error = %v, want a NEWS_ENABLED error", err)
		}
	})
}

// askService sends method on path to the service of env, as the owner of testToken.
func askService(t *testing.T, env map[string]string, method, path string) (status int, body string) {
	t.Helper()
	return sendToService(t, env, method, path, "")
}

// sendToService is askService with a JSON body, none when sent is "".
func sendToService(t *testing.T, env map[string]string, method, path, sent string) (status int, body string) {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, "http://"+env["HTTP_ADDR"]+path, strings.NewReader(sent))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+testToken)
	if sent != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("%s %s: %v", method, path, err)
	}
	return resp.StatusCode, string(raw)
}

// eventAt gives the owner of testToken, in the database at path, two sources of general news of
// two media, which both announced the same event at at.
func eventAt(t *testing.T, path string, at time.Time) (userID string) {
	t.Helper()
	ctx := context.Background()
	st := storetest.OpenAt(t, path, time.Now)
	userID, err := st.EnsureSingleUser(ctx, auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	var sources []store.FeedSource
	for _, key := range []string{"le-marais", "la-dune"} {
		sources = append(sources, store.FeedSource{Key: key, Name: key, Media: key, Section: store.SectionGeneral, URL: "https://" + key + ".example.com/feed"})
	}
	storetest.StartNews(t, st, userID, sources...)
	feeds, err := st.ActiveFeeds(ctx, userID)
	if err != nil {
		t.Fatal(err)
	}
	for _, f := range feeds {
		url := "https://" + f.Key + ".example.com/barrage"
		reading := store.FeedReading{At: at, Entries: []store.FeedEntry{
			{URL: url, NormalizedURL: url, Title: "Le barrage de Valdorme inquiète un ingénieur", PublishedAt: at},
		}}
		if _, err := st.SaveReading(ctx, userID, f.ID, reading); err != nil {
			t.Fatal(err)
		}
	}
	return userID
}

// noNetwork is a resolver without network.
type noNetwork struct{}

func (noNetwork) Resolve(_ context.Context, host string, _ uint16) ([]netip.AddrPort, error) {
	return nil, &net.DNSError{Err: "network is unreachable", Name: host, IsTemporary: true}
}

func TestStartNews(t *testing.T) {
	t.Run("the switch starts the reading, on public addresses only, and the stop waits for it", func(t *testing.T) {
		env := serviceEnv(t)
		env["NEWS_ENABLED"] = "true"
		started := make(chan newsOptions, 1)
		stop, logs := startServiceWith(t, env, func(ctx context.Context, opts newsOptions) (func(), error) {
			started <- opts
			// The options of production, without network.
			opts.Feeds.Resolver = noNetwork{}
			opts.Feeds.Policy = func(netip.AddrPort) bool { return false }
			return startNews(ctx, opts)
		})
		var opts newsOptions
		select {
		case opts = <-started:
		default: // the service already answers its healthcheck
			t.Fatal("the reading is not started")
		}
		for address, want := range map[string]bool{
			"93.184.216.34:443": true, "127.0.0.1:443": false, "192.168.1.10:443": false, "100.100.1.1:443": false, "[fd00::1]:443": false,
		} {
			for what, policy := range map[string]func(netip.AddrPort) bool{"feeds": opts.Feeds.Policy, "pages": opts.Sites.Policy} {
				if got := policy(netip.MustParseAddrPort(address)); got != want {
					t.Errorf("the address %s is accepted for the %s: %v, want %v (RG-27)", address, what, got, want)
				}
			}
		}
		if opts.Feeds.Version != version || opts.Feeds.Timeout != 0 || opts.Feeds.RootCAs != nil || opts.Location.String() != "Europe/Paris" {
			t.Errorf("options %+v, want the version, the real limits and the time of Paris", opts)
		}
		if len(opts.Sites.ReaderCommand) != 2 || opts.Sites.ReaderCommand[1] != extraction.ChildCommand || opts.Sites.Version != version {
			t.Errorf("reader of the sites %+v, want the child of the service and its version", opts.Sites)
		}
		if opts.Invented == nil || opts.Invented("Le pont coûte 12 euros.", "The bridge costs 12 euros.") != 0 || opts.Invented("Le pont coûte 13 euros.", "The bridge costs 12 euros.") != 1 {
			t.Error("the service does not check the figures of a text (RG-119)")
		}
		if _, real := opts.Clock.(schedule.SystemClock); !real {
			t.Errorf("clock %T, want the real one", opts.Clock)
		}
		waitFor(t, func() bool { return strings.Contains(logs.String(), `"msg":"news round"`) }, "the first round")
		stop()
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		if feeds := storetest.Feeds(t, path, onlyUser(t, path)); len(feeds) != 44 {
			t.Errorf("%d sources, want the 44 of the starting list", len(feeds))
		}
		if entry := logEntry(t, logs.String(), "news round"); entry["outcome"] != "network" {
			t.Errorf("round line %v, want a round without network", entry)
		}
	})
}

func TestArticlePurge(t *testing.T) {
	t.Run("Old articles are deleted while the reading is turned off", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		userID := articlesAgo(t, path, time.Now())
		_, logs := startServiceWithLogs(t, env)
		if articles := storetest.FeedEntries(t, path, userID); len(articles) != 1 || articles[0].Title != "29 jours" {
			t.Errorf("articles %+v, want the one collected 29 days ago", articles)
		}
		if entry := logEntry(t, logs.String(), "purge news articles"); entry["count"] != 1.0 || entry["level"] != "INFO" {
			t.Errorf("purge log line %v, want one article counted at info", entry)
		}
	})

	t.Run("a failed deletion at start-up does not stop the service", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		articlesAgo(t, path, time.Now())
		storetest.RefuseFeedEntryPurge(t, path)
		_, logs := startServiceWithLogs(t, env)
		if entry := logEntry(t, logs.String(), "purge news articles"); entry["level"] != "ERROR" || entry["error"] == nil {
			t.Errorf("purge log line %v, want the failure at error level", entry)
		}
	})
}

func TestEditionPurge(t *testing.T) {
	t.Run("Old editions are deleted while the reading is turned off", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		userID := editionsAgo(t, path, time.Now())
		_, logs := startServiceWithLogs(t, env)
		wantYoungEdition(t, path, userID)
		if entry := logEntry(t, logs.String(), "purge news editions"); entry["count"] != 1.0 || entry["level"] != "INFO" {
			t.Errorf("purge log line %v, want one edition counted at info", entry)
		}
	})

	// « Nothing is left of a deleted edition » of openspec/specs/edition-reading/spec.md.
	t.Run("A deleted edition leaves no trace", func(t *testing.T) {
		const word = "zibeline"
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		clock := time.Now().UTC() // as the database keeps its dates, whose day is looked for below
		st := storetest.OpenAt(t, path, func() time.Time { return clock })
		userID, err := st.EnsureSingleUser(t.Context(), auth.HashToken(testToken))
		if err != nil {
			t.Fatal(err)
		}
		made := clock.Add(-31 * day)
		date, url := made.Format(time.DateOnly), "https://example.com/"+word
		// The article as the watch collected it the day before, the edition that tells it, and what
		// it cost.
		storetest.AddFeedEntry(t, st, userID, store.FeedEntry{URL: url, NormalizedURL: url, Title: "Titre " + word, PublishedAt: made.Add(-day)}, made.Add(-day))
		storetest.AddEdition(t, st, userID, store.Edition{Date: date, MadeAt: made, Stories: []store.EditionStory{{
			Section: store.SectionTech, Title: "Évènement " + word, Topic: "sujet-" + word,
			Articles:  []store.EditionArticle{{Source: word, Media: word, Title: "Titre " + word, URL: url, NormalizedURL: url, PublishedAt: made}},
			Sentences: []store.EditionSentence{{Text: "Phrase " + word + ".", Sources: []int{1}}},
		}}})
		storetest.AddEditionCall(t, st, userID, made, 0.0072)
		clock = made.Add(2 * time.Hour)
		head, err := st.MarkEditionRead(t.Context(), userID, date)
		if err != nil || head.ReadAt == nil {
			t.Fatalf("MarkEditionRead = %+v, %v", head, err)
		}
		readAt := head.ReadAt.UTC().Format(store.TimeLayout)
		// Its event dismissed (edition-redesign).
		kept, err := st.KeptEdition(t.Context(), userID, date)
		if err != nil || len(kept.States) != 1 {
			t.Fatalf("KeptEdition = %+v, %v; want one event", kept, err)
		}
		story := kept.States[0].ID
		dismissed := true
		if state, err := st.MarkEditionStory(t.Context(), userID, date, story, store.StoryChange{MadeAt: made, Dismissed: &dismissed}); err != nil || !state.Dismissed {
			t.Fatalf("MarkEditionStory = %+v, %v", state, err)
		}
		if marks := storetest.EditionStoryStates(t, path); len(marks) != 1 {
			t.Fatalf("the database holds the marks %v before the deletion, want the event's", marks)
		}
		// Holding sees all of it before the deletion: it would not pass blind.
		for _, text := range []string{"Évènement " + word, "Phrase " + word, "Titre " + word, url, "sujet-" + word, readAt} {
			if len(storetest.Holding(t, path, text)) == 0 {
				t.Fatalf("the database does not hold %q before the deletion", text)
			}
		}

		startService(t, env)
		mark := `{"made_at":"` + made.UTC().Format(time.RFC3339Nano) + `","dismissed":false}`
		for _, c := range []struct{ method, path, body string }{
			{http.MethodGet, "/api/editions/" + date, ""},
			{http.MethodPut, "/api/editions/" + date + "/read", ""},
			{http.MethodPatch, fmt.Sprintf("/api/editions/%s/stories/%d", date, story), mark},
		} {
			if status, body := sendToService(t, env, c.method, c.path, c.body); status != http.StatusNotFound || strings.Contains(body, word) {
				t.Errorf("%s %s: status %d, body %s; want 404", c.method, c.path, status, body)
			}
		}
		if marks := storetest.EditionStoryStates(t, path); len(marks) != 0 {
			t.Errorf("the database still holds the marks %v", marks)
		}
		for _, text := range []string{word, readAt} {
			if places := storetest.Holding(t, path, text); len(places) != 0 {
				t.Errorf("the database still holds %q in %v", text, places)
			}
		}
		// Its day stays with the cost of its calls, and nowhere else (RG-121).
		places := storetest.Holding(t, path, date)
		if len(places) == 0 {
			t.Error("the cost of the calls of the edition is gone")
		}
		for _, place := range places {
			if !strings.HasPrefix(place, "edition_calls.") {
				t.Errorf("the database still holds the day of the edition in %s", place)
			}
		}
	})

	t.Run("The cost of a deleted edition still counts", func(t *testing.T) {
		paris, err := capture.LoadParis()
		if err != nil {
			t.Fatal(err)
		}
		st, path := storetest.OpenWithPath(t)
		userID, err := st.CreateUser(t.Context(), "owner", "hash-owner")
		if err != nil {
			t.Fatal(err)
		}
		made := time.Date(2027, 1, 1, 5, 0, 0, 0, paris)
		storetest.AddEdition(t, st, userID, store.Edition{Date: "2027-01-01", MadeAt: made})
		storetest.AddEditionCall(t, st, userID, made, 0.0072)
		january := func() float64 {
			t.Helper()
			from, to := schedule.MonthBounds(made, paris)
			spent, err := st.MonthSpend(t.Context(), userID, from, to)
			if err != nil {
				t.Fatal(err)
			}
			return spent
		}
		before := january()
		purgeNewsEditions(t.Context(), st, time.Date(2027, 1, 31, 6, 0, 0, 0, paris), slog.New(slog.DiscardHandler))
		if editions := storetest.Editions(t, path, userID); len(editions) != 0 {
			t.Fatalf("editions %+v, want none", editions)
		}
		if after := january(); after != before || before != 0.0072 {
			t.Errorf("the cost of January is %v, want %v as before the deletion", after, before)
		}
	})

	t.Run("a failed deletion of the editions at start-up does not stop the service", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		editionsAgo(t, path, time.Now())
		storetest.RefuseEditionPurge(t, path)
		_, logs := startServiceWithLogs(t, env)
		if entry := logEntry(t, logs.String(), "purge news editions"); entry["level"] != "ERROR" || entry["error"] == nil {
			t.Errorf("purge log line %v, want the failure at error level", entry)
		}
	})
}
