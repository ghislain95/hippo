package analysis_test

import (
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
)

// The tests of this file run an immediate analysis through the real pass and the real Anthropic
// client, against a local server that plays the Messages API (analyze-and-retry, task 5.4):
// never the network.

// clientEnv is an immediate env whose pass calls a local server through the real client.
type clientEnv struct {
	*immediateEnv
	hits atomic.Int32
}

// newClientEnv starts handler as the Messages API and a pass that calls it, with callTimeout
// as the bound of a call (zero: the default).
func newClientEnv(t *testing.T, callTimeout time.Duration, handler http.HandlerFunc) *clientEnv {
	t.Helper()
	e := &clientEnv{immediateEnv: &immediateEnv{resultsEnv: newResultsEnv(t)}}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		e.hits.Add(1)
		w.Header().Set("Content-Type", "application/json")
		handler(w, r)
	}))
	t.Cleanup(server.Close)
	client, err := anthropic.New("sk-ant-test-key-of-the-client-tests", anthropic.WithBaseURL(server.URL),
		anthropic.WithHTTPClient(server.Client()))
	if err != nil {
		t.Fatal(err)
	}
	cfg := e.cfg
	cfg.Analyzer, cfg.CallTimeout = client, callTimeout
	e.pass = e.newPass(t, cfg)
	return e
}

// wantUnavailable analyses id now and checks that nothing changed: ErrUnavailable, the item as
// before, no cost.
func (e *clientEnv) wantUnavailable(t *testing.T, id string) {
	t.Helper()
	before := e.item(t, e.userID, id)
	if _, err := e.analyze(id); !errors.Is(err, analysis.ErrUnavailable) {
		t.Errorf("Analyze = %v, want ErrUnavailable", err)
	}
	after := e.item(t, e.userID, id)
	if after.Status != before.Status || after.Attempts != before.Attempts || !after.UpdatedAt.Equal(before.UpdatedAt) ||
		after.ChangeSeq != before.ChangeSeq {
		t.Errorf("item changed: %s, attempts %d, seq %d → %s, %d, %d", before.Status, before.Attempts, before.ChangeSeq,
			after.Status, after.Attempts, after.ChangeSeq)
	}
	if n := len(e.calls(t)); n != 0 {
		t.Errorf("%d costs recorded, want none", n)
	}
}

func TestImmediateClient(t *testing.T) {
	t.Parallel()
	t.Run("Errors of the service change nothing", func(t *testing.T) {
		answers := []struct {
			status    int
			errorType string
		}{
			{401, "authentication_error"},
			{402, "billing_error"},
			{403, "permission_error"},
			{404, "not_found_error"},
			{409, "conflict_error"},
			{413, "request_too_large"},
			{429, "rate_limit_error"},
			{500, "api_error"},
			{504, "timeout_error"},
			{529, "overloaded_error"},
		}
		var next atomic.Int32
		e := newClientEnv(t, 0, func(w http.ResponseWriter, _ *http.Request) {
			a := answers[next.Add(1)-1]
			w.WriteHeader(a.status)
			_, _ = fmt.Fprintf(w, `{"type":"error","error":{"type":%q,"message":"MARKER-API-MESSAGE"}}`, a.errorType)
		})
		id := e.items(t, e.userID, 1)[0]
		for range answers {
			e.wantUnavailable(t, id)
		}
		if n := e.hits.Load(); n != int32(len(answers)) {
			t.Errorf("%d requests, want one per analysis", n)
		}
	})

	// A spend limit reached answers a 400 invalid_request_error (https://platform.claude.com/docs/en/api/errors,
	// read on 2026-11-30); an exhausted prepaid credit most likely too: not the item's fault.
	t.Run("A refusal about billing, credit or a spend limit changes nothing", func(t *testing.T) {
		messages := []string{
			"Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade.",
			"You have reached your specified workspace API usage limits: SPEND LIMIT reached.",
			"This request would exceed your organization's billing limit.",
		}
		var next atomic.Int32
		e := newClientEnv(t, 0, func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusBadRequest)
			_, _ = fmt.Fprintf(w, `{"type":"error","error":{"type":"invalid_request_error","message":%q}}`, messages[next.Add(1)-1])
		})
		id := e.items(t, e.userID, 1)[0]
		for range messages {
			e.wantUnavailable(t, id)
		}
		for _, m := range messages {
			if strings.Contains(e.logs.String(), m[:20]) {
				t.Errorf("the logs quote the API's message %q", m)
			}
		}
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "billing", "error_type": "invalid_request_error"})
	})

	t.Run("A server error is not retried", func(t *testing.T) {
		e := newClientEnv(t, 0, func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusInternalServerError)
			_, _ = fmt.Fprint(w, `{"type":"error","error":{"type":"api_error","message":"x"}}`)
		})
		e.wantUnavailable(t, e.items(t, e.userID, 1)[0])
		if n := e.hits.Load(); n != 1 {
			t.Errorf("%d requests, want exactly 1", n)
		}
	})

	t.Run("A lost connection is not retried", func(t *testing.T) {
		e := newClientEnv(t, 0, func(w http.ResponseWriter, _ *http.Request) {
			conn, _, err := http.NewResponseController(w).Hijack()
			if err == nil {
				_ = conn.Close()
			}
		})
		e.wantUnavailable(t, e.items(t, e.userID, 1)[0])
		if n := e.hits.Load(); n != 1 {
			t.Errorf("%d requests, want exactly 1", n)
		}
	})

	t.Run("An answer that never comes changes nothing", func(t *testing.T) {
		e := newClientEnv(t, 200*time.Millisecond, func(_ http.ResponseWriter, r *http.Request) {
			// The body read whole, the server sees the client leave (net/http reads ahead
			// only then).
			_, _ = io.Copy(io.Discard, r.Body)
			<-r.Context().Done()
		})
		id := e.items(t, e.userID, 1)[0]
		e.wantUnavailable(t, id)
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "no_answer"})
	})

	t.Run("An unreadable answer changes nothing", func(t *testing.T) {
		e := newClientEnv(t, 0, func(w http.ResponseWriter, _ *http.Request) {
			_, _ = fmt.Fprint(w, "<html>not json</html>")
		})
		id := e.items(t, e.userID, 1)[0]
		e.wantUnavailable(t, id)
		e.wantLog(t, map[string]string{"item_id": id, "outcome": "unreadable"})
	})
}
