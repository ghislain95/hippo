package httpapi

import (
	"bytes"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/auth"
)

func TestRequireAuth(t *testing.T) {
	t.Parallel()
	const token = "test-token-0123456789abcdef012345"
	authenticator := auth.NewSingleUser("01JB8Z6Q4M1X2Y3Z4A5B6C7D8E", auth.HashToken(token))

	var seenUserID string
	var seenOK bool
	next := http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) {
		seenUserID, seenOK = auth.UserID(r.Context())
	})
	handler := requireAuth(authenticator, "/api/", next)

	t.Run("puts the authenticated user in the request context", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/items", nil)
		req.Header.Set("Authorization", "Bearer "+token)
		handler.ServeHTTP(httptest.NewRecorder(), req)
		if !seenOK || seenUserID != "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E" {
			t.Errorf("user in context = %q, %v; want the authenticated user", seenUserID, seenOK)
		}
	})

	t.Run("accepts the Bearer scheme in any case", func(t *testing.T) {
		seenOK = false
		req := httptest.NewRequest(http.MethodGet, "/api/items", nil)
		req.Header.Set("Authorization", "bearer "+token)
		handler.ServeHTTP(httptest.NewRecorder(), req)
		if !seenOK {
			t.Error("a lowercase bearer scheme was rejected")
		}
	})

	t.Run("rejects a token sent without the Bearer scheme", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/items", nil)
		req.Header.Set("Authorization", token)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusUnauthorized {
			t.Errorf("status = %d, want 401", rec.Code)
		}
	})
}

func TestRecoverPanics(t *testing.T) {
	t.Parallel()
	t.Run("lets the abort of a streamed response through, untouched", func(t *testing.T) {
		var logs bytes.Buffer
		handler := recoverPanics(slog.New(slog.NewJSONHandler(&logs, nil)), http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusOK)
			_, _ = io.WriteString(w, "the start of a stream")
			http.NewResponseController(w).Flush() //nolint:errcheck // a failed flush shows in the body read below
			panic(http.ErrAbortHandler)
		}))
		server := httptest.NewServer(handler)
		t.Cleanup(server.Close)
		resp, err := server.Client().Get(server.URL)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = resp.Body.Close() }()
		body, err := io.ReadAll(resp.Body)
		if err == nil {
			t.Errorf("the body %q ended cleanly, want the connection aborted", body)
		}
		if resp.StatusCode != http.StatusOK || strings.Contains(string(body), "problem") || string(body) != "the start of a stream" {
			t.Errorf("answer %d %q, want 200 and the stream's start only, no problem", resp.StatusCode, body)
		}
		if logs.Len() != 0 {
			t.Errorf("logged %s, want nothing", logs.String())
		}
	})

	t.Run("turns a panic into a 500 problem", func(t *testing.T) {
		handler := recoverPanics(slog.New(slog.NewJSONHandler(io.Discard, nil)), http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
			panic("boom")
		}))
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))
		if rec.Code != http.StatusInternalServerError || rec.Header().Get("Content-Type") != "application/problem+json" {
			t.Errorf("got %d %q, want a 500 problem", rec.Code, rec.Header().Get("Content-Type"))
		}
	})
}
