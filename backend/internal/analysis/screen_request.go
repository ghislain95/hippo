package analysis

import (
	"bufio"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"strconv"

	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/framegrab"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file writes the bodies of the two calls that read the screen of a reel (RG-107, reel-images
// design D4, D7): the choice of the frames on their sheets, then the reading of the frames chosen,
// or of the cover alone. A body holds the model, the fixed texts of docs/prompt/screen, a label per
// picture and the pictures: nothing about the item nor the user (RG-12, RG-92).

const (
	// ChooseMaxTokens and ReadMaxTokens cap the answers of the choice and of the reading: measured
	// at 308 to 789 and 430 to 2 204 tokens without thinking (trial of 2026-12-19).
	ChooseMaxTokens = 2_000
	ReadMaxTokens   = 8_000
	// MaxReadFrames is the most frames a reading holds.
	MaxReadFrames = 16

	// The highest input tokens of a picture, from the size Hippo gives it (design D7): a frame of
	// 720 × 1280 is 1 196 tokens by the rule of 28-pixel squares, a sheet of 1166 × 1546 was 2 361.
	frameTokens = 1_300
	sheetTokens = 2_600
	coverTokens = 2_600
	// The highest input tokens of the texts of a call: its system text, its labels and its
	// instruction.
	chooseTextTokens = 1_000
	readTextTokens   = 1_500
	// tokenSquare is the side of the squares an image is counted in (the vision guide,
	// https://platform.claude.com/docs/en/build-with-claude/vision).
	tokenSquare = 28
)

// screenPicture is one picture of a screen call: a frame or a sheet made by internal/framegrab, or the
// copy of a cover made by internal/imagecopy. Nothing else can be one: its fields are unexported and
// it is built by the three functions below, so that no code can hand a call the video, nor the cover
// as Instagram gave it.
type screenPicture struct {
	label         string
	width, height int
	tokens        int64 // the highest it is counted
	jpeg          func() io.Reader
}

// sheetPicture is the sheet n of a choice, counted from 1.
func sheetPicture(n int, p framegrab.Picture) screenPicture {
	return screenPicture{
		label: "Planche " + strconv.Itoa(n), width: p.Width(), height: p.Height(), tokens: sheetTokens, jpeg: p.Reader,
	}
}

// framePicture is the frame of a reading at rank, counted from 1, announced with its second.
func framePicture(rank int, p framegrab.Picture) screenPicture {
	return screenPicture{
		label: fmt.Sprintf("Image %d (à %d s)", rank, p.Second()), width: p.Width(), height: p.Height(),
		tokens: frameTokens, jpeg: p.Reader,
	}
}

// coverPicture is the cover of a reel without video, as copied by imagecopy into copied: re-encoded
// without metadata. A cover larger than a sheet is counted by its own size, so that its highest cost
// is never under its real one.
func coverPicture(copied *os.File, c imagecopy.Result) screenPicture {
	return screenPicture{
		label: "Image 1 (couverture)", width: c.Width, height: c.Height, tokens: max(coverTokens, squares(c.Width, c.Height)*11/10),
		jpeg: func() io.Reader { return io.NewSectionReader(copied, 0, c.Size) },
	}
}

// squares is the number of 28-pixel squares of a picture of w × h.
func squares(w, h int) int64 {
	return int64((w+tokenSquare-1)/tokenSquare) * int64((h+tokenSquare-1)/tokenSquare)
}

// screenCall is one of the two calls: its step (store.ScreenChoose or store.ScreenRead), its
// instruction and its pictures.
type screenCall struct {
	step        string
	instruction string
	maxTokens   int
	textTokens  int64
	pictures    []screenPicture
}

// highestCost is what the call may cost at most (design D7): the highest tokens of its pictures and
// texts, and its cap of output tokens, at the standard prices.
func (c screenCall) highestCost(prices Prices) float64 {
	input := c.textTokens
	for _, p := range c.pictures {
		input += p.tokens
	}
	return CallCost(Usage{Input: input, Output: int64(c.maxTokens)}, prices)
}

// writeScreenBody writes the Messages API body of call to w: the model, no thinking, the system text,
// then each picture after its label, then the instruction. The pictures are streamed in base64: one
// is never held whole in memory.
func writeScreenBody(w io.Writer, model, system string, call screenCall) error {
	b := bufio.NewWriter(w)
	quoted := func(s string) []byte {
		raw, _ := json.Marshal(s) // a string always encodes
		return raw
	}
	text := func(s string) {
		_, _ = b.WriteString(`{"type":"text","text":`)
		_, _ = b.Write(quoted(s))
		_, _ = b.WriteString(`}`)
	}
	_, _ = b.WriteString(`{"model":`)
	_, _ = b.Write(quoted(model))
	_, _ = b.WriteString(`,"max_tokens":` + strconv.Itoa(call.maxTokens) + `,"thinking":{"type":"disabled"},"system":`)
	_, _ = b.Write(quoted(system))
	_, _ = b.WriteString(`,"messages":[{"role":"user","content":[`)
	for _, p := range call.pictures {
		text(p.label)
		_, _ = b.WriteString(`,{"type":"image","source":{"type":"base64","media_type":"image/jpeg","data":"`)
		enc := base64.NewEncoder(base64.StdEncoding, b)
		if _, err := io.Copy(enc, p.jpeg()); err != nil {
			return fmt.Errorf("screen body: read a picture: %w", err)
		}
		if err := enc.Close(); err != nil {
			return fmt.Errorf("screen body: %w", err)
		}
		_, _ = b.WriteString(`"}},`)
	}
	text(call.instruction)
	_, _ = b.WriteString(`]}]}`)
	if err := b.Flush(); err != nil {
		return fmt.Errorf("screen body: %w", err)
	}
	return nil
}

// chooseCall is the choice among the frames of a video, from its sheets in their order.
func chooseCall(prompts prompt.Screen, sheets []framegrab.Picture) screenCall {
	call := screenCall{step: store.ScreenChoose, instruction: prompts.Choose, maxTokens: ChooseMaxTokens, textTokens: chooseTextTokens}
	for i, sheet := range sheets {
		call.pictures = append(call.pictures, sheetPicture(i+1, sheet))
	}
	return call
}

// readCall is the reading of frames, MaxReadFrames at most, in the order of the video.
func readCall(prompts prompt.Screen, frames []framegrab.Picture) screenCall {
	call := screenCall{step: store.ScreenRead, instruction: prompts.Read, maxTokens: ReadMaxTokens, textTokens: readTextTokens}
	for i, frame := range frames {
		call.pictures = append(call.pictures, framePicture(i+1, frame))
	}
	return call
}

// coverCall is the reading of the cover alone.
func coverCall(prompts prompt.Screen, cover screenPicture) screenCall {
	return screenCall{
		step: store.ScreenRead, instruction: prompts.Read, maxTokens: ReadMaxTokens, textTokens: readTextTokens,
		pictures: []screenPicture{cover},
	}
}
