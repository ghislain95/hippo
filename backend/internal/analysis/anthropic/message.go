package anthropic

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"

	"github.com/anthropics/anthropic-sdk-go/v2/option"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// messagesPath is the path of the Messages API, relative to the base URL.
const messagesPath = "v1/messages"

// Message sends the body of one Messages API request, size bytes of body, once (design D10 of
// analyze-and-retry), as CreateBatch sends a batch: streamed without GetBody, its
// Content-Length set by a middleware, zero retries; a second call would be a second bill. The
// answer is handed over unread (a raw *http.Response destination), read up to MaxResultLine
// bytes and decoded as a message of a results line, its text blocks and what a web search adds to it
// kept (web.go). A client error status (4xx) gives an
// analysis.RejectedError, a server error status (5xx) an analysis.ServerError, both with the
// status and the error type only; an answer over the bound, not JSON or not a message an error
// wrapping analysis.ErrUnreadableAnswer; no answer, a redirect or a done context an error that
// names neither the URL nor the key.
func (c *Client) Message(ctx context.Context, body io.ReadSeeker, size int64) (analysis.Result, error) {
	if _, err := body.Seek(0, io.SeekStart); err != nil {
		return analysis.Result{}, fmt.Errorf("message: rewind body: %w", err)
	}
	var raw *http.Response
	err := c.sdk.Post(ctx, messagesPath, io.LimitReader(body, size), &raw,
		option.WithMaxRetries(0),
		option.WithHeader("Content-Type", "application/json"),
		option.WithMiddleware(func(req *http.Request, next option.MiddlewareNext) (*http.Response, error) {
			req.ContentLength = size
			req.GetBody = nil
			return next(req)
		}),
	)
	if err != nil {
		return analysis.Result{}, fmt.Errorf("message: %w", callOutcome(ctx, err))
	}
	defer func() { _ = raw.Body.Close() }() // read below, or dropped past its bound
	answer, err := io.ReadAll(io.LimitReader(raw.Body, MaxResultLine+1))
	if err != nil {
		return analysis.Result{}, fmt.Errorf("message: read answer: %w", transportError(err))
	}
	if len(answer) > MaxResultLine {
		return analysis.Result{}, fmt.Errorf("message: answer over %d bytes: %w", MaxResultLine, analysis.ErrUnreadableAnswer)
	}
	var m messageBody
	if err := json.Unmarshal(answer, &m); err != nil || m.Type != "message" {
		return analysis.Result{}, fmt.Errorf("message: not a message: %w", analysis.ErrUnreadableAnswer)
	}
	result := analysis.Result{Kind: analysis.ResultSucceeded, Text: m.text()}
	m.fill(&result)
	result.Blocks, result.SearchErrors = m.textBlocks(), m.searchErrors()
	return result, nil
}

// callOutcome is outcome for a direct call: a server error status is returned as it is, not as
// an unknown outcome of a create, since a call creates nothing to reconcile.
func callOutcome(ctx context.Context, err error) error {
	out := outcome(ctx, err)
	var server *analysis.ServerError
	if errors.As(out, &server) {
		return server
	}
	return out
}
