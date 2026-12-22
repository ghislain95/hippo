package anthropic_test

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
)

// The tests of a direct call of an immediate analysis (analyze-and-retry, design D10), against a
// local server: never the network.

// messageBody is the body of a direct call, as internal/analysis writes it.
const messageBody = `{"model":"claude-haiku-4-5","max_tokens":4000,"messages":[{"role":"user","content":[{"type":"text","text":"x"}]}]}`

// messageAnswer is a message with one classify_item call, usage with or without the cache
// breakdown.
func messageAnswer(breakdown bool) string {
	cache := ""
	if breakdown {
		cache = `,"cache_creation":{"ephemeral_5m_input_tokens":10,"ephemeral_1h_input_tokens":20}`
	}
	return `{"id":"msg_01","type":"message","role":"assistant","model":"claude-haiku-4-5","content":[` +
		`{"type":"text","text":"Voici."},{"type":"tool_use","id":"toolu_01","name":"classify_item","input":{"title":"T"}}],` +
		`"stop_reason":"tool_use","stop_sequence":null,"usage":{"input_tokens":100,"output_tokens":20,` +
		`"cache_creation_input_tokens":30,"cache_read_input_tokens":40` + cache + `}}`
}

func send(ctx context.Context, t *testing.T, c *anthropic.Client) (analysis.Result, error) {
	t.Helper()
	return c.Message(ctx, bytes.NewReader([]byte(messageBody)), int64(len(messageBody)))
}

func TestMessage(t *testing.T) {
	ctx := context.Background()

	t.Run("sends the body as it is, with its length and the key, to v1/messages", func(t *testing.T) {
		var (
			path, key string
			length    int64
			got       []byte
		)
		s := newServer(t, func(w http.ResponseWriter, r *http.Request) {
			path, key, length = r.URL.Path, r.Header.Get("x-api-key"), r.ContentLength
			got, _ = io.ReadAll(r.Body)
			_, _ = io.WriteString(w, messageAnswer(true))
		})
		if _, err := send(ctx, t, newClient(t, s)); err != nil {
			t.Fatalf("Message: %v", err)
		}
		if path != "/v1/messages" || key != testKey || length != int64(len(messageBody)) || string(got) != messageBody {
			t.Errorf("request path %s, key %q, length %d, body %s; want /v1/messages, the key, %d, the body as given",
				path, key, length, got, len(messageBody))
		}
	})

	t.Run("reads a message with its tool call and its cache breakdown", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, messageAnswer(true)) })
		got, err := send(ctx, t, newClient(t, s))
		want := analysis.Usage{Input: 100, Output: 20, CacheWrite5m: 10, CacheWrite1h: 20, CacheRead: 40}
		if err != nil || got.Kind != analysis.ResultSucceeded || got.StopReason != "tool_use" || len(got.ToolCalls) != 1 ||
			got.ToolCalls[0].Name != "classify_item" || string(got.ToolCalls[0].Input) != `{"title":"T"}` || got.Usage != want ||
			got.CustomID != "" {
			t.Errorf("Message = %+v, %v; want one classify_item call and usage %+v", got, err, want)
		}
	})

	t.Run("keeps the text blocks of the message, in order, and nothing of its thinking", func(t *testing.T) {
		// The reading of the screen of a reel answers in text (reel-images design D4).
		answer := `{"id":"msg_02","type":"message","role":"assistant","model":"claude-haiku-5-5","content":[` +
			`{"type":"text","text":"ÉCRIT À L'ÉCRAN\n"},{"type":"thinking","thinking":"` + leak + `","signature":"c2ln"},` +
			`{"type":"text","text":"$ fictif init\nMONTRÉ\n1. Un terminal."}],` +
			`"stop_reason":"end_turn","usage":{"input_tokens":2400,"output_tokens":60}}`
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, answer) })
		got, err := send(ctx, t, newClient(t, s))
		want := "ÉCRIT À L'ÉCRAN\n$ fictif init\nMONTRÉ\n1. Un terminal."
		if err != nil || got.Text != want || got.StopReason != "end_turn" || len(got.ToolCalls) != 0 || got.Usage.Input != 2400 || got.Usage.Output != 60 {
			t.Errorf("Message = %+v, %v; want the text %q", got, err, want)
		}
		if strings.Contains(got.Text, leak) {
			t.Errorf("the text holds the thinking: %q", got.Text)
		}
	})

	t.Run("a message with a tool call keeps its text beside it", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, messageAnswer(true)) })
		if got, err := send(ctx, t, newClient(t, s)); err != nil || got.Text != "Voici." || len(got.ToolCalls) != 1 {
			t.Errorf("Message = %+v, %v; want the text Voici. and the tool call", got, err)
		}
	})

	t.Run("ignores the thinking of the model, and counts it in the output", func(t *testing.T) {
		const thought = "Une zibeline réfléchit."
		answer := strings.Replace(messageAnswer(true), `"content":[`, `"content":[`+
			`{"type":"thinking","thinking":"`+thought+`","signature":"c2lnbmF0dXJl"},{"type":"redacted_thinking","data":"`+thought+`"},`, 1)
		answer = strings.Replace(answer, `"output_tokens":20,`, `"output_tokens":320,"output_tokens_details":{"thinking_tokens":300},`, 1)
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, answer) })
		got, err := send(ctx, t, newClient(t, s))
		if err != nil || len(got.ToolCalls) != 1 || got.ToolCalls[0].Name != "classify_item" || string(got.ToolCalls[0].Input) != `{"title":"T"}` || got.Usage.Output != 320 {
			t.Errorf("Message = %+v, %v; want the classify_item call alone and 320 output tokens", got, err)
		}
		if strings.Contains(fmt.Sprintf("%+v", got), "zibeline") {
			t.Errorf("Message = %+v, want nothing of the thinking", got)
		}
	})

	t.Run("ignores the thinking blocks and keeps nothing of them", func(t *testing.T) {
		thinking := `"content":[{"type":"thinking","thinking":"` + leak + `","signature":"` + leak + `"},{"type":"redacted_thinking","data":"` + leak + `"},`
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
			_, _ = io.WriteString(w, strings.Replace(messageAnswer(true), `"content":[`, thinking, 1))
		})
		got, err := send(ctx, t, newClient(t, s))
		if err != nil || len(got.ToolCalls) != 1 || string(got.ToolCalls[0].Input) != `{"title":"T"}` {
			t.Errorf("Message = %+v, %v; want the tool call alone", got, err)
		}
		if strings.Contains(fmt.Sprintf("%+v", got), leak) {
			t.Errorf("the result holds the thinking: %+v", got)
		}
	})

	t.Run("counts every cache write as a 5-minute one without breakdown", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, messageAnswer(false)) })
		got, err := send(ctx, t, newClient(t, s))
		if want := (analysis.Usage{Input: 100, Output: 20, CacheWrite5m: 30, CacheRead: 40}); err != nil || got.Usage != want {
			t.Errorf("Message usage = %+v, %v; want %+v", got.Usage, err, want)
		}
	})

	for _, tc := range []struct {
		status    int
		errorType string
	}{
		{400, "invalid_request_error"},
		{401, "authentication_error"},
		{402, "billing_error"},
		{403, "permission_error"},
		{404, "not_found_error"},
		{409, "conflict_error"},
		{413, "request_too_large"},
		{429, "rate_limit_error"},
	} {
		t.Run(fmt.Sprintf("a %d %s is a rejected call with its status and type only", tc.status, tc.errorType), func(t *testing.T) {
			s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = fmt.Fprintf(w, `{"type":"error","error":{"type":%q,"message":%q}}`, tc.errorType, leak)
			})
			_, err := send(ctx, t, newClient(t, s))
			var rejected *analysis.RejectedError
			if !errors.As(err, &rejected) || rejected.Status != tc.status || rejected.Type != tc.errorType {
				t.Errorf("Message = %v, want a RejectedError %d %s", err, tc.status, tc.errorType)
			}
			wantClean(t, err)
			if n := s.requests.Load(); n != 1 {
				t.Errorf("%d requests, want 1", n)
			}
		})
	}

	t.Run("a 400 about billing, credit or a spend limit is marked billing, its message not kept", func(t *testing.T) {
		for _, tc := range []struct {
			message string
			billing bool
		}{
			{"Your credit balance is too low to access the Anthropic API. " + leak, true},
			{"Workspace Spend Limit reached. " + leak, true},
			{"Plans & BILLING: upgrade. " + leak, true},
			{"messages: field required. " + leak, false},
		} {
			s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = fmt.Fprintf(w, `{"type":"error","error":{"type":"invalid_request_error","message":%q}}`, tc.message)
			})
			_, err := send(ctx, t, newClient(t, s))
			var rejected *analysis.RejectedError
			if !errors.As(err, &rejected) || rejected.Status != 400 || rejected.Type != "invalid_request_error" || rejected.Billing != tc.billing {
				t.Errorf("message %q: Message = %+v, want a 400 invalid_request_error, billing %v", tc.message, rejected, tc.billing)
			}
			wantClean(t, err)
		}
	})

	t.Run("a billing_error status is never marked billing by its message", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusPaymentRequired)
			_, _ = fmt.Fprint(w, `{"type":"error","error":{"type":"billing_error","message":"credit balance"}}`)
		})
		_, err := send(ctx, t, newClient(t, s))
		var rejected *analysis.RejectedError
		if !errors.As(err, &rejected) || rejected.Status != 402 || rejected.Billing {
			t.Errorf("Message = %+v, want a 402 rejected call (no attempt by its status)", rejected)
		}
	})

	for _, tc := range []struct {
		status    int
		errorType string
	}{{500, "api_error"}, {504, "timeout_error"}, {529, "overloaded_error"}} {
		t.Run(fmt.Sprintf("a %d is a server error, sent once", tc.status), func(t *testing.T) {
			s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(tc.status)
				_, _ = fmt.Fprintf(w, `{"type":"error","error":{"type":%q,"message":%q}}`, tc.errorType, leak)
			})
			_, err := send(ctx, t, newClient(t, s))
			var server *analysis.ServerError
			if !errors.As(err, &server) || server.Status != tc.status || server.Type != tc.errorType {
				t.Errorf("Message = %v, want a ServerError %d", err, tc.status)
			}
			wantClean(t, err)
			if n := s.requests.Load(); n != 1 {
				t.Errorf("%d requests after a %d, want exactly 1", n, tc.status)
			}
		})
	}

	t.Run("a connection closed without answer is sent once and is no answer", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
			conn, _, err := http.NewResponseController(w).Hijack()
			if err != nil {
				t.Errorf("hijack: %v", err)
				return
			}
			_ = conn.Close()
		})
		got, err := send(ctx, t, newClient(t, s))
		var (
			rejected *analysis.RejectedError
			server   *analysis.ServerError
		)
		if err == nil || errors.As(err, &rejected) || errors.As(err, &server) || errors.Is(err, analysis.ErrUnreadableAnswer) {
			t.Errorf("Message = %+v, %v; want no answer", got, err)
		}
		wantClean(t, err)
		if n := s.requests.Load(); n != 1 {
			t.Errorf("%d requests after a lost connection, want exactly 1", n)
		}
	})

	t.Run("an answer over 4 MiB is unreadable", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) {
			answer := messageAnswer(true)
			_, _ = io.WriteString(w, answer[:len(answer)-1]+`,"padding":"`+strings.Repeat("x", anthropic.MaxResultLine)+`"}`)
		})
		if _, err := send(ctx, t, newClient(t, s)); !errors.Is(err, analysis.ErrUnreadableAnswer) {
			t.Errorf("Message = %v, want an unreadable answer", err)
		}
	})

	t.Run("an answer that is not JSON, or not a message, is unreadable", func(t *testing.T) {
		for _, answer := range []string{"<html>gateway</html>", `{"type":"completion"}`} {
			s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, answer) })
			_, err := send(ctx, t, newClient(t, s))
			if !errors.Is(err, analysis.ErrUnreadableAnswer) {
				t.Errorf("answer %q: Message = %v, want an unreadable answer", answer, err)
			}
			if err != nil && strings.Contains(err.Error(), answer) {
				t.Errorf("error %q quotes the answer", err)
			}
		}
	})

	t.Run("a cancelled context is no answer", func(t *testing.T) {
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, messageAnswer(true)) })
		cancelled, cancel := context.WithCancel(ctx)
		cancel()
		if _, err := send(cancelled, t, newClient(t, s)); !errors.Is(err, context.Canceled) {
			t.Errorf("Message = %v, want context.Canceled", err)
		}
	})
}
