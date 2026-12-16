package paidrun_test

import (
	"bytes"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/paidrun"
)

func TestRefusalPrinter(t *testing.T) {
	const refused = `{"type":"error","error":{"type":"invalid_request_error","message":"Schema is too complex"}}`
	for _, tt := range []struct {
		name   string
		status int
		body   string
		want   string
	}{
		{"prints the message of a refusal", http.StatusBadRequest, refused, "the AI service refuses (400): Schema is too complex\n"},
		{"prints nothing of an answer", http.StatusOK, refused, ""},
		{"prints nothing of an error of the service", http.StatusInternalServerError, refused, ""},
		{"prints nothing of an overload", 529, refused, ""},
		{"prints the message of the last status of a refusal", 499, refused, "the AI service refuses (499): Schema is too complex\n"},
		{"prints nothing of a refusal it cannot read", http.StatusBadRequest, "<html>", ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(tt.status)
				_, _ = io.WriteString(w, tt.body)
			}))
			defer server.Close()
			var out bytes.Buffer
			req, err := http.NewRequestWithContext(t.Context(), http.MethodGet, server.URL, http.NoBody)
			if err != nil {
				t.Fatal(err)
			}
			req.Header.Set("x-api-key", "sk-ant-KEY-MUST-NOT-LEAK")
			res, err := paidrun.NewHTTPClient(&out).Do(req)
			if err != nil {
				t.Fatal(err)
			}
			defer func() { _ = res.Body.Close() }()
			if body, err := io.ReadAll(res.Body); err != nil || string(body) != tt.body {
				t.Errorf("the caller reads %q (%v), want the whole body", body, err)
			}
			if out.String() != tt.want || strings.Contains(out.String(), "LEAK") {
				t.Errorf("printed %q, want %q", out.String(), tt.want)
			}
		})
	}
}
