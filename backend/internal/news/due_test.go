package news_test

import (
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestReadingTimes covers the odd hours of Paris (design D4).
func TestReadingTimes(t *testing.T) {
	t.Parallel()
	loc := paris(t)

	t.Run("The reading times follow the clock changes of Paris", func(t *testing.T) {
		for _, c := range []struct {
			night       string
			from        time.Time // midnight in Paris
			first       time.Time // 01:00 in Paris
			second, gap time.Duration
		}{
			{"28 March 2027", time.Date(2027, 3, 27, 23, 0, 0, 0, time.UTC), time.Date(2027, 3, 28, 0, 0, 0, 0, time.UTC), time.Hour, 2 * time.Hour},
			{"31 October 2027", time.Date(2027, 10, 30, 22, 0, 0, 0, time.UTC), time.Date(2027, 10, 30, 23, 0, 0, 0, time.UTC), 3 * time.Hour, 2 * time.Hour},
		} {
			times := []time.Time{}
			for at := news.NextReadingTime(c.from, loc); len(times) < 12; at = news.NextReadingTime(at, loc) {
				times = append(times, at)
			}
			if !times[0].Equal(c.first) || times[1].Sub(times[0]) != c.second || times[2].Sub(times[1]) != c.gap {
				t.Errorf("%s: reading times %v", c.night, times[:3])
			}
			for i, at := range times {
				if got := at.In(loc).Format("15:04"); got != time.Date(2000, 1, 1, 2*i+1, 0, 0, 0, time.UTC).Format("15:04") {
					t.Errorf("%s: reading time %d is at %s in Paris", c.night, i, got)
				}
			}
		}
	})

	t.Run("the last and the next reading time of an instant", func(t *testing.T) {
		for _, c := range []struct{ now, last, next string }{
			{"2026-12-15 05:00:00", "2026-12-15 05:00:00", "2026-12-15 07:00:00"},
			{"2026-12-15 04:59:59", "2026-12-15 03:00:00", "2026-12-15 05:00:00"},
			{"2026-12-15 00:30:00", "2026-12-14 23:00:00", "2026-12-15 01:00:00"},
			{"2026-12-15 23:00:00", "2026-12-15 23:00:00", "2026-12-16 01:00:00"},
		} {
			now := inParis(t, c.now)
			if last, next := news.LastReadingTime(now, loc), news.NextReadingTime(now, loc); !last.Equal(inParis(t, c.last)) || !next.Equal(inParis(t, c.next)) {
				t.Errorf("%s: last %v, next %v; want %s and %s", c.now, last.In(loc), next.In(loc), c.last, c.next)
			}
		}
	})
}

// TestDue covers the three conditions of design D4 and their bounds.
func TestDue(t *testing.T) {
	t.Parallel()
	loc := paris(t)
	for _, c := range []struct {
		name, now, attempt, failing string // attempt and failing "" for none
		want                        bool
	}{
		{"never asked", "2026-12-15 06:10:00", "", "", true},
		{"asked in the future", "2026-12-15 06:10:00", "2027-03-15 05:00:00", "", true},
		{"asked in the future, failing since the future", "2026-12-15 06:10:00", "2027-03-15 05:00:00", "2027-03-15 05:00:00", true},
		{"asked at the last reading time", "2026-12-15 06:10:00", "2026-12-15 05:00:00", "", false},
		{"asked after the last reading time", "2026-12-15 06:10:00", "2026-12-15 05:00:09", "", false},
		{"asked before the last reading time", "2026-12-15 06:10:00", "2026-12-15 04:59:59", "", true},
		{"failing for 2 hours, asked before the last reading time", "2026-12-15 07:00:00", "2026-12-15 05:00:04", "2026-12-15 05:00:04", true},
		{"failing for 2 hours, asked since the last reading time", "2026-12-15 07:15:00", "2026-12-15 07:00:04", "2026-12-15 05:00:04", false},
		{"failing for 24 hours exactly", "2026-12-15 07:00:00", "2026-12-15 05:00:00", "2026-12-14 07:00:00", true},
		{"failing for a little more than 24 hours", "2026-12-15 07:00:00", "2026-12-15 05:00:00", "2026-12-14 06:59:59", false},
		{"failing for days, asked 22 hours before", "2026-12-15 05:00:00", "2026-12-14 07:00:04", "2026-12-10 07:00:00", false},
		// 22 h 45 after the last request, but between two reading times: it waits for 07:00.
		{"failing for days, asked the day before, between two reading times", "2026-12-15 05:45:00", "2026-12-14 07:00:04", "2026-12-10 07:00:00", false},
		{"failing for days, asked the day before a few seconds after the same hour", "2026-12-15 07:00:00", "2026-12-14 07:00:04", "2026-12-10 07:00:00", true},
		{"failing for days, asked 22 h 30 before exactly", "2026-12-15 07:00:00", "2026-12-14 08:30:00", "2026-12-10 07:00:00", false},
		{"failing for days, asked a little more than 22 h 30 before", "2026-12-15 07:00:00", "2026-12-14 08:29:59", "2026-12-10 07:00:00", true},
	} {
		t.Run(c.name, func(t *testing.T) {
			feed := store.Feed{}
			if c.attempt != "" {
				at := inParis(t, c.attempt)
				feed.LastAttemptAt = &at
			}
			if c.failing != "" {
				since := inParis(t, c.failing)
				feed.FailingSince = &since
			}
			now := inParis(t, c.now)
			if got := news.Due(feed, now, news.LastReadingTime(now, loc)); got != c.want {
				t.Errorf("due = %v, want %v", got, c.want)
			}
		})
	}
}
