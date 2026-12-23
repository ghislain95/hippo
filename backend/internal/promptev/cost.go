package promptev

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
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
	// likelyThinkingTokens are the output tokens of the thinking of a call: the 0.0005 $ it added to
	// the plays of a technical article, of one to three calls each (haiku-5-5 design D13).
	likelyThinkingTokens = 500
	// secondMaxTokens is the output cap of a second pass, the thinking aside (haiku-5-5 design D7).
	secondMaxTokens = 12000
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
	thinking                     bool
}

// readRequest measures the body of a direct call: the data of its images apart.
func readRequest(raw []byte) (request, error) {
	var body struct {
		MaxTokens int64           `json:"max_tokens"`
		Thinking  json.RawMessage `json:"thinking"`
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
	r := request{textBytes: int64(len(raw)), maxTokens: body.MaxTokens, thinking: len(body.Thinking) > 0}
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
	output := int64(likelyOutputTokens)
	if r.thinking {
		output += likelyThinkingTokens
	}
	return m.Cost(analysis.Usage{Input: r.input(likelyBytesPerToken), Output: min(output, r.maxTokens)})
}

func (r request) input(bytesPerToken int64) int64 {
	return (r.textBytes+bytesPerToken-1)/bytesPerToken + r.images*tokensPerImage
}

// errDryRun is what the meter answers the analysis on a dry run: nothing is sent.
var errDryRun = errors.New("dry run: nothing sent")

// second is the request of the second pass that may follow r (RG-39), before its fiche is known: the
// request of the first pass with a fiche of ficheTokens tokens and the missing passages, at their
// most, under the output cap of a second pass. The passages are extracts of the source, of
// sourceBytes bytes, that do not overlap: they are no longer than it, nor than their bounds, in
// characters of 4 bytes at most.
func (r request) second(ficheTokens, bytesPerToken, sourceBytes int64) request {
	r.textBytes += ficheTokens*bytesPerToken + min(sourceBytes, factcheck.MaxPassages*factcheck.MaxPassageLength*utf8.UTFMax)
	r.maxTokens = secondMaxTokens
	if r.thinking {
		r.maxTokens += analysis.ThinkingTokens
	}
	return r
}

// call is one direct call of the analysis of a case.
type call struct {
	boundUSD float64
	sent     bool
	answer   *analysis.Result
	err      error // why nothing was sent, or the error of the service
	duration time.Duration
}

// rawInput is the input of the tool call of the answer, nil when it has none.
func (c call) rawInput() json.RawMessage {
	if c.answer == nil || len(c.answer.ToolCalls) == 0 {
		return nil
	}
	return c.answer.ToolCalls[0].Input
}

// costUSD is what the call counts for, and whether that is its real cost. A call the service
// refused (4xx) costs nothing. Any other call without a readable answer may have been billed: it
// counts as its bound, so that the cap holds.
func (c call) costUSD(m Model) (usd float64, known bool) {
	var rejected *analysis.RejectedError
	switch {
	case c.answer != nil:
		return m.Cost(c.answer.Usage), true
	case !c.sent || errors.As(c.err, &rejected):
		return 0, true
	}
	return c.boundUSD, false
}

// meter stands between the analysis of one case and the AI service. It prices each call, the
// rejected answer asked again and the second pass included, from the very bytes to send, refuses it when its bound is over what is left
// to spend, and keeps the answers, which the analysis does not return when it rejects them. The
// batch calls of the embedded interface are never used: it is nil on a dry run.
type meter struct {
	analysis.Analyzer
	model   Model
	leftUSD float64 // before the first call
	dryRun  bool
	images  int64 // the images the request must hold
	// sourceBytes is the length of the text the fiche is checked against, zero when the case has
	// none: a dry run counts a second pass otherwise.
	sourceBytes int64

	boundUSD, likelyUSD float64 // of every call so far
	calls               []call
}

// Message implements analysis.Analyzer.
func (m *meter) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	c := call{}
	c.boundUSD, c.err = m.admit(body)
	if c.err == nil {
		c.sent = true
		var answer analysis.Result
		start := time.Now()
		if answer, c.err = m.Analyzer.Message(ctx, body, size); c.err == nil {
			c.answer = &answer
		}
		c.duration = time.Since(start)
	}
	m.calls = append(m.calls, c)
	if c.err != nil {
		return analysis.Result{}, c.err
	}
	return *c.answer, nil
}

// admit reads the request of body, rewinds it, and tells whether it may be sent, with the bound of
// its cost.
func (m *meter) admit(body io.ReadSeeker) (boundUSD float64, err error) {
	raw, err := io.ReadAll(body)
	if err != nil {
		return 0, fmt.Errorf("read the request: %w", err)
	}
	if _, err := body.Seek(0, io.SeekStart); err != nil {
		return 0, fmt.Errorf("rewind the request: %w", err)
	}
	r, err := readRequest(raw)
	if err != nil {
		return 0, err
	}
	if r.images != m.images {
		// The service sends such an item without its image; here it would be paid for nothing.
		return 0, errors.New("the image could not be copied")
	}
	boundUSD = r.bound(m.model)
	m.boundUSD += boundUSD
	m.likelyUSD += r.likely(m.model)
	if m.dryRun {
		// A rejected answer asked again is the same call once more (RG-35). It is rare: the likely
		// cost leaves it out.
		m.boundUSD += boundUSD
		if m.sourceBytes > 0 {
			m.boundUSD += r.second(r.maxTokens, boundBytesPerToken, m.sourceBytes).bound(m.model)
			m.likelyUSD += r.second(likelyOutputTokens, likelyBytesPerToken, m.sourceBytes).likely(m.model)
		}
		return boundUSD, errDryRun
	}
	if spent, _ := m.costUSD(); boundUSD > m.leftUSD-spent {
		return boundUSD, ErrCap
	}
	return boundUSD, nil
}

// costUSD is what the calls count for, and whether that is their real cost.
func (m *meter) costUSD() (usd float64, known bool) {
	known = true
	for _, c := range m.calls {
		cost, real := c.costUSD(m.model)
		usd, known = usd+cost, known && real
	}
	return usd, known
}

// usage are the tokens of every answer.
func (m *meter) usage() analysis.Usage {
	var sum analysis.Usage
	for _, c := range m.calls {
		if c.answer != nil {
			sum = sum.Add(c.answer.Usage)
		}
	}
	return sum
}

// fichesAsText counts the answers whose fiche is a text as the model wrote it. It reads the raw inputs:
// a repaired answer no longer tells it, and the analysis says nothing of a text it could not read.
func (m *meter) fichesAsText() int {
	n := 0
	for _, c := range m.calls {
		var answer struct {
			Fiche any `json:"fiche"`
		}
		if json.Unmarshal(c.rawInput(), &answer) != nil {
			continue // no call of the tool, or an input that is no object
		}
		if _, text := answer.Fiche.(string); text {
			n++
		}
	}
	return n
}

// durations are those of the calls sent, in their order.
func (m *meter) durations() []time.Duration {
	var all []time.Duration
	for _, c := range m.calls {
		if c.sent {
			all = append(all, c.duration)
		}
	}
	return all
}

// callAt returns the call of rank i, a zero one when it was not made.
func (m *meter) callAt(i int) call {
	if i >= len(m.calls) {
		return call{}
	}
	return m.calls[i]
}
