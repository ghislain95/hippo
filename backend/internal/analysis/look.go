package analysis

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file reads the screen of a public reel just before its analysis (RG-107, reel-images design
// D2, D4, D5, D7, D8), in the step of its reel (reel.go): one frame per second of its video, decoded
// in a bounded child; if more than 16, the choice of the model on their sheets; then the reading of
// the frames chosen, or of the cover alone. Each call reserves its highest cost and reads the privacy
// of the item in the same transaction. Only the text is kept; the pictures live in files without name
// and are gone when the step returns.

// Classes of a screen that ends without being read, besides those of reel.go (D14).
const (
	grabReason   = "grab_"
	coverReason  = "cover_"
	reasonEmpty  = "read_empty"
	reasonStatus = "_status"
	reasonLost   = "_no_answer"
	reasonUnread = "_unreadable"
	reasonStore  = "storage_unavailable"
)

// roomChecker is a TempFiles that tells whether the volume holds size bytes more (extraction.TempDir).
type roomChecker interface {
	CheckRoom(size uint64) error
}

// seenReel is the reading of the screen of one reel, and its log line: ids, classes, counts, sizes,
// durations, tokens and cost, never an address, the id of the reel, a text, the reasons the model
// gives for its choice nor a message of the service (RG-90, ADR-0027).
type seenReel struct {
	userID, itemID string
	// outcome is the screen outcome of the item, or why none was written.
	outcome, reason           string
	status                    int
	frames, sheets, chosen    int
	fallback, partial, cut    bool
	decodeMS                  int64
	peakBytes                 uint64
	inputTokens, outputTokens int64
	costUSD                   float64
	// answered tells that the reading answered: read, cover or blank.
	answered bool
	level    slog.Level
	start    time.Time
	err      error // of the store: it names ids at most
}

// left is the time that remains in the bound of the reel of s.
func (r *reelPass) left(s *seenReel) time.Duration {
	return s.start.Add(r.p.cfg.Reels.ReelTimeout).Sub(r.p.cfg.Now())
}

// look reads the screen of video: privacy (reading 3), the frames, the choice when there are more
// than MaxReadFrames, then the reading.
func (r *reelPass) look(ctx context.Context, s *seenReel, video *os.File) {
	cfg := r.p.cfg.Reels
	if err := r.mayAsk(ctx, s.userID, s.itemID); err != nil {
		r.refusedScreen(ctx, s, err)
		return
	}
	grabFor := min(cfg.GrabTimeout, r.left(s)-cfg.ReadTimeout)
	if grabFor <= 0 {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonNoTimeLeft)
		return
	}
	if room, ok := r.p.cfg.Temp.(roomChecker); ok {
		if err := room.CheckRoom(framegrab.MaxFramesBytes + framegrab.MaxSheetsBytes); err != nil {
			r.writeScreen(ctx, s, store.ScreenUnavailable, grabReason+reasonStore)
			return
		}
	}
	grabbing, cancel := context.WithTimeout(ctx, grabFor)
	began := time.Now()
	grabbed, err := cfg.Frames.Grab(grabbing, video)
	cancel()
	defer func() { _ = grabbed.Close() }() // without name: nothing is left of the pictures
	s.decodeMS, s.peakBytes, s.partial = time.Since(began).Milliseconds(), grabbed.PeakBytes, grabbed.Partial
	switch {
	case ctx.Err() != nil:
		r.stoppedScreen(s)
		return
	case errors.Is(err, framegrab.ErrStopped): // its time is over
		r.writeScreen(ctx, s, store.ScreenUnreadable, grabReason+framegrab.ReasonTimeout)
		return
	case errors.Is(err, framegrab.ErrUnavailable):
		r.writeScreen(ctx, s, store.ScreenUnavailable, grabReason+"unavailable")
		return
	case err != nil:
		r.writeScreen(ctx, s, store.ScreenUnavailable, grabReason+reasonStore)
		return
	case grabbed.Reason == framegrab.ReasonTooLong:
		r.writeScreen(ctx, s, store.ScreenTooLong, grabReason+grabbed.Reason)
		return
	case grabbed.Reason != framegrab.ReasonOK || len(grabbed.Frames) == 0:
		r.writeScreen(ctx, s, store.ScreenUnreadable, grabReason+grabbed.Reason)
		return
	}
	s.frames, s.sheets = len(grabbed.Frames), grabbed.Sheets

	chosen, ok := r.choose(ctx, s, &grabbed)
	if !ok {
		return
	}
	frames := make([]framegrab.Picture, 0, len(chosen))
	for _, i := range chosen {
		frame, err := grabbed.Frame(i)
		if err != nil { // the child wrote what it should not have
			r.writeScreen(ctx, s, store.ScreenUnreadable, grabReason+framegrab.ReasonFailed)
			return
		}
		frames = append(frames, frame)
	}
	s.chosen = len(frames)
	if answer, ok := r.callScreen(ctx, s, readCall(cfg.Prompts, frames), cfg.ReadTimeout); ok {
		r.writeReading(ctx, s, answer, store.ScreenRead)
	}
}

// choose returns the indexes of the frames of grabbed to read: all of them up to MaxReadFrames, else
// those the model chose on the sheets. ok is false when the screen ended there.
func (r *reelPass) choose(ctx context.Context, s *seenReel, grabbed *framegrab.Result) (chosen []int, ok bool) {
	cfg := r.p.cfg.Reels
	if len(grabbed.Frames) <= MaxReadFrames {
		return evenlySpaced(len(grabbed.Frames), MaxReadFrames), true
	}
	sheets := make([]framegrab.Picture, 0, grabbed.Sheets)
	for i := range grabbed.Sheets {
		sheet, err := grabbed.Sheet(i)
		if err != nil {
			r.writeScreen(ctx, s, store.ScreenUnreadable, grabReason+framegrab.ReasonFailed)
			return nil, false
		}
		sheets = append(sheets, sheet)
	}
	// A choice without the time of its reading would be paid for nothing.
	if r.left(s) < cfg.ChooseTimeout+cfg.ReadTimeout {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonNoTimeLeft)
		return nil, false
	}
	answer, ok := r.callScreen(ctx, s, chooseCall(cfg.Prompts, sheets), cfg.ChooseTimeout)
	if !ok {
		return nil, false
	}
	seconds := make([]int, len(grabbed.Frames))
	for i, f := range grabbed.Frames {
		seconds[i] = f.Second
	}
	chosen, s.fallback = chosenFrames(answer.Text, seconds)
	return chosen, true
}

// lookAtCover reads the cover of a reel without video (design D3): privacy (reading 2), its download,
// its copy, then its reading alone.
func (r *reelPass) lookAtCover(ctx context.Context, s *seenReel, found extraction.ReelVideo) {
	cfg := r.p.cfg.Reels
	if err := r.mayAsk(ctx, s.userID, s.itemID); err != nil {
		r.refusedScreen(ctx, s, err)
		return
	}
	cover, err := cfg.Reels.Cover(ctx, found)
	var failure *extraction.ReelError
	switch {
	case ctx.Err() != nil:
		if cover != nil {
			_ = cover.Close()
		}
		r.stoppedScreen(s)
		return
	case errors.As(err, &failure):
		s.status = failure.Status
		r.instagramDown = r.instagramDown || failure.LeftAlone
		outcome := store.ScreenUnavailable
		if failure.Outcome == store.VoiceTooLarge {
			outcome = store.ScreenUnreadable
		}
		r.writeScreen(ctx, s, outcome, failure.Reason)
		return
	case err != nil:
		r.writeScreen(ctx, s, store.ScreenUnavailable, coverReason+reasonStore)
		return
	}
	defer func() { _ = cover.Close() }() // without name: nothing is left of it
	out, copied, err := r.p.cfg.Temp.NewFile()
	if err != nil {
		r.writeScreen(ctx, s, store.ScreenUnavailable, coverReason+reasonStore)
		return
	}
	defer closeFiles(out, copied)
	copyFor := r.left(s) - cfg.ReadTimeout
	if copyFor <= 0 {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonNoTimeLeft)
		return
	}
	copying, cancel := context.WithTimeout(ctx, copyFor)
	result, err := cfg.Covers.Copy(copying, cover, out)
	cancel()
	switch {
	case ctx.Err() != nil:
		r.stoppedScreen(s)
		return
	case errors.Is(err, imagecopy.ErrStopped):
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonNoTimeLeft)
		return
	case err != nil:
		r.writeScreen(ctx, s, store.ScreenUnavailable, coverReason+"copier_unavailable")
		return
	case result.Reason != imagecopy.ReasonOK:
		r.writeScreen(ctx, s, store.ScreenUnreadable, coverReason+result.Reason)
		return
	}
	s.chosen = 1
	if answer, ok := r.callScreen(ctx, s, coverCall(cfg.Prompts, coverPicture(copied, result)), cfg.ReadTimeout); ok {
		r.writeReading(ctx, s, answer, store.ScreenCover)
	}
}

// callScreen sends call once, when its whole time remains: its body written to a file without name,
// its highest cost reserved with the last reading of the item (reading 4 or 5), then its answer
// settled at its real cost. ok is false when the screen ended there, s then saying why (design D4).
func (r *reelPass) callScreen(ctx context.Context, s *seenReel, call screenCall, timeout time.Duration) (answer Result, ok bool) {
	p := r.p
	if r.left(s) < timeout {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonNoTimeLeft)
		return Result{}, false
	}
	w, body, err := p.cfg.Temp.NewFile()
	if err != nil {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonStore)
		return Result{}, false
	}
	defer closeFiles(w, body)
	if err := writeScreenBody(w, p.cfg.Model, p.cfg.Reels.Prompts.System, call); err != nil {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonStore)
		return Result{}, false
	}
	info, err := w.Stat()
	if err != nil {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonStore)
		return Result{}, false
	}
	size := info.Size()

	// The last reading of the item, in the transaction that lets its pictures leave (RG-12, RG-81).
	highest := call.highestCost(p.cfg.Prices)
	now := p.cfg.Now()
	from, to := schedule.MonthBounds(now, p.cfg.Location)
	id, err := p.cfg.Store.ReserveScreenCall(ctx, s.userID, store.NewScreenCall{
		ItemID: s.itemID, Step: call.step, Model: p.cfg.Model, MaxCostUSD: highest, SentAt: now,
	}, store.SpendLimits{From: from, To: to, BudgetUSD: p.cfg.BudgetUSD})
	if errors.Is(err, store.ErrScreenBudget) {
		r.writeScreen(ctx, s, store.ScreenBudget, outcomeBudget)
		return Result{}, false
	}
	if err != nil {
		r.refusedScreen(ctx, s, err)
		return Result{}, false
	}
	s.costUSD += highest

	calling, cancel := context.WithTimeout(ctx, timeout)
	answer, err = p.cfg.Analyzer.Message(calling, io.NewSectionReader(body, 0, size), size)
	cancel()
	if err == nil {
		spent := min(CallCost(answer.Usage, p.cfg.Prices), highest)
		s.inputTokens += answer.Usage.Input
		s.outputTokens += answer.Usage.Output
		return answer, r.settleScreen(ctx, s, id, highest, store.ScreenUsage{
			InputTokens: answer.Usage.Input, OutputTokens: answer.Usage.Output, CostUSD: spent,
		})
	}
	var (
		rejected *RejectedError
		server   *ServerError
	)
	switch {
	case ctx.Err() != nil || p.life.Err() != nil: // a stop: the call keeps its highest cost, the item its place
		r.stoppedScreen(s)
	case errors.As(err, &rejected) && isRequestFault(err):
		// A picture refused: this reel only, and nothing billed.
		s.status = rejected.Status
		if r.settleScreen(ctx, s, id, highest, store.ScreenUsage{}) {
			r.writeScreen(ctx, s, store.ScreenUnreadable, call.step+reasonStatus)
		}
	case errors.As(err, &rejected):
		// The key, the credit, a rate limit, the model: it holds for the next reels too. Nothing billed.
		s.status, r.screenDown = rejected.Status, true
		if r.settleScreen(ctx, s, id, highest, store.ScreenUsage{}) {
			r.writeScreen(ctx, s, store.ScreenUnavailable, call.step+reasonStatus)
		}
	case errors.As(err, &server):
		// It may have been billed: its highest cost stays, and it is never sent again.
		s.status, r.screenDown = server.Status, true
		r.writeScreen(ctx, s, store.ScreenUnavailable, call.step+reasonStatus)
	case errors.Is(err, ErrUnreadableAnswer):
		r.screenDown = true
		r.writeScreen(ctx, s, store.ScreenUnavailable, call.step+reasonUnread)
	default: // no answer in its whole time, a connection refused or cut
		r.screenDown = true
		r.writeScreen(ctx, s, store.ScreenUnavailable, call.step+reasonLost)
	}
	return Result{}, false
}

// settleScreen replaces the highest cost of the call id by the real one, even when the backend stops
// meanwhile. It is false when the screen ends there: the database refuses.
func (r *reelPass) settleScreen(ctx context.Context, s *seenReel, id int64, highest float64, used store.ScreenUsage) bool {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	s.costUSD += used.CostUSD - highest
	err := r.p.cfg.Store.SettleScreenCall(wctx, s.userID, id, used)
	switch {
	case errors.Is(err, store.ErrItemCostNotAdded): // the month has the cost, the item nothing
		s.outcome, s.level, s.err = itemCostNotAdded, slog.LevelError, err
	case err != nil:
		s.outcome, s.level, s.err = outcomeFailed, slog.LevelError, err
	}
	return err == nil
}

// writeReading writes the answer of the reading: outcome (read or cover) with what it says, or blank
// when it says nothing; an answer without any text is tried again at the next analysis.
func (r *reelPass) writeReading(ctx context.Context, s *seenReel, answer Result, outcome string) {
	if strings.TrimSpace(answer.Text) == "" {
		r.writeScreen(ctx, s, store.ScreenUnavailable, reasonEmpty)
		return
	}
	s.cut = answer.StopReason == "max_tokens"
	written, shown := readAnswer(answer.Text, s.cut)
	if written == "" && shown == "" {
		outcome = store.ScreenBlank
	}
	seen := store.Seen{
		Outcome: outcome, Text: written, Shown: shown, Model: r.p.cfg.Model, PromptVersion: r.p.cfg.Reels.Prompts.Version,
	}
	s.outcome, s.answered = outcome, true
	// What was read is written even when the backend stops meanwhile: it is paid for (RG-33).
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	if _, err := r.p.cfg.Store.WriteScreenOutcome(wctx, s.userID, s.itemID, seen); err != nil {
		s.outcome, s.level, s.err = outcomeFailed, slog.LevelError, fmt.Errorf("screen outcome %s: %w", outcome, err)
	}
}

// writeScreen writes outcome, of a screen that was not read, with its class.
func (r *reelPass) writeScreen(ctx context.Context, s *seenReel, outcome, reason string) {
	s.outcome, s.reason = outcome, reason
	if outcome == store.ScreenUnavailable || outcome == store.ScreenUnreadable || outcome == store.ScreenBudget {
		s.level = slog.LevelWarn
	}
	if ctx.Err() != nil { // nothing is written on the item by a backend that stops
		r.stoppedScreen(s)
		return
	}
	if _, err := r.p.cfg.Store.WriteScreenOutcome(ctx, s.userID, s.itemID, store.Seen{Outcome: outcome}); err != nil {
		s.outcome, s.level, s.err = outcomeFailed, slog.LevelError, fmt.Errorf("screen outcome %s: %w", outcome, err)
	}
}

// refusedScreen ends s on an item that may not be looked at, or that cannot be read.
func (r *reelPass) refusedScreen(ctx context.Context, s *seenReel, err error) {
	if s.outcome, s.level = refusedClass(ctx, err); s.outcome == outcomeFailed {
		s.err = err
	}
}

func (r *reelPass) stoppedScreen(s *seenReel) { s.outcome, s.level = outcomeStopped, slog.LevelWarn }

// logScreen writes the line of the screen of one reel (design D14).
func (p *Pass) logScreen(ctx context.Context, s *seenReel) {
	attrs := []slog.Attr{
		slog.String("user_id", s.userID), slog.String("item_id", s.itemID), slog.String("outcome", s.outcome),
		slog.Int64("duration_ms", p.cfg.Now().Sub(s.start).Milliseconds()),
	}
	if s.reason != "" {
		attrs = append(attrs, slog.String("reason", s.reason))
	}
	if s.status != 0 {
		attrs = append(attrs, slog.Int("http_status", s.status))
	}
	if s.frames > 0 {
		attrs = append(attrs, slog.Int("frames", s.frames), slog.Int("sheets", s.sheets), slog.Int64("decode_ms", s.decodeMS))
	}
	if s.peakBytes > 0 {
		attrs = append(attrs, slog.Uint64("peak_bytes", s.peakBytes))
	}
	if s.chosen > 0 {
		attrs = append(attrs, slog.Int("chosen", s.chosen))
	}
	for _, flag := range []struct {
		name string
		set  bool
	}{{"fallback", s.fallback}, {"partial", s.partial}, {"cut", s.cut}} {
		if flag.set {
			attrs = append(attrs, slog.Bool(flag.name, true))
		}
	}
	if s.inputTokens > 0 || s.outputTokens > 0 {
		attrs = append(attrs, slog.Int64("input_tokens", s.inputTokens), slog.Int64("output_tokens", s.outputTokens))
	}
	if s.costUSD > 0 {
		attrs = append(attrs, slog.Float64("cost_usd", s.costUSD))
	}
	if s.err != nil {
		attrs = append(attrs, slog.String("error", s.err.Error()))
	}
	p.cfg.Logger.LogAttrs(context.WithoutCancel(ctx), s.level, "reel screen", attrs...)
}
