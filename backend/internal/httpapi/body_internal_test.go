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

	"github.com/ghislain95/hippo/backend/internal/analysis"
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

	t.Run("a share preview gets 5 minutes to be read and answered", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPut, "/api/items/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E/share-preview", strings.NewReader("picture"))
		r.Pattern = putSharePreviewPattern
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

	t.Run("an immediate analysis gets 7 minutes to be answered", func(t *testing.T) {
		r := httptest.NewRequest(http.MethodPost, "/api/items/01JB8Z6Q4M1X2Y3Z4A5B6C7D8E/analyze", nil)
		r.Pattern = analyzeItemPattern
		start := time.Now()
		w := serve(t, r)
		for name, deadline := range map[string]time.Time{"write": w.write, "read": w.read} {
			if deadline.Before(start.Add(7*time.Minute)) || deadline.After(time.Now().Add(7*time.Minute)) {
				t.Errorf("%s deadline = %v, want 7 minutes after %v", name, deadline, start)
			}
		}
		// The step of a reel, its margin and the call, then 45 s to answer (reel-images design D8).
		if analysisTimeout < analysis.DirectAnalysisTimeout+45*time.Second {
			t.Errorf("analysisTimeout %v, under the %v of an immediate analysis and 45 s", analysisTimeout, analysis.DirectAnalysisTimeout)
		}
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
		{updateItemPattern, `{"secondary_category_ids": []}`, "secondary_category_ids", "[]", nil},
		{updateReadingProgressPattern, `{"read_progress": 0.5}`, "read_progress", "0.5", nil},
		{completeReviewPattern, `{"reviewed_until": "2026-10-27T09:00:00Z"}`, "reviewed_until", `"2026-10-27T09:00:00Z"`, nil},
		{createCategoryPattern, `{"name": "Photo"}`, "name", `"Photo"`, []string{`{"name": "Photo", "color": null, "parent_id": null}`}},
		{arrangeCategoriesPattern, `{"moves": []}`, "moves", "[]", []string{`{"moves": [{"category_id": 3, "parent_id": null}]}`}},
		{updateCategoryPattern, `{"name": "Photo"}`, "name", `"Photo"`, []string{`{"color": null, "description": null}`}},
		{mergeCategoryPattern, `{"target_id": 3}`, "target_id", "3", nil},
		{createContentTypePattern, `{"name": "Podcast"}`, "name", `"Podcast"`, []string{`{"name": "Podcast", "description": null}`}},
		{updateContentTypePattern, `{"name": "Podcast"}`, "name", `"Podcast"`, []string{`{"description": null}`}},
		{mergeContentTypePattern, `{"target_key": "resource"}`, "target_key", `"resource"`, nil},
		{updateTagPattern, `{"name": "golang"}`, "name", `"golang"`, nil},
		{mergeTagPattern, `{"target_id": 3}`, "target_id", "3", nil},
		{followTopicPattern, `{"name": "Vélo", "text": "Les pistes.", "feed_ids": [], "catalogue_feeds": []}`, "name", `"Vélo"`, nil},
		{updateTopicPattern, `{"name": "Vélo"}`, "name", `"Vélo"`, nil},
		{lookupFeedPattern, `{"address": "example.com"}`, "address", `"example.com"`, nil},
		{addFeedPattern, `{"url": "example.com", "section": "general", "topic_ids": []}`, "url", `"example.com"`, nil},
		{updateFeedPattern, `{"active": true}`, "active", "true", nil},
		{
			changeShoppingListPattern, `{"changes": []}`, "changes", "[]",
			[]string{`{"changes": [{"id": "a", "put_recipe": {"item_id": "b", "title": "c", "portions": null, "lines": [{"id": "d", "name": "e", "quantity": null, "factor": 1}]}}]}`},
		},
		{
			followEventPattern, `{"id": "a", "date": "2026-12-17", "made_at": "2026-12-17T04:05:00Z", "section": "general", "position": 1}`,
			"section", `"general"`, nil,
		},
		{changeFollowPattern, `{"stopped": true}`, "stopped", "true", nil},
		{markEditionStoryPattern, `{"made_at": "2026-12-17T04:05:00Z", "read": true}`, "read", "true", nil},
		{setEditionGesturesPattern, `{"right": "read", "left": "none"}`, "left", `"none"`, nil},
		{setItemGesturesPattern, `{"right": "pin", "left": "none"}`, "left", `"none"`, nil},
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
				want := http.StatusNoContent
				if body == `null` && nullRefused(b.pattern) {
					want = http.StatusBadRequest // the zero value would be a gesture
				}
				if code := serveStrict(b.pattern, body); code != want {
					t.Errorf("%s answers %d, want %d", body, code, want)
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
				if code := serveStrict(b.pattern, body); code != http.StatusBadRequest {
					t.Errorf("%s answers %d, want 400", body, code)
				}
			}
		})
	}
}

// TestStrictJSONBodiesNestedObjects checks that an object of a strict body is held to the same rules
// at any depth (shopping-list design D2): in a list, in an object of that list, and in a list of
// that object.
func TestStrictJSONBodiesNestedObjects(t *testing.T) {
	t.Parallel()
	const (
		tick = `"ids": ["a"], "ticked": true`
		line = `"id": "a", "name": "b", "quantity": null, "factor": 1`
		put  = `"item_id": "a", "title": "b", "portions": null, "lines": [{` + line + `}]`
	)
	inTick := func(members string) string { return `{"changes": [{"id": "c", "tick": {` + members + `}}]}` }
	inPut := func(members string) string { return `{"changes": [{"id": "c", "put_recipe": {` + members + `}}]}` }
	inLine := func(members string) string {
		return inPut(`"item_id": "a", "title": "b", "portions": null, "lines": [{` + members + `}]`)
	}
	for _, c := range []struct {
		name, body string
		want       int
	}{
		{"an object whole", inTick(tick), http.StatusNoContent},
		{"an object in an object whole", inPut(put), http.StatusNoContent},
		{"a missing member", inTick(`"ids": ["a"]`), http.StatusBadRequest},
		{"an empty object", inTick(""), http.StatusBadRequest},
		{"a null member", inTick(`"ids": ["a"], "ticked": null`), http.StatusBadRequest},
		{"a null list", inTick(`"ids": null, "ticked": true`), http.StatusBadRequest},
		{"a member twice", inTick(tick + `, "ticked": true`), http.StatusBadRequest},
		{"an undeclared member", inTick(tick + `, "note": ""`), http.StatusBadRequest},
		{"a member in another case", inTick(`"ids": ["a"], "Ticked": true`), http.StatusBadRequest},
		{"a null object", `{"changes": [{"id": "c", "tick": null}]}`, http.StatusBadRequest},
		{"an object twice", `{"changes": [{"id": "c", "tick": {` + tick + `}, "tick": {` + tick + `}}]}`, http.StatusBadRequest},
		{"a missing nullable member", inPut(`"item_id": "a", "title": "b", "lines": [{` + line + `}]`), http.StatusBadRequest},
		{"a missing member deeper", inLine(`"id": "a", "quantity": null, "factor": 1`), http.StatusBadRequest},
		{"a missing nullable member deeper", inLine(`"id": "a", "name": "b", "factor": 1`), http.StatusBadRequest},
		{"a null member deeper", inLine(`"id": "a", "name": null, "quantity": null, "factor": 1`), http.StatusBadRequest},
		{"a member twice deeper", inLine(line + `, "name": "b"`), http.StatusBadRequest},
		{"an undeclared member deeper", inLine(line + `, "group": null`), http.StatusBadRequest},
		{"a member in another case deeper", inLine(`"ID": "a", "name": "b", "quantity": null, "factor": 1`), http.StatusBadRequest},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := serveStrict(changeShoppingListPattern, c.body); got != c.want {
				t.Errorf("%s answers %d, want %d", c.body, got, c.want)
			}
		})
	}
}

// serveStrict sends body through strictJSONBodies as a request of pattern: 204 when it is passed on.
func serveStrict(pattern, body string) int {
	r := httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
	r.Pattern = pattern
	r.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	strictJSONBodies(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.WriteHeader(http.StatusNoContent)
	})).ServeHTTP(w, r)
	return w.Code
}

// TestStrictBodiesAreWalkedWhole guards what checkMembers and checkNested read of the generated
// types, at any depth. declaredMembers reads the tags of the fields but not the members
// encoding/json flattens from an anonymous field: a body with one would refuse its own members
// (design D4 of fix-strict-body-member-names). And checkNested does not go down a nullable object,
// a map, nor a list of them: a body with one would accept what the contract refuses.
func TestStrictBodiesAreWalkedWhole(t *testing.T) {
	t.Parallel()
	var walk func(t *testing.T, path string, typ reflect.Type)
	walk = func(t *testing.T, path string, typ reflect.Type) {
		t.Helper()
		for i := range typ.NumField() {
			field := typ.Field(i)
			at := path + "." + field.Name
			if field.Anonymous {
				t.Errorf("%s is an anonymous field", at)
			}
			nested := field.Type
			for nested.Kind() == reflect.Pointer || nested.Kind() == reflect.Slice {
				nested = nested.Elem()
			}
			if nested.Kind() == reflect.Map {
				held := nested.Elem()
				for held.Kind() == reflect.Pointer || held.Kind() == reflect.Slice {
					held = held.Elem()
				}
				if isObject(held) {
					t.Errorf("%s is a nullable object or list of objects, which checkNested does not check", at)
				}
			}
			if isObject(nested) {
				walk(t, at, nested)
			}
		}
	}
	for pattern, newBody := range strictBodies {
		typ := reflect.TypeOf(newBody()).Elem()
		walk(t, pattern+": "+typ.Name(), typ)
	}
}
