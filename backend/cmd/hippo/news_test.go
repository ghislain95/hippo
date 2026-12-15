package main

import (
	"context"
	"net"
	"net/netip"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/news-collect/specs/news-collection/spec.md that the service
// answers: the switch, and the deletion at start-up (the one before the nightly backup is in
// TestNightlyPurge). The test that turns the switch on starts the service without network: no test
// reaches the real sites.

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

func TestNewsSwitch(t *testing.T) {
	t.Run("Without the switch, no source is created nor read", func(t *testing.T) {
		for name, value := range map[string]string{"absent": "", "false": "false"} {
			env := serviceEnv(t)
			if value != "" {
				env["NEWS_ENABLED"] = value
			}
			stop, logs := startServiceWith(t, env, func(context.Context, newsOptions) func() { // it answers its healthcheck
				t.Errorf("%s: the reading is started", name)
				return func() {}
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

	t.Run("An invalid switch refuses the start-up", func(t *testing.T) {
		env := serviceEnv(t)
		env["NEWS_ENABLED"] = "maybe"
		err := run(context.Background(), nil, func(name string) string { return env[name] }, &syncBuffer{})
		if err == nil || !strings.Contains(err.Error(), "NEWS_ENABLED") {
			t.Errorf("run() error = %v, want a NEWS_ENABLED error", err)
		}
	})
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
		stop, logs := startServiceWith(t, env, func(ctx context.Context, opts newsOptions) func() {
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
			if got := opts.Feeds.Policy(netip.MustParseAddrPort(address)); got != want {
				t.Errorf("the address %s is accepted: %v, want %v (RG-27)", address, got, want)
			}
		}
		if opts.Feeds.Version != version || opts.Feeds.Timeout != 0 || opts.Feeds.RootCAs != nil || opts.Location.String() != "Europe/Paris" {
			t.Errorf("options %+v, want the version, the real limits and the time of Paris", opts)
		}
		if _, real := opts.Clock.(schedule.SystemClock); !real {
			t.Errorf("clock %T, want the real one", opts.Clock)
		}
		waitFor(t, func() bool { return strings.Contains(logs.String(), `"msg":"news round"`) }, "the first round")
		stop()
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		if feeds := storetest.Feeds(t, path, onlyUser(t, path)); len(feeds) != 37 {
			t.Errorf("%d sources, want the 37 of the starting list", len(feeds))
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
