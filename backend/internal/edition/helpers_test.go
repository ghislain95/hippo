package edition_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log/slog"
	"strings"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// source is a fictional source of section, its own media unless the test changes it.
func source(name, section string) store.FeedSource {
	key := strings.ToLower(strings.ReplaceAll(name, " ", "-"))
	return store.FeedSource{Key: key, Name: name, Media: name, Section: section, URL: "https://" + key + ".example.com/feed"}
}

// The sources of the tests, fictional.
var (
	marais = source("Le Marais", store.SectionGeneral)
	dune   = source("La Dune", store.SectionGeneral)
	phare  = linkOnly(source("Le Phare", store.SectionGeneral))
	octet  = source("Octet", store.SectionTech)
	pixel  = source("Pixel", store.SectionTech)
	noyau  = source("Noyau", store.SectionTech)
	trame  = source("Trame", store.SectionTech)
)

func linkOnly(s store.FeedSource) store.FeedSource {
	s.LinkOnly = true
	return s
}

// env is a database with one user and their sources, on a fake clock.
type env struct {
	t       *testing.T
	st      *store.Store
	path    string
	userID  string
	clock   *scheduletest.Clock
	maker   *edition.Maker
	logs    *bytes.Buffer
	sources []store.FeedSource
	links   int // given by entry
	// writer and sites play the AI and the publishers; without a writer, the edition has none.
	writer *fakeWriter
	sites  *fakeSites
}

// newEnv is an env at now in Paris, whose users have sources.
func newEnv(t *testing.T, now string, sources ...store.FeedSource) *env {
	t.Helper()
	st, path := storetest.OpenWithPath(t)
	e := &env{t: t, st: st, path: path, logs: &bytes.Buffer{}, sources: sources}
	e.clock = scheduletest.NewClock(e.paris(now))
	e.userID = e.user("owner")
	e.restart()
	return e
}

// restart replaces the maker, as a restart of the service does.
func (e *env) restart() {
	e.t.Helper()
	loc, err := capture.LoadParis()
	if err != nil {
		e.t.Fatal(err)
	}
	opts := edition.Options{
		Store: e.st, Location: loc, Clock: e.clock, Logger: slog.New(slog.NewJSONHandler(e.logs, nil)),
	}
	if e.writer != nil {
		opts.Writer, opts.NewSites = e.writer, e.sites.newTry
	}
	e.maker = edition.NewMaker(opts)
}

// paris reads a date and time of Paris.
func (e *env) paris(value string) time.Time {
	e.t.Helper()
	loc, err := capture.LoadParis()
	if err != nil {
		e.t.Fatal(err)
	}
	at, err := time.ParseInLocation("2006-01-02 15:04", value, loc)
	if err != nil {
		e.t.Fatal(err)
	}
	return at.UTC()
}

// user is a new user with the sources and the five topics, which use those that are not general.
func (e *env) user(name string) string {
	e.t.Helper()
	id, err := e.st.CreateUser(e.t.Context(), name, "hash-"+name)
	if err != nil {
		e.t.Fatal(err)
	}
	if _, err := e.st.ApplyCatalogue(e.t.Context(), id, storetest.CatalogueOf(storetest.FiveTopics, e.sources...)); err != nil {
		e.t.Fatal(err)
	}
	return id
}

// fiveTopics are the topics of user, as a request gives them.
func fiveTopics() (topics []edition.Topic) {
	for _, t := range storetest.FiveTopics {
		topics = append(topics, edition.Topic{Key: t.Key, Name: t.Name, Text: t.Text})
	}
	return topics
}

// sentTopics are topics as a request sends them: their keys, names and words, without what stays in
// the process (dismiss-learns design D5).
func sentTopics(topics []edition.Topic) (sent []edition.Topic) {
	for _, t := range topics {
		sent = append(sent, edition.Topic{Key: t.Key, Name: t.Name, Text: t.Text})
	}
	return sent
}

// follow has the owner follow a topic they created.
func (e *env) follow(name, text string) {
	e.t.Helper()
	storetest.AddTopic(e.t, e.st, e.userID, name, text)
}

// entry is an article published at at in Paris, with a link of its own.
func (e *env) entry(title, at string) store.FeedEntry {
	e.t.Helper()
	e.links++
	url := fmt.Sprintf("https://example.com/%d", e.links)
	return store.FeedEntry{URL: url, NormalizedURL: url, Title: title, PublishedAt: e.paris(at)}
}

// announce has the owner's source s announce entries at at in Paris: they are collected then.
func (e *env) announce(s store.FeedSource, at string, entries ...store.FeedEntry) {
	e.t.Helper()
	e.announceTo(e.userID, s, at, entries...)
}

func (e *env) announceTo(userID string, s store.FeedSource, at string, entries ...store.FeedEntry) {
	e.t.Helper()
	id := storetest.Feeds(e.t, e.path, userID)[s.Key].ID
	if _, err := e.st.SaveReading(e.t.Context(), userID, id, store.FeedReading{At: e.paris(at), Entries: entries}); err != nil {
		e.t.Fatal(err)
	}
}

// makeAt calls the maker at at in Paris, as the loop of the collector does after a round.
func (e *env) makeAt(at string) {
	e.t.Helper()
	e.clock.Set(e.paris(at))
	e.maker.Make(e.t.Context())
}

// editions are the editions of the owner, by date.
func (e *env) editions() []store.Edition {
	e.t.Helper()
	return storetest.Editions(e.t, e.path, e.userID)
}

// today makes the edition at the time of the clock and returns it, the only one of its date.
func (e *env) today() store.Edition {
	e.t.Helper()
	e.maker.Make(e.t.Context())
	date := e.clock.Now().Format(time.DateOnly) // the same in Paris between 05:00 and noon
	for _, made := range e.editions() {
		if made.Date == date {
			return made
		}
	}
	e.t.Fatalf("no edition of %s; logs:\n%s", date, e.logs)
	return store.Edition{}
}

// wantStories checks the groups of made in section, each as the titles of its articles.
func wantStories(t *testing.T, made store.Edition, section string, want ...[]string) {
	t.Helper()
	got := [][]string{}
	for _, s := range made.Stories {
		if s.Section != section {
			continue
		}
		titles := []string{}
		for _, a := range s.Articles {
			titles = append(titles, a.Title)
		}
		got = append(got, titles)
	}
	if fmt.Sprintf("%q", got) != fmt.Sprintf("%q", want) {
		t.Errorf("groups of %s\n%q, want\n%q", section, got, want)
	}
}

// logLines returns the log lines whose message is msg.
func (e *env) logLines(msg string) (lines []map[string]any) {
	e.t.Helper()
	for raw := range strings.Lines(e.logs.String()) {
		var line map[string]any
		if err := json.Unmarshal([]byte(raw), &line); err != nil {
			e.t.Fatalf("log line %q: %v", raw, err)
		}
		if line["msg"] == msg {
			lines = append(lines, line)
		}
	}
	return lines
}
