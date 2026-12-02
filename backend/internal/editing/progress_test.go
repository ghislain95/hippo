package editing_test

import (
	"context"
	"errors"
	"math"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/store"
)

var (
	readingNow  = time.Date(2026, 12, 2, 8, 0, 0, 0, time.UTC)
	firstReadAt = time.Date(2026, 11, 1, 9, 0, 0, 0, time.UTC)
	lastWriteAt = time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
)

func position(p float64) editing.Progress { return editing.Progress{Position: &p} }

func forced(status string) editing.Progress { return editing.Progress{Status: &status} }

// sameTime tells whether two nullable dates are both nil or equal.
func sameTime(a, b *time.Time) bool {
	if a == nil || b == nil {
		return a == b
	}
	return a.Equal(*b)
}

// containsAll tells whether text holds every value.
func containsAll(text string, values ...string) bool {
	for _, v := range values {
		if !strings.Contains(text, v) {
			return false
		}
	}
	return true
}

func wantReading(t *testing.T, got, want store.Reading) {
	t.Helper()
	if got.Status != want.Status || got.Progress != want.Progress || !sameTime(got.ReadAt, want.ReadAt) ||
		!sameTime(got.ProgressAt, want.ProgressAt) {
		t.Errorf("NextReading = {%s %v read_at %v at %v}, want {%s %v read_at %v at %v}",
			got.Status, got.Progress, got.ReadAt, got.ProgressAt, want.Status, want.Progress, want.ReadAt, want.ProgressAt)
	}
}

// TestNextReading covers every case of RG-75 as made precise on 2 December 2026 (design D5).
func TestNextReading(t *testing.T) {
	toRead := store.Reading{Status: "to_read"}
	inProgress := store.Reading{Status: "in_progress", Progress: 0.4, ProgressAt: &lastWriteAt}
	read := store.Reading{Status: "read", Progress: 1, ReadAt: &firstReadAt, ProgressAt: &lastWriteAt}

	t.Run("any position moves to_read to in_progress, 0 included", func(t *testing.T) {
		wantReading(t, editing.NextReading(toRead, position(0), readingNow),
			store.Reading{Status: "in_progress", Progress: 0, ProgressAt: &readingNow})
	})

	t.Run("a position below the threshold keeps in_progress", func(t *testing.T) {
		wantReading(t, editing.NextReading(inProgress, position(0.949), readingNow),
			store.Reading{Status: "in_progress", Progress: 0.949, ProgressAt: &readingNow})
	})

	t.Run("a position of 0.95 or more reads the item now", func(t *testing.T) {
		for _, p := range []float64{0.95, 1} {
			wantReading(t, editing.NextReading(inProgress, position(p), readingNow),
				store.Reading{Status: "read", Progress: p, ReadAt: &readingNow, ProgressAt: &readingNow})
		}
		wantReading(t, editing.NextReading(toRead, position(0.97), readingNow),
			store.Reading{Status: "read", Progress: 0.97, ReadAt: &readingNow, ProgressAt: &readingNow})
	})

	t.Run("a read item stays read with its first date when its position goes back or forth", func(t *testing.T) {
		wantReading(t, editing.NextReading(read, position(0.3), readingNow),
			store.Reading{Status: "read", Progress: 0.3, ReadAt: &firstReadAt, ProgressAt: &readingNow})
		wantReading(t, editing.NextReading(read, position(0.98), readingNow),
			store.Reading{Status: "read", Progress: 0.98, ReadAt: &firstReadAt, ProgressAt: &readingNow})
	})

	t.Run("the same position changes nothing, its date included", func(t *testing.T) {
		wantReading(t, editing.NextReading(inProgress, position(0.4), readingNow), inProgress)
		wantReading(t, editing.NextReading(read, position(1), readingNow), read)
	})

	t.Run("forced read reads now and keeps the position", func(t *testing.T) {
		wantReading(t, editing.NextReading(toRead, forced("read"), readingNow),
			store.Reading{Status: "read", Progress: 0, ReadAt: &readingNow, ProgressAt: &readingNow})
	})

	t.Run("forced read with a position takes the position, below the threshold too", func(t *testing.T) {
		p := 0.2
		wantReading(t, editing.NextReading(inProgress, editing.Progress{Position: &p, Status: ptrTo("read")}, readingNow),
			store.Reading{Status: "read", Progress: 0.2, ReadAt: &readingNow, ProgressAt: &readingNow})
	})

	t.Run("forced read on a read item keeps its first date and changes nothing", func(t *testing.T) {
		wantReading(t, editing.NextReading(read, forced("read"), readingNow), read)
	})

	t.Run("forced to_read resets the position and clears both dates, whatever the position sent", func(t *testing.T) {
		p := 0.97
		want := store.Reading{Status: "to_read"}
		wantReading(t, editing.NextReading(read, forced("to_read"), readingNow), want)
		wantReading(t, editing.NextReading(inProgress, editing.Progress{Position: &p, Status: ptrTo("to_read")}, readingNow), want)
	})

	t.Run("forced to_read on an unread item changes nothing", func(t *testing.T) {
		wantReading(t, editing.NextReading(toRead, forced("to_read"), readingNow), toRead)
	})
}

func TestUpdateReading(t *testing.T) {
	ctx := context.Background()

	t.Run("a shape outside the contract is a validation error and writes nothing", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		for name, p := range map[string]editing.Progress{
			"no member":         {},
			"below 0":           position(-0.1),
			"above 1":           position(1.01),
			"not a number":      position(math.NaN()),
			"infinite":          position(math.Inf(1)),
			"in_progress":       forced("in_progress"),
			"an unknown status": forced("done"),
		} {
			var validation *editing.ValidationError
			if _, err := e.svc.UpdateReading(ctx, e.user, item.ID, p); !errors.As(err, &validation) {
				t.Errorf("%s: err = %v, want a ValidationError", name, err)
			}
		}
		after, err := e.st.Item(ctx, e.user, item.ID)
		if err != nil {
			t.Fatal(err)
		}
		if after.ChangeSeq != item.ChangeSeq || after.ReadStatus != "to_read" {
			t.Errorf("item %s at seq %d, want to_read at %d", after.ReadStatus, after.ChangeSeq, item.ChangeSeq)
		}
	})

	t.Run("a position is applied by the rules and logged without its value", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		got, err := e.svc.UpdateReading(ctx, e.user, item.ID, position(0.4321))
		if err != nil {
			t.Fatal(err)
		}
		if got.ReadStatus != "in_progress" || got.ReadProgress != 0.4321 || got.ReadProgressAt == nil {
			t.Errorf("item %s at %v, date %v; want in_progress at 0.4321 with a date", got.ReadStatus, got.ReadProgress, got.ReadProgressAt)
		}
		if !containsAll(e.logs.String(), `"msg":"update reading"`, item.ID) || containsAll(e.logs.String(), "0.4321") {
			t.Errorf("logs = %s, want an update reading line with the item id and no position", e.logs.String())
		}
	})

	t.Run("an unknown item is not found", func(t *testing.T) {
		e := newEnv(t)
		if _, err := e.svc.UpdateReading(ctx, e.user, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8Z", position(0.5)); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("err = %v, want ErrNotFound", err)
		}
	})
}
