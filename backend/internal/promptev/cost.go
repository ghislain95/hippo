package promptev

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// The bound of a call (design D4 of prompt-eval) counts one token for two bytes of the request,
// when a token is about 3 to 4 bytes of French, a little under 3 with the tokenizer of Claude
// Haiku 5.5; each image as the highest visual-token limit of the models used
// (https://platform.claude.com/docs/en/build-with-claude/vision, read on 2026-12-15); and the
// whole output cap. The likely cost is a rough figure, to agree on a run: three bytes a token,
// and the output of a technical article (docs/spec-v1.md, « Coûts et garde-fous »).
const (
	boundBytesPerToken  = 2
	likelyBytesPerToken = 3
	tokensPerImage      = 4784
	likelyOutputTokens  = 2000
)

// Model is a model to play, with its standard prices.
type Model struct {
	Name   string
	Prices analysis.Prices
	// Long is the price of the long prompts, nil for a model that has one price.
	Long *LongPrompt
}

// LongPrompt is the standard price of every token of a call whose prompt, cached tokens
// included, is over Over tokens.
type LongPrompt struct {
	Over   int64
	Prices analysis.Prices
}

// Cost is the cost in US dollars of a direct call of u tokens.
func (m Model) Cost(u analysis.Usage) float64 {
	prices := m.Prices
	if m.Long != nil && u.Input+u.CacheWrite5m+u.CacheWrite1h+u.CacheRead > m.Long.Over {
		prices = m.Long.Prices
	}
	return analysis.CallCost(u, prices)
}

// request is what the cost of a call depends on.
type request struct {
	textBytes, images, maxTokens int64
}

// readRequest measures the body of a direct call: the data of its images apart.
func readRequest(raw []byte) (request, error) {
	var body struct {
		MaxTokens int64 `json:"max_tokens"`
		Messages  []struct {
			Content []struct {
				Type   string `json:"type"`
				Source struct {
					Data string `json:"data"`
				} `json:"source"`
			} `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(raw, &body); err != nil || body.MaxTokens <= 0 {
		return request{}, errors.New("the request of the analysis has no readable output cap")
	}
	r := request{textBytes: int64(len(raw)), maxTokens: body.MaxTokens}
	for _, message := range body.Messages {
		for _, block := range message.Content {
			if block.Type == "image" {
				r.images++
				r.textBytes -= int64(len(block.Source.Data))
			}
		}
	}
	return r, nil
}

// bound is the most the call r can cost on m: its whole input written to the prompt cache, the
// dearest an input token can be in these requests, and its whole output cap used.
func (r request) bound(m Model) float64 {
	return m.Cost(analysis.Usage{CacheWrite5m: r.input(boundBytesPerToken), Output: r.maxTokens})
}

// likely is about what the call r costs on m.
func (r request) likely(m Model) float64 {
	return m.Cost(analysis.Usage{Input: r.input(likelyBytesPerToken), Output: min(likelyOutputTokens, r.maxTokens)})
}

func (r request) input(bytesPerToken int64) int64 {
	return (r.textBytes+bytesPerToken-1)/bytesPerToken + r.images*tokensPerImage
}

// errDryRun is what the meter answers the analysis on a dry run: nothing is sent.
var errDryRun = errors.New("dry run: nothing sent")

// meter stands between the analysis of one case and the AI service. It prices the call from the
// very bytes to send, refuses it when its bound is over what is left to spend, and keeps the
// answer, which the analysis does not return when it rejects it. The batch calls of the embedded
// interface are never used: it is nil on a dry run.
type meter struct {
	analysis.Analyzer
	model   Model
	leftUSD float64
	dryRun  bool
	images  int64 // the images the request must hold

	// What the one call was.
	boundUSD, likelyUSD float64
	sent                bool
	answer              *analysis.Result
	err                 error // why nothing was sent, or the error of the service
}

// Message implements analysis.Analyzer.
func (m *meter) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	m.err = m.admit(body)
	if m.err != nil {
		return analysis.Result{}, m.err
	}
	m.sent = true
	answer, err := m.Analyzer.Message(ctx, body, size)
	if err != nil {
		m.err = err
		return analysis.Result{}, err
	}
	m.answer = &answer
	return answer, nil
}

// admit reads the request of body, rewinds it, and tells whether it may be sent.
func (m *meter) admit(body io.ReadSeeker) error {
	raw, err := io.ReadAll(body)
	if err != nil {
		return fmt.Errorf("read the request: %w", err)
	}
	if _, err := body.Seek(0, io.SeekStart); err != nil {
		return fmt.Errorf("rewind the request: %w", err)
	}
	r, err := readRequest(raw)
	if err != nil {
		return err
	}
	if r.images != m.images {
		// The service sends such an item without its image; here it would be paid for nothing.
		return errors.New("the image could not be copied")
	}
	m.boundUSD, m.likelyUSD = r.bound(m.model), r.likely(m.model)
	switch {
	case m.dryRun:
		return errDryRun
	case m.boundUSD > m.leftUSD:
		return ErrCap
	}
	return nil
}

// costUSD is what the call counts for, and whether that is its real cost. A call the service
// refused (4xx) costs nothing. Any other call without a readable answer may have been billed: it
// counts as its bound, so that the cap holds.
func (m *meter) costUSD() (usd float64, known bool) {
	var rejected *analysis.RejectedError
	switch {
	case m.answer != nil:
		return m.model.Cost(m.answer.Usage), true
	case !m.sent || errors.As(m.err, &rejected):
		return 0, true
	}
	return m.boundUSD, false
}
