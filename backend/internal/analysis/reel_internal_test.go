package analysis

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The outcomes of the voice and of the screen are two sets: a step that ends both converts the one of
// the voice, and each is tried again by its own list (RG-106, RG-107).
func TestReelOutcomes(t *testing.T) {
	t.Parallel()
	for voice, screen := range map[string]string{
		store.VoiceNoVideo: store.ScreenNoVideo, store.VoiceTooLong: store.ScreenTooLong, store.VoiceTooLarge: store.ScreenTooLarge,
		store.VoiceUnreadable: store.ScreenUnreadable, store.VoiceBudget: store.ScreenBudget, store.VoiceUnavailable: store.ScreenUnavailable,
		store.VoiceRead: store.ScreenUnavailable, store.VoiceNoSpeech: store.ScreenUnavailable, "unknown": store.ScreenUnavailable,
	} {
		if got := screenOutcomeOf(voice); got != screen {
			t.Errorf("screenOutcomeOf(%q) = %q, want %q", voice, got, screen)
		}
	}
	outcome := func(s string) *string { return &s }
	for _, c := range []struct {
		outcome       *string
		voice, screen bool
	}{
		{nil, true, true},
		{outcome(store.VoiceUnavailable), true, true},
		{outcome(store.VoiceUnreadable), true, true},
		{outcome(store.VoiceBudget), true, true},
		{outcome(store.VoiceRead), false, false},
		{outcome(store.VoiceNoSpeech), false, false},
		{outcome(store.ScreenCover), false, false},
		{outcome(store.ScreenBlank), false, false},
		{outcome(store.ScreenTooLong), false, false},
	} {
		if got := voiceToTryAgain(c.outcome); got != c.voice {
			t.Errorf("voiceToTryAgain(%v) = %t", c.outcome, got)
		}
		if got := screenToTryAgain(c.outcome); got != c.screen {
			t.Errorf("screenToTryAgain(%v) = %t", c.outcome, got)
		}
	}
}
