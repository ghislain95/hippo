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

	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file runs the step of a public reel just before its analysis (RG-106, RG-107, reel-images
// design D3, D8): its page, its video downloaded once, then its voice (listen.go) and its screen
// (look.go), one after the other; without video, its cover. Whatever fails, the analysis goes on with
// what the item has. The caller holds the pass mutex: one reel at a time, one child at a time.

const (
	// ReelTimeout bounds the step of one reel, voice and screen together: 60 s for the voice, then
	// 120 s for the screen (60 s of decoding, 20 s for the choice, 40 s for the reading).
	ReelTimeout = 3 * time.Minute
	// ChooseTimeout and ReadTimeout bound the two screen calls; a call leaves only when it is left
	// whole.
	ChooseTimeout = 20 * time.Second
	ReadTimeout   = 40 * time.Second
)

// ReelVideos asks Instagram for the video of a public reel, or for its cover (extraction.ReelReader).
type ReelVideos interface {
	Page(ctx context.Context, post capture.InstagramPost) (extraction.ReelVideo, error)
	Video(ctx context.Context, v extraction.ReelVideo) (*os.File, error)
	Cover(ctx context.Context, v extraction.ReelVideo) (*os.File, error)
}

// FrameGrabber decodes the frames of a video in a bounded child (framegrab.Grabber).
type FrameGrabber interface {
	Grab(ctx context.Context, video *os.File) (framegrab.Result, error)
}

// CoverCopier copies the cover of a reel, as the images of the items are, in a bounded child that
// keeps nothing but its pixels (imagecopy.Copier).
type CoverCopier interface {
	Copy(ctx context.Context, asset, out *os.File) (imagecopy.Result, error)
}

// ReelConfig is what the step of a reel needs (RG-106, RG-107): all of it but Voice, nil without a
// transcription key, and the bounds.
type ReelConfig struct {
	// Reels gives the page, the video and the cover, under the address policy of the extraction.
	Reels ReelVideos
	// Voice listens to the voice; nil listens to none (no MISTRAL_API_KEY).
	Voice *VoiceConfig
	// Frames takes the frames of a video, Covers copies a cover.
	Frames FrameGrabber
	Covers CoverCopier
	// Prompts are the reading prompts; zero loads the embedded ones.
	Prompts prompt.Screen
	// ReelTimeout, NightTimeout, VoiceTimeout, GrabTimeout, ChooseTimeout, ReadTimeout and Pause are
	// ReelTimeout, NightReelsTimeout, ListeningTimeout, framegrab.Timeout, ChooseTimeout,
	// ReadTimeout and overloadPause when 0; tests lower them. A screen call leaves only when its
	// whole time remains in the ReelTimeout of its reel; the voice has the first VoiceTimeout of it.
	ReelTimeout, NightTimeout, VoiceTimeout, GrabTimeout, ChooseTimeout, ReadTimeout, Pause time.Duration
}

// NightReelsTimeout bounds the reels of a night together: none starts with less than its whole bound
// left, so that the batch leaves before the backup of 3 a.m.
const NightReelsTimeout = 30 * time.Minute

func (c ReelConfig) withDefaults() (ReelConfig, error) {
	if c.Reels == nil || c.Frames == nil || c.Covers == nil {
		return ReelConfig{}, errors.New("analysis pass: the step of a reel needs the reels, a frame grabber and a cover copier")
	}
	if c.Voice != nil {
		if c.Voice.Transcriber == nil || c.Voice.Sounds == nil {
			return ReelConfig{}, errors.New("analysis pass: the listening needs a transcriber and a sound copier")
		}
		voice := c.Voice.withDefaults()
		c.Voice = &voice
	}
	if c.Prompts.Version == 0 {
		prompts, err := prompt.LoadScreen()
		if err != nil {
			return ReelConfig{}, fmt.Errorf("analysis pass: %w", err)
		}
		c.Prompts = prompts
	}
	for _, bound := range []struct {
		value     *time.Duration
		byDefault time.Duration
	}{
		{&c.ReelTimeout, ReelTimeout},
		{&c.NightTimeout, NightReelsTimeout},
		{&c.VoiceTimeout, ListeningTimeout},
		{&c.GrabTimeout, framegrab.Timeout},
		{&c.ChooseTimeout, ChooseTimeout},
		{&c.ReadTimeout, ReadTimeout},
		{&c.Pause, overloadPause},
	} {
		if *bound.value <= 0 {
			*bound.value = bound.byDefault
		}
	}
	return c, nil
}

// Classes of a step that writes no outcome, besides those shared with an immediate analysis, and of
// one that asked nothing.
const (
	listenDeleted     = "deleted"
	reasonServiceDown = "service_down"
	reasonLeftAlone   = "instagram_down"
	reasonNoTimeLeft  = "no_time_left"
	reasonPageTooLong = "page_too_long"
	soundReason       = "sound_"
)

// reelPass is the step of the reels of one pass: what is down at one of them is left alone for the
// next ones.
type reelPass struct {
	p *Pass
	// night tells that the reels of a night are looked at one after the other, until end, which the
	// first of them sets.
	night bool
	end   time.Time
	// voiceDown, screenDown and instagramDown are set until the end of the pass: the transcription
	// service, the screen calls and Instagram are not asked again.
	voiceDown, screenDown, instagramDown bool
}

// reelStep is the step of one reel: its voice and its screen, each nil when it is not to be done.
type reelStep struct {
	userID, itemID string
	start          time.Time
	voice          *heardReel
	screen         *seenReel
}

// instagramPostOf returns the reel or post of item when something of it may be asked: a public link
// that is not kept as a link alone.
func instagramPostOf(item store.AnalysisQueueItem) (capture.InstagramPost, bool) {
	if item.Kind != capture.KindLink || item.URL == nil || item.IsPrivate || item.LinkOnly {
		return capture.InstagramPost{}, false
	}
	u, err := url.Parse(strings.TrimSpace(*item.URL))
	if err != nil {
		return capture.InstagramPost{}, false
	}
	return capture.InstagramPostOf(u.Hostname(), u.Path)
}

// voiceToTryAgain tells whether the voice of a reel is to be listened to: never yet, or a failure
// that may pass.
func voiceToTryAgain(outcome *string) bool {
	if outcome == nil {
		return true
	}
	switch *outcome {
	case store.VoiceUnavailable, store.VoiceUnreadable, store.VoiceBudget:
		return true
	}
	return false
}

// screenToTryAgain tells whether the screen of a reel is to be read: never yet, or a failure that
// may pass.
func screenToTryAgain(outcome *string) bool {
	if outcome == nil {
		return true
	}
	switch *outcome {
	case store.ScreenUnavailable, store.ScreenUnreadable, store.ScreenBudget:
		return true
	}
	return false
}

// screenOutcomeOf is the outcome of the screen for a step that ends with the outcome voice of the
// voice: the page, the duration or the video, common to both. Any other is unavailable.
func screenOutcomeOf(voice string) string {
	switch voice {
	case store.VoiceNoVideo:
		return store.ScreenNoVideo
	case store.VoiceTooLong:
		return store.ScreenTooLong
	case store.VoiceTooLarge:
		return store.ScreenTooLarge
	case store.VoiceUnreadable:
		return store.ScreenUnreadable
	case store.VoiceBudget:
		return store.ScreenBudget
	}
	return store.ScreenUnavailable
}

// run runs the step of item when it is a reel whose voice is to be heard or whose screen is to be
// read, writes what it gave and its log lines, and tells whether the transcription service and the
// reading answered. It returns nothing else: the analysis reads the store.
func (r *reelPass) run(ctx context.Context, userID string, item store.AnalysisQueueItem) (heard, looked bool) {
	cfg := r.p.cfg.Reels
	post, ok := instagramPostOf(item)
	if cfg == nil || !ok || ctx.Err() != nil {
		return false, false
	}
	s := &reelStep{userID: userID, itemID: item.ID, start: r.p.cfg.Now()}
	if cfg.Voice != nil && voiceToTryAgain(item.VoiceOutcome) {
		s.voice = &heardReel{userID: userID, itemID: item.ID, level: slog.LevelInfo, start: s.start}
	}
	if screenToTryAgain(item.ScreenOutcome) {
		s.screen = &seenReel{userID: userID, itemID: item.ID, level: slog.LevelInfo, start: s.start}
	}
	if s.voice == nil && s.screen == nil {
		return false, false
	}
	r.step(ctx, s, post)
	if s.voice != nil {
		r.p.logReel(ctx, s.voice)
		heard = s.voice.outcome == store.VoiceRead || s.voice.outcome == store.VoiceNoSpeech
	}
	if s.screen != nil {
		r.p.logScreen(ctx, s.screen)
		looked = s.screen.answered
	}
	return heard, looked
}

// step runs the guards and the steps in their order (design D3), the first refusal of a common step
// ending both.
func (r *reelPass) step(ctx context.Context, s *reelStep, post capture.InstagramPost) {
	cfg := r.p.cfg.Reels
	if r.night && r.end.IsZero() {
		r.end = s.start.Add(cfg.NightTimeout)
	}
	// 1. The guards of the pass.
	if r.instagramDown {
		r.endBoth(ctx, s, store.VoiceUnavailable, reasonLeftAlone)
		return
	}
	if s.voice != nil && r.voiceDown {
		r.writeVoice(ctx, s.voice, store.VoiceUnavailable, reasonServiceDown)
		s.voice = nil
	}
	if s.screen != nil && r.screenDown {
		r.writeScreen(ctx, s.screen, store.ScreenUnavailable, reasonServiceDown)
		s.screen = nil
	}
	if s.voice == nil && s.screen == nil {
		return
	}
	need := cfg.VoiceTimeout
	if s.screen != nil {
		need = cfg.ReelTimeout
	}
	if r.night && r.end.Sub(s.start) < need {
		r.endBoth(ctx, s, store.VoiceUnavailable, reasonNoTimeLeft)
		return
	}

	// 2. Privacy (reading 1), then the page. The page and the video leave the voice its call, or the
	// screen its decoding and its two calls.
	fetching := cfg.ReelTimeout - cfg.GrabTimeout - cfg.ChooseTimeout - cfg.ReadTimeout
	if s.voice != nil {
		fetching = cfg.VoiceTimeout - cfg.Voice.CallTimeout
	}
	bounded, cancel := context.WithTimeout(ctx, fetching)
	defer cancel()
	if !r.mayGoOn(ctx, s) {
		return
	}
	found, err := cfg.Reels.Page(bounded, post)
	if err != nil {
		r.noVideo(ctx, s, found, err)
		return
	}
	if s.voice != nil {
		s.voice.seconds = found.Seconds
	}
	if found.Seconds > float64(framegrab.MaxSeconds) {
		r.endBoth(ctx, s, store.VoiceTooLong, reasonPageTooLong)
		return
	}

	// 3. Privacy again (reading 2): it may have changed while the page was asked (RG-12). Then the
	// video, once for both.
	if !r.mayGoOn(ctx, s) {
		return
	}
	video, err := cfg.Reels.Video(bounded, found)
	if err != nil {
		r.noVideo(ctx, s, extraction.ReelVideo{}, err)
		return
	}
	defer func() { _ = video.Close() }() // read only, without name: its data goes with it
	if info, err := video.Stat(); err == nil && s.voice != nil {
		s.voice.videoBytes = info.Size()
	}

	// 4. The voice, within its bound; 5. the screen, within the rest of the bound of the reel.
	if s.voice != nil {
		r.hear(ctx, bounded, s.voice, video)
	}
	if s.screen != nil && ctx.Err() == nil {
		r.look(ctx, s.screen, video)
	} else if s.screen != nil {
		r.stoppedScreen(s.screen)
	}
}

// noVideo ends s on an error of the reader of the reels; found is the page of a reel without video,
// whose cover may be read.
func (r *reelPass) noVideo(ctx context.Context, s *reelStep, found extraction.ReelVideo, err error) {
	var failure *extraction.ReelError
	switch {
	case ctx.Err() != nil:
		r.stoppedBoth(s)
	case errors.As(err, &failure):
		r.instagramDown = r.instagramDown || failure.LeftAlone
		if s.voice != nil {
			s.voice.status = failure.Status
			r.writeVoice(ctx, s.voice, failure.Outcome, failure.Reason)
		}
		if s.screen == nil {
			return
		}
		s.screen.status = failure.Status
		if failure.Outcome == store.VoiceNoVideo && found.HasCover() {
			r.lookAtCover(ctx, s.screen, found)
			return
		}
		r.writeScreen(ctx, s.screen, screenOutcomeOf(failure.Outcome), failure.Reason)
	default: // the time of the reel is over
		r.endBoth(ctx, s, store.VoiceUnavailable, reasonNoTimeLeft)
	}
}

// endBoth writes outcome, an outcome of the voice, on the voice and the screen still to do, with its
// class.
func (r *reelPass) endBoth(ctx context.Context, s *reelStep, outcome, reason string) {
	if s.voice != nil {
		r.writeVoice(ctx, s.voice, outcome, reason)
	}
	if s.screen != nil {
		r.writeScreen(ctx, s.screen, screenOutcomeOf(outcome), reason)
	}
}

// mayGoOn reads the item again and tells whether something of it may still be asked: it is live and
// public. Nothing is written otherwise.
func (r *reelPass) mayGoOn(ctx context.Context, s *reelStep) bool {
	if err := r.mayAsk(ctx, s.userID, s.itemID); err != nil {
		if s.voice != nil {
			r.refused(ctx, s.voice, err)
		}
		if s.screen != nil {
			r.refusedScreen(ctx, s.screen, err)
		}
		return false
	}
	return true
}

// mayAsk reads the item and tells why nothing of it may be asked, nil when it may.
func (r *reelPass) mayAsk(ctx context.Context, userID, itemID string) error {
	item, err := r.p.cfg.Store.ItemForAnalysis(ctx, userID, itemID)
	switch {
	case err != nil:
		return err
	case item.IsPrivate:
		return store.ErrPrivate
	case item.LinkOnly:
		return store.ErrLinkOnly
	}
	return nil
}

// refusedClass is the class of a step that may not go on, err telling why, and its level; a failure
// of the store keeps its error.
func refusedClass(ctx context.Context, err error) (outcome string, level slog.Level) {
	switch {
	case ctx.Err() != nil:
		return outcomeStopped, slog.LevelWarn
	case errors.Is(err, store.ErrPrivate):
		return immediatePrivate, slog.LevelWarn
	case errors.Is(err, store.ErrLinkOnly):
		return outcomeLinkOnly, slog.LevelWarn
	case errors.Is(err, store.ErrNotFound):
		return listenDeleted, slog.LevelWarn
	}
	return outcomeFailed, slog.LevelError
}

func (r *reelPass) stoppedBoth(s *reelStep) {
	if s.voice != nil {
		r.stopped(s.voice)
	}
	if s.screen != nil {
		r.stoppedScreen(s.screen)
	}
}

// soundOf gets the sound out of video. ok is false when there is none, h then saying why.
func (r *reelPass) soundOf(ctx, bounded context.Context, h *heardReel, video *os.File) (sound soundcopy.Sound, ok bool) {
	copied, err := r.p.cfg.Reels.Voice.Sounds.Copy(bounded, video)
	h.soundTracks = copied.SoundTracks
	switch {
	case ctx.Err() != nil:
		_ = copied.Sound.Close() // empty but for a copy that ended with the stop
		r.stopped(h)
	case errors.Is(err, soundcopy.ErrStopped):
		r.writeVoice(ctx, h, store.VoiceUnavailable, reasonNoTimeLeft)
	case errors.Is(err, soundcopy.ErrUnavailable):
		r.writeVoice(ctx, h, store.VoiceUnavailable, soundReason+"copier_unavailable")
	case err != nil:
		r.writeVoice(ctx, h, store.VoiceUnavailable, soundReason+"storage_unavailable")
	case copied.Reason == soundcopy.ReasonOK:
		h.seconds, h.soundBytes = copied.Sound.Seconds(), copied.Sound.Size()
		return copied.Sound, true
	case copied.Reason == soundcopy.ReasonNoSound:
		r.writeVoice(ctx, h, store.VoiceNoSpeech, soundReason+copied.Reason)
	case copied.Reason == soundcopy.ReasonTooLong:
		r.writeVoice(ctx, h, store.VoiceTooLong, soundReason+copied.Reason)
	default:
		r.writeVoice(ctx, h, store.VoiceUnreadable, soundReason+copied.Reason)
	}
	return sound, false
}
