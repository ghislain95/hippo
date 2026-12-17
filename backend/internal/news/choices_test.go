package news_test

import (
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/news"
)

// The scenarios of the choices run through the API (internal/httpapi/news_choices_test.go).

func TestPerWeek(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 15, 8, 0, 0, 0, time.UTC)
	const hour, day = time.Hour, 24 * time.Hour
	for _, c := range []struct {
		name string
		ages []time.Duration // of each article
		want int
	}{
		{"nothing", nil, 0},
		{"a week whole, what is older left out", []time.Duration{hour, 2 * day, 6 * day, 8 * day, 90 * day}, 3},
		{"a silent feed", []time.Duration{40 * day}, 0},
		{"a feed cut after two days goes on as it does", []time.Duration{hour, day, 2 * day}, 11},
		{"one article of the hour is one a day", []time.Duration{hour}, 7},
		{"dates to come are of now", []time.Duration{-30 * day, -hour}, 14},
	} {
		t.Run(c.name, func(t *testing.T) {
			// Neither is an article: no date, no title.
			entries := []extraction.FeedEntry{{URL: "https://example.com/a", Title: "Sans date"}, {URL: "https://example.com/b", PublishedAt: now}}
			for _, age := range c.ages {
				entries = append(entries, extraction.FeedEntry{URL: "https://example.com/c", Title: "Un titre", PublishedAt: now.Add(-age)})
			}
			if got := news.PerWeek(entries, now); got != c.want {
				t.Errorf("%d a week, want %d", got, c.want)
			}
		})
	}
}
