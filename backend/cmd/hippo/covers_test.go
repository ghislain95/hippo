package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"testing/iotest"
	"time"

	"github.com/oklog/ulid/v2"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/schedule/scheduletest"
)

// The covers in the service (RG-147, item-covers design D6, D7): their files in the assets folder, and
// the time of their nights. What a night does is in internal/extraction.

func TestCoverFiles(t *testing.T) {
	open := func(t *testing.T) (coverFiles, map[string]string) {
		t.Helper()
		env := map[string]string{"DATA_DIR": t.TempDir()}
		assets, err := openAssets(filepath.Join(env["DATA_DIR"], "assets"), slog.New(slog.DiscardHandler))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = assets.Close() })
		return coverFiles{assets}, env
	}
	user, id := ulid.Make().String(), ulid.Make().String()

	t.Run("a cover is kept beside the images, then removed", func(t *testing.T) {
		files, env := open(t)
		path, err := files.Keep(t.Context(), user, id, strings.NewReader("octets"))
		if want := user + "/" + id + ".jpg"; err != nil || path != want {
			t.Fatalf("Keep = %q, %v; want %q", path, err, want)
		}
		raw, err := os.ReadFile(filepath.Join(env["DATA_DIR"], "assets", filepath.FromSlash(path)))
		if err != nil || string(raw) != "octets" {
			t.Errorf("the file holds %q, %v", raw, err)
		}
		if found := assetFiles(t, env); len(found) != 1 {
			t.Errorf("files %v, want the cover alone", found)
		}
		if err := files.Remove(path); err != nil {
			t.Fatal(err)
		}
		if found := assetFiles(t, env); len(found) != 0 {
			t.Errorf("files %v after the removal, want none", found)
		}
	})

	t.Run("a captured image is opened, and a missing one named by no error", func(t *testing.T) {
		files, _ := open(t)
		path, err := files.Keep(t.Context(), user, id, strings.NewReader("octets"))
		if err != nil {
			t.Fatal(err)
		}
		image, err := files.Open(path)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = image.Close() }()
		if raw, err := io.ReadAll(image); err != nil || string(raw) != "octets" {
			t.Errorf("the file holds %q, %v", raw, err)
		}
		if _, err := files.Open(user + "/missing.jpg"); err == nil || strings.Contains(err.Error(), user) || strings.Contains(err.Error(), "missing") {
			t.Errorf("Open of a missing file = %v, want an error that names nothing", err)
		}
	})

	t.Run("a cover that cannot be written leaves nothing", func(t *testing.T) {
		files, env := open(t)
		failure := errors.New("input/output error")
		if path, err := files.Keep(t.Context(), user, id, io.MultiReader(strings.NewReader("oct"), iotest.ErrReader(failure))); !errors.Is(err, failure) || path != "" {
			t.Errorf("Keep = %q, %v; want the failure", path, err)
		}
		if found := assetFiles(t, env); len(found) != 0 {
			t.Errorf("files %v, want none", found)
		}
	})
}

func TestNightlyCovers(t *testing.T) {
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	utc := func(year int, month time.Month, day, hour, minute int) time.Time {
		return time.Date(year, month, day, hour, minute, 0, 0, time.UTC)
	}
	for _, c := range []struct {
		name            string
		now, want, next time.Time
	}{
		{"a quarter past two in Paris, in winter", utc(2026, 12, 22, 12, 0), utc(2026, 12, 23, 1, 15), utc(2026, 12, 24, 1, 15)},
		{"a quarter past two in Paris, in summer", utc(2026, 7, 1, 12, 0), utc(2026, 7, 2, 0, 15), utc(2026, 7, 3, 0, 15)},
		// 28 March 2027 has no 2:15: the clocks go from 2:00 to 3:00.
		{"at three, once, the night of the spring change", utc(2027, 3, 27, 12, 0), utc(2027, 3, 28, 1, 0), utc(2027, 3, 29, 0, 15)},
		// 31 October 2027 has two, at 0:15 and 1:15 UTC.
		{"at the first of the two, once, the night of the autumn change", utc(2027, 10, 30, 12, 0), utc(2027, 10, 31, 0, 15), utc(2027, 11, 1, 1, 15)},
	} {
		t.Run(c.name, func(t *testing.T) {
			clock, nights := scheduletest.NewClock(c.now), atomic.Int64{}
			stop := startCovers(context.Background(), paris, clock, slog.New(slog.DiscardHandler), func() { nights.Add(1) })
			defer stop()
			if deadline := clock.Wait(t); !deadline.Equal(c.want) {
				t.Fatalf("the first night is at %s, want %s", deadline, c.want)
			}
			if clock.Set(c.want.Add(-time.Second)) || nights.Load() != 0 {
				t.Fatal("the night started before its time")
			}
			clock.Set(c.want)
			if next := clock.Wait(t); !next.Equal(c.next) {
				t.Errorf("the next night is at %s, want %s", next, c.next)
			}
			if n := nights.Load(); n != 1 {
				t.Errorf("%d nights, want one", n)
			}
		})
	}

	t.Run("a missed night is not caught up, and a stop ends the schedule", func(t *testing.T) {
		clock, nights := scheduletest.NewClock(utc(2026, 12, 22, 12, 0)), atomic.Int64{}
		stop := startCovers(context.Background(), paris, clock, slog.New(slog.DiscardHandler), func() { nights.Add(1) })
		clock.Wait(t)
		clock.Set(utc(2026, 12, 23, 9, 0)) // the NAS slept until the morning
		if next, want := clock.Wait(t), utc(2026, 12, 24, 1, 15); !next.Equal(want) {
			t.Errorf("the next night is at %s, want %s", next, want)
		}
		stop()
		if n := nights.Load(); n != 0 {
			t.Errorf("%d nights, want none", n)
		}
	})
}
