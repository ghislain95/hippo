package httpapi

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The parts of the export's transfer that its HTTP scenarios (export_transfer_test.go) reach
// only through real time: the deadlines, the reasons, and a client gone before the first byte.

func TestExportLimits(t *testing.T) {
	t.Parallel()
	if got := newExportLimits(0, 0); got != (exportLimits{idle: 2 * time.Minute, max: 2 * time.Hour}) {
		t.Errorf("defaults = %+v, want 2 minutes and 2 hours", got)
	}
	if got := newExportLimits(time.Second, time.Minute); got != (exportLimits{idle: time.Second, max: time.Minute}) {
		t.Errorf("limits = %+v, want the ones given", got)
	}
	if got := newExportLimits(0, 0).refresh(); got != time.Second {
		t.Errorf("refresh = %v, want once a second", got)
	}
	if got := newExportLimits(200*time.Millisecond, time.Minute).refresh(); got != 50*time.Millisecond {
		t.Errorf("refresh = %v, want a quarter of a short idle time", got)
	}
}

func TestBoundTransfersExport(t *testing.T) {
	t.Parallel()
	logger := slog.New(slog.NewJSONHandler(io.Discard, nil))
	limits := exportLimits{idle: 2 * time.Minute, max: 2 * time.Hour}
	serve := func(method string) (*deadlineRecorder, time.Time, time.Time) {
		r := httptest.NewRequest(method, "/api/export", nil)
		r.Pattern = exportPattern
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder()}
		var seen time.Time
		before := time.Now()
		boundTransfers(logger, limits)(http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
			seen = exportStart(r.Context())
		})).ServeHTTP(w, r)
		return w, before, seen
	}

	t.Run("an export reads until its maximum and writes within its idle time", func(t *testing.T) {
		w, before, start := serve(http.MethodGet)
		if start.Before(before) || start.After(time.Now()) {
			t.Fatalf("start = %v, want the time of the request", start)
		}
		if !w.read.Equal(start.Add(limits.max)) || !w.write.Equal(start.Add(limits.idle)) {
			t.Errorf("deadlines = %v, %v; want %v and %v", w.read, w.write, start.Add(limits.max), start.Add(limits.idle))
		}
	})

	t.Run("a HEAD of the export keeps the server's timeouts", func(t *testing.T) {
		w, _, _ := serve(http.MethodHead)
		if !w.read.IsZero() || !w.write.IsZero() {
			t.Errorf("deadlines = %v, %v; want the server's", w.read, w.write)
		}
	})
}

func TestDeadlineWriter(t *testing.T) {
	t.Parallel()
	start := time.Date(2026, 12, 7, 10, 0, 0, 0, time.UTC)
	limits := exportLimits{idle: 2 * time.Minute, max: 2 * time.Hour}
	newWriter := func() (*deadlineWriter, *deadlineRecorder, *time.Time) {
		rec := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder()}
		now := start
		return &deadlineWriter{
			w: rec, controller: http.NewResponseController(rec), start: start, limits: limits, now: func() time.Time { return now },
		}, rec, &now
	}
	write := func(t *testing.T, w *deadlineWriter) {
		t.Helper()
		if _, err := w.Write([]byte("x")); err != nil {
			t.Fatalf("Write: %v", err)
		}
	}

	t.Run("a write moves the deadline to the idle time from now", func(t *testing.T) {
		w, rec, now := newWriter()
		*now = start.Add(10 * time.Second)
		write(t, w)
		if want := now.Add(limits.idle); !rec.write.Equal(want) {
			t.Errorf("deadline = %v, want %v", rec.write, want)
		}
	})

	t.Run("the deadline moves at most once a second", func(t *testing.T) {
		w, rec, now := newWriter()
		write(t, w)
		first := rec.write
		*now = now.Add(999 * time.Millisecond)
		write(t, w)
		if !rec.write.Equal(first) {
			t.Errorf("deadline moved to %v within a second", rec.write)
		}
		*now = now.Add(time.Millisecond)
		write(t, w)
		if want := now.Add(limits.idle); !rec.write.Equal(want) {
			t.Errorf("deadline = %v, want %v after a second", rec.write, want)
		}
	})

	t.Run("the deadline never passes the maximum", func(t *testing.T) {
		w, rec, now := newWriter()
		*now = start.Add(limits.max - time.Minute)
		write(t, w)
		if want := start.Add(limits.max); !rec.write.Equal(want) {
			t.Errorf("deadline = %v, want the maximum %v", rec.write, want)
		}
	})

	t.Run("a write after the maximum fails at once", func(t *testing.T) {
		w, rec, now := newWriter()
		*now = start.Add(limits.max)
		if n, err := w.Write([]byte("x")); n != 0 || !errors.Is(err, errExportMaxDuration) {
			t.Errorf("Write = %d, %v; want errExportMaxDuration", n, err)
		}
		if rec.Body.Len() != 0 {
			t.Errorf("%d bytes written after the maximum", rec.Body.Len())
		}
	})
}

func TestAbortReason(t *testing.T) {
	t.Parallel()
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()
	live := context.Background()
	timeout := &net.OpError{Op: "write", Net: "tcp", Err: os.ErrDeadlineExceeded}
	for _, c := range []struct {
		name    string
		ctx     context.Context
		err     error
		pastMax bool
		want    string
	}{
		{"the maximum passed", cancelled, context.Canceled, true, reasonMaxDuration},
		{"a write after the maximum", live, fmt.Errorf("write item x: %w", errExportMaxDuration), false, reasonMaxDuration},
		{"a write past the idle time", cancelled, fmt.Errorf("copy image x: %w", timeout), false, reasonWriteTimeout},
		{"a cancelled context", cancelled, context.Canceled, false, reasonClientGone},
		{"a broken pipe", live, fmt.Errorf("write item x: %w", syscall.EPIPE), false, reasonClientGone},
		{"a reset connection", live, fmt.Errorf("write item x: %w", syscall.ECONNRESET), false, reasonClientGone},
		{"any error once the client is gone", cancelled, errors.New("next page: sql: database is closed"), false, reasonClientGone},
		{"an unreadable image", live, errors.New("copy image x: read: is a directory"), false, reasonFailed},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := abortReason(c.ctx, c.err, c.pastMax); got != c.want {
				t.Errorf("abortReason = %s, want %s", got, c.want)
			}
		})
	}
}

// TestExportClientGoneBeforeTheFirstByte checks that an export whose client went away while it
// was prepared logs it at info, as client_gone, and aborts the connection: no handler failed at
// error, no answer written.
func TestExportClientGoneBeforeTheFirstByte(t *testing.T) {
	t.Parallel()
	st := storetest.Open(t)
	userID, err := st.CreateUser(context.Background(), "owner", "hash-owner")
	if err != nil {
		t.Fatal(err)
	}
	var logs bytes.Buffer
	h := &handlers{
		export: export.NewService(st, nil, export.Config{}), exportLimits: newExportLimits(0, 0),
		logger: slog.New(slog.NewJSONHandler(&logs, nil)),
	}
	ctx, cancel := context.WithCancel(auth.WithUserID(context.Background(), userID))
	cancel()
	resp, err := h.ExportArchive(ctx, ExportArchiveRequestObject{})
	if err != nil {
		t.Fatalf("ExportArchive = %v, want an answer that aborts", err)
	}
	rec := httptest.NewRecorder()
	rec.Header().Set(requestIDHeader, "0123456789abcdef")
	func() {
		defer func() {
			if recovered := recover(); recovered != http.ErrAbortHandler { //nolint:errorlint // the very value net/http compares
				t.Errorf("recovered %v, want http.ErrAbortHandler", recovered)
			}
		}()
		_ = resp.VisitExportArchiveResponse(rec)
	}()
	if rec.Body.Len() != 0 || rec.Header().Get("Content-Type") != "" {
		t.Errorf("answer written: %q %q", rec.Header().Get("Content-Type"), rec.Body.String())
	}
	line := logs.String()
	for _, want := range []string{`"level":"INFO"`, `"msg":"export aborted"`, `"reason":"client_gone"`, `"request_id":"0123456789abcdef"`} {
		if !strings.Contains(line, want) {
			t.Errorf("log %s lacks %s", line, want)
		}
	}
}
