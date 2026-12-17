package analysis

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file listens to the voice of a public reel just before its analysis (RG-106, reel-voice
// design D2, D5, D7, D8): its page, its video, the sound out of it, then its transcription. Whatever
// fails, the analysis goes on with what the item has. The caller holds the pass mutex.

const (
	// ListeningTimeout bounds one reel: the page, the video, the sound and the call.
	ListeningTimeout = extraction.ReelPageTimeout + extraction.ReelVideoTimeout + soundcopy.Timeout + TranscriptionTimeout
	// NightListeningTimeout bounds the reels of a night together: none starts with less than
	// ListeningTimeout left, so that the batch leaves before the backup of 3 a.m.
	NightListeningTimeout = 30 * time.Minute
	// overloadPause is the wait before the one more call that a service overloaded gets.
	overloadPause = 5 * time.Second
)

// ReelVideos asks Instagram for the video of a public reel (extraction.ReelReader).
type ReelVideos interface {
	Page(ctx context.Context, post capture.InstagramPost) (extraction.ReelVideo, error)
	Video(ctx context.Context, v extraction.ReelVideo) (*os.File, error)
}

// SoundCopier takes the sound out of a video, in a bounded child (soundcopy.Copier).
type SoundCopier interface {
	Copy(ctx context.Context, video *os.File) (soundcopy.Result, error)
}

// VoiceConfig is what the listening needs, all of it required but the bounds.
type VoiceConfig struct {
	Transcriber Transcriber
	Reels       ReelVideos
	Sounds      SoundCopier
	// ReelTimeout, NightTimeout and CallTimeout are ListeningTimeout, NightListeningTimeout and
	// TranscriptionTimeout when 0, and Pause overloadPause; tests lower them. CallTimeout is the time
	// the Transcriber takes at most: a sound leaves only when it is left whole.
	ReelTimeout, NightTimeout, CallTimeout, Pause time.Duration
}

func (c VoiceConfig) withDefaults() VoiceConfig {
	for _, bound := range []struct {
		value     *time.Duration
		byDefault time.Duration
	}{
		{&c.ReelTimeout, ListeningTimeout},
		{&c.NightTimeout, NightListeningTimeout},
		{&c.CallTimeout, TranscriptionTimeout},
		{&c.Pause, overloadPause},
	} {
		if *bound.value <= 0 {
			*bound.value = bound.byDefault
		}
	}
	return c
}

// Classes of a listening that writes no outcome, besides those shared with an immediate analysis, and
// of one that asked nothing.
const (
	listenDeleted     = "deleted"
	reasonServiceDown = "service_down"
	reasonLeftAlone   = "instagram_down"
	reasonNoTimeLeft  = "no_time_left"
	reasonPageTooLong = "page_too_long"
	soundReason       = "sound_"
)

// listening is the listening to the reels of one pass: what is down at one of them is left alone for
// the next ones.
type listening struct {
	p *Pass
	// night tells that the reels of a night are listened to one after the other, until end, which
	// the first of them sets.
	night bool
	end   time.Time
	// serviceDown and instagramDown are set until the end of the pass.
	serviceDown, instagramDown bool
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

// reelToHear returns the reel or post of item when its voice is to be listened to: a public link
// whose voice was never heard, or could not be (RG-106).
func reelToHear(item store.AnalysisQueueItem) (capture.InstagramPost, bool) {
	if item.Kind != capture.KindLink || item.URL == nil || item.IsPrivate || item.LinkOnly {
		return capture.InstagramPost{}, false
	}
	if item.VoiceOutcome != nil {
		switch *item.VoiceOutcome {
		case store.VoiceUnavailable, store.VoiceUnreadable, store.VoiceBudget:
		default:
			return capture.InstagramPost{}, false
		}
	}
	u, err := url.Parse(strings.TrimSpace(*item.URL))
	if err != nil {
		return capture.InstagramPost{}, false
	}
	return capture.InstagramPostOf(u.Hostname(), u.Path)
}

// listen listens to item when it is a reel to hear, writes what it gave and its log line, and tells
// whether the service answered. It returns nothing else: the analysis reads the store.
func (l *listening) listen(ctx context.Context, userID string, item store.AnalysisQueueItem) (heard bool) {
	post, ok := reelToHear(item)
	if l.p.cfg.Voice == nil || !ok || ctx.Err() != nil {
		return false
	}
	h := &heardReel{userID: userID, itemID: item.ID, level: slog.LevelInfo, start: l.p.cfg.Now()}
	l.hear(ctx, h, post)
	l.p.logReel(ctx, h)
	return h.outcome == store.VoiceRead || h.outcome == store.VoiceNoSpeech
}

// hear runs the guards and the steps in their order (design D2), the first refusal ending it.
func (l *listening) hear(ctx context.Context, h *heardReel, post capture.InstagramPost) {
	voice := l.p.cfg.Voice
	if l.night && l.end.IsZero() {
		l.end = h.start.Add(voice.NightTimeout)
	}
	switch {
	case l.serviceDown:
		l.write(ctx, h, store.VoiceUnavailable, reasonServiceDown)
		return
	case l.instagramDown:
		l.write(ctx, h, store.VoiceUnavailable, reasonLeftAlone)
		return
	case l.night && l.end.Sub(h.start) < voice.ReelTimeout:
		l.write(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
		return
	}
	sound, ok := l.soundOf(ctx, h, post)
	if !ok {
		return
	}
	defer func() { _ = sound.Close() }() // it has no name: nothing is left of it
	l.transcribe(ctx, h, sound)
}

// soundOf gets the sound of post out of its video, and leaves its call the time it needs. ok is
// false when there is none, h then saying why.
func (l *listening) soundOf(ctx context.Context, h *heardReel, post capture.InstagramPost) (sound soundcopy.Sound, ok bool) {
	voice := l.p.cfg.Voice
	bounded, cancel := context.WithTimeout(ctx, voice.ReelTimeout-voice.CallTimeout)
	defer cancel()

	if !l.mayGoOn(ctx, h) {
		return sound, false
	}
	found, err := voice.Reels.Page(bounded, post)
	if err != nil {
		l.noVideo(ctx, h, err)
		return sound, false
	}
	if h.seconds = found.Seconds; found.Seconds > soundcopy.MaxSeconds {
		l.write(ctx, h, store.VoiceTooLong, reasonPageTooLong)
		return sound, false
	}
	// The privacy again: it may have changed while the page was asked (RG-12).
	if !l.mayGoOn(ctx, h) {
		return sound, false
	}
	video, err := voice.Reels.Video(bounded, found)
	if err != nil {
		l.noVideo(ctx, h, err)
		return sound, false
	}
	if info, err := video.Stat(); err == nil {
		h.videoBytes = info.Size()
	}
	copied, err := voice.Sounds.Copy(bounded, video)
	_ = video.Close() // read only, without name: its data goes with it
	h.soundTracks = copied.SoundTracks
	switch {
	case ctx.Err() != nil:
		_ = copied.Sound.Close() // empty but for a copy that ended with the stop
		l.stopped(h)
	case errors.Is(err, soundcopy.ErrStopped):
		l.write(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
	case errors.Is(err, soundcopy.ErrUnavailable):
		l.write(ctx, h, store.VoiceUnavailable, soundReason+"copier_unavailable")
	case err != nil:
		l.write(ctx, h, store.VoiceUnavailable, soundReason+"storage_unavailable")
	case copied.Reason == soundcopy.ReasonOK:
		h.seconds, h.soundBytes = copied.Sound.Seconds(), copied.Sound.Size()
		return copied.Sound, true
	case copied.Reason == soundcopy.ReasonNoSound:
		l.write(ctx, h, store.VoiceNoSpeech, soundReason+copied.Reason)
	case copied.Reason == soundcopy.ReasonTooLong:
		l.write(ctx, h, store.VoiceTooLong, soundReason+copied.Reason)
	default:
		l.write(ctx, h, store.VoiceUnreadable, soundReason+copied.Reason)
	}
	return sound, false
}

// noVideo ends h on an error of the reader of the reels.
func (l *listening) noVideo(ctx context.Context, h *heardReel, err error) {
	var failure *extraction.ReelError
	switch {
	case ctx.Err() != nil:
		l.stopped(h)
	case errors.As(err, &failure):
		h.status = failure.Status
		l.instagramDown = l.instagramDown || failure.LeftAlone
		l.write(ctx, h, failure.Outcome, failure.Reason)
	default: // the time of the reel is over
		l.write(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
	}
}

// mayGoOn reads the item again and tells whether something of it may still be asked: it is live and
// public. Nothing is written otherwise.
func (l *listening) mayGoOn(ctx context.Context, h *heardReel) bool {
	item, err := l.p.cfg.Store.ItemForAnalysis(ctx, h.userID, h.itemID)
	switch {
	case err == nil && item.IsPrivate:
		err = store.ErrPrivate
	case err == nil && item.LinkOnly:
		err = store.ErrLinkOnly
	case err == nil:
		return true
	}
	l.refused(ctx, h, err)
	return false
}

// refused ends h on an item that may not be listened to, or that cannot be read.
func (l *listening) refused(ctx context.Context, h *heardReel, err error) {
	h.level = slog.LevelWarn
	switch {
	case ctx.Err() != nil:
		l.stopped(h)
	case errors.Is(err, store.ErrPrivate):
		h.outcome = immediatePrivate
	case errors.Is(err, store.ErrLinkOnly):
		h.outcome = outcomeLinkOnly
	case errors.Is(err, store.ErrNotFound):
		h.outcome = listenDeleted
	default:
		h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, err
	}
}

func (l *listening) stopped(h *heardReel) { h.outcome, h.level = outcomeStopped, slog.LevelWarn }

// transcribe has sound written down: once, and once more when the service is overloaded.
func (l *listening) transcribe(ctx context.Context, h *heardReel, sound soundcopy.Sound) {
	voice := l.p.cfg.Voice
	left := func() time.Duration { return h.start.Add(voice.ReelTimeout).Sub(l.p.cfg.Now()) }
	for again := false; ; again = true {
		// A sound leaves only when the whole time of its call remains, so that a call without answer
		// says that the service is down, never that Hippo was slow (design D4).
		if left() < voice.CallTimeout {
			l.write(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
			return
		}
		now := l.p.cfg.Now()
		from, to := schedule.MonthBounds(now, l.p.cfg.Location)
		highest := highestTranscriptionCost(sound.Seconds())
		// The last reading of the item, in the transaction that lets its sound leave (RG-12, RG-81).
		call, err := l.p.cfg.Store.ReserveTranscription(ctx, h.userID, store.NewTranscription{
			ItemID: h.itemID, Model: TranscriptionModel, MaxCostUSD: highest, SentAt: now,
		}, store.SpendLimits{From: from, To: to, BudgetUSD: l.p.cfg.BudgetUSD})
		if errors.Is(err, store.ErrTranscriptionBudget) {
			l.write(ctx, h, store.VoiceBudget, outcomeBudget)
			return
		}
		if err != nil {
			l.refused(ctx, h, err)
			return
		}
		h.costUSD = highest
		answer, err := voice.Transcriber.Transcribe(ctx, sound)
		if err == nil {
			l.settleAnswer(ctx, h, call, sound, answer, highest)
			return
		}
		var failure *TranscriptionError
		if !errors.As(err, &failure) { // a stop: the call keeps its highest cost, the item its place
			if l.stopped(h); ctx.Err() == nil {
				h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, err
			}
			return
		}
		h.reason, h.status = failure.Reason, failure.Status
		switch {
		case errors.Is(err, ErrUndecodable):
			l.settle(ctx, h, call, store.Heard{Outcome: store.VoiceUnreadable})
			return
		case errors.Is(err, ErrOverloaded) && !again && left() >= voice.Pause+voice.CallTimeout:
			if !l.settle(ctx, h, call, store.Heard{}) || !l.pause(ctx, h) {
				return
			}
			continue
		case errors.Is(err, ErrOverloaded), errors.Is(err, ErrRefused):
			// Asked twice, or refused for a reason that holds for the next reels too.
			l.serviceDown = again || errors.Is(err, ErrRefused)
			l.settle(ctx, h, call, store.Heard{Outcome: store.VoiceUnavailable})
			return
		default:
			// It may have been billed: its highest cost stays, and it is never sent again.
			l.serviceDown = true
			l.write(ctx, h, store.VoiceUnavailable, failure.Reason)
			return
		}
	}
}

// pause waits before one more call. It is false when the backend stops meanwhile.
func (l *listening) pause(ctx context.Context, h *heardReel) bool {
	timer := time.NewTimer(l.p.cfg.Voice.Pause)
	defer timer.Stop()
	select {
	case <-timer.C:
		return true
	case <-ctx.Done():
		l.stopped(h)
		return false
	}
}

// settleAnswer writes the answer of the service: a voice read, or a reel where nothing is said.
func (l *listening) settleAnswer(ctx context.Context, h *heardReel, call int64, sound soundcopy.Sound, answer Transcript, highest float64) {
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
	l.settle(ctx, h, call, heard)
}

// settle replaces the highest cost of call by the real one and writes its outcome on the item, even
// when the backend stops meanwhile. It is false when the database refuses.
func (l *listening) settle(ctx context.Context, h *heardReel, call int64, heard store.Heard) bool {
	wctx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	h.outcome, h.costUSD = heard.Outcome, heard.CostUSD
	if heard.Outcome == store.VoiceUnavailable || heard.Outcome == store.VoiceUnreadable {
		h.level = slog.LevelWarn
	}
	err := l.p.cfg.Store.SettleTranscription(wctx, h.userID, call, heard)
	switch {
	case errors.Is(err, store.ErrItemCostNotAdded): // the month has the cost, the item nothing
		h.outcome, h.level, h.err = itemCostNotAdded, slog.LevelError, err
	case err != nil:
		h.outcome, h.level, h.err = outcomeFailed, slog.LevelError, err
	}
	return err == nil
}

// write writes outcome, of a reel of which nothing was heard, with its class.
func (l *listening) write(ctx context.Context, h *heardReel, outcome, reason string) {
	h.outcome, h.reason = outcome, reason
	if outcome == store.VoiceUnavailable || outcome == store.VoiceUnreadable || outcome == store.VoiceBudget {
		h.level = slog.LevelWarn
	}
	if ctx.Err() != nil { // nothing is written on the item by a backend that stops
		l.stopped(h)
		return
	}
	if _, err := l.p.cfg.Store.WriteVoiceOutcome(ctx, h.userID, h.itemID, outcome); err != nil {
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
