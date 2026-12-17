package httpapi

import (
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"
	"time"
)

// deadlineRecorder is a response writer that records the deadlines http.ResponseController
// sets on it, as the connection of a real server would apply them.
type deadlineRecorder struct {
	*httptest.ResponseRecorder
	read, write time.Time
}

func (d *deadlineRecorder) SetReadDeadline(deadline time.Time) error {
	d.read = deadline
	return nil
}

func (d *deadlineRecorder) SetWriteDeadline(deadline time.Time) error {
	d.write = deadline
	return nil
}

func TestBoundTransfers(t *testing.T) {
	t.Parallel()
	logger := slog.New(slog.NewJSONHandler(io.Discard, nil))
	serve := func(t *testing.T, r *http.Request) *deadlineRecorder {
		t.Helper()
		w := &deadlineRecorder{ResponseRecorder: httptest.NewRecorder()}
		boundTransfers(logger, newExportLimits(0, 0))(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		})).ServeHTTP(w, r)
		return w
	}
	// A deadline of 5 minutes from the request, give or take the time of the test.
	assertTransferDeadline := func(t *testing.T, name string, deadline, start time.Time) {
		t.Helper()
		if deadline.Before(start.Add(transferTimeout)) || deadline.After(time.Now().Add(transferTimeout)) {
			t.Errorf("%s deadline = %v, want 5 minutes after %v", name, deadline, start)
		}
	}

	t.Run("an upload gets 5 minutes to be read and answered", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items", strings.NewReader("--b--"))
		r.Pattern = createItemPattern
		r.Header.Set("Content-Type", "multipart/form-data; boundary=b")
		start := time.Now()
		w := serve(t, r)
		assertTransferDeadline(t, "read", w.read, start)
		assertTransferDeadline(t, "write", w.write, start)
	})

	t.Run("a download gets 5 minutes to be written", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodGet, "/api/assets/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E", nil)
		r.Pattern = getAssetPattern
		start := time.Now()
		w := serve(t, r)
		assertTransferDeadline(t, "write", w.write, start)
		if !w.read.IsZero() {
			t.Errorf("read deadline = %v, want the server's", w.read)
		}
	})

	t.Run("an immediate analysis gets 5 minutes to be answered", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E/analyze", nil)
		r.Pattern = analyzeItemPattern
		start := time.Now()
		w := serve(t, r)
		assertTransferDeadline(t, "write", w.write, start)
		assertTransferDeadline(t, "read", w.read, start)
	})

	t.Run("a retry keeps the server's timeouts", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E/retry", nil)
		r.Pattern = "POST /api/items/{item_id}/retry"
		w := serve(t, r)
		if !w.read.IsZero() || !w.write.IsZero() {
			t.Errorf("deadlines = %v, %v; want the server's", w.read, w.write)
		}
	})

	t.Run("a JSON capture keeps the server's timeouts", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items", strings.NewReader("{}"))
		r.Pattern = createItemPattern
		r.Header.Set("Content-Type", "application/json")
		w := serve(t, r)
		if !w.read.IsZero() || !w.write.IsZero() {
			t.Errorf("deadlines = %v, %v; want the server's", w.read, w.write)
		}
	})

	t.Run("a declared length over 21 MiB is refused before reading", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items", strings.NewReader("--b--"))
		r.Pattern = createItemPattern
		r.Header.Set("Content-Type", "multipart/form-data; boundary=b")
		r.ContentLength = maxMultipartBody + 1
		w := serve(t, r)
		if w.Code != http.StatusRequestEntityTooLarge || w.Header().Get("Content-Type") != "application/problem+json" {
			t.Errorf("answer %d %q, want 413 problem+json", w.Code, w.Header().Get("Content-Type"))
		}
	})
}

// TestStrictJSONBodiesMemberNames checks, on every operation with a strict body, that a member
// name matches the contract exactly and only once (fix-strict-body-member-names): encoding/json
// alone accepts another case and a member given twice, which also let a null through the
// refusal of nonNullMembers.
func TestStrictJSONBodiesMemberNames(t *testing.T) {
	t.Parallel()
	// A body each operation accepts, the name and value of one of its members, and bodies that
	// set a nullable member to null, which still pass.
	bodies := []struct {
		pattern, valid, member, value string
		nullable                      []string
	}{
		{createItemPattern, `{"url": "https://example.com/a"}`, "url", `"https://example.com/a"`, []string{`{"url": null, "note": "x"}`}},
		{updateItemPattern, `{"is_pinned": true}`, "is_pinned", "true", []string{`{"category_id": null}`, `{"user_note": null, "annotations": null}`}},
		{updateReadingProgressPattern, `{"read_progress": 0.5}`, "read_progress", "0.5", nil},
		{completeReviewPattern, `{"reviewed_until": "2026-10-27T09:00:00Z"}`, "reviewed_until", `"2026-10-27T09:00:00Z"`, nil},
		{createCategoryPattern, `{"name": "Photo"}`, "name", `"Photo"`, []string{`{"name": "Photo", "color": null, "parent_id": null}`}},
		{arrangeCategoriesPattern, `{"moves": []}`, "moves", "[]", []string{`{"moves": [{"category_id": 3, "parent_id": null}]}`}},
		{updateCategoryPattern, `{"name": "Photo"}`, "name", `"Photo"`, []string{`{"color": null, "description": null}`}},
		{mergeCategoryPattern, `{"target_id": 3}`, "target_id", "3", nil},
		{updateContentTypePattern, `{"name": "Podcast"}`, "name", `"Podcast"`, nil},
		{mergeContentTypePattern, `{"target_key": "resource"}`, "target_key", `"resource"`, nil},
		{updateTagPattern, `{"name": "golang"}`, "name", `"golang"`, nil},
		{mergeTagPattern, `{"target_id": 3}`, "target_id", "3", nil},
		{followTopicPattern, `{"name": "Vélo", "text": "Les pistes.", "feed_ids": [], "catalogue_feeds": []}`, "name", `"Vélo"`, nil},
		{updateTopicPattern, `{"name": "Vélo"}`, "name", `"Vélo"`, nil},
		{lookupFeedPattern, `{"address": "example.com"}`, "address", `"example.com"`, nil},
		{addFeedPattern, `{"url": "example.com", "section": "general", "topic_ids": []}`, "url", `"example.com"`, nil},
		{updateFeedPattern, `{"active": true}`, "active", "true", nil},
	}
	serve := func(pattern, body string) int {
		r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
		r.Pattern = pattern
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		strictJSONBodies(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		})).ServeHTTP(w, r)
		return w.Code
	}
	covered := map[string]bool{}
	for _, b := range bodies {
		covered[b.pattern] = true
	}
	for pattern := range strictBodies {
		if !covered[pattern] {
			t.Errorf("%s has a strict body this test does not cover", pattern)
		}
	}
	for _, b := range bodies {
		if _, ok := strictBody(b.pattern); !ok {
			t.Fatalf("%s has no strict body", b.pattern)
		}
		t.Run(b.pattern, func(t *testing.T) {
			for _, body := range append([]string{b.valid, `null`}, b.nullable...) {
				if code := serve(b.pattern, body); code != http.StatusNoContent {
					t.Errorf("%s answers %d, want it passed on", body, code)
				}
			}
			upper, title := strings.ToUpper(b.member), strings.ToUpper(b.member[:1])+b.member[1:]
			for _, body := range []string{
				`{"` + upper + `": ` + b.value + `}`,
				`{"` + title + `": ` + b.value + `}`,
				`{"` + title + `": null}`,
				`{"` + b.member + `": ` + b.value + `, "` + upper + `": ` + b.value + `}`,
				`{"` + b.member + `": ` + b.value + `, "` + b.member + `": ` + b.value + `}`,
				`{"` + b.member + `": ` + b.value + `, "` + b.member + `": null}`,
				`{"` + b.member + `": null, "` + b.member + `": ` + b.value + `}`,
			} {
				if code := serve(b.pattern, body); code != http.StatusBadRequest {
					t.Errorf("%s answers %d, want 400", body, code)
				}
			}
		})
	}
}

// TestStrictBodiesHaveNoAnonymousField guards declaredMembers, which reads the tags of the
// fields of a strict body but not the members encoding/json flattens from an anonymous field:
// a body with one would refuse its own members (design D4 of fix-strict-body-member-names).
func TestStrictBodiesHaveNoAnonymousField(t *testing.T) {
	t.Parallel()
	for pattern, newBody := range strictBodies {
		target := newBody()
		typ := reflect.TypeOf(target).Elem()
		for i := range typ.NumField() {
			field := typ.Field(i)
			if field.Anonymous {
				t.Errorf("%s: %s has the anonymous field %s", pattern, typ.Name(), field.Name)
			}
			// The objects of a list (checkNested).
			nested := field.Type
			if nested.Kind() == reflect.Pointer {
				nested = nested.Elem()
			}
			if nested.Kind() != reflect.Slice || nested.Elem().Kind() != reflect.Struct {
				continue
			}
			for j := range nested.Elem().NumField() {
				if inner := nested.Elem().Field(j); inner.Anonymous {
					t.Errorf("%s: %s has the anonymous field %s", pattern, nested.Elem().Name(), inner.Name)
				}
			}
		}
	}
}
