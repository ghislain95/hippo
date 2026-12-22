package analysis

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file listens to the voice of a public reel just before its analysis (RG-106, reel-voice
// design D2, D5, D7, D8), in the step of its reel (reel.go): the sound out of its video, then its
// transcription. Whatever fails, the analysis goes on with what the item has.

const (
	// ListeningTimeout bounds the voice of one reel, the first part of the bound of its step: the
	// page, the video, the sound and the call.
	ListeningTimeout = extraction.ReelPageTimeout + extraction.ReelVideoTimeout + soundcopy.Timeout + TranscriptionTimeout
	// overloadPause is the wait before the one more call that a service overloaded gets.
	overloadPause = 5 * time.Second
)

// SoundCopier takes the sound out of a video, in a bounded child (soundcopy.Copier).
type SoundCopier interface {
	Copy(ctx context.Context, video *os.File) (soundcopy.Result, error)
}

// VoiceConfig is what the listening needs, all of it required but its bound.
type VoiceConfig struct {
	Transcriber Transcriber
	Sounds      SoundCopier
	// CallTimeout is TranscriptionTimeout when 0; tests lower it. It is the time the Transcriber
	// takes at most: a sound leaves only when it is left whole in the VoiceTimeout of the reel.
	CallTimeout time.Duration
}

func (c VoiceConfig) withDefaults() VoiceConfig {
	if c.CallTimeout <= 0 {
		c.CallTimeout = TranscriptionTimeout
	}
	return c
}

// heardReel is the listening to one reel, and its log line: ids, classes, sizes, durations and cost,
// never an address, the id of the reel nor a text (RG-90, ADR-0027).
type heardReel struct {
	userID, itemID string
	// outcome is the voice outcome of the item, or why none was written.
	outcome, reason        string
	status                 int
	videoBytes, soundBytes int64
	soundTracks            int
	seconds, costUSD       float64
	level                  slog.Level
	start                  time.Time
	err                    error // of the store: it names ids at most
}

// hear has the voice of video heard: its sound copied within bounded, then written down.
func (r *reelPass) hear(ctx, bounded context.Context, h *heardReel, video *os.File) {
	sound, ok := r.soundOf(ctx, bounded, h, video)
	if !ok {
		return
	}
	defer func() { _ = sound.Close() }() // it has no name: nothing is left of it
	r.transcribe(ctx, h, sound)
}

// refused ends h on an item that may not be listened to, or that cannot be read.
func (r *reelPass) refused(ctx context.Context, h *heardReel, err error) {
	if h.outcome, h.level = refusedClass(ctx, err); h.outcome == outcomeFailed {
		h.err = err
	}
}

func (r *reelPass) stopped(h *heardReel) { h.outcome, h.level = outcomeStopped, slog.LevelWarn }

// transcribe has sound written down: once, and once more when the service is overloaded.
func (r *reelPass) transcribe(ctx context.Context, h *heardReel, sound soundcopy.Sound) {
	voice, reels := r.p.cfg.Reels.Voice, r.p.cfg.Reels
	left := func() time.Duration { return h.start.Add(reels.VoiceTimeout).Sub(r.p.cfg.Now()) }
	for again := false; ; again = true {
		// A sound leaves only when the whole time of its call remains, so that a call without answer
		// says that the service is down, never that Hippo was slow (design D4).
		if left() < voice.CallTimeout {
			r.writeVoice(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
			return
		}
		now := r.p.cfg.Now()
		from, to := schedule.MonthBounds(now, r.p.cfg.Location)
		highest := highestTranscriptionCost(sound.Seconds())
		// The last reading of the item, in the transaction that lets its sound leave (RG-12, RG-81).
		call, err := r.p.cfg.Store.ReserveTranscription(ctx, h.userID, store.NewTranscription{
			ItemID: h.itemID, Model: TranscriptionModel, MaxCostUSD: highest, SentAt: now,
		}, store.SpendLimits{From: from, To: to, BudgetUSD: r.p.cfg.BudgetUSD})
		if errors.Is(err, store.ErrTranscriptionBudget) {
			r.writeVoice(ctx, h, store.VoiceBudget, outcomeBudget)
			return
		}
		if err != nil {
			r.refused(ctx, h, err)
			return
		}
		h.costUSD = highest
		answer, err := voice.Transcriber.Transcribe(ctx, sound)
		if err == nil {
			r.settleAnswer(ctx, h, call, sound, answer, highest)
			return
		}
		var failure *TranscriptionError
		if !errors.As(err, &failure) { // a stop: the call keeps its highest cost, the item its place
			if r.stopped(h); ctx.Err() == nil {
				h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, err
			}
			return
		}
		h.reason, h.status = failure.Reason, failure.Status
		switch {
		case errors.Is(err, ErrUndecodable):
			r.settle(ctx, h, call, store.Heard{Outcome: store.VoiceUnreadable})
			return
		case errors.Is(err, ErrOverloaded) && !again && left() >= reels.Pause+voice.CallTimeout:
			if !r.settle(ctx, h, call, store.Heard{}) || !r.pause(ctx, h) {
				return
			}
			continue
		case errors.Is(err, ErrOverloaded), errors.Is(err, ErrRefused):
			// Asked twice, or refused for a reason that holds for the next reels too.
			r.voiceDown = again || errors.Is(err, ErrRefused)
			r.settle(ctx, h, call, store.Heard{Outcome: store.VoiceUnavailable})
			return
		default:
			// It may have been billed: its highest cost stays, and it is never sent again.
			r.voiceDown = true
			r.writeVoice(ctx, h, store.VoiceUnavailable, failure.Reason)
			return
		}
	}
}

// pause waits before one more call. It is false when the backend stops meanwhile.
func (r *reelPass) pause(ctx context.Context, h *heardReel) bool {
	timer := time.NewTimer(r.p.cfg.Reels.Pause)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-ctx.Done():
		r.stopped(h)
		return false
	}
}

// settleAnswer writes the answer of the service: a voice read, or a reel where nothing is said.
func (r *reelPass) settleAnswer(ctx context.Context, h *heardReel, call int64, sound soundcopy.Sound, answer Transcript, highest float64) {
	heard := store.Heard{Outcome: store.VoiceRead, Transcript: cleanTranscript(answer.Text), Seconds: answer.Seconds}
	if heard.Transcript == "" {
		heard.Outcome = store.VoiceNoSpeech
	}
	if heard.Seconds == 0 {
		heard.Seconds = sound.Seconds()
	}
	// Never more than what was reserved, whatever the service says it heard.
	heard.CostUSD = min(transcriptionCost(heard.Seconds), highest)
	h.seconds = heard.Seconds
	r.settle(ctx, h, call, heard)
}

// settle replaces the highest cost of call by the real one and writes its outcome on the item, even
// when the backend stops meanwhile. It is false when the database refuses.
func (r *reelPass) settle(ctx context.Context, h *heardReel, call int64, heard store.Heard) bool {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	h.outcome, h.costUSD = heard.Outcome, heard.CostUSD
	if heard.Outcome == store.VoiceUnavailable || heard.Outcome == store.VoiceUnreadable {
		h.level = slog.LevelWarn
	}
	err := r.p.cfg.Store.SettleTranscription(wctx, h.userID, call, heard)
	switch {
	case errors.Is(err, store.ErrItemCostNotAdded): // the month has the cost, the item nothing
		h.outcome, h.level, h.err = itemCostNotAdded, slog.LevelError, err
	case err != nil:
		h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, err
	}
	return err == nil
}

// writeVoice writes outcome, of a reel of which nothing was heard, with its class.
func (r *reelPass) writeVoice(ctx context.Context, h *heardReel, outcome, reason string) {
	h.outcome, h.reason = outcome, reason
	if outcome == store.VoiceUnavailable || outcome == store.VoiceUnreadable || outcome == store.VoiceBudget {
		h.level = slog.LevelWarn
	}
	if ctx.Err() != nil { // nothing is written on the item by a backend that stops
		r.stopped(h)
		return
	}
	if _, err := r.p.cfg.Store.WriteVoiceOutcome(ctx, h.userID, h.itemID, outcome); err != nil {
		h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, fmt.Errorf("voice outcome %s: %w", outcome, err)
	}
}

// logReel writes the line of the listening to one reel.
func (p *Pass) logReel(ctx context.Context, h *heardReel) {
	attrs := []slog.Attr{
		slog.String("user_id", h.userID), slog.String("item_id", h.itemID), slog.String("outcome", h.outcome),
		slog.Int64("duration_ms", p.cfg.Now().Sub(h.start).Milliseconds()),
	}
	if h.reason != "" && h.outcome != store.VoiceRead {
		attrs = append(attrs, slog.String("reason", h.reason))
	}
	if h.status != 0 {
		attrs = append(attrs, slog.Int("http_status", h.status))
	}
	if h.videoBytes > 0 {
		attrs = append(attrs, slog.Int64("video_bytes", h.videoBytes))
	}
	if h.soundBytes > 0 {
		attrs = append(attrs, slog.Int64("sound_bytes", h.soundBytes))
	}
	if h.soundTracks > 1 {
		attrs = append(attrs, slog.Int("sound_tracks", h.soundTracks))
	}
	if h.seconds > 0 {
		attrs = append(attrs, slog.Float64("seconds", h.seconds))
	}
	if h.costUSD > 0 {
		attrs = append(attrs, slog.Float64("cost_usd", h.costUSD))
	}
	if h.err != nil {
		attrs = append(attrs, slog.String("error", h.err.Error()))
	}
	p.cfg.Logger.LogAttrs(context.WithoutCancel(ctx), h.level, "reel voice", attrs...)
}
