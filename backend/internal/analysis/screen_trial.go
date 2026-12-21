package analysis

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// ScreenTrial reads the screen of a file of this machine, for the paid trial of the reading prompts
// (cmd/tryscreen, reel-images design D11). It is made of the pieces of look.go: the same children, the
// same bodies, bounds of time, choice and splitting of the answer. There is no item, hence no
// privacy, no store and no outcome here: the service never uses it, and it must only be given fictional
// files.
type ScreenTrial struct {
	Analyzer Analyzer // nil: no call is made, the calls are only priced
	Model    string
	Prices   Prices
	Prompts  prompt.Screen
	Frames   FrameGrabber
	Covers   CoverCopier
	Temp     TempFiles
	// MayCall is asked before each call for its highest cost: an error, and the call is not sent.
	MayCall func(highestUSD float64) error
}

// TrialCall is one call of a trial. Without an answer, it counts for its highest cost.
type TrialCall struct {
	Step                string // store.ScreenChoose or store.ScreenRead
	Pictures            int
	HighestUSD, CostUSD float64
	Usage               Usage
	Duration            time.Duration
	Cut                 bool // stopped at its cap of output tokens
}

// TrialReading is what one play of a trial gave.
type TrialReading struct {
	Frames, Sheets int
	Partial        bool
	// Chosen are the seconds of the frames read; Fallback tells that the choice gave no valid number.
	Chosen   []int
	Fallback bool
	// Written and Shown are the two parts as Hippo would keep them.
	Written, Shown string
	Calls          []TrialCall
}

// Video reads the screen of video.
func (t ScreenTrial) Video(ctx context.Context, video *os.File) (reading TrialReading, err error) {
	grabbing, cancel := context.WithTimeout(ctx, framegrab.Timeout)
	grabbed, err := t.Frames.Grab(grabbing, video)
	cancel()
	defer func() { err = errors.Join(err, grabbed.Close()) }()
	if err != nil {
		return reading, fmt.Errorf("take the frames: %w", err)
	}
	if grabbed.Reason != framegrab.ReasonOK || len(grabbed.Frames) == 0 {
		return reading, fmt.Errorf("take the frames: %s", grabbed.Reason)
	}
	reading.Frames, reading.Sheets, reading.Partial = len(grabbed.Frames), grabbed.Sheets, grabbed.Partial

	chosen := evenlySpaced(len(grabbed.Frames), MaxReadFrames)
	if len(grabbed.Frames) > MaxReadFrames {
		sheets := make([]framegrab.Picture, 0, grabbed.Sheets)
		for i := range grabbed.Sheets {
			sheet, err := grabbed.Sheet(i)
			if err != nil {
				return reading, err
			}
			sheets = append(sheets, sheet)
		}
		answer, err := t.call(ctx, &reading, chooseCall(t.Prompts, sheets), ChooseTimeout)
		if err != nil {
			return reading, err
		}
		if t.Analyzer != nil {
			seconds := make([]int, len(grabbed.Frames))
			for i, f := range grabbed.Frames {
				seconds[i] = f.Second
			}
			chosen, reading.Fallback = chosenFrames(answer.Text, seconds)
		}
	}
	frames := make([]framegrab.Picture, 0, len(chosen))
	for _, i := range chosen {
		frame, err := grabbed.Frame(i)
		if err != nil {
			return reading, err
		}
		frames = append(frames, frame)
		reading.Chosen = append(reading.Chosen, grabbed.Frames[i].Second)
	}
	return reading, t.read(ctx, &reading, readCall(t.Prompts, frames))
}

// Cover reads cover alone, copied first as the one of a reel is.
func (t ScreenTrial) Cover(ctx context.Context, cover *os.File) (reading TrialReading, err error) {
	out, copied, err := t.Temp.NewFile()
	if err != nil {
		return reading, err
	}
	defer closeFiles(out, copied)
	result, err := t.Covers.Copy(ctx, cover, out)
	if err != nil {
		return reading, fmt.Errorf("copy the cover: %w", err)
	}
	if result.Reason != imagecopy.ReasonOK {
		return reading, fmt.Errorf("copy the cover: %s", result.Reason)
	}
	return reading, t.read(ctx, &reading, coverCall(t.Prompts, coverPicture(copied, result)))
}

// read sends the reading call and splits its answer.
func (t ScreenTrial) read(ctx context.Context, reading *TrialReading, call screenCall) error {
	answer, err := t.call(ctx, reading, call, ReadTimeout)
	if err != nil || t.Analyzer == nil {
		return err
	}
	reading.Written, reading.Shown = readAnswer(answer.Text, answer.StopReason == "max_tokens")
	return nil
}

// call prices call, asks whether it may leave, then sends it once.
func (t ScreenTrial) call(ctx context.Context, reading *TrialReading, call screenCall, timeout time.Duration) (Result, error) {
	made := TrialCall{Step: call.step, Pictures: len(call.pictures), HighestUSD: call.highestCost(t.Prices)}
	if t.Analyzer == nil {
		reading.Calls = append(reading.Calls, made)
		return Result{}, nil
	}
	if err := t.MayCall(made.HighestUSD); err != nil {
		return Result{}, err
	}
	w, body, err := t.Temp.NewFile()
	if err != nil {
		return Result{}, err
	}
	defer closeFiles(w, body)
	if err := writeScreenBody(w, t.Model, t.Prompts.System, call); err != nil {
		return Result{}, err
	}
	info, err := w.Stat()
	if err != nil {
		return Result{}, err
	}
	calling, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	began := time.Now()
	answer, err := t.Analyzer.Message(calling, io.NewSectionReader(body, 0, info.Size()), info.Size())
	made.Duration = time.Since(began)
	made.Usage, made.CostUSD, made.Cut = answer.Usage, CallCost(answer.Usage, t.Prices), answer.StopReason == "max_tokens"
	var rejected *RejectedError
	if err != nil && !errors.As(err, &rejected) {
		made.CostUSD = made.HighestUSD // it may have been billed
	}
	reading.Calls = append(reading.Calls, made)
	if err != nil {
		return Result{}, fmt.Errorf("%s: %w", stepName(call.step), err)
	}
	return answer, nil
}

// stepName names a step in an error.
func stepName(step string) string {
	if step == store.ScreenChoose {
		return "the choice"
	}
	return "the reading"
}
