package main

import (
	"context"
	"encoding/json/v2"
	"fmt"
	"io"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// What a request is likely to be, measured on three real readings; its output, the thinking included,
// is the mean of the two mornings of the trial (design D13).
const (
	likelyBytesPerToken = 2.9
	// The writing of the tech watch holds pages that a dry run does not read, and the one of the
	// general news the events in two languages, which titles alone do not join.
	likelyTechWriting    = 31_000
	likelyGeneralWriting = 8_000
)

var likelyOutput = map[string]int64{
	"sort general": 6_100, "sort tech": 5_900, "write general": 8_400, "write tech": 10_100,
}

// likelyCost is what a request of step is likely to cost, with input tokens.
func likelyCost(step string, input int64) float64 {
	usd, _ := newswriting.AnswerCost(analysis.Usage{Input: input, Output: likelyOutput[step]})
	return usd
}

// estimator is the AI of a dry run: it sends nothing, names no event and writes no text. The general
// news are then those that two media tell, which is close to what the AI chooses.
type estimator struct {
	stdout          io.Writer
	size            int   // of the last request
	maxTokens       int64 // its output cap
	likely, highest float64
}

// Message implements newswriting.Caller.
func (e *estimator) Message(_ context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	var request struct {
		MaxTokens int64 `json:"max_tokens"`
		Tools     []struct {
			Name string `json:"name"`
		} `json:"tools"`
	}
	if err := json.UnmarshalRead(io.LimitReader(body, size), &request); err != nil || len(request.Tools) != 1 {
		return analysis.Result{}, fmt.Errorf("a request with %d tools: %w", len(request.Tools), err)
	}
	e.size, e.maxTokens = int(size), request.MaxTokens
	answer := `{"events":[],"set_aside":[]}`
	if request.Tools[0].Name == prompt.WriteEvents {
		answer = `{"events":[]}`
	}
	return analysis.Result{
		Kind: analysis.ResultSucceeded, StopReason: "tool_use",
		ToolCalls: []analysis.ToolCall{{Name: request.Tools[0].Name, Input: []byte(answer)}},
		Usage:     analysis.Usage{Input: tokensIn(int(size)), Output: 1},
	}, nil
}

func tokensIn(size int) int64 { return int64(float64(size) / likelyBytesPerToken) }

// told prints the estimate of a request. A writing is counted at the highest cost of any: the AI
// chooses its events.
func (e *estimator) told(m *morning, c call) {
	step := c.Kind + " " + c.Section
	if c.Outcome != "ok" {
		e.line(m, step, "not measured: "+c.Outcome, 0, 0)
		return
	}
	what := fmt.Sprintf("%4d articles, %3d left out, %6d bytes", c.Sent, c.LeftOut, e.size)
	highest, input := newswriting.HighestCost(e.size, e.maxTokens), tokensIn(e.size)
	if c.Kind == "write" {
		highest, input = newswriting.HighestWritingCost(), max(input, likelyGeneralWriting)
	}
	e.line(m, step, what, likelyCost(step, input), highest)
	if step == "sort "+store.SectionTech {
		e.line(m, "write tech", "with the pages of the events the AI chooses", likelyCost("write tech", likelyTechWriting), newswriting.HighestWritingCost())
	}
}

func (e *estimator) line(m *morning, step, what string, likely, highest float64) {
	e.likely, e.highest = e.likely+likely, e.highest+highest
	fmt.Fprintf(e.stdout, "%s  %-13s  %-46s  likely $%.4f, at most $%.4f\n", runName(m), step, what, likely, highest)
}

// total prints the estimate of the whole run, beside what the earlier ones spent.
func (e *estimator) total(spent float64) {
	fmt.Fprintf(e.stdout, "total: likely $%.4f, at most $%.4f when each request leaves once; an unusable or missing answer is asked again\n", e.likely, e.highest)
	fmt.Fprintf(e.stdout, "ledger: $%.4f spent by the earlier runs, $%.4f left; a run stops before it can pass $%.2f over all the runs\n", spent, max(0, capUSD-spent), capUSD)
	if e.likely > capUSD-spent {
		fmt.Fprintln(e.stdout, "this run is likely to stop before its end")
	}
	fmt.Fprintln(e.stdout, "dry run: no site was contacted, nothing was sent; the sites that refuse the AI will make the requests shorter")
}

// allowing are the sites of a dry run: none is contacted, and each lets its pages be sent.
type allowing struct{}

func (allowing) Allowed(context.Context, string) bool        { return true }
func (allowing) Text(context.Context, string) (string, bool) { return "", false }
func (allowing) Counts() (hosts, unreadable int)             { return 0, 0 }
