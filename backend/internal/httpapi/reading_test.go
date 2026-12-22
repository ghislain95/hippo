package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/read-api/specs/item-reading/spec.md: one
// subtest per scenario, named after it, grouped by requirement. States no store function writes
// yet (pin, annotations, category or type of an item, a deleted item or tag) are written by
// storetest helpers (read-api design D20).

// page is a page of GET /api/items as the client reads it.
type page struct {
	IDs     []string
	Next    *string
	Entries []map[string]any
	Raw     []byte
}

// listItems sends GET /api/items?query for the owner of token and reads a 200 page.
func (f fixture) listItems(t *testing.T, token, query string) page {
	t.Helper()
	path := "/api/items"
	if query != "" {
		path += "?" + query
	}
	resp := f.get(t, path, token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET %s: status = %d, want 200; body %s", path, resp.StatusCode, raw)
	}
	if got := resp.Header.Get("Content-Type"); got != "application/json" {
		t.Errorf("Content-Type = %q, want application/json", got)
	}
	var body struct {
		Items      []map[string]any `json:"items"`
		NextCursor *string          `json:"next_cursor"`
	}
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decode page: %v", err)
	}
	if body.Items == nil {
		t.Fatalf("items = null, want an array; body %s", raw)
	}
	p := page{IDs: []string{}, Next: body.NextCursor, Entries: body.Items, Raw: raw}
	for _, entry := range body.Items {
		id, _ := entry["id"].(string)
		p.IDs = append(p.IDs, id)
	}
	return p
}

// list is listItems for the owner.
func (f fixture) list(t *testing.T, query string) page {
	t.Helper()
	return f.listItems(t, testToken, query)
}

// search lists the owner's items for q, with the other parameters of extra (key, value pairs).
func (f fixture) search(t *testing.T, q string, extra ...string) page {
	t.Helper()
	return f.list(t, params(append([]string{"q", q}, extra...)...))
}

// params encodes key, value pairs as a query string, in their order.
func params(pairs ...string) string {
	parts := make([]string, 0, len(pairs)/2)
	for i := 0; i+1 < len(pairs); i += 2 {
		parts = append(parts, url.QueryEscape(pairs[i])+"="+url.QueryEscape(pairs[i+1]))
	}
	return strings.Join(parts, "&")
}

// pages follows next_cursor from GET /api/items?query until it is null.
func (f fixture) pages(t *testing.T, query string) []page {
	t.Helper()
	var all []page
	next := ""
	for range 50 {
		q := query
		if next != "" {
			q = strings.TrimPrefix(query+"&"+params("cursor", next), "&")
		}
		p := f.list(t, q)
		all = append(all, p)
		if p.Next == nil {
			return all
		}
		next = *p.Next
	}
	t.Fatalf("more than 50 pages for %s", query)
	return nil
}

func idsOfPages(pages []page) []string {
	ids := []string{}
	for _, p := range pages {
		ids = append(ids, p.IDs...)
	}
	return ids
}

// readItem captures a link of the owner of token a minute after the previous capture, titled
// title unless empty, and returns its id.
func (f fixture) readItem(t *testing.T, token, title string) string {
	t.Helper()
	f.clock.Advance(time.Minute)
	body := fmt.Sprintf(`{"url": "https://example.com/r/%d"}`, f.clock.Now().UnixNano())
	_, item := capturedItem(t, f.capture(t, token, body), http.StatusCreated)
	id, _ := item["id"].(string)
	if title != "" {
		userID := f.userID
		if token == otherToken {
			userID = f.otherID
		}
		storetest.SetTitle(t, f.dbPath, userID, id, title)
	}
	return id
}

// titled is readItem for the owner.
func (f fixture) titled(t *testing.T, title string) string {
	t.Helper()
	return f.readItem(t, testToken, title)
}

// noteItem captures a note of the owner a minute after the previous capture.
func (f fixture) noteItem(t *testing.T, text string, private bool) string {
	t.Helper()
	f.clock.Advance(time.Minute)
	body, err := json.Marshal(map[string]any{"note": text, "is_private": private})
	if err != nil {
		t.Fatal(err)
	}
	_, item := capturedItem(t, f.capture(t, testToken, string(body)), http.StatusCreated)
	id, _ := item["id"].(string)
	return id
}

// category adds an active category of the owner; the name is suffixed so that it never
// collides with a starting category (unique by name under a parent).
func (f fixture) category(t *testing.T, userID, name string, parentID *int64) int64 {
	t.Helper()
	return storetest.AddCategory(t, f.dbPath, userID, storetest.NewCategory{Name: name + " fictive", ParentID: parentID, Status: "active"})
}

// branch adds categories of the owner, each under the one before, the first a root, and returns
// their ids, root first.
func (f fixture) branch(t *testing.T, names ...string) []int64 {
	t.Helper()
	var (
		ids    []int64
		parent *int64
	)
	for _, name := range names {
		id := f.category(t, f.userID, name, parent)
		ids, parent = append(ids, id), &id
	}
	return ids
}

// inCategory files the owner's items under the category id.
func (f fixture) inCategory(t *testing.T, id int64, itemIDs ...string) {
	t.Helper()
	for _, itemID := range itemIDs {
		storetest.SetItemCategory(t, f.dbPath, f.userID, itemID, &id)
	}
}

// tag adds a tag of userID and attaches it to its items.
func (f fixture) tag(t *testing.T, userID, name string, itemIDs ...string) int64 {
	t.Helper()
	id := storetest.AddTag(t, f.dbPath, userID, name)
	for _, itemID := range itemIDs {
		storetest.AttachTag(t, f.dbPath, userID, itemID, id)
	}
	return id
}

func (f fixture) pin(t *testing.T, itemIDs ...string) {
	t.Helper()
	for _, id := range itemIDs {
		storetest.SetPinned(t, f.dbPath, f.userID, id, true)
	}
}

func (f fixture) createdAt(t *testing.T, id string, at time.Time) {
	t.Helper()
	storetest.SetCreatedAt(t, f.dbPath, f.userID, id, at)
}

// hour is a capture time of the scenarios, on a fixed day.
func hour(h int) time.Time { return time.Date(2026, 10, 26, h, 0, 0, 0, time.UTC) }

func wantIDs(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	if want == nil {
		want = []string{}
	}
	if !slices.Equal(got, want) {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}

func wantSameIDs(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	wantIDs(t, what, slices.Sorted(slices.Values(got)), slices.Sorted(slices.Values(want))...)
}

func wantEmptyPage(t *testing.T, what string, p page) {
	t.Helper()
	if len(p.IDs) != 0 || p.Next != nil {
		t.Errorf("%s: page %v, next %v; want no item and a null next_cursor", what, p.IDs, p.Next)
	}
}

func wantBadRequest(t *testing.T, resp *http.Response) {
	t.Helper()
	assertProblemType(t, resp, http.StatusBadRequest, blankType)
}

// wantPageSchema checks that raw is an ItemPage of the contract.
func wantPageSchema(t *testing.T, raw []byte) {
	t.Helper()
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, "ItemPage").Validate(instance); err != nil {
		t.Errorf("body does not match the ItemPage schema: %v\n%s", err, raw)
	}
}

func TestListItems(t *testing.T) {
	t.Parallel()
	t.Run("The library lists the user's live items, newest first", func(t *testing.T) {
		t.Run("Items are listed newest first", func(t *testing.T) {
			f := newFixture(t)
			// Captured out of order: the order comes from created_at.
			eleven, ten, noon := f.titled(t, ""), f.titled(t, ""), f.titled(t, "")
			f.createdAt(t, eleven, hour(11))
			f.createdAt(t, ten, hour(10))
			f.createdAt(t, noon, hour(12))
			p := f.list(t, "")
			wantIDs(t, "page", p.IDs, noon, eleven, ten)
			if p.Next != nil {
				t.Errorf("next_cursor = %v, want null", *p.Next)
			}
		})

		t.Run("Items captured in the same millisecond are ordered by id", func(t *testing.T) {
			f := newFixture(t)
			a, b := f.titled(t, ""), f.titled(t, "")
			f.createdAt(t, a, hour(10))
			f.createdAt(t, b, hour(10))
			want := []string{a, b}
			slices.Sort(want)
			slices.Reverse(want)
			wantIDs(t, "page", f.list(t, "").IDs, want...)
		})

		t.Run("A private item is listed", func(t *testing.T) {
			f := newFixture(t)
			private := f.noteItem(t, "Une note privée", true)
			public := f.titled(t, "")
			p := f.list(t, "")
			wantIDs(t, "page", p.IDs, public, private)
			if p.Entries[1]["is_private"] != true || p.Entries[0]["is_private"] != false {
				t.Errorf("is_private = %v, %v; want false, true", p.Entries[0]["is_private"], p.Entries[1]["is_private"])
			}
		})

		t.Run("A deleted item is not listed", func(t *testing.T) {
			f := newFixture(t)
			live, deleted := f.titled(t, ""), f.titled(t, "")
			storetest.DeleteItem(t, f.dbPath, f.userID, deleted)
			wantIDs(t, "page", f.list(t, "").IDs, live)
		})

		t.Run("Another user's items are not listed", func(t *testing.T) {
			f := newFixture(t)
			mine := f.titled(t, "")
			f.readItem(t, otherToken, "")
			wantIDs(t, "page", f.list(t, "").IDs, mine)
		})

		t.Run("A re-shared link keeps its place", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(hour(10))
			_, first := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/pain"}`), http.StatusCreated)
			f.clock.Set(hour(11))
			note := f.noteItem(t, "Une note", false)
			f.clock.Set(hour(12))
			capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/pain"}`), http.StatusOK)
			p := f.list(t, "")
			wantIDs(t, "page", p.IDs, note, first["id"].(string))
			if got := p.Entries[1]["created_at"]; got != first["created_at"] {
				t.Errorf("created_at of the link = %v, want %v", got, first["created_at"])
			}
		})
	})

	t.Run("Each listed entry is an item summary", func(t *testing.T) {
		t.Run("A listed item carries its classification", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			dev := f.analyse(t, id, "tip", tipFiche, "testing", "go", "golang")
			storetest.DeleteTag(t, f.dbPath, f.userID, storetest.TagIDs(t, f.dbPath, f.userID)["golang"])
			p := f.list(t, "")
			wantIDs(t, "page", p.IDs, id)
			entry := p.Entries[0]
			assertMembers(t, entry, map[string]any{"content_type": "tip", "category_id": float64(dev)})
			want := f.tagIDs(t, "go", "testing")
			slices.SortFunc(want, func(a, b any) int { return int(a.(float64) - b.(float64)) })
			if got := entry["tag_ids"]; !reflect.DeepEqual(got, want) {
				t.Errorf("tag_ids = %v, want %v in ascending order", got, want)
			}
			for _, member := range []string{"fiche", "user_note", "content_text"} {
				if _, present := entry[member]; present {
					t.Errorf("the entry has a %s member", member)
				}
			}
			wantPageSchema(t, p.Raw)
		})

		t.Run("An item not analysed yet is listed without classification", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "")
			p := f.list(t, "")
			assertMembers(t, p.Entries[0], map[string]any{"status": "queued", "content_type": nil, "category_id": nil})
			assertEmptyArray(t, p.Entries[0], "secondary_category_ids")
			assertEmptyArray(t, p.Entries[0], "tag_ids")
			wantPageSchema(t, p.Raw)
		})
	})

	t.Run("Pages follow each other by cursor", func(t *testing.T) {
		t.Run("Pages follow each other without gap nor repeat", func(t *testing.T) {
			f := newFixture(t)
			for range 5 {
				f.titled(t, "")
			}
			single := f.list(t, "").IDs
			pages := f.pages(t, "limit=2")
			sizes := []int{}
			for i, p := range pages {
				sizes = append(sizes, len(p.IDs))
				if (p.Next == nil) != (i == len(pages)-1) {
					t.Errorf("page %d: next_cursor %v, want null on the last page only", i, p.Next)
				}
			}
			if !slices.Equal(sizes, []int{2, 2, 1}) {
				t.Errorf("page sizes = %v, want 2, 2, 1", sizes)
			}
			wantIDs(t, "pages", idsOfPages(pages), single...)
		})

		t.Run("The default page holds 50 items", func(t *testing.T) {
			f := newFixture(t)
			for range 51 {
				f.titled(t, "")
			}
			p := f.list(t, "")
			if len(p.IDs) != 50 || p.Next == nil {
				t.Errorf("page of %d items, next %v; want 50 and a next_cursor", len(p.IDs), p.Next)
			}
		})

		t.Run("A page that ends exactly at the last item has no next cursor", func(t *testing.T) {
			f := newFixture(t)
			a, b := f.titled(t, ""), f.titled(t, "")
			p := f.list(t, "limit=2")
			wantIDs(t, "page", p.IDs, b, a)
			if p.Next != nil {
				t.Errorf("next_cursor = %v, want null", *p.Next)
			}
		})

		t.Run("An item captured between two pages does not shift the next page", func(t *testing.T) {
			f := newFixture(t)
			var older []string
			for range 4 {
				older = append([]string{f.titled(t, "")}, older...)
			}
			first := f.list(t, "limit=2")
			newest := f.titled(t, "")
			second := f.list(t, "limit=2&"+params("cursor", *first.Next))
			wantIDs(t, "first page", first.IDs, older[:2]...)
			wantIDs(t, "second page", second.IDs, older[2:]...)
			if slices.Contains(first.IDs, newest) || slices.Contains(second.IDs, newest) {
				t.Errorf("the new item is in a page")
			}
		})

		t.Run("The limit may change between pages", func(t *testing.T) {
			f := newFixture(t)
			for range 5 {
				f.titled(t, "")
			}
			single := f.list(t, "").IDs
			first := f.list(t, "limit=2")
			second := f.list(t, "limit=3&"+params("cursor", *first.Next))
			wantIDs(t, "second page", second.IDs, single[2:]...)
		})
	})

	t.Run("A cursor is bound to the filters and the query it was issued for", func(t *testing.T) {
		t.Run("A malformed cursor is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.get(t, "/api/items?cursor=not-a-cursor", testToken))
		})

		t.Run("A cursor reused with other filters is refused", func(t *testing.T) {
			f := newFixture(t)
			f.pin(t, f.titled(t, ""), f.titled(t, ""))
			first := f.list(t, "pinned=true&limit=1")
			if first.Next == nil {
				t.Fatal("no next_cursor")
			}
			wantBadRequest(t, f.get(t, "/api/items?read_status=read&"+params("cursor", *first.Next), testToken))
		})

		t.Run("A cursor reused with another query is refused", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "Kubernetes et Docker")
			f.titled(t, "Kubernetes et Docker")
			first := f.search(t, "kubernetes", "limit", "1")
			if first.Next == nil {
				t.Fatal("no next_cursor")
			}
			wantBadRequest(t, f.get(t, "/api/items?"+params("q", "docker", "cursor", *first.Next), testToken))
		})

		t.Run("A cursor is accepted with the same filters written differently", func(t *testing.T) {
			f := newFixture(t)
			a, b := f.titled(t, ""), f.titled(t, "")
			three, five := f.tag(t, f.userID, "trois", a, b), f.tag(t, f.userID, "cinq", a, b)
			first := f.list(t, fmt.Sprintf("tag=%d&tag=%d&pinned=false&limit=1", three, five))
			if first.Next == nil {
				t.Fatal("no next_cursor")
			}
			second := f.list(t, fmt.Sprintf("tag=%d&tag=%d&limit=1&", five, three)+params("cursor", *first.Next))
			wantIDs(t, "pages", append(first.IDs, second.IDs...), b, a)
		})
		// "A sync cursor is refused by the list": with the sync (read-api tasks 8.4).
	})

	t.Run("Query parameters out of their bounds are refused", func(t *testing.T) {
		t.Run("A limit out of bounds is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.get(t, "/api/items?limit=0", testToken))
			wantBadRequest(t, f.get(t, "/api/items?limit=101", testToken))
		})

		t.Run("An empty query is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.get(t, "/api/items?q=", testToken))
		})

		t.Run("A malformed content type key is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.get(t, "/api/items?"+params("type", "Recipe!"), testToken))
		})

		t.Run("An unknown status is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.get(t, "/api/items?status=done", testToken))
			wantBadRequest(t, f.get(t, "/api/items?read_status=done", testToken))
		})

		t.Run("More than 20 tags are refused", func(t *testing.T) {
			f := newFixture(t)
			query := make([]string, 0, 21)
			for i := 1; i <= 21; i++ {
				query = append(query, "tag="+strconv.Itoa(i))
			}
			wantBadRequest(t, f.get(t, "/api/items?"+strings.Join(query, "&"), testToken))
		})

		t.Run("A repeated tag counts once", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "")
			goTag := f.tag(t, f.userID, "go", id)
			wantIDs(t, "tag go twice", f.list(t, fmt.Sprintf("tag=%d&tag=%d", goTag, goTag)).IDs, id)
			// At the bound: 20 distinct tags of the item, go sent twice, 21 values.
			query := []string{"tag=" + strconv.FormatInt(goTag, 10), "tag=" + strconv.FormatInt(goTag, 10)}
			for i := range 19 {
				query = append(query, "tag="+strconv.FormatInt(f.tag(t, f.userID, fmt.Sprintf("autre-%d", i), id), 10))
			}
			wantIDs(t, "20 distinct tags, one repeated", f.list(t, strings.Join(query, "&")).IDs, id)
		})

		t.Run("every value of the contract's enums is accepted", func(t *testing.T) {
			f := newFixture(t)
			for _, status := range []string{"queued", "extracted", "submitted", "analyzed", "failed"} {
				f.list(t, "status="+status)
			}
			for _, status := range []string{"to_read", "in_progress", "read"} {
				f.list(t, "read_status="+status)
			}
		})
	})

	t.Run("Filters select the user's items and combine", func(t *testing.T) {
		t.Run("Filter by content type", func(t *testing.T) {
			f := newFixture(t)
			recipe, tip := f.titled(t, ""), f.titled(t, "")
			storetest.SetItemType(t, f.dbPath, f.userID, recipe, "recipe")
			storetest.SetItemType(t, f.dbPath, f.userID, tip, "tip")
			wantIDs(t, "type=recipe", f.list(t, "type=recipe").IDs, recipe)
		})

		t.Run("Filter by category includes its subcategories", func(t *testing.T) {
			f := newFixture(t)
			cuisine := f.category(t, f.userID, "Cuisine", nil)
			desserts := f.category(t, f.userID, "Desserts", &cuisine)
			other := f.category(t, f.userID, "Voyage", nil)
			a, b, c := f.titled(t, ""), f.titled(t, ""), f.titled(t, "")
			f.inCategory(t, cuisine, a)
			f.inCategory(t, desserts, b)
			f.inCategory(t, other, c)
			wantSameIDs(t, "category Cuisine", f.list(t, fmt.Sprintf("category=%d", cuisine)).IDs, a, b)
		})

		t.Run("Filter by a subcategory lists only its items", func(t *testing.T) {
			f := newFixture(t)
			cuisine := f.category(t, f.userID, "Cuisine", nil)
			desserts := f.category(t, f.userID, "Desserts", &cuisine)
			a, b := f.titled(t, ""), f.titled(t, "")
			f.inCategory(t, cuisine, a)
			f.inCategory(t, desserts, b)
			wantIDs(t, "category Desserts", f.list(t, fmt.Sprintf("category=%d", desserts)).IDs, b)
		})

		t.Run("Filter by category includes every level below", func(t *testing.T) {
			f := newFixture(t)
			ids := f.branch(t, "Tech", "Dev", "Java & Spring")
			tech, dev, java := f.titled(t, "Une tarte"), f.titled(t, "Une tarte"), f.titled(t, "Une tarte")
			for i, item := range []string{tech, dev, java} {
				f.inCategory(t, ids[i], item)
			}
			f.inCategory(t, f.categoryID(t, "Cuisine"), f.titled(t, "Une tarte"))
			for _, search := range []string{"", "&q=tarte"} {
				wantSameIDs(t, "category Tech"+search, f.list(t, fmt.Sprintf("category=%d%s", ids[0], search)).IDs, tech, dev, java)
				wantSameIDs(t, "category Dev"+search, f.list(t, fmt.Sprintf("category=%d%s", ids[1], search)).IDs, dev, java)
			}
		})

		t.Run("Filter by category finds the items it is another category of", func(t *testing.T) {
			f := newFixture(t)
			branch := f.branch(t, "Tech", "Infra")
			tech, infra, ia := branch[0], branch[1], f.categoryID(t, "IA")
			several, one := f.titled(t, "Une tarte"), f.titled(t, "Une tarte")
			f.inCategory(t, ia, several, one)
			storetest.SetSecondaryCategories(t, f.dbPath, f.userID, several, infra)
			for _, search := range []string{"", "&q=tarte"} {
				for name, id := range map[string]int64{"Infra": infra, "Tech": tech} {
					p := f.list(t, fmt.Sprintf("category=%d%s", id, search))
					wantIDs(t, name+search, p.IDs, several)
					assertMembers(t, p.Entries[0], map[string]any{"category_id": float64(ia)})
				}
				wantSameIDs(t, "IA"+search, f.list(t, fmt.Sprintf("category=%d%s", ia, search)).IDs, several, one)
			}
			// In the category and in one below it: still once, on one page and over the pages.
			storetest.SetSecondaryCategories(t, f.dbPath, f.userID, several, infra, tech)
			wantIDs(t, "Tech twice", f.list(t, fmt.Sprintf("category=%d", tech)).IDs, several)
			f.inCategory(t, tech, one)
			first := f.list(t, fmt.Sprintf("category=%d&limit=1", tech))
			if len(first.IDs) != 1 || first.Next == nil {
				t.Fatalf("first page = %v, cursor %v; want one item and a cursor", first.IDs, first.Next)
			}
			second := f.list(t, params("category", idKey(tech), "limit", "1", "cursor", *first.Next))
			wantSameIDs(t, "both pages", append(first.IDs, second.IDs...), several, one)
			if second.Next != nil {
				t.Errorf("a third page follows")
			}
		})

		t.Run("Filter by several tags requires every tag", func(t *testing.T) {
			f := newFixture(t)
			both, onlyGo := f.titled(t, ""), f.titled(t, "")
			goTag := f.tag(t, f.userID, "go", both, onlyGo)
			testingTag := f.tag(t, f.userID, "testing", both)
			wantIDs(t, "go and testing", f.list(t, fmt.Sprintf("tag=%d&tag=%d", goTag, testingTag)).IDs, both)
		})

		t.Run("Filter by processing status", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "")
			analysed := f.titled(t, "")
			storetest.SetAnalysisState(t, f.dbPath, f.userID, analysed, "analyzed", &analysedAt, 1)
			wantIDs(t, "status=analyzed", f.list(t, "status=analyzed").IDs, analysed)
		})

		t.Run("Filter by reading status", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "")
			read := f.titled(t, "")
			storetest.SetReadStatus(t, f.dbPath, f.userID, read, "read")
			wantIDs(t, "read_status=read", f.list(t, "read_status=read").IDs, read)
		})

		t.Run("Pinned items only", func(t *testing.T) {
			f := newFixture(t)
			pinned := f.titled(t, "")
			f.titled(t, "")
			f.pin(t, pinned)
			wantIDs(t, "pinned=true", f.list(t, "pinned=true").IDs, pinned)
		})

		t.Run("pinned=false and unsorted=false filter nothing", func(t *testing.T) {
			f := newFixture(t)
			pinned, unsorted := f.titled(t, ""), f.titled(t, "")
			f.pin(t, pinned)
			f.inCategory(t, f.category(t, f.userID, "Cuisine", nil), pinned)
			wantSameIDs(t, "pinned=false&unsorted=false", f.list(t, "pinned=false&unsorted=false").IDs, pinned, unsorted)
		})

		t.Run("À trier lists the items without category", func(t *testing.T) {
			f := newFixture(t)
			sorted := f.titled(t, "")
			f.inCategory(t, f.category(t, f.userID, "Cuisine", nil), sorted)
			private := f.noteItem(t, "Une note privée", true)
			wantIDs(t, "unsorted=true", f.list(t, "unsorted=true").IDs, private)
		})

		t.Run("À trier with a category answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "")
			c := f.category(t, f.userID, "C", nil)
			f.inCategory(t, c, f.titled(t, ""))
			wantEmptyPage(t, "unsorted with category", f.list(t, fmt.Sprintf("unsorted=true&category=%d", c)))
		})

		t.Run("Filters combine with each other and with the search", func(t *testing.T) {
			f := newFixture(t)
			cuisine := f.category(t, f.userID, "Cuisine", nil)
			want := f.titled(t, "Tarte aux pommes")
			tip := f.titled(t, "Tarte sans moule")
			notPinned := f.titled(t, "Tarte au citron")
			soupe := f.titled(t, "Soupe de potiron")
			f.inCategory(t, cuisine, want, tip, notPinned, soupe)
			for _, id := range []string{want, notPinned, soupe} {
				storetest.SetItemType(t, f.dbPath, f.userID, id, "recipe")
			}
			storetest.SetItemType(t, f.dbPath, f.userID, tip, "tip")
			f.pin(t, want, tip, soupe)
			p := f.search(t, "tarte", "category", strconv.FormatInt(cuisine, 10), "type", "recipe", "pinned", "true")
			wantIDs(t, "combined filters", p.IDs, want)
		})
	})

	t.Run("A filter on what the user does not own answers an empty page", func(t *testing.T) {
		t.Run("An unknown content type answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "")
			wantEmptyPage(t, "type=unknown_type", f.list(t, "type=unknown_type"))
		})

		t.Run("An unknown or deleted category answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			c := f.category(t, f.userID, "Cuisine", nil)
			f.inCategory(t, c, f.titled(t, ""))
			storetest.DeleteCategory(t, f.dbPath, f.userID, c)
			wantEmptyPage(t, "deleted category", f.list(t, fmt.Sprintf("category=%d", c)))
			wantEmptyPage(t, "unknown category", f.list(t, "category=999999"))
		})

		t.Run("Another user's category answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			theirs := f.category(t, f.otherID, "Cuisine", nil)
			theirItem := f.readItem(t, otherToken, "")
			storetest.SetItemCategory(t, f.dbPath, f.otherID, theirItem, &theirs)
			f.inCategory(t, theirs, f.titled(t, ""))
			wantEmptyPage(t, "another user's category", f.list(t, fmt.Sprintf("category=%d", theirs)))
		})

		t.Run("An unknown, deleted or another user's tag answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			deleted := f.tag(t, f.userID, "obsolete", f.titled(t, ""))
			storetest.DeleteTag(t, f.dbPath, f.userID, deleted)
			theirs := f.tag(t, f.otherID, "autre", f.readItem(t, otherToken, ""))
			wantEmptyPage(t, "deleted tag", f.list(t, fmt.Sprintf("tag=%d", deleted)))
			wantEmptyPage(t, "another user's tag", f.list(t, fmt.Sprintf("tag=%d", theirs)))
			wantEmptyPage(t, "unknown tag", f.list(t, "tag=999999"))
		})
	})

	t.Run("Pinned items come first within a category", func(t *testing.T) {
		t.Run("Pinned items come first in a category", func(t *testing.T) {
			f := newFixture(t)
			c := f.category(t, f.userID, "Cuisine", nil)
			ten, eleven, noon := f.titled(t, ""), f.titled(t, ""), f.titled(t, "")
			f.createdAt(t, ten, hour(10))
			f.createdAt(t, eleven, hour(11))
			f.createdAt(t, noon, hour(12))
			f.inCategory(t, c, ten, eleven, noon)
			f.pin(t, ten)
			wantIDs(t, "category", f.list(t, fmt.Sprintf("category=%d", c)).IDs, ten, noon, eleven)
		})

		t.Run("Pinned items stay first across pages", func(t *testing.T) {
			f := newFixture(t)
			c := f.category(t, f.userID, "Cuisine", nil)
			pinnedOld, pinnedNew, other, newest := f.titled(t, ""), f.titled(t, ""), f.titled(t, ""), f.titled(t, "")
			f.inCategory(t, c, pinnedOld, pinnedNew, other, newest)
			f.pin(t, pinnedOld, pinnedNew)
			pages := f.pages(t, fmt.Sprintf("category=%d&limit=1", c))
			if len(pages) != 4 {
				t.Errorf("%d pages, want 4", len(pages))
			}
			wantIDs(t, "pages", idsOfPages(pages), pinnedNew, pinnedOld, newest, other)
		})

		t.Run("Pinned items do not come first in the library", func(t *testing.T) {
			f := newFixture(t)
			ten, eleven := f.titled(t, ""), f.titled(t, "")
			f.createdAt(t, ten, hour(10))
			f.createdAt(t, eleven, hour(11))
			f.pin(t, ten)
			wantIDs(t, "library", f.list(t, "").IDs, eleven, ten)
		})

		t.Run("Pinned items do not come first in À trier", func(t *testing.T) {
			f := newFixture(t)
			ten, eleven := f.titled(t, ""), f.titled(t, "")
			f.createdAt(t, ten, hour(10))
			f.createdAt(t, eleven, hour(11))
			f.pin(t, ten)
			wantIDs(t, "À trier", f.list(t, "unsorted=true").IDs, eleven, ten)
		})
	})
}

func TestSearchItems(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The search matches every word, from its start, ignoring case and accents", func(t *testing.T) {
		t.Run("Every word must match", func(t *testing.T) {
			f := newFixture(t)
			both := f.titled(t, "Kubernetes et Docker")
			f.titled(t, "Kubernetes avancé")
			wantIDs(t, "kubernetes docker", f.search(t, "kubernetes docker").IDs, both)
		})

		t.Run("Accents and case are ignored", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Détartrer la bouilloire")
			wantIDs(t, "DETARTRER", f.search(t, "DETARTRER").IDs, id)
		})

		t.Run("A word matches the start of a word", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Kubernetes en production")
			wantIDs(t, "kube", f.search(t, "kube").IDs, id)
		})

		t.Run("A word does not match the middle of a word", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "Kubernetes en production")
			wantEmptyPage(t, "bernetes", f.search(t, "bernetes"))
		})

		t.Run("The search covers the title, fiche, capture note, annotations and tags", func(t *testing.T) {
			f := newFixture(t)
			title := f.titled(t, "Le zephyr du matin")
			fiche := f.titled(t, "")
			storetest.SetSearchText(t, f.dbPath, f.userID, fiche, "Une fiche sur le zephyr.")
			f.clock.Advance(time.Minute)
			_, noted := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/vent", "user_note": "Un zephyr léger"}`), http.StatusCreated)
			annotated := f.titled(t, "")
			storetest.SetAnnotations(t, f.dbPath, f.userID, annotated, new("Relire le zephyr"))
			tagged := f.titled(t, "")
			f.tag(t, f.userID, "zephyr", tagged)
			f.titled(t, "Sans le mot")
			wantSameIDs(t, "zephyr", f.search(t, "zephyr").IDs, title, fiche, noted["id"].(string), annotated, tagged)
		})

		t.Run("The text of a note item is searched", func(t *testing.T) {
			f := newFixture(t)
			id := f.noteItem(t, "Liste de courses\nDes pommes\nDu quinoa", false)
			wantIDs(t, "quinoa", f.search(t, "quinoa").IDs, id)
		})

		t.Run("A hyphenated tag is found", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "")
			f.tag(t, f.userID, "spring-boot", id)
			for _, q := range []string{"spring-boot", "spring", "boot"} {
				wantIDs(t, q, f.search(t, q).IDs, id)
			}
		})

		t.Run("The extracted content is not searched", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "")
			if written, err := f.store.WriteExtraction(ctx, f.userID, id,
				store.Extraction{Mode: "full", ContentText: new("Un voyage à zanzibar")}); err != nil || !written {
				t.Fatalf("WriteExtraction = %v, %v", written, err)
			}
			wantEmptyPage(t, "zanzibar", f.search(t, "zanzibar"))
		})

		t.Run("A private item is found", func(t *testing.T) {
			f := newFixture(t)
			id := f.noteItem(t, "Un dossier confidentiel", true)
			p := f.search(t, "confidentiel")
			wantIDs(t, "confidentiel", p.IDs, id)
			if len(p.Entries) == 1 && p.Entries[0]["is_private"] != true {
				t.Errorf("is_private = %v, want true", p.Entries[0]["is_private"])
			}
		})

		t.Run("A deleted item is not found", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Raclette")
			storetest.DeleteItem(t, f.dbPath, f.userID, id)
			wantEmptyPage(t, "raclette", f.search(t, "raclette"))
		})

		t.Run("Another user's item is not found", func(t *testing.T) {
			f := newFixture(t)
			f.readItem(t, otherToken, "Raclette")
			wantEmptyPage(t, "raclette", f.search(t, "raclette"))
		})
	})

	t.Run("The search follows every change of a searched field", func(t *testing.T) {
		t.Run("An analysed item is found by its new title", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false) // titled example.com until analysed
			batchID := f.submit(t, id)
			written, err := f.store.WriteAnalysis(ctx, f.userID, batchID, id, 0, store.Analysis{
				Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: f.categoryID(t, "Dev")},
				Title: "Guide du sourdough", FicheJSON: json.RawMessage(tipFiche), SearchText: "Une astuce fictive.",
				Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
			})
			if err != nil || written.Settlement != store.SettledAnalyzed {
				t.Fatalf("WriteAnalysis = %+v, %v", written, err)
			}
			wantIDs(t, "sourdough", f.search(t, "sourdough").IDs, id)
			wantEmptyPage(t, "example", f.search(t, "example"))
		})

		t.Run("A changed capture note is searched", func(t *testing.T) {
			f := newFixture(t)
			_, item := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/g", "user_note": "à lire"}`), http.StatusCreated)
			capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/g", "user_note": "pour le gratin"}`), http.StatusOK)
			wantIDs(t, "gratin", f.search(t, "gratin").IDs, item["id"].(string))
		})

		t.Run("Changed annotations are searched", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "")
			storetest.SetAnnotations(t, f.dbPath, f.userID, id, new("brouillon"))
			storetest.SetAnnotations(t, f.dbPath, f.userID, id, new("relu"))
			wantIDs(t, "relu", f.search(t, "relu").IDs, id)
			wantEmptyPage(t, "brouillon", f.search(t, "brouillon"))
		})

		t.Run("A tag added or removed is searched", func(t *testing.T) {
			f := newFixture(t)
			first, second := f.titled(t, ""), f.titled(t, "")
			f.tag(t, f.userID, "fermentation", first)
			levain := f.tag(t, f.userID, "levain", second)
			storetest.DetachTag(t, f.dbPath, f.userID, second, levain)
			wantIDs(t, "fermentation", f.search(t, "fermentation").IDs, first)
			wantEmptyPage(t, "levain", f.search(t, "levain"))
		})

		t.Run("A renamed tag is found by its new name", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "")
			tag := f.tag(t, f.userID, "golang", id)
			storetest.RenameTag(t, f.dbPath, f.userID, tag, "go-lang")
			wantEmptyPage(t, "golang", f.search(t, "golang"))
			wantIDs(t, "go-lang", f.search(t, "go-lang").IDs, id)
		})

		t.Run("A deleted tag is not searched", func(t *testing.T) {
			f := newFixture(t)
			tag := f.tag(t, f.userID, "obsolete", f.titled(t, ""))
			storetest.DeleteTag(t, f.dbPath, f.userID, tag)
			wantEmptyPage(t, "obsolete", f.search(t, "obsolete"))
		})

		t.Run("Items captured before the search existed are found", func(t *testing.T) {
			path := filepath.Join(t.TempDir(), "hippo.db")
			seed := storetest.SeedBeforeSearch(t, path)
			f := newFixtureAt(t, path) // the service starts on it and migrates it
			if f.userID != seed.UserID {
				t.Fatalf("owner = %s, want the seeded user %s", f.userID, seed.UserID)
			}
			wantIDs(t, "vieux", f.search(t, "vieux").IDs, seed.OldLink)
			wantIDs(t, "ancien", f.search(t, "ancien").IDs, seed.Tagged)
		})
	})

	t.Run("The query is never read as search syntax", func(t *testing.T) {
		t.Run("Search operators are plain words", func(t *testing.T) {
			f := newFixture(t)
			orange := f.titled(t, "Orange et citron")
			f.titled(t, "Citron vert")
			wantIDs(t, "citron OR orange", f.search(t, "citron OR orange").IDs, orange)
		})

		t.Run("NEAR, NOT and column names are plain words", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "Citron vert")
			for _, q := range []string{"NEAR citron", "NOT citron", "title:citron"} {
				wantEmptyPage(t, q, f.search(t, q))
			}
		})

		t.Run("Quotes, stars and dashes are plain characters", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Le C++ moderne")
			for _, q := range []string{`"moderne`, `moderne*`, `-moderne`, `+moderne`, `c++`, `(moderne)`} {
				// c++ is the prefix c (read-api design D4): the item is among what it finds.
				if got := f.search(t, q).IDs; !slices.Contains(got, id) {
					t.Errorf("%s = %v, want the item among them", q, got)
				}
			}
		})

		t.Run("A query without searchable word answers an empty page", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "Citron vert")
			for _, q := range []string{" ", "--", `"*"`} {
				wantEmptyPage(t, fmt.Sprintf("%q", q), f.search(t, q))
			}
		})

		t.Run("a word the tokenizer keeps nothing of is ignored, and alone finds nothing", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Citron vert")
			// U+19B0 is a letter for Go, a separator for unicode61 (read-api design D4).
			wantEmptyPage(t, "U+19B0", f.search(t, "ᦰ"))
			wantIDs(t, "U+19B0 citron", f.search(t, "ᦰ citron").IDs, id)
		})
	})

	t.Run("Search results are ordered by relevance, the title first", func(t *testing.T) {
		t.Run("A title match ranks first", func(t *testing.T) {
			f := newFixture(t)
			titled := f.titled(t, "Levain maison")
			fiche := f.titled(t, "")
			storetest.SetSearchText(t, f.dbPath, f.userID, fiche, "Une recette de pain qui demande un levain actif la veille.")
			wantIDs(t, "levain", f.search(t, "levain").IDs, titled, fiche)
		})

		t.Run("Equal relevance falls back to newest first", func(t *testing.T) {
			f := newFixture(t)
			eleven, ten := f.titled(t, "Pain de mie"), f.titled(t, "Pain de mie")
			f.createdAt(t, eleven, hour(11))
			f.createdAt(t, ten, hour(10))
			wantIDs(t, "pain", f.search(t, "pain").IDs, eleven, ten)
		})

		t.Run("Pinned items do not come first during a search in a category", func(t *testing.T) {
			f := newFixture(t)
			c := f.category(t, f.userID, "Cuisine", nil)
			pinned := f.titled(t, "")
			storetest.SetSearchText(t, f.dbPath, f.userID, pinned, "Une recette de pain qui demande un levain actif la veille.")
			titled := f.titled(t, "Levain")
			f.inCategory(t, c, pinned, titled)
			f.pin(t, pinned)
			wantIDs(t, "levain in the category", f.search(t, "levain", "category", strconv.FormatInt(c, 10)).IDs, titled, pinned)
		})

		t.Run("Search pages follow each other", func(t *testing.T) {
			f := newFixture(t)
			for _, word := range []string{"tatin", "aux pommes", "au citron", "fine", "bourdaloue"} {
				f.titled(t, "Tarte "+word)
			}
			single := f.search(t, "tarte").IDs
			pages := f.pages(t, params("q", "tarte", "limit", "2"))
			if len(single) != 5 {
				t.Fatalf("single page %v, want 5 items", single)
			}
			wantIDs(t, "pages", idsOfPages(pages), single...)
		})
	})

	t.Run("The search query is never logged", func(t *testing.T) {
		t.Run("A search logs no query", func(t *testing.T) {
			f := newFixture(t)
			id := f.titled(t, "Tarte tatin")
			wantIDs(t, "tatin", f.search(t, "tatin").IDs, id)
			if logs := f.logs.String(); strings.Contains(strings.ToLower(logs), "tatin") {
				t.Errorf("logs hold the query:\n%s", logs)
			}
		})

		t.Run("A failed search logs no query", func(t *testing.T) {
			f := newFixture(t)
			f.titled(t, "Tarte tatin")
			storetest.DropSearchIndex(t, f.dbPath)
			resp := f.get(t, "/api/items?q=tatin", testToken)
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			if resp.StatusCode != http.StatusInternalServerError || resp.Header.Get("Content-Type") != "application/problem+json" {
				t.Errorf("status %d, %s; want 500 problem+json", resp.StatusCode, resp.Header.Get("Content-Type"))
			}
			var problem struct {
				Detail string `json:"detail"`
			}
			if err := json.Unmarshal(raw, &problem); err != nil || problem.Detail != "Erreur interne du serveur." {
				t.Errorf("detail = %q (%v), want the generic detail", problem.Detail, err)
			}
			logs := f.logs.String()
			if strings.Contains(string(raw), "tatin") || strings.Contains(strings.ToLower(logs), "tatin") {
				t.Errorf("the answer or the logs hold the query:\n%s\n%s", raw, logs)
			}
			if !strings.Contains(logs, "handler failed") {
				t.Errorf("the failure is not logged:\n%s", logs)
			}
		})
	})
}

func TestGetItem(t *testing.T) {
	t.Parallel()
	t.Run("The detail of an item is answered complete", func(t *testing.T) {
		t.Run("An analysed item is answered with its fiche and assets", func(t *testing.T) {
			f := newFixture(t)
			_, captured := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(8, 8))), http.StatusCreated)
			id := captured["id"].(string)
			dev := f.analyse(t, id, "tip", tipFiche, "testing", "go")
			resp := f.get(t, "/api/items/"+id, testToken)
			raw, item := capturedItem(t, resp, http.StatusOK)
			assertMembers(t, item, map[string]any{"id": id, "content_type": "tip", "category_id": float64(dev), "status": "analyzed"})
			want := f.tagIDs(t, "go", "testing")
			slices.SortFunc(want, func(a, b any) int { return int(a.(float64) - b.(float64)) })
			if got := item["tag_ids"]; !reflect.DeepEqual(got, want) {
				t.Errorf("tag_ids = %v, want %v in ascending order", got, want)
			}
			wantFiche(t, item, tipFiche)
			if assets, _ := item["assets"].([]any); len(assets) != 1 || !reflect.DeepEqual(assets, captured["assets"]) {
				t.Errorf("assets = %v, want the captured asset %v", item["assets"], captured["assets"])
			}
			if _, present := item["content_text"]; present {
				t.Error("the item has a content_text member")
			}
			wantItemSchema(t, raw)
		})

		t.Run("The detail is the item the capture answered", func(t *testing.T) {
			f := newFixture(t)
			_, captured := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/a", "user_note": "à lire"}`), http.StatusCreated)
			_, item := capturedItem(t, f.get(t, "/api/items/"+captured["id"].(string), testToken), http.StatusOK)
			if !reflect.DeepEqual(item, captured) {
				t.Errorf("detail = %v, want the capture's answer %v", item, captured)
			}
		})

		t.Run("A private item is answered", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, true)
			_, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
			assertMembers(t, item, map[string]any{"id": id, "is_private": true})
		})

		t.Run("An unknown item answers 404", func(t *testing.T) {
			f := newFixture(t)
			assertProblemType(t, f.get(t, "/api/items/"+unknownItemID, testToken), http.StatusNotFound, blankType)
		})

		t.Run("A deleted item answers 404", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.DeleteItem(t, f.dbPath, f.userID, id)
			assertProblemType(t, f.get(t, "/api/items/"+id, testToken), http.StatusNotFound, blankType)
		})

		t.Run("Another user's item answers 404", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, otherToken, false)
			theirs := assertProblem(t, f.get(t, "/api/items/"+id, testToken), http.StatusNotFound)
			unknown := assertProblem(t, f.get(t, "/api/items/"+unknownItemID, testToken), http.StatusNotFound)
			theirs.Instance, unknown.Instance = nil, nil
			if !reflect.DeepEqual(theirs, unknown) || theirs.Type != blankType {
				t.Errorf("problem = %+v, want the unknown item's %+v", theirs, unknown)
			}
		})

		t.Run("A malformed item id answers 404", func(t *testing.T) {
			f := newFixture(t)
			got := assertProblem(t, f.get(t, "/api/items/not-a-ulid", testToken), http.StatusNotFound)
			patch := assertProblem(t, f.patchItem(t, testToken, "not-a-ulid", `{"is_private": true}`), http.StatusNotFound)
			if !reflect.DeepEqual(got, patch) || got.Type != blankType {
				t.Errorf("problem = %+v, want PATCH's %+v", got, patch)
			}
		})

		t.Run("An item whose stored fiche is unreadable answers 500", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.analyse(t, id, "tip", tipFiche, "go")
			const marker = "UNREADABLE-FICHE-MARKER"
			storetest.SetFicheJSON(t, f.dbPath, f.userID, id, `{"template":"tip","tip":["`+marker+`"]}`)
			resp := f.get(t, "/api/items/"+id, testToken)
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			if resp.StatusCode != http.StatusInternalServerError || resp.Header.Get("Content-Type") != "application/problem+json" {
				t.Errorf("status %d, %s; want 500 problem+json", resp.StatusCode, resp.Header.Get("Content-Type"))
			}
			var problem struct {
				Detail string `json:"detail"`
			}
			if err := json.Unmarshal(raw, &problem); err != nil || problem.Detail != "Erreur interne du serveur." {
				t.Errorf("detail = %q (%v), want the generic detail", problem.Detail, err)
			}
			var failed string
			for line := range strings.Lines(f.logs.String()) {
				if strings.Contains(line, "handler failed") {
					failed = line
				}
			}
			if !strings.Contains(failed, id) || strings.Contains(f.logs.String(), marker) || strings.Contains(string(raw), marker) {
				t.Errorf("the handler failed line %q must name the item and nothing of the fiche; body %s", failed, raw)
			}
		})
	})
}
