package store_test

import (
	"context"
	"strconv"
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
	stored, _, err := st.UpdateLastReview(context.Background(), userID, next, nil)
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
		storetest.RefuseSettingWrites(t, path, "")
		// Equal once stored: the rest under the millisecond does not count.
		stored, _, err := st.UpdateLastReview(ctx, user, always(dec3(10, 0, 0, 0).Add(400*time.Microsecond)), nil)
		if err != nil || !stored.Equal(dec3(10, 0, 0, 0)) {
			t.Errorf("the same date = %v, %v; want it answered without a write", stored, err)
		}
		if _, _, err := st.UpdateLastReview(ctx, user, always(dec3(10, 0, 0, 1)), nil); err == nil {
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
			if _, _, err := st.UpdateLastReview(ctx, user, always(date), nil); err == nil {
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
				if _, _, err := st.UpdateLastReview(ctx, user, later(dec3(10, 0, i%10, 0)), nil); err != nil {
					t.Errorf("UpdateLastReview: %v", err)
				}
			}()
		}
		wg.Wait()
		wantLastReview(t, st, user, ptr(dec3(10, 0, 9, 0)))
	})
}

// celebrated is a rule of UpdateLastReview that answers next, whatever is remembered.
func celebrated(next store.Celebration) func(*store.Celebration, int) store.Celebration {
	return func(*store.Celebration, int) store.Celebration { return next }
}

// The hundreds celebrated, beside the review date (RG-153, hundredth-item design D1).
func TestUpdateLastReviewCelebration(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	const key, name = "celebrated_hundred", "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"
	eight, nine := always(dec3(8, 0, 0, 0)), always(dec3(9, 0, 0, 0))

	t.Run("gives the rule what is remembered, and stores its answer in its two forms", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		user := newUser(t, st, "owner")
		var last store.Celebration // nothing before a first hundred
		for _, step := range []struct {
			next store.Celebration
			row  string
		}{
			{store.Celebration{}, ""}, // nothing to remember, no row
			{store.Celebration{Hundred: 300, Completion: name}, "300 " + name},
			{store.Celebration{Hundred: 300, Completion: name}, "300 " + name},
			{store.Celebration{Hundred: 400}, "400"},
			{store.Celebration{Hundred: 1200, Completion: name}, "1200 " + name},
		} {
			_, got, err := st.UpdateLastReview(ctx, user, eight, func(remembered *store.Celebration, _ int) store.Celebration {
				if remembered == nil || *remembered != last {
					t.Errorf("the rule got %+v, want %+v", remembered, last)
				}
				return step.next
			})
			if err != nil || got != step.next {
				t.Errorf("UpdateLastReview = %+v, %v; want %+v", got, err, step.next)
			}
			if row := storetest.CelebratedHundred(t, path, user); row != step.row {
				t.Errorf("stored %q, want %q", row, step.row)
			}
			last = step.next
		}
	})

	t.Run("counts the live filed items of the user, and no other", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, other := newUser(t, st, "owner"), newUser(t, st, "other")
		ids := storetest.AddFiledItems(t, path, owner, 5)
		storetest.SetItemCategory(t, path, owner, ids[0], nil)
		storetest.DeleteItem(t, path, owner, ids[1]) // it keeps its category
		if _, err := st.SetPrivate(ctx, owner, ids[2], true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
		storetest.AddFiledItems(t, path, other, 7)
		for userID, want := range map[string]int{owner: 3, other: 7} {
			if _, _, err := st.UpdateLastReview(ctx, userID, eight, func(_ *store.Celebration, filed int) store.Celebration {
				if filed != want {
					t.Errorf("the rule got %d filed items, want %d", filed, want)
				}
				return store.Celebration{Hundred: 100 * want}
			}); err != nil {
				t.Fatalf("UpdateLastReview: %v", err)
			}
		}
		for userID, want := range map[string]string{owner: "300", other: "700"} {
			if got := storetest.CelebratedHundred(t, path, userID); got != want {
				t.Errorf("stored %q, want %q: each user has their own", got, want)
			}
		}
	})

	t.Run("a row it cannot read is given as none, and replaced", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		user := newUser(t, st, "owner")
		for _, value := range []string{"garbage", "", " ", "300 ", " 300", "+300", "0300", "3e2", "-100", "99999999999999999999", "250", "250 " + name, "0 " + name, name} {
			storetest.SetCelebratedHundred(t, path, user, value)
			_, got, err := st.UpdateLastReview(ctx, user, eight, func(last *store.Celebration, _ int) store.Celebration {
				if last != nil {
					t.Errorf("%q is read as %+v, want nothing", value, *last)
				}
				return store.Celebration{}
			})
			if row := storetest.CelebratedHundred(t, path, user); err != nil || got != (store.Celebration{}) || row != "0" {
				t.Errorf("%q: %+v, %v, stored %q; want it replaced by 0", value, got, err, row)
			}
		}
		if _, _, err := st.UpdateLastReview(ctx, user, eight, func(last *store.Celebration, _ int) store.Celebration {
			if last == nil || *last != (store.Celebration{}) {
				t.Errorf("0 is read as %+v, want no hundred", last)
			}
			return *last
		}); err != nil {
			t.Fatalf("UpdateLastReview: %v", err)
		}
	})

	t.Run("without a rule nothing is read, counted nor written", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		user := newUser(t, st, "owner")
		storetest.SetCelebratedHundred(t, path, user, "garbage")
		storetest.RefuseSettingWrites(t, path, key)
		stored, got, err := st.UpdateLastReview(ctx, user, eight, nil)
		if err != nil || got != (store.Celebration{}) || !stored.Equal(dec3(8, 0, 0, 0)) {
			t.Errorf("UpdateLastReview = %v, %+v, %v; want the date alone", stored, got, err)
		}
		wantLastReview(t, st, user, ptr(dec3(8, 0, 0, 0)))
	})

	// Each of the two is written when it changes: the other one's row is refused meanwhile, or both.
	for _, c := range []struct {
		name    string
		date    func(*time.Time, time.Time) time.Time
		hundred int
		refused string // the setting that must not be written, "" for both
	}{
		{"the date alone", nine, 100, key},
		{"the hundred alone", eight, 200, "last_review_at"},
		{"neither", eight, 100, ""},
	} {
		t.Run("writes what changes: "+c.name, func(t *testing.T) {
			st, path := storetest.OpenWithPath(t)
			user := newUser(t, st, "owner")
			if _, _, err := st.UpdateLastReview(ctx, user, eight, celebrated(store.Celebration{Hundred: 100, Completion: name})); err != nil {
				t.Fatalf("UpdateLastReview: %v", err)
			}
			seq := store.SequenceForTest(t, st)
			storetest.RefuseSettingWrites(t, path, c.refused)
			next := store.Celebration{Hundred: c.hundred, Completion: name}
			stored, got, err := st.UpdateLastReview(ctx, user, c.date, celebrated(next))
			if err != nil || got != next || !stored.Equal(c.date(nil, time.Time{})) {
				t.Errorf("UpdateLastReview = %v, %+v, %v; want %+v without the refused write", stored, got, err, next)
			}
			wantLastReview(t, st, user, &stored)
			if row, want := storetest.CelebratedHundred(t, path, user), strconv.Itoa(c.hundred)+" "+name; row != want {
				t.Errorf("stored %q, want %q", row, want)
			}
			if got := store.SequenceForTest(t, st); got != seq {
				t.Errorf("sequence %d → %d, want unchanged: settings is not synced", seq, got)
			}
		})
	}

	for _, refused := range []string{key, "last_review_at"} {
		t.Run("both are written or none: "+refused+" refused", func(t *testing.T) {
			st, path := storetest.OpenWithPath(t)
			user := newUser(t, st, "owner")
			if _, _, err := st.UpdateLastReview(ctx, user, eight, celebrated(store.Celebration{Hundred: 100})); err != nil {
				t.Fatalf("UpdateLastReview: %v", err)
			}
			storetest.RefuseSettingWrites(t, path, refused)
			if _, _, err := st.UpdateLastReview(ctx, user, nine, celebrated(store.Celebration{Hundred: 200, Completion: name})); err == nil {
				t.Error("the refused write was accepted: the trigger proves nothing")
			}
			wantLastReview(t, st, user, ptr(dec3(8, 0, 0, 0)))
			if row := storetest.CelebratedHundred(t, path, user); row != "100" {
				t.Errorf("stored %q, want 100 unchanged", row)
			}
		})
	}
}
