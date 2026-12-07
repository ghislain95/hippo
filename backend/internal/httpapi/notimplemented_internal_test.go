package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/auth"
)

// stubbedExport is the server's handlers with GET /api/export answered as not implemented yet:
// since markdown-export (E4-10) every operation of the contract is implemented, so the scenarios
// of a declared operation not implemented yet stub one (markdown-export design D12).
type stubbedExport struct{ *handlers }

func (stubbedExport) ExportArchive(context.Context, ExportArchiveRequestObject) (ExportArchiveResponseObject, error) {
	return nil, errNotImplemented
}

// TestNotImplementedOperation follows the api-conventions spec, on the real server and its
// router, the operation stubbed: one subtest per scenario, named after it.
func TestNotImplementedOperation(t *testing.T) {
	t.Parallel()
	const (
		token  = "test-token-0123456789abcdef012345"
		userID = "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"
	)
	var logs bytes.Buffer
	server := newServer(Options{
		Auth:   auth.NewSingleUser(userID, auth.HashToken(token)),
		Logger: slog.New(slog.NewJSONHandler(&logs, &slog.HandlerOptions{Level: slog.LevelDebug})),
	}, func(h *handlers) StrictServerInterface { return stubbedExport{h} })
	get := func(t *testing.T) Problem {
		t.Helper()
		r := httptest.NewRequest(http.MethodGet, "/api/export", nil)
		r.Header.Set("Authorization", "Bearer "+token)
		w := httptest.NewRecorder()
		server.ServeHTTP(w, r)
		if w.Code != http.StatusNotImplemented || w.Header().Get("Content-Type") != "application/problem+json" {
			t.Fatalf("answer %d %q, want a 501 problem", w.Code, w.Header().Get("Content-Type"))
		}
		var problem Problem
		if err := json.Unmarshal(w.Body.Bytes(), &problem); err != nil {
			t.Fatal(err)
		}
		return problem
	}
	const notImplementedType = "urn:hippo:problem:not-implemented"

	t.Run("Errors are problem documents", func(t *testing.T) {
		t.Run("A business error uses its catalogue type", func(t *testing.T) {
			if problem := get(t); problem.Type != notImplementedType || problem.Status != http.StatusNotImplemented {
				t.Errorf("problem = %+v, want the type %s", problem, notImplementedType)
			}
		})
	})

	t.Run("Declared but not implemented routes answer 501", func(t *testing.T) {
		t.Run("Declared route not implemented yet", func(t *testing.T) {
			if problem := get(t); problem.Type != notImplementedType {
				t.Errorf("type = %q, want %s", problem.Type, notImplementedType)
			}
		})
	})

	t.Run("logs a not implemented route below the error level", func(t *testing.T) {
		logs.Reset()
		get(t)
		if strings.Contains(logs.String(), `"level":"ERROR"`) || !strings.Contains(logs.String(), `"msg":"operation not implemented"`) {
			t.Errorf("logs = %s, want the 501 below the error level", logs.String())
		}
	})
}
