package analysis

import (
	"context"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/soundcopy"
)

const (
	// TranscriptionModel writes down the voice of a reel (RG-106, ADR-0047): Voxtral Mini Transcribe
	// 3, a public preview. Its price ships with it, as ADR-0043 does for the analysis.
	TranscriptionModel = "voxtral-mini-transcribe-3"
	// transcriptionMinuteUSD is the price of a minute of sound: 0.0035 $, and 10 % for the European
	// endpoint, read on 2026-12-17 on https://docs.mistral.ai/inference/pricing.
	transcriptionMinuteUSD = 0.0035 * 1.10
	// TranscriptionTimeout bounds one call to the service, the sending of the sound included. A call
	// always has it whole: one that gets no answer within it says that the service is down.
	TranscriptionTimeout = 30 * time.Second
	// MaxTranscript is the longest transcript kept, in characters.
	MaxTranscript = 20_000
)

// Transcriber writes down the voice of a reel. It accepts the sound only (RG-106).
type Transcriber interface {
	// Transcribe sends sound, once. Its error is a *TranscriptionError, or the one of ctx when ctx is
	// done: the backend is stopping.
	Transcribe(ctx context.Context, sound soundcopy.Sound) (Transcript, error)
}

// Transcript is the answer of a Transcriber, as the service gave it.
type Transcript struct {
	Text    string
	Seconds float64 // heard, as the service says; 0 when it does not
}

var (
	// ErrUndecodable: the service cannot decode this very sound; the next ones may be sent.
	ErrUndecodable = errors.New("sound not decoded by the service")
	// ErrOverloaded: the service asks to wait (429).
	ErrOverloaded = errors.New("transcription service overloaded")
	// ErrRefused: the service refuses the call for a reason that holds for the next sounds too: the
	// key, the credit, the model. Nothing was billed.
	ErrRefused = errors.New("transcription refused")
	// ErrNoTranscript: the call got no usable answer, and may have been billed: it is never sent
	// again, and the service is down for the next sounds.
	ErrNoTranscript = errors.New("no usable answer of the transcription service")
)

// TranscriptionError is a call without transcript: what it means, its class for the logs and its
// HTTP status, 0 without one. Never the message of the service, which may quote the request.
type TranscriptionError struct {
	Err    error // ErrUndecodable, ErrOverloaded, ErrRefused or ErrNoTranscript
	Reason string
	Status int
}

func (e *TranscriptionError) Error() string {
	return fmt.Sprintf("%v: %s, status %d", e.Err, e.Reason, e.Status)
}

// Unwrap makes a TranscriptionError match its Err.
func (e *TranscriptionError) Unwrap() error { return e.Err }

// highestTranscriptionCost is what a sound of seconds may cost at most: its started minutes.
func highestTranscriptionCost(seconds float64) float64 {
	return math.Ceil(seconds/60) * transcriptionMinuteUSD
}

// transcriptionCost is what a sound of seconds costs. That a part of a minute is billed by the
// second is assumed: the console of the service has not been read (reel-voice design D7).
func transcriptionCost(seconds float64) float64 {
	return math.Ceil(seconds) / 60 * transcriptionMinuteUSD
}

// cleanTranscript is text as it is kept (RG-24, RG-106): valid, without control characters but line
// breaks, and cut after a word at MaxTranscript characters.
func cleanTranscript(text string) string {
	text = strings.Map(func(r rune) rune {
		switch {
		case r == '\n':
			return r
		case r == '\t':
			return ' '
		case unicode.IsControl(r):
			return -1
		}
		return r
	}, strings.ToValidUTF8(text, ""))
	text = strings.TrimSpace(text)
	if utf8.RuneCountInString(text) <= MaxTranscript {
		return text
	}
	runes := []rune(text)
	end := MaxTranscript
	if !unicode.IsSpace(runes[end]) { // in the middle of a word, or just before its end
		for end > 0 && !unicode.IsSpace(runes[end-1]) {
			end--
		}
	}
	if end == 0 { // a single word
		end = MaxTranscript
	}
	return strings.TrimSpace(string(runes[:end]))
}
