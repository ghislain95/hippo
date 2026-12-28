package review_test

import (
	"context"
	"errors"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/review"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// dec3 is a time of 3 December 2026, UTC.
func dec3(hour, minute, second, nanosecond int) time.Time {
	return time.Date(2026, 12, 3, hour, minute, second, nanosecond, time.UTC)
}

const ms = int(time.Millisecond)

func ptrTo[T any](v T) *T { return &v }

func TestNextReviewDate(t *testing.T) {
	east := time.FixedZone("+01:00", 3600)
	for _, c := range []struct {
		name             string
		current          *time.Time
		now, until, want time.Time
	}{
		{"a first review records the date", nil, dec3(8, 0, 0, 0), dec3(2, 0, 0, 5*ms), dec3(2, 0, 0, 5*ms)},
		{"a later date replaces the current one", ptrTo(dec3(1, 0, 0, 0)), dec3(8, 0, 0, 0), dec3(2, 0, 0, 0), dec3(2, 0, 0, 0)},
		{"an older date keeps the current one", ptrTo(dec3(3, 0, 0, 0)), dec3(8, 0, 0, 0), dec3(2, 0, 0, 0), dec3(3, 0, 0, 0)},
		{"the same date keeps the current one", ptrTo(dec3(2, 0, 0, 0)), dec3(8, 0, 0, 0), dec3(2, 0, 0, 0), dec3(2, 0, 0, 0)},
		{"an offset is read as its instant", nil, dec3(8, 0, 0, 0), time.Date(2026, 12, 3, 3, 0, 0, 0, east), dec3(2, 0, 0, 0)},
		{"microseconds are truncated", nil, dec3(8, 0, 0, 0), dec3(2, 0, 0, 123_900_000), dec3(2, 0, 0, 123*ms)},
		{"a date of the current one's millisecond keeps it", ptrTo(dec3(2, 0, 0, 5*ms)), dec3(8, 0, 0, 0), dec3(2, 0, 0, 5*ms+900), dec3(2, 0, 0, 5*ms)},
		{"a date in the future is the server's time", nil, dec3(8, 0, 0, 0), time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC), dec3(8, 0, 0, 0)},
		{"the server's time is truncated too", nil, dec3(8, 0, 0, 7*ms+999), time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC), dec3(8, 0, 0, 7*ms)},
		{"a date in the future moves to the server's time now", ptrTo(dec3(8, 0, 0, 0)), dec3(9, 0, 0, 0), time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC), dec3(9, 0, 0, 0)},
		{"a clock set back does not move the date back", ptrTo(dec3(10, 0, 5, 0)), dec3(10, 0, 2, 0), dec3(10, 0, 5, 0), dec3(10, 0, 5, 0)},
		{"a future date after a clock set back keeps the date", ptrTo(dec3(10, 0, 5, 0)), dec3(10, 0, 2, 0), dec3(11, 0, 0, 0), dec3(10, 0, 5, 0)},
	} {
		t.Run(c.name, func(t *testing.T) {
			got := review.NextReviewDate(c.current, c.now, c.until)
			if !got.Equal(c.want) || got.Location() != time.UTC {
				t.Errorf("NextReviewDate = %v, want %v", got, c.want)
			}
		})
	}
}

func TestComplete(t *testing.T) {
	ctx := context.Background()
	now := dec3(12, 0, 0, 0)
	open := func(t *testing.T) (*review.Service, string) {
		t.Helper()
		st, _ := storetest.OpenWithClock(t, func() time.Time { return now })
		userID, err := st.CreateUser(ctx, "owner", "hash")
		if err != nil {
			t.Fatal(err)
		}
		return review.NewService(st), userID
	}
	lastReview := func(t *testing.T, s *review.Service, userID string) *time.Time {
		t.Helper()
		r, err := s.Read(ctx, userID)
		if err != nil {
			t.Fatalf("Read: %v", err)
		}
		return r.LastReviewAt
	}

	t.Run("records the date and answers the stored one", func(t *testing.T) {
		s, userID := open(t)
		done, err := s.Complete(ctx, userID, dec3(2, 0, 0, 123_900_000), "")
		if err != nil || !done.LastReviewAt.Equal(dec3(2, 0, 0, 123*ms)) || done.Hundred != nil {
			t.Errorf("Complete = %v, %v; want 02:00:00.123 and no hundred", done, err)
		}
		if got := lastReview(t, s, userID); got == nil || !got.Equal(done.LastReviewAt) {
			t.Errorf("last review = %v, want %v", got, done.LastReviewAt)
		}
		if done, err := s.Complete(ctx, userID, dec3(1, 0, 0, 0), ""); err != nil || !done.LastReviewAt.Equal(dec3(2, 0, 0, 123*ms)) {
			t.Errorf("an older completion = %v, %v; want the stored date", done, err)
		}
	})

	for name, until := range map[string]time.Time{
		"the zero date":                       {},
		"a date of the zero millisecond":      time.Date(1, 1, 1, 0, 0, 0, 500_000, time.UTC),
		"the zero date with an offset":        time.Date(1, 1, 1, 1, 0, 0, 0, time.FixedZone("", 3600)),
		"a year 0":                            time.Date(0, 12, 31, 23, 59, 59, 0, time.UTC),
		"a year 1 that is year 0 in UTC":      time.Date(1, 1, 1, 0, 0, 0, 0, time.FixedZone("", 3600)),
		"a year 0 that is year -1 in UTC":     time.Date(0, 1, 1, 0, 0, 0, 0, time.FixedZone("", 23*3600+59*60)),
		"a year 9999 that is 10000 in UTC":    time.Date(9999, 12, 31, 23, 59, 59, 0, time.FixedZone("", -(23*3600+59*60))),
		"a year the JSON date cannot express": time.Date(12026, 1, 1, 0, 0, 0, 0, time.UTC),
	} {
		t.Run("refuses "+name+" and records nothing", func(t *testing.T) {
			s, userID := open(t)
			_, err := s.Complete(ctx, userID, until, "")
			var validation *review.ValidationError
			if !errors.As(err, &validation) || validation.Field != "reviewed_until" || validation.Reason == "" {
				t.Fatalf("err = %v, want a ValidationError on reviewed_until", err)
			}
			if strings.Contains(err.Error(), until.Format("15:04:05")) {
				t.Errorf("the error %q quotes the date", err)
			}
			if got := lastReview(t, s, userID); got != nil {
				t.Errorf("last review = %v, want none", got)
			}
		})
	}

	t.Run("accepts the bounds of years 1 and 9999 in UTC", func(t *testing.T) {
		s, userID := open(t)
		first := time.Date(1, 1, 1, 0, 0, 0, ms, time.UTC)
		if done, err := s.Complete(ctx, userID, first, ""); err != nil || !done.LastReviewAt.Equal(first) {
			t.Errorf("year 1 = %v, %v; want it stored", done, err)
		}
		if done, err := s.Complete(ctx, userID, time.Date(9999, 12, 31, 23, 59, 59, 0, time.UTC), ""); err != nil || !done.LastReviewAt.Equal(now) {
			t.Errorf("year 9999 = %v, %v; want the server's time", done, err)
		}
	})
}
