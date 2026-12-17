// Package mistral is the analysis.Transcriber backed by Voxtral, through the European endpoint of
// Mistral (RG-106, ADR-0046): the only package that knows its address.
//
// A call sends the name of the model and the sound of a reel, nothing else: no language, no title,
// no caption, no id. It is sent once, whatever comes back. Errors carry an HTTP status and a class
// at most: never the message of the service (it may quote the request), nor the key.
package mistral

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime/multipart"
	"net"
	"net/http"
	"net/textproto"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/soundcopy"
)

const (
	endpoint = "https://api.eu.mistral.ai/v1/audio/transcriptions"
	// maxAnswer bounds the answer read, and maxProblem the one of a refusal, read for its code only.
	maxAnswer  = 1 << 20
	maxProblem = 16 << 10
	// undecodableCode is the code of a 400 about the file: it cannot be decoded.
	undecodableCode = "3310"
)

// Classes of a call without transcript, for the logs.
const (
	reasonUndecodable = "service_undecodable"
	reasonStatus      = "service_status"
	reasonNoAnswer    = "service_no_answer"
	reasonTimeout     = "service_timeout"
	reasonUnreadable  = "service_unreadable"
)

// Client talks to the transcription service with one key.
type Client struct {
	key      string
	endpoint string
	timeout  time.Duration
	http     *http.Client
}

// Option configures a Client.
type Option func(*Client)

// WithEndpoint sends the sounds to url instead of the service (tests).
func WithEndpoint(url string) Option { return func(c *Client) { c.endpoint = url } }

// WithTimeout bounds a call by d instead of analysis.TranscriptionTimeout (tests).
func WithTimeout(d time.Duration) Option { return func(c *Client) { c.timeout = d } }

// New returns a client for apiKey.
func New(apiKey string, opts ...Option) (*Client, error) {
	if apiKey == "" {
		return nil, errors.New("mistral: an API key is required")
	}
	c := &Client{
		key: apiKey, endpoint: endpoint, timeout: analysis.TranscriptionTimeout,
		http: &http.Client{
			Transport: &http.Transport{
				Proxy:                  nil,
				DialContext:            (&net.Dialer{Timeout: 10 * time.Second}).DialContext,
				TLSHandshakeTimeout:    10 * time.Second,
				MaxResponseHeaderBytes: 64 << 10,
				ForceAttemptHTTP2:      true,
				// A new connection for each sound: net/http then never sends one again by itself.
				DisableKeepAlives: true,
			},
			// The key would go to another host: the 3xx comes back, and is no usable answer.
			CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
		},
	}
	for _, opt := range opts {
		opt(c)
	}
	return c, nil
}

// Transcribe sends sound once (analysis.Transcriber).
func (c *Client) Transcribe(ctx context.Context, sound soundcopy.Sound) (analysis.Transcript, error) {
	call, cancel := context.WithTimeout(ctx, c.timeout)
	defer cancel()
	// failed tells a stop of the backend from a service that gives nothing.
	failed := func(reason string, status int) (analysis.Transcript, error) {
		switch {
		case ctx.Err() != nil:
			return analysis.Transcript{}, fmt.Errorf("transcribe: %w", ctx.Err())
		case call.Err() != nil:
			reason = reasonTimeout
		}
		return analysis.Transcript{}, &analysis.TranscriptionError{Err: analysis.ErrNoTranscript, Reason: reason, Status: status}
	}

	body, contentType, size, err := form(sound)
	if err != nil {
		return analysis.Transcript{}, err
	}
	req, err := http.NewRequestWithContext(call, http.MethodPost, c.endpoint, body)
	if err != nil {
		return analysis.Transcript{}, errors.New("transcribe: build the request")
	}
	req.ContentLength = size
	req.Header.Set("Authorization", "Bearer "+c.key)
	req.Header.Set("Content-Type", contentType)
	req.Header.Set("Accept", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return failed(reasonNoAnswer, 0)
	}
	defer func() { _ = resp.Body.Close() }() // read only

	status := resp.StatusCode
	switch {
	case status == http.StatusTooManyRequests:
		return analysis.Transcript{}, &analysis.TranscriptionError{Err: analysis.ErrOverloaded, Reason: reasonStatus, Status: status}
	case status == http.StatusBadRequest && isUndecodable(resp.Body):
		return analysis.Transcript{}, &analysis.TranscriptionError{Err: analysis.ErrUndecodable, Reason: reasonUndecodable, Status: status}
	case status >= 400 && status < 500:
		return analysis.Transcript{}, &analysis.TranscriptionError{Err: analysis.ErrRefused, Reason: reasonStatus, Status: status}
	case status != http.StatusOK:
		return failed(reasonStatus, status)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, maxAnswer+1))
	if err != nil {
		return failed(reasonNoAnswer, status)
	}
	var answer struct {
		Text  *string         `json:"text"`
		Usage json.RawMessage `json:"usage"`
	}
	if len(raw) > maxAnswer || json.Unmarshal(raw, &answer) != nil || answer.Text == nil {
		return failed(reasonUnreadable, status)
	}
	var usage struct {
		Seconds float64 `json:"prompt_audio_seconds"`
	}
	if json.Unmarshal(answer.Usage, &usage) != nil { // the text is paid: it is not lost for that
		usage.Seconds = 0
	}
	return analysis.Transcript{Text: *answer.Text, Seconds: max(usage.Seconds, 0)}, nil
}

// form is the body of a call, streamed from the sound, with its type and its length.
func form(sound soundcopy.Sound) (body io.Reader, contentType string, size int64, err error) {
	var head bytes.Buffer
	w := multipart.NewWriter(&head)
	if err := w.WriteField("model", analysis.TranscriptionModel); err != nil {
		return nil, "", 0, fmt.Errorf("transcribe: %w", err)
	}
	if _, err := w.CreatePart(textproto.MIMEHeader{
		"Content-Disposition": {`form-data; name="file"; filename="audio.m4a"`},
		"Content-Type":        {"audio/mp4"},
	}); err != nil {
		return nil, "", 0, fmt.Errorf("transcribe: %w", err)
	}
	before := bytes.Clone(head.Bytes())
	head.Reset()
	if err := w.Close(); err != nil {
		return nil, "", 0, fmt.Errorf("transcribe: %w", err)
	}
	after := head.Bytes()
	return io.MultiReader(bytes.NewReader(before), sound.Reader(), bytes.NewReader(after)), w.FormDataContentType(),
		int64(len(before)) + sound.Size() + int64(len(after)), nil
}

// isUndecodable tells whether the body of a 400 says that the file cannot be decoded. Its message
// is not kept.
func isUndecodable(body io.Reader) bool {
	raw, err := io.ReadAll(io.LimitReader(body, maxProblem))
	if err != nil {
		return false
	}
	var problem struct {
		Code json.RawMessage `json:"code"` // a number or a string
	}
	return json.Unmarshal(raw, &problem) == nil && string(bytes.Trim(problem.Code, `"`)) == undecodableCode
}
