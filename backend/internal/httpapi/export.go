package httpapi

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"syscall"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/export"
)

// The deadlines of an export (markdown-export design D9): a transfer goes on as long as the
// client accepts bytes, up to the maximum.
const (
	defaultExportIdleTimeout = 2 * time.Minute
	defaultExportMaxDuration = 2 * time.Hour
	// exportDeadlineRefresh bounds how often deadlineWriter moves the write deadline.
	exportDeadlineRefresh = time.Second
	// exportBuffer is the buffer between the zip writer and the response.
	exportBuffer = 32 << 10
)

// The reasons of an aborted export, logged (markdown-export design D9, D15).
const (
	reasonClientGone   = "client_gone"
	reasonWriteTimeout = "write_timeout"
	reasonMaxDuration  = "max_duration"
	reasonFailed       = "failed"
)

// errExportMaxDuration is the write of an export after its maximum duration.
var errExportMaxDuration = errors.New("export: maximum duration reached")

// exportLimits are the idle time and the maximum duration of an export.
type exportLimits struct {
	idle, max time.Duration
}

// newExportLimits returns the limits of an export; zero means the default.
func newExportLimits(idle, maxDuration time.Duration) exportLimits {
	if idle <= 0 {
		idle = defaultExportIdleTimeout
	}
	if maxDuration <= 0 {
		maxDuration = defaultExportMaxDuration
	}
	return exportLimits{idle: idle, max: maxDuration}
}

// refresh is how often the write deadline moves: once a second, or more often under a short
// idle time (tests), so that a deadline never lags more than a quarter of it.
func (l exportLimits) refresh() time.Duration {
	return min(exportDeadlineRefresh, l.idle/4)
}

type exportStartKey struct{}

// startExport sets the deadlines of an export (markdown-export design D9) and puts its start in
// the request context. The read deadline goes to the maximum: once it passes, net/http cancels
// the request context, and a client that goes away still cancels it (the background read sees
// EOF). The write deadline goes to the idle time; deadlineWriter then moves it as bytes flow. A
// writer that cannot (http.ErrNotSupported) keeps the server's timeouts; this is logged.
func startExport(w http.ResponseWriter, r *http.Request, logger *slog.Logger, limits exportLimits) *http.Request {
	start := time.Now()
	controller := http.NewResponseController(w)
	if err := controller.SetReadDeadline(start.Add(limits.max)); err != nil {
		logger.WarnContext(r.Context(), "extend read deadline", slog.String("error", err.Error()))
	}
	if err := controller.SetWriteDeadline(start.Add(limits.idle)); err != nil {
		logger.WarnContext(r.Context(), "extend write deadline", slog.String("error", err.Error()))
	}
	return r.WithContext(context.WithValue(r.Context(), exportStartKey{}, start))
}

// exportStart returns the start of the export of ctx, or now outside boundTransfers.
func exportStart(ctx context.Context) time.Time {
	if start, ok := ctx.Value(exportStartKey{}).(time.Time); ok {
		return start
	}
	return time.Now()
}

// ExportArchive streams the Markdown export of the user's live items (GET /api/export, E4-10,
// RG-91). The archive is prepared here, so that a failure before its first byte answers a 500
// problem; it is then written by exportResponse straight to the response.
func (h *handlers) ExportArchive(ctx context.Context, _ ExportArchiveRequestObject) (ExportArchiveResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("export archive: no authenticated user")
	}
	if h.export == nil {
		return nil, errors.New("export archive: no export wired")
	}
	start := exportStart(ctx)
	run, err := h.export.Prepare(ctx, userID)
	if err != nil && ctx.Err() != nil {
		// The client went away before the first byte: nothing failed and nobody reads an answer.
		return exportGone{ctx: ctx, start: start, limits: h.exportLimits, cause: err, logger: h.logger}, nil //nolint:nilerr // logged and aborted by exportGone, not a 500
	}
	if err != nil {
		return nil, fmt.Errorf("export archive: %w", err)
	}
	return exportResponse{run: run, ctx: ctx, start: start, limits: h.exportLimits, logger: h.logger}, nil
}

// setExportHeaders sets the headers of the archive the contract declares, for GET and HEAD.
func setExportHeaders(header http.Header, archiveName string) {
	header.Set("Content-Type", "application/zip")
	header.Set("Content-Disposition", `attachment; filename="`+archiveName+`"`)
	header.Set("Cache-Control", "no-store")
}

// exportResponse writes the archive of a prepared export to the response (markdown-export design
// D8). The generated 200 response would return a copy error after the status, which the server
// would answer with a problem appended to the zip: this one aborts the connection instead.
type exportResponse struct {
	run    *export.Run
	ctx    context.Context // the request's: cancelled when the client goes away
	start  time.Time
	limits exportLimits
	logger *slog.Logger
}

// VisitExportArchiveResponse sends the headers and the 200 at once, then the archive as it is
// written. A failure after the status logs export aborted and panics with
// http.ErrAbortHandler: the client gets a transfer error, never an archive that looks complete.
func (resp exportResponse) VisitExportArchiveResponse(w http.ResponseWriter) error {
	setExportHeaders(w.Header(), resp.run.ArchiveName())
	requestID := w.Header().Get(requestIDHeader)
	w.WriteHeader(http.StatusOK)
	controller := http.NewResponseController(w)
	writer := &deadlineWriter{w: w, controller: controller, start: resp.start, limits: resp.limits, now: time.Now}
	buffered := bufio.NewWriterSize(writer, exportBuffer)
	var summary export.Summary
	err := controller.Flush()
	if err == nil {
		summary, err = resp.run.Write(resp.ctx, buffered)
	}
	if err == nil {
		err = buffered.Flush()
	}
	if err == nil {
		err = controller.Flush()
	}
	duration := time.Since(resp.start)
	if err != nil {
		reason := abortReason(resp.ctx, err, duration >= resp.limits.max)
		logAborted(resp.ctx, resp.logger, requestID, reason, summary, duration, err)
		panic(http.ErrAbortHandler)
	}
	resp.logger.InfoContext(resp.ctx, "export finished",
		slog.String("request_id", requestID),
		slog.Int("items", summary.Items),
		slog.Int("images", summary.Images),
		slog.Int("skipped_items", summary.SkippedItems),
		slog.Int("missing_images", summary.MissingImages),
		slog.Int64("bytes", summary.Bytes),
		slog.Duration("duration", duration),
	)
	return nil
}

// exportGone is the answer to an export whose context ended while it was prepared, the client
// gone (or, past the maximum, its read deadline): it logs the abort and closes the connection,
// writing nothing.
type exportGone struct {
	ctx    context.Context
	start  time.Time
	limits exportLimits
	cause  error
	logger *slog.Logger
}

func (gone exportGone) VisitExportArchiveResponse(w http.ResponseWriter) error {
	duration := time.Since(gone.start)
	reason := abortReason(gone.ctx, gone.cause, duration >= gone.limits.max)
	logAborted(gone.ctx, gone.logger, w.Header().Get(requestIDHeader), reason, export.Summary{}, duration, gone.cause)
	panic(http.ErrAbortHandler)
}

// abortReason names why an export stopped (markdown-export design D9): its maximum duration
// passed, a write waited longer than the idle time, the client went away, or anything else.
// The maximum comes first, as its read deadline also cancels the request context.
func abortReason(ctx context.Context, err error, pastMax bool) string {
	switch {
	case pastMax || errors.Is(err, errExportMaxDuration):
		return reasonMaxDuration
	case errors.Is(err, os.ErrDeadlineExceeded):
		return reasonWriteTimeout
	case errors.Is(err, context.Canceled), errors.Is(err, syscall.EPIPE), errors.Is(err, syscall.ECONNRESET), ctx.Err() != nil:
		return reasonClientGone
	default:
		return reasonFailed
	}
}

// logAborted writes the line of an aborted export: ids, counts, duration, the reason and the
// error, which names ids only (markdown-export design D15). A client that went away is the
// client's choice, logged at info; a deadline at warn; a failure at error.
func logAborted(ctx context.Context, logger *slog.Logger, requestID, reason string, summary export.Summary, duration time.Duration, err error) {
	level := slog.LevelError
	switch reason {
	case reasonClientGone:
		level = slog.LevelInfo
	case reasonWriteTimeout, reasonMaxDuration:
		level = slog.LevelWarn
	}
	logger.LogAttrs(ctx, level, "export aborted",
		slog.String("request_id", requestID),
		slog.String("reason", reason),
		slog.Int("items", summary.Items),
		slog.Int("images", summary.Images),
		slog.Int64("bytes", summary.Bytes),
		slog.Duration("duration", duration),
		slog.String("error", err.Error()),
	)
}

// deadlineWriter writes an export to the response, moving the write deadline to the idle time
// from now before a write, at most once per refresh, and never past the maximum duration
// (markdown-export design D9). Once the maximum has passed, it fails at once.
type deadlineWriter struct {
	w          io.Writer
	controller *http.ResponseController
	start      time.Time
	limits     exportLimits
	now        func() time.Time
	moved      time.Time // when the deadline last moved
}

func (d *deadlineWriter) Write(p []byte) (int, error) {
	now := d.now()
	end := d.start.Add(d.limits.max)
	if !now.Before(end) {
		return 0, errExportMaxDuration
	}
	if d.moved.IsZero() || now.Sub(d.moved) >= d.limits.refresh() {
		deadline := now.Add(d.limits.idle)
		if deadline.After(end) {
			deadline = end
		}
		// A writer without deadlines (http.ErrNotSupported: a recorder, a wrapper that hides
		// them) keeps the server's WriteTimeout, which startExport already logged; only a real
		// failure to set it, on a closed connection, stops the export.
		if err := d.controller.SetWriteDeadline(deadline); err != nil && !errors.Is(err, http.ErrNotSupported) {
			return 0, fmt.Errorf("move write deadline: %w", err)
		}
		d.moved = now
	}
	return d.w.Write(p)
}

// headExport answers a HEAD of the export with 200 and the headers of the archive, without
// preparing it (markdown-export design D10): GET /api/export also matches HEAD, and net/http
// would discard the body of a whole export.
func headExport(exporter Exporter) MiddlewareFunc {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodHead || r.Pattern != exportPattern || exporter == nil {
				next.ServeHTTP(w, r)
				return
			}
			setExportHeaders(w.Header(), exporter.ArchiveName())
			w.WriteHeader(http.StatusOK)
		})
	}
}
