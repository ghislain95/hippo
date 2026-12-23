package store_test

import (
	"context"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// dec3 is a date of 3 December 2026, UTC.
func dec3(hour, minute, second, millisecond int) time.Time {
	return time.Date(2026, 12, 3, hour, minute, second, millisecond*int(time.Millisecond), time.UTC)
}

// always is a rule of UpdateLastReview that answers date, whatever the current one.
func always(date time.Time) func(*time.Time, time.Time) time.Time {
	return func(*time.Time, time.Time) time.Time { return date }
}

// later is a rule that keeps the later of the current date and date.
func later(date time.Time) func(*time.Time, time.Time) time.Time {
	return func(current *time.Time, _ time.Time) time.Time {
		if current != nil && current.After(date) {
			return *current
		}
		return date
	}
}

func updateReview(t *testing.T, st *store.Store, userID string, next func(*time.Time, time.Time) time.Time) time.Time {
	t.Helper()
	stored, err := st.UpdateLastReview(context.Background(), userID, next)
	if err != nil {
		t.Fatalf("UpdateLastReview: %v", err)
	}
	return stored
}

// wantLastReview checks the stored review date of userID, nil for none.
func wantLastReview(t *testing.T, st *store.Store, userID string, want *time.Time) {
	t.Helper()
	got := store.LastReviewForTest(t, st, userID)
	if (got == nil) != (want == nil) || (got != nil && !got.Equal(*want)) {
		t.Errorf("last review = %v, want %v", got, want)
	}
}

func TestUpdateLastReview(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("gives the rule no date before any review and the store's clock, and stores its answer", func(t *testing.T) {
		clock := newClock()
		st, _ := storetest.OpenWithClock(t, clock.Now)
		user := newUser(t, st, "owner")
		wantLastReview(t, st, user, nil)
		var calls int
		stored := updateReview(t, st, user, func(current *time.Time, now time.Time) time.Time {
			calls++
			if current != nil || !now.Equal(clock.Now()) {
				t.Errorf("the rule got %v, %v; want no date and the store's clock %v", current, now, clock.Now())
			}
			return dec3(10, 0, 0, 5)
		})
		if calls != 1 || !stored.Equal(dec3(10, 0, 0, 5)) {
			t.Errorf("%d calls, stored %v; want 1 and 10:00:00.005", calls, stored)
		}
		wantLastReview(t, st, user, ptr(dec3(10, 0, 0, 5)))
		updateReview(t, st, user, func(current *time.Time, _ time.Time) time.Time {
			if current == nil || !current.Equal(dec3(10, 0, 0, 5)) {
				t.Errorf("the rule got %v, want the stored date", current)
			}
			return *current
		})
	})

	t.Run("answers the date as stored, in UTC milliseconds", func(t *testing.T) {
		st, _ := openWithClock(t)
		user := newUser(t, st, "owner")
		zone := time.FixedZone("+01:00", 3600)
		stored := updateReview(t, st, user, always(time.Date(2026, 12, 3, 3, 0, 0, 123_900_000, zone)))
		if !stored.Equal(dec3(2, 0, 0, 123)) || stored.Location() != time.UTC {
			t.Errorf("stored %v, want 02:00:00.123 UTC", stored)
		}
	})

	t.Run("the same date writes nothing and draws no sequence", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		user := newUser(t, st, "owner")
		seq := store.SequenceForTest(t, st)
		updateReview(t, st, user, always(dec3(10, 0, 0, 0)))
		storetest.RefuseSettingWrites(t, path)
		// Equal once stored: the rest under the millisecond does not count.
		stored, err := st.UpdateLastReview(ctx, user, always(dec3(10, 0, 0, 0).Add(400*time.Microsecond)))
		if err != nil || !stored.Equal(dec3(10, 0, 0, 0)) {
			t.Errorf("the same date = %v, %v; want it answered without a write", stored, err)
		}
		if _, err := st.UpdateLastReview(ctx, user, always(dec3(10, 0, 0, 1))); err == nil {
			t.Error("a later date was accepted: the trigger proves nothing")
		}
		wantLastReview(t, st, user, ptr(dec3(10, 0, 0, 0)))
		if got := store.SequenceForTest(t, st); got != seq {
			t.Errorf("sequence %d → %d, want unchanged", seq, got)
		}
	})

	t.Run("a date the storage format cannot read back is refused and nothing is stored", func(t *testing.T) {
		st, _ := openWithClock(t)
		user := newUser(t, st, "owner")
		for _, date := range []time.Time{time.Date(-1, 12, 31, 0, 0, 0, 0, time.UTC), time.Date(10000, 1, 1, 0, 0, 0, 0, time.UTC)} {
			if _, err := st.UpdateLastReview(ctx, user, always(date)); err == nil {
				t.Errorf("year %d was stored", date.Year())
			}
		}
		wantLastReview(t, st, user, nil)
	})

	t.Run("each user has their own date", func(t *testing.T) {
		st, _ := openWithClock(t)
		owner, other := newUser(t, st, "owner"), newUser(t, st, "other")
		updateReview(t, st, other, always(dec3(18, 0, 0, 0)))
		wantLastReview(t, st, owner, nil)
		updateReview(t, st, owner, func(current *time.Time, _ time.Time) time.Time {
			if current != nil {
				t.Errorf("the rule got %v, another user's date", current)
			}
			return dec3(9, 0, 0, 0)
		})
		wantLastReview(t, st, owner, ptr(dec3(9, 0, 0, 0)))
		wantLastReview(t, st, other, ptr(dec3(18, 0, 0, 0)))
	})

	t.Run("concurrent calls are serialised: the later date stays", func(t *testing.T) {
		st, _ := openWithClock(t)
		user := newUser(t, st, "owner")
		var wg sync.WaitGroup
		for i := range 20 {
			wg.Add(1)
			go func() {
				defer wg.Done()
				if _, err := st.UpdateLastReview(ctx, user, later(dec3(10, 0, i%10, 0))); err != nil {
					t.Errorf("UpdateLastReview: %v", err)
				}
			}()
		}
		wg.Wait()
		wantLastReview(t, st, user, ptr(dec3(10, 0, 9, 0)))
	})
}
