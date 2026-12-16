package edition_test

import (
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/news-today/specs/edition-reading/spec.md run through the API
// (internal/httpapi/editions_test.go). Here are the bounds they do not reach.

// readerAt is a reader of the editions of e at now.
func (e *env) readerAt(now time.Time) *edition.Reader {
	e.t.Helper()
	paris, err := capture.LoadParis()
	if err != nil {
		e.t.Fatal(err)
	}
	return edition.NewReader(e.st, func() time.Time { return now }, paris)
}

func TestReaderRecent(t *testing.T) {
	t.Run("the seven days are dates, whatever the change of hour", func(t *testing.T) {
		for _, c := range []struct{ now, oldest string }{
			{"2026-04-01 00:30", "2026-03-26"}, // 23 hours on 29 March
			{"2026-10-26 23:30", "2026-10-20"}, // 25 hours on 25 October
			{"2027-01-03 12:00", "2026-12-28"},
		} {
			e := newEnv(t, c.now)
			oldest, err := time.Parse(time.DateOnly, c.oldest)
			if err != nil {
				t.Fatal(err)
			}
			// From the day before the oldest to the day after today.
			for day := -1; day <= 7; day++ {
				date := oldest.AddDate(0, 0, day)
				storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: date.Format(time.DateOnly), MadeAt: date})
			}
			heads, err := e.readerAt(e.clock.Now()).Recent(t.Context(), e.userID)
			if err != nil || len(heads) != 7 || heads[0].Date != c.now[:10] || heads[6].Date != c.oldest {
				t.Errorf("at %s: editions %+v, %v; want the seven from %s", c.now, heads, err, c.oldest)
			}
		}
	})
}

func TestReaderRead(t *testing.T) {
	t.Run("the reading time is rounded up at 230 words a minute", func(t *testing.T) {
		e := newEnv(t, "2026-12-16 07:00")
		date := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
		for _, c := range []struct{ words, minutes int }{{1, 1}, {230, 1}, {231, 2}, {1380, 6}, {1381, 7}} {
			date = date.AddDate(0, 0, 1)
			day := date.Format(time.DateOnly)
			// The title of an article has no limit in the database.
			storetest.AddEdition(t, e.st, e.userID, store.Edition{Date: day, MadeAt: date, Stories: []store.EditionStory{{
				Section:  store.SectionGeneral,
				Articles: []store.EditionArticle{{Media: "Le Marais", Title: strings.Repeat("mot ", c.words), URL: "https://example.com/a", PublishedAt: date}},
			}}})
			got, err := e.readerAt(e.clock.Now()).Read(t.Context(), e.userID, day)
			if err != nil || got.Minutes == nil || *got.Minutes != c.minutes {
				t.Errorf("%d words: %v minutes, %v; want %d", c.words, got.Minutes, err, c.minutes)
			}
		}
	})
}

func TestTopicName(t *testing.T) {
	t.Run("names every topic the editions are made with, and no other key", func(t *testing.T) {
		for _, topic := range edition.Topics() {
			if got := edition.TopicName(topic.Key); got == "" || got != topic.Name {
				t.Errorf("TopicName(%q) = %q, want %q", topic.Key, got, topic.Name)
			}
		}
		for _, key := range []string{"", "gardening", "Java et JVM"} {
			if got := edition.TopicName(key); got != "" {
				t.Errorf("TopicName(%q) = %q, want none", key, got)
			}
		}
	})
}
