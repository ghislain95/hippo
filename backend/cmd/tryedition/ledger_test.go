package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"strings"
	"syscall"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
)

// The ledger of the trial is the agreement of Ghislain: 0.50 $ at most, every run together, on
// 2026-12-16 (news-writing design D14), raised to 0.70 $ by Ghislain on 19 December 2026
// (dismiss-learns design D12).

func ledgerFile(dir string) string { return filepath.Join(dir, "hippo", "edition-trial.jsonl") }

func opened(t *testing.T, dir string) *ledger {
	t.Helper()
	l, err := openLedger(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = l.Close() })
	return l
}

// written makes a ledger of the lines in a new configuration folder.
func written(t *testing.T, content string) (dir string) {
	t.Helper()
	dir = t.TempDir()
	if err := os.MkdirAll(filepath.Dir(ledgerFile(dir)), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(ledgerFile(dir), []byte(content), 0o600); err != nil {
		t.Fatal(err)
	}
	return dir
}

func content(t *testing.T, dir string) string {
	t.Helper()
	raw, err := os.ReadFile(ledgerFile(dir))
	if err != nil {
		t.Fatal(err)
	}
	return string(raw)
}

func wantSpent(t *testing.T, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-9 {
		t.Errorf("spent %v, want %v", got, want)
	}
}

func mustReserve(t *testing.T, l *ledger, usd float64) int {
	t.Helper()
	call, err := l.reserve(usd)
	if err != nil {
		t.Fatal(err)
	}
	return call
}

func TestCap(t *testing.T) {
	t.Parallel()
	if capUSD != 0.70 {
		t.Errorf("the cap is %v, want the 0.70 $ Ghislain agreed to on 19 December 2026", capUSD)
	}
}

func TestLedger(t *testing.T) {
	t.Parallel()

	t.Run("a run cut between its two lines counts in full", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		l := opened(t, dir)
		first := mustReserve(t, l, 0.014)
		if err := l.settle(first, 0.004); err != nil {
			t.Fatal(err)
		}
		mustReserve(t, l, 0.015) // and the command is killed
		wantSpent(t, l.spent(), 0.019)
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, opened(t, dir).spent(), 0.019)
	})

	t.Run("two runs add up", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		for range 2 {
			l, err := openLedger(dir)
			if err != nil {
				t.Fatal(err)
			}
			call := mustReserve(t, l, 0.3)
			if err := l.settle(call, 0.3); err != nil {
				t.Fatal(err)
			}
			if err := l.Close(); err != nil {
				t.Fatal(err)
			}
		}
		l := opened(t, dir)
		wantSpent(t, l.spent(), 0.6)
		before := content(t, dir)
		if _, err := l.reserve(0.11); !errors.Is(err, errCap) {
			t.Errorf("reserve over the cap = %v, want errCap", err)
		}
		if content(t, dir) != before {
			t.Error("a refused call left a line")
		}
		mustReserve(t, l, 0.09)
	})

	t.Run("a refused request gives its money back, once", func(t *testing.T) {
		t.Parallel()
		l := opened(t, t.TempDir())
		call := mustReserve(t, l, 0.6)
		if l.fits(0.2) {
			t.Error("0.2 fits beside 0.6")
		}
		if err := l.settle(call, 0); err != nil {
			t.Fatal(err)
		}
		wantSpent(t, l.spent(), 0)
		if err := l.settle(call, 0); err == nil {
			t.Error("a call is settled twice")
		}
	})

	t.Run("a cost dearer than its bound counts as it is", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		l := opened(t, dir)
		if err := l.settle(mustReserve(t, l, 0.01), 0.71); err != nil {
			t.Fatal(err)
		}
		if _, err := l.reserve(0.0001); !errors.Is(err, errCap) {
			t.Errorf("reserve = %v, want errCap", err)
		}
	})

	t.Run("a cost that is none reserves nothing", func(t *testing.T) {
		t.Parallel()
		l := opened(t, t.TempDir())
		for _, usd := range []float64{0, -1, math.NaN(), math.Inf(1), math.Inf(-1)} {
			if _, err := l.reserve(usd); err == nil {
				t.Errorf("%v is reserved", usd)
			}
		}
		call := mustReserve(t, l, 0.1)
		for _, usd := range []float64{-1, math.NaN(), math.Inf(1)} {
			if err := l.settle(call, usd); err == nil {
				t.Errorf("a cost of %v is settled", usd)
			}
		}
		wantSpent(t, l.spent(), 0.1)
	})

	t.Run("an unreadable ledger is refused", func(t *testing.T) {
		t.Parallel()
		const sent, cost = `{"call":1,"at":"2026-12-16T05:00:00Z","highest_usd":0.01}` + "\n", `{"call":1,"at":"2026-12-16T05:00:09Z","cost_usd":0.004}` + "\n"
		l, err := openLedger(written(t, sent+cost))
		if err != nil {
			t.Fatalf("a whole ledger is refused: %v", err)
		}
		wantSpent(t, l.spent(), 0.004)
		_ = l.Close()
		for name, raw := range map[string]string{
			"a word":                "bonjour\n",
			"an empty line":         sent + "\n" + cost,
			"a line cut":            sent + cost[:20],
			"a last line not ended": sent + strings.TrimSuffix(cost, "\n"),
			"zeros":                 sent + strings.Repeat("\x00", 40),
			"an unknown member":     `{"call":1,"at":"2026-12-16T05:00:00Z","highest_usd":0.01,"note":"x"}` + "\n",
			"both costs":            `{"call":1,"at":"2026-12-16T05:00:00Z","highest_usd":0.01,"cost_usd":0}` + "\n",
			"no cost":               `{"call":1,"at":"2026-12-16T05:00:00Z"}` + "\n",
			"a negative cost":       sent + strings.Replace(cost, "0.004", "-0.4", 1),
			"a highest of zero":     strings.Replace(sent, "0.01", "0", 1),
			"a cost without call":   cost,
			"a cost given twice":    sent + cost + cost,
			"a call sent twice":     sent + sent,
			"a call missing":        strings.Replace(sent, `"call":1`, `"call":2`, 1),
		} {
			dir := written(t, raw)
			if l, err := openLedger(dir); err == nil {
				_ = l.Close()
				t.Errorf("%s: accepted", name)
			}
			if _, err := readSpent(dir); err == nil {
				t.Errorf("%s: accepted by a dry run", name)
			}
			if content(t, dir) != raw {
				t.Errorf("%s: the ledger changed", name)
			}
		}
	})

	t.Run("a ledger that cannot be opened is refused", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		if err := os.MkdirAll(ledgerFile(dir), 0o700); err != nil { // a folder in its place
			t.Fatal(err)
		}
		if _, err := openLedger(dir); err == nil {
			t.Error("accepted")
		}
		if _, err := readSpent(dir); err == nil {
			t.Error("accepted by a dry run")
		}
	})

	t.Run("a second run at once is refused", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		l := opened(t, dir)
		if _, err := openLedger(dir); !errors.Is(err, errBusy) {
			t.Errorf("second run = %v, want errBusy", err)
		}
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		opened(t, dir) // the lock ends with the run
	})

	t.Run("the lock ends with the run, even while a program just started holds the file", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		l := opened(t, dir)
		// Between its fork and its exec, a child has every file of its parent: so does this copy.
		child, err := syscall.Dup(int(l.file.Fd()))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = syscall.Close(child) })
		if err := l.Close(); err != nil {
			t.Fatal(err)
		}
		opened(t, dir)
	})

	t.Run("a dry run reads what is spent and leaves nothing", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		if spent, err := readSpent(dir); err != nil || spent != 0 {
			t.Errorf("spent %v, %v; want 0 before any run", spent, err)
		}
		if _, err := os.Stat(filepath.Dir(ledgerFile(dir))); !errors.Is(err, os.ErrNotExist) {
			t.Errorf("a dry run made the folder of the ledger: %v", err)
		}
		l := opened(t, dir)
		mustReserve(t, l, 0.1)
		_ = l.Close()
		spent, err := readSpent(dir)
		if err != nil {
			t.Fatal(err)
		}
		wantSpent(t, spent, 0.1)
	})
}

// callerFunc is an AI in the test itself.
type callerFunc func() (analysis.Result, error)

func (f callerFunc) Message(context.Context, io.ReadSeeker, int64) (analysis.Result, error) {
	return f()
}

func TestMeteredCaller(t *testing.T) {
	t.Parallel()
	const maxTokens = 10_000
	body := fmt.Sprintf(`{"model":"m","max_tokens":%d,"messages":[]}`, maxTokens)
	highest := newswriting.HighestCost(len(body), maxTokens)
	answered := analysis.Result{Usage: analysis.Usage{Input: 1000, Output: 100}}

	for _, tt := range []struct {
		name   string
		result analysis.Result
		err    error
		want   float64
	}{
		{"an answer costs its tokens", answered, nil, 0.00015},
		{"an answer without its tokens keeps its highest cost", analysis.Result{Usage: analysis.Usage{Output: 100}}, nil, highest},
		{"a refused request costs nothing", analysis.Result{}, &analysis.RejectedError{Status: 400}, 0},
		{"an error of the service keeps the highest cost", analysis.Result{}, &analysis.ServerError{Status: 529}, highest},
		{"a request without answer keeps its highest cost", analysis.Result{}, errors.New("cut"), highest},
		{"an unreadable answer keeps its highest cost", analysis.Result{}, analysis.ErrUnreadableAnswer, highest},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			l := opened(t, dir)
			caller := &meteredCaller{ledger: l, stop: func(err error) { t.Errorf("the run stops: %v", err) }, next: callerFunc(func() (analysis.Result, error) {
				// Before it leaves, the highest cost is in the file.
				if raw := content(t, dir); strings.Count(raw, "\n") != 1 || !strings.Contains(raw, "highest_usd") {
					t.Errorf("the ledger holds %q when the request leaves", raw)
				}
				return tt.result, tt.err
			})}
			_, err := caller.Message(t.Context(), strings.NewReader(body), int64(len(body)))
			if !errors.Is(err, tt.err) {
				t.Errorf("error %v, want %v", err, tt.err)
			}
			wantSpent(t, l.spent(), tt.want)
			_ = l.Close()
			wantSpent(t, opened(t, dir).spent(), tt.want)
		})
	}

	never := callerFunc(func() (analysis.Result, error) {
		t.Error("a request left")
		return answered, nil
	})
	// wantStopped checks that a request does not leave and that the run stops for want.
	wantStopped := func(t *testing.T, l *ledger, body string, want error) {
		t.Helper()
		var stopped error
		caller := &meteredCaller{ledger: l, next: never, stop: func(err error) { stopped = err }}
		_, err := caller.Message(t.Context(), strings.NewReader(body), int64(len(body)))
		if err == nil || stopped == nil || (want != nil && !errors.Is(stopped, want)) {
			t.Errorf("error %v, stopped by %v, want %v", err, stopped, want)
		}
	}

	t.Run("the cap stops before the send", func(t *testing.T) {
		t.Parallel()
		l := opened(t, t.TempDir())
		mustReserve(t, l, capUSD-highest/2)
		wantStopped(t, l, body, errCap)
	})

	t.Run("a ledger that cannot be written stops before the send", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		l := opened(t, dir)
		_ = l.file.Close()
		wantStopped(t, l, body, nil)
		// Even if the disk answers again: the file may end with a part of a line.
		again, err := os.OpenFile(ledgerFile(dir), os.O_RDWR|os.O_APPEND, 0o600)
		if err != nil {
			t.Fatal(err)
		}
		l.file = again
		wantStopped(t, l, body, nil)
		if raw := content(t, dir); raw != "" {
			t.Errorf("the ledger holds %q", raw)
		}
	})

	for name, change := range map[string]func(path string) error{
		"removed":  os.Remove,
		"replaced": func(path string) error { return errors.Join(os.Remove(path), os.WriteFile(path, nil, 0o600)) },
		"replaced by its copy": func(path string) error {
			raw, err := os.ReadFile(path)
			return errors.Join(err, os.WriteFile(path+".copy", raw, 0o600), os.Rename(path+".copy", path))
		},
		"emptied": func(path string) error { return os.Truncate(path, 0) },
		"moved with its folder": func(path string) error {
			return os.Rename(filepath.Dir(path), filepath.Dir(path)+"-old")
		},
	} {
		t.Run("a ledger "+name+" during the run stops before the send", func(t *testing.T) {
			t.Parallel()
			dir := t.TempDir()
			l := opened(t, dir)
			mustReserve(t, l, 0.1)
			if err := change(ledgerFile(dir)); err != nil {
				t.Fatal(err)
			}
			wantStopped(t, l, body, errMoved)
			wantStopped(t, l, body, errMoved)
		})
	}

	t.Run("a request whose cost has no bound does not leave", func(t *testing.T) {
		t.Parallel()
		l := opened(t, t.TempDir())
		for _, body := range []string{`{"model":"m"}`, `{"max_tokens":0}`, `{"max_tokens":-5}`, "bonjour"} {
			wantStopped(t, l, body, nil)
		}
	})

	t.Run("a stopped run sends nothing", func(t *testing.T) {
		t.Parallel()
		dir := t.TempDir()
		ctx, cancel := context.WithCancel(t.Context())
		cancel()
		caller := &meteredCaller{ledger: opened(t, dir), next: never, stop: func(error) {}}
		if _, err := caller.Message(ctx, strings.NewReader(body), int64(len(body))); !errors.Is(err, context.Canceled) || content(t, dir) != "" {
			t.Errorf("error %v, ledger %q", err, content(t, dir))
		}
	})

	t.Run("a cost that cannot be written stops the next send, and counts in full", func(t *testing.T) {
		t.Parallel()
		l := opened(t, t.TempDir())
		var stopped error
		caller := &meteredCaller{ledger: l, stop: func(err error) { stopped = err }, next: callerFunc(func() (analysis.Result, error) {
			_ = l.file.Close()
			return answered, nil
		})}
		if _, err := caller.Message(t.Context(), strings.NewReader(body), int64(len(body))); err != nil || stopped == nil {
			t.Errorf("error %v, stopped by %v; want the answer, and the run stopped", err, stopped)
		}
		wantSpent(t, l.spent(), highest)
		caller.next = never
		if _, err := caller.Message(t.Context(), strings.NewReader(body), int64(len(body))); err == nil {
			t.Error("another request is accepted")
		}
	})
}
