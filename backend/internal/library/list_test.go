package library_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// env is a library on a real SQLite database (docs/dev/testing.md), with one user.
type env struct {
	lib   *library.Service
	st    *store.Store
	path  string
	clock *clock
	user  string
	n     int
}

func newEnv(t *testing.T) *env {
	t.Helper()
	c := &clock{now: time.Date(2026, 11, 2, 10, 0, 0, 0, time.UTC)}
	st, path := storetest.OpenWithClock(t, c.Now)
	user, err := st.CreateUser(context.Background(), "owner", "hash")
	if err != nil {
		t.Fatalf("CreateUser: %v", err)
	}
	return &env{lib: library.NewService(st, c.Now), st: st, path: path, clock: c, user: user}
}

type clock struct {
	mu  sync.Mutex
	now time.Time
}

func (c *clock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.now
}

func (c *clock) advance(d time.Duration) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.now = c.now.Add(d)
}

// item captures a link of the user a minute after the previous one, titled title, and returns
// its id.
func (e *env) item(t *testing.T, title string) string {
	t.Helper()
	e.n++
	e.clock.advance(time.Minute)
	url := fmt.Sprintf("https://example.com/%d", e.n)
	item, _, err := e.st.CaptureItem(context.Background(), e.user,
		store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: title, URL: &url, NormalizedURL: &url},
		func(existing *string, _ time.Time) (*string, bool) { return existing, false })
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return item.ID
}

func (e *env) list(t *testing.T, req library.ListRequest) library.ListPage {
	t.Helper()
	page, err := e.lib.List(context.Background(), e.user, req)
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	return page
}

func ids(page library.ListPage) []string {
	out := make([]string, 0, len(page.Items))
	for _, item := range page.Items {
		out = append(out, item.ID)
	}
	return out
}

// closedEnv is a library whose store is closed: any read of the store fails, so that a page
// answered without error proves the store was not called.
func closedEnv(t *testing.T) *env {
	t.Helper()
	e := newEnv(t)
	if err := e.st.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}
	return e
}

func TestListValidation(t *testing.T) {
	ctx := context.Background()
	e := newEnv(t)
	bad := func(name, field string, req library.ListRequest) {
		t.Helper()
		_, err := e.lib.List(ctx, e.user, req)
		var validation *library.ValidationError
		if !errors.As(err, &validation) || validation.Field != field {
			t.Errorf("%s: err = %v, want a ValidationError on %s", name, err, field)
		}
	}
	tags := make([]int64, 21)
	for i := range tags {
		tags[i] = int64(i + 1)
	}

	t.Run("parameters out of their bounds are refused, naming the field", func(t *testing.T) {
		bad("limit 0", "limit", library.ListRequest{Limit: new(0)})
		bad("limit 101", "limit", library.ListRequest{Limit: new(101)})
		bad("empty q", "q", library.ListRequest{Q: new("")})
		bad("type not a key", "type", library.ListRequest{TypeKey: new("Recipe!")})
		bad("type of one letter", "type", library.ListRequest{TypeKey: new("r")})
		bad("type too long", "type", library.ListRequest{TypeKey: new("r" + strings.Repeat("e", 31))})
		bad("status", "status", library.ListRequest{Status: new("done")})
		bad("read status", "read_status", library.ListRequest{ReadStatus: new("done")})
		bad("21 tags", "tag", library.ListRequest{TagIDs: tags})
	})

	t.Run("a validation error does not quote the value", func(t *testing.T) {
		_, err := e.lib.List(ctx, e.user, library.ListRequest{TypeKey: new("tatin!")})
		if err == nil || strings.Contains(err.Error(), "tatin") {
			t.Errorf("err = %v, want an error without the value", err)
		}
	})

	t.Run("values within their bounds are accepted", func(t *testing.T) {
		for name, req := range map[string]library.ListRequest{
			"limit 1":                  {Limit: new(1)},
			"limit 100":                {Limit: new(100)},
			"type of 31 characters":    {TypeKey: new("r" + strings.Repeat("e", 30))},
			"type with digits":         {TypeKey: new("tech_article2")},
			"20 tags repeated":         {TagIDs: append(slices.Clone(tags[:20]), tags[:20]...)},
			"every processing status":  {Status: new("submitted")},
			"every reading status":     {ReadStatus: new("in_progress")},
			"a q of spaces":            {Q: new(" ")},
			"pinned and unsorted true": {Pinned: new(true), Unsorted: new(true)},
		} {
			if _, err := e.lib.List(ctx, e.user, req); err != nil {
				t.Errorf("%s: %v", name, err)
			}
		}
		for _, status := range []string{"queued", "extracted", "submitted", "analyzed", "failed"} {
			if _, err := e.lib.List(ctx, e.user, library.ListRequest{Status: &status}); err != nil {
				t.Errorf("status %s: %v", status, err)
			}
		}
		for _, status := range []string{"to_read", "in_progress", "read"} {
			if _, err := e.lib.List(ctx, e.user, library.ListRequest{ReadStatus: &status}); err != nil {
				t.Errorf("read status %s: %v", status, err)
			}
		}
	})
}

func TestListPages(t *testing.T) {
	t.Run("the default page holds 50 items and a next cursor", func(t *testing.T) {
		e := newEnv(t)
		for range 51 {
			e.item(t, "Note")
		}
		page := e.list(t, library.ListRequest{})
		if len(page.Items) != 50 || page.NextCursor == nil {
			t.Errorf("page of %d items, next %v; want 50 and a cursor", len(page.Items), page.NextCursor)
		}
	})

	t.Run("pages follow each other by cursor, the limit may change", func(t *testing.T) {
		e := newEnv(t)
		var want []string
		for range 5 {
			want = append([]string{e.item(t, "Note")}, want...)
		}
		first := e.list(t, library.ListRequest{Limit: new(2)})
		second := e.list(t, library.ListRequest{Limit: new(3), Cursor: first.NextCursor})
		if got := append(ids(first), ids(second)...); !slices.Equal(got, want) || second.NextCursor != nil {
			t.Errorf("pages %v then %v (next %v), want %v and no next cursor", ids(first), ids(second), second.NextCursor, want)
		}
	})

	t.Run("search pages follow each other by cursor", func(t *testing.T) {
		e := newEnv(t)
		for i := range 5 {
			e.item(t, fmt.Sprintf("Tarte %d", i))
		}
		single := ids(e.list(t, library.ListRequest{Q: new("tarte")}))
		var got []string
		req := library.ListRequest{Q: new("tarte"), Limit: new(2)}
		for {
			page := e.list(t, req)
			got = append(got, ids(page)...)
			if page.NextCursor == nil {
				break
			}
			req.Cursor = page.NextCursor
		}
		if len(single) != 5 || !slices.Equal(got, single) {
			t.Errorf("pages %v, want the single page %v", got, single)
		}
	})

	t.Run("a cursor sent with other filters or another query is refused", func(t *testing.T) {
		e := newEnv(t)
		for range 3 {
			e.item(t, "Kubernetes docker")
		}
		list := e.list(t, library.ListRequest{Limit: new(1)})
		search := e.list(t, library.ListRequest{Q: new("kubernetes"), Limit: new(1)})
		for name, req := range map[string]library.ListRequest{
			"list cursor with a filter":      {Cursor: list.NextCursor, ReadStatus: new("read")},
			"list cursor with a query":       {Cursor: list.NextCursor, Q: new("kubernetes")},
			"search cursor with another q":   {Cursor: search.NextCursor, Q: new("docker")},
			"search cursor without a query":  {Cursor: search.NextCursor},
			"a malformed cursor":             {Cursor: new("not-a-cursor")},
			"a sync cursor":                  {Cursor: new("s1.eyJlIjoieCJ9")},
			"a sync token":                   {Cursor: new("t1.eyJlIjoieCJ9")},
			"an empty cursor":                {Cursor: new("")},
			"a search cursor with its query": {Cursor: search.NextCursor, Q: new("kubernetes"), TypeKey: new("tip")},
		} {
			if _, err := e.lib.List(context.Background(), e.user, req); !errors.Is(err, library.ErrBadCursor) {
				t.Errorf("%s: err = %v, want ErrBadCursor", name, err)
			}
		}
		if _, err := e.lib.List(context.Background(), e.user, library.ListRequest{Cursor: list.NextCursor, Pinned: new(false)}); err != nil {
			t.Errorf("list cursor with pinned=false: %v, want it accepted (pinned=false filters nothing)", err)
		}
	})

	t.Run("a cursor does not carry the query in clear", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Tarte tatin")
		e.item(t, "Tarte tatin")
		page := e.list(t, library.ListRequest{Q: new("tatin"), Limit: new(1)})
		if page.NextCursor == nil || strings.Contains(*page.NextCursor, "tatin") {
			t.Errorf("next cursor = %v, want one without the query", page.NextCursor)
		}
	})
}

func TestListWithoutStore(t *testing.T) {
	t.Run("unsorted with a category answers an empty page without reading the store", func(t *testing.T) {
		e := closedEnv(t)
		page, err := e.lib.List(context.Background(), e.user, library.ListRequest{Unsorted: new(true), CategoryID: new(int64(3))})
		if err != nil || len(page.Items) != 0 || page.Items == nil || page.NextCursor != nil {
			t.Errorf("page = %+v, %v; want an empty page and no error", page, err)
		}
	})

	t.Run("a query without searchable word answers an empty page without reading the store", func(t *testing.T) {
		e := closedEnv(t)
		for _, q := range []string{" ", "--", `"*"`, "« »"} {
			page, err := e.lib.List(context.Background(), e.user, library.ListRequest{Q: &q})
			if err != nil || len(page.Items) != 0 || page.Items == nil || page.NextCursor != nil {
				t.Errorf("q %q: page = %+v, %v; want an empty page and no error", q, page, err)
			}
		}
	})

	t.Run("a store failure is an error without the query", func(t *testing.T) {
		e := closedEnv(t)
		_, err := e.lib.List(context.Background(), e.user, library.ListRequest{Q: new("tatin")})
		if err == nil || strings.Contains(err.Error(), "tatin") {
			t.Errorf("err = %v, want an error without the query", err)
		}
	})
}

func TestItem(t *testing.T) {
	t.Run("the detail is the store's item, not found for an unknown id", func(t *testing.T) {
		e := newEnv(t)
		id := e.item(t, "Note")
		item, err := e.lib.Item(context.Background(), e.user, id)
		if err != nil || item.ID != id {
			t.Errorf("Item = %+v, %v; want the item %s", item, err, id)
		}
		if _, err := e.lib.Item(context.Background(), e.user, "not-a-ulid"); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Item(not-a-ulid) err = %v, want store.ErrNotFound", err)
		}
	})
}
