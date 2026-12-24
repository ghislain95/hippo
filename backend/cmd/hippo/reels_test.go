package main

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
)

// fakeTranscriber stands for the client of the transcription service: it is never called here.
type fakeTranscriber struct{}

func (fakeTranscriber) Transcribe(context.Context, soundcopy.Sound) (analysis.Transcript, error) {
	return analysis.Transcript{}, nil
}

// The step of a reel is built with an Anthropic key, its voice with a Mistral key (RG-106, RG-107,
// reel-images design D3).
func TestReelConfig(t *testing.T) {
	tmp, _, err := extraction.OpenTempDir(filepath.Join(t.TempDir(), "tmp"))
	if err != nil {
		t.Fatal(err)
	}
	ai := analysistest.New(nil)

	t.Run("Without a key nothing is looked at", func(t *testing.T) {
		if got := reelConfig(nil, fakeTranscriber{}, "/bin/hippo", tmp, newHeavyTurn()); got != nil {
			t.Errorf("reelConfig = %+v, want nil without the AI service", got)
		}
	})

	t.Run("Without a transcription key the screen is still read", func(t *testing.T) {
		got := reelConfig(ai, nil, "/bin/hippo", tmp, newHeavyTurn())
		if got == nil || got.Reels == nil || got.Frames == nil || got.Covers == nil || got.Voice != nil {
			t.Errorf("reelConfig = %+v, want the reels, the frames and the covers, and no voice", got)
		}
	})

	t.Run("With both keys the voice is listened to", func(t *testing.T) {
		got := reelConfig(ai, fakeTranscriber{}, "/bin/hippo", tmp, newHeavyTurn())
		if got == nil || got.Voice == nil || got.Voice.Transcriber == nil || got.Voice.Sounds == nil {
			t.Errorf("reelConfig = %+v, want the voice", got)
		}
	})
}
