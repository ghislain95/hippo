package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/read-api/specs/offline-sync/spec.md, and the
// scenario « A sync cursor is refused by the list » of specs/item-reading: one subtest per
// scenario, named after it, grouped by requirement. Deleted rows, renamed tags and content types
// are written by storetest helpers (read-api design D20); the age of a token comes from the
// clock of the library, the fixture's clock.

const syncExpiredType = "urn:hippo:problem:sync-expired"

// day is a day of the sync retention (ADR-0035).
const day = 24 * time.Hour

// syncPage is a page of GET /api/sync as the client reads it.
type syncPage struct {
	Items        []map[string]any `json:"items"`
	Categories   []map[string]any `json:"categories"`
	ContentTypes []map[string]any `json:"content_types"`
	Tags         []map[string]any `json:"tags"`
	Deleted      struct {
		Items        []map[string]any `json:"items"`
		Categories   []map[string]any `json:"categories"`
		ContentTypes []map[string]any `json:"content_types"`
		Tags         []map[string]any `json:"tags"`
	} `json:"deleted"`
	NextCursor *string `json:"next_cursor"`
	SyncToken  *string `json:"sync_token"`
	// LastReviewAt is the date of the last review, read with the page (morning-review).
	LastReviewAt *time.Time `json:"last_review_at"`
	raw          []byte
}

// sync sends GET /api/sync?query for the owner of token.
func (f fixture) sync(t *testing.T, token, query string) *http.Response {
	t.Helper()
	path := "/api/sync"
	if query != "" {
		path += "?" + query
	}
	return f.get(t, path, token)
}

// syncOK sends GET /api/sync?query for the owner of token and reads a 200 page of the contract.
func (f fixture) syncOK(t *testing.T, token, query string) syncPage {
	t.Helper()
	resp := f.sync(t, token, query)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/sync: status = %d, want 200; body %s", resp.StatusCode, raw)
	}
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, "SyncPage").Validate(instance); err != nil {
		t.Errorf("body does not match the SyncPage schema: %v\n%s", err, raw)
	}
	var p syncPage
	if err := json.Unmarshal(raw, &p); err != nil {
		t.Fatalf("decode page: %v", err)
	}
	if (p.NextCursor == nil) == (p.SyncToken == nil) {
		t.Errorf("next_cursor %v, sync_token %v: want exactly one of them", p.NextCursor, p.SyncToken)
	}
	p.raw = raw
	return p
}

// syncPages sends a sync of the owner of token with the parameters of query, then follows
// next_cursor, with the same parameters, until the last page.
func (f fixture) syncPages(t *testing.T, token, query string) []syncPage {
	t.Helper()
	var pages []syncPage
	q := query
	for range 200 {
		p := f.syncOK(t, token, q)
		pages = append(pages, p)
		if p.NextCursor == nil {
			return pages
		}
		q = strings.TrimPrefix(query+"&"+params("cursor", *p.NextCursor), "&")
	}
	t.Fatal("more than 200 pages")
	return nil
}

// fullSync is a full sync of the owner, every page, and the token of its last page.
func (f fixture) fullSync(t *testing.T) (pages []syncPage, token string) {
	t.Helper()
	pages = f.syncPages(t, testToken, "limit=100")
	return pages, *pages[len(pages)-1].SyncToken
}

// syncLink captures a link of the owner of token with a URL of its own, private or not, and
// returns its id.
func (f fixture) syncLink(t *testing.T, token string, private bool) string {
	t.Helper()
	f.clock.Advance(time.Minute)
	body := fmt.Sprintf(`{"url": "https://example.com/s/%d", "is_private": %t}`, f.clock.Now().UnixNano(), private)
	_, item := capturedItem(t, f.capture(t, token, body), http.StatusCreated)
	id, _ := item["id"].(string)
	return id
}

// key is the id of a row of a page: an item's ULID, a content type's key, a category's or a
// tag's decimal id.
func key(row map[string]any) string {
	switch id := row["id"].(type) {
	case string:
		return id
	case float64:
		return strconv.FormatInt(int64(id), 10)
	}
	if k, ok := row["key"].(string); ok {
		return k
	}
	return fmt.Sprint(row)
}

func keys(rows []map[string]any) []string {
	out := []string{}
	for _, row := range rows {
		out = append(out, key(row))
	}
	return out
}

func idKey(id int64) string { return strconv.FormatInt(id, 10) }

// entries are the entries of p, each named by its array and its id: item:<id>,
// deleted.categories:<id>…
func (p syncPage) entries() []string {
	out := []string{}
	for _, a := range []struct {
		name string
		rows []map[string]any
	}{
		{"content_types", p.ContentTypes},
		{"categories", p.Categories},
		{"tags", p.Tags},
		{"items", p.Items},
		{"deleted.content_types", p.Deleted.ContentTypes},
		{"deleted.categories", p.Deleted.Categories},
		{"deleted.tags", p.Deleted.Tags},
		{"deleted.items", p.Deleted.Items},
	} {
		for _, k := range keys(a.rows) {
			out = append(out, a.name+":"+k)
		}
	}
	return out
}

// all gathers the rows of pages, array by array.
func all(pages []syncPage) syncPage {
	var sum syncPage
	for _, p := range pages {
		sum.Items = append(sum.Items, p.Items...)
		sum.Categories = append(sum.Categories, p.Categories...)
		sum.ContentTypes = append(sum.ContentTypes, p.ContentTypes...)
		sum.Tags = append(sum.Tags, p.Tags...)
		sum.Deleted.Items = append(sum.Deleted.Items, p.Deleted.Items...)
		sum.Deleted.Categories = append(sum.Deleted.Categories, p.Deleted.Categories...)
		sum.Deleted.ContentTypes = append(sum.Deleted.ContentTypes, p.Deleted.ContentTypes...)
		sum.Deleted.Tags = append(sum.Deleted.Tags, p.Deleted.Tags...)
		sum.raw = append(sum.raw, p.raw...)
	}
	return sum
}

// row returns the row of rows whose id is k, failing the test when there is none.
func row(t *testing.T, rows []map[string]any, k string) map[string]any {
	t.Helper()
	for _, r := range rows {
		if key(r) == k {
			return r
		}
	}
	t.Fatalf("no row %s in %v", k, keys(rows))
	return nil
}

func wantNoTombstone(t *testing.T, p syncPage) {
	t.Helper()
	if n := len(p.Deleted.Items) + len(p.Deleted.Categories) + len(p.Deleted.ContentTypes) + len(p.Deleted.Tags); n != 0 {
		t.Errorf("%d tombstones, want none: %s", n, p.raw)
	}
}

func wantExpired(t *testing.T, resp *http.Response) {
	t.Helper()
	problem := assertProblem(t, resp, http.StatusGone)
	if problem.Type != syncExpiredType {
		t.Errorf("type = %q, want %s", problem.Type, syncExpiredType)
	}
	if problem.Detail == nil || *problem.Detail == "" {
		t.Error("the 410 problem has no detail")
	}
}

// withVersion is a token or cursor of the same content under another format version.
func withVersion(t *testing.T, value, version string) string {
	t.Helper()
	_, rest, ok := strings.Cut(value, ".")
	if !ok {
		t.Fatalf("%q is not a versioned value", value)
	}
	return value[:1] + version + "." + rest
}

// purgeTombstones purges every tombstone deleted before the clock's present, as the purge does
// 30 days later: the cutoff is a minute ahead, so that the token under test stays younger than
// its 30 days and only the purge horizon can refuse it.
func (f fixture) purgeTombstones(t *testing.T) {
	t.Helper()
	f.clock.Advance(time.Minute)
	counts, err := f.store.PurgeTombstones(context.Background(), f.clock.Now())
	if err != nil || counts.Items == 0 {
		t.Fatalf("PurgeTombstones = %+v, %v; want a purged item", counts, err)
	}
}

// stop stops the service of f: its server and its store closed, the database at rest.
func (f fixture) stop(t *testing.T) {
	t.Helper()
	f.server.Close()
	if err := f.store.Close(); err != nil {
		t.Fatalf("close the store: %v", err)
	}
}

// start starts a service on the database of f, with the same users and clock.
func (f fixture) start(t *testing.T) fixture {
	t.Helper()
	return serve(t, storetest.OpenAt(t, f.dbPath, f.clock.Now), f.dbPath, f.clock, f.userID, f.otherID)
}

// restart stops the service of f and starts it again on the same database.
func (f fixture) restart(t *testing.T) fixture {
	t.Helper()
	f.stop(t)
	return f.start(t)
}

// databaseFiles are the files of the database at path: the file, its write-ahead log and its
// shared memory, when they exist.
func databaseFiles(path string) []string { return []string{path, path + "-wal", path + "-shm"} }

// copyDatabase copies the database files of a stopped service at from to to, as a hand copy
// does: a file absent at from is removed at to.
func copyDatabase(t *testing.T, from, to string) {
	t.Helper()
	for i, src := range databaseFiles(from) {
		dst := databaseFiles(to)[i]
		content, err := os.ReadFile(src) //nolint:gosec // a file of the test's own folders
		if errors.Is(err, fs.ErrNotExist) {
			if err := os.Remove(dst); err != nil && !errors.Is(err, fs.ErrNotExist) {
				t.Fatal(err)
			}
			continue
		}
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(dst, content, 0o600); err != nil {
			t.Fatal(err)
		}
	}
}

func TestSyncChanges(t *testing.T) {
	t.Parallel()
	t.Run("A full sync returns every live row of the user", func(t *testing.T) {
		t.Run("A first sync returns every live row of the user", func(t *testing.T) {
			f := newFixture(t)
			a, b := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
			tag := f.tag(t, f.userID, "fictif", a)
			p := f.syncOK(t, testToken, "limit=100")
			wantSameIDs(t, "items", keys(p.Items), a, b)
			if len(p.Categories) != 24 || len(p.ContentTypes) != 7 {
				t.Errorf("%d categories and %d content types, want 24 and 7", len(p.Categories), len(p.ContentTypes))
			}
			wantIDs(t, "tags", keys(p.Tags), idKey(tag))
			wantNoTombstone(t, p)
			if p.NextCursor != nil || p.SyncToken == nil {
				t.Errorf("next_cursor %v, sync_token %v; want null and a token", p.NextCursor, p.SyncToken)
			}
		})

		t.Run("A full sync carries no tombstone", func(t *testing.T) {
			f := newFixture(t)
			live, gone := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
			storetest.DeleteItem(t, f.dbPath, f.userID, gone)
			cat := f.category(t, f.userID, "Supprimée", nil)
			storetest.DeleteCategory(t, f.dbPath, f.userID, cat)
			tag := f.tag(t, f.userID, "supprime")
			storetest.DeleteTag(t, f.dbPath, f.userID, tag)
			p := f.syncOK(t, testToken, "limit=100")
			wantIDs(t, "items", keys(p.Items), live)
			if slices.Contains(keys(p.Categories), idKey(cat)) || len(p.Tags) != 0 {
				t.Errorf("categories %v, tags %v: a deleted row is answered", keys(p.Categories), keys(p.Tags))
			}
			wantNoTombstone(t, p)
		})

		t.Run("A private item is synced", func(t *testing.T) {
			f := newFixture(t)
			_, captured := capturedItem(t, f.capture(t, testToken,
				`{"url": "https://example.com/prive", "user_note": "Une note fictive", "is_private": true}`), http.StatusCreated)
			p := f.syncOK(t, testToken, "limit=100")
			item := row(t, p.Items, captured["id"].(string))
			assertMembers(t, item, map[string]any{"is_private": true, "user_note": "Une note fictive"})
		})

		t.Run("Another user's rows are never synced", func(t *testing.T) {
			f := newFixture(t)
			theirs, theirPrivate := f.syncLink(t, otherToken, false), f.syncLink(t, otherToken, true)
			proposed := storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{
				Name: "Proposée fictive", Status: "proposed", ProposalReason: ptrTo("Une raison fictive"),
			})
			theirTag := storetest.AddTag(t, f.dbPath, f.otherID, "autre")
			storetest.AttachTag(t, f.dbPath, f.otherID, theirs, theirTag)
			f.syncLink(t, testToken, false)
			full, token := f.fullSync(t)
			storetest.SetTitle(t, f.dbPath, f.otherID, theirs, "Un autre titre")
			storetest.DeleteItem(t, f.dbPath, f.otherID, theirPrivate)
			storetest.DeleteCategory(t, f.dbPath, f.otherID, proposed)
			storetest.DeleteTag(t, f.dbPath, f.otherID, theirTag)
			incremental := f.syncPages(t, testToken, params("sync_token", token))
			theirCategories, err := f.store.Categories(context.Background(), f.otherID)
			if err != nil {
				t.Fatal(err)
			}
			forbidden := map[string]bool{theirs: true, theirPrivate: true, idKey(proposed): true}
			for _, c := range theirCategories {
				forbidden[idKey(c.ID)] = true
			}
			for _, p := range append(full, incremental...) {
				for _, e := range p.entries() {
					if strings.HasPrefix(e, "content_types:") {
						continue
					}
					if _, id, _ := strings.Cut(e, ":"); forbidden[id] || (strings.Contains(e, "tags:") && id == idKey(theirTag)) {
						t.Errorf("the other user's %s is answered", e)
					}
				}
			}
		})
	})

	t.Run("A synced item never carries its extracted content", func(t *testing.T) {
		t.Run("A synced item carries its fiche and never its extracted content", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			content := "Un contenu extrait fictif qui parle de zanzibar."
			if written, err := f.store.WriteExtraction(context.Background(), f.userID, id,
				store.Extraction{Mode: "full", ContentText: &content}); err != nil || !written {
				t.Fatalf("WriteExtraction = %v, %v", written, err)
			}
			f.analyse(t, id, "tip", tipFiche, "go", "testing")
			p := f.syncOK(t, testToken, "limit=100")
			synced := row(t, p.Items, id)
			_, detail := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
			if !reflect.DeepEqual(synced, detail) {
				t.Errorf("synced item %v, want the detail %v", synced, detail)
			}
			if _, present := synced["content_text"]; present {
				t.Error("the synced item has a content_text member")
			}
			if bytes.Contains(p.raw, []byte("zanzibar")) {
				t.Error("the sync body holds the extracted content")
			}
			wantFiche(t, synced, tipFiche)
		})

		t.Run("An item whose stored fiche is unreadable fails the sync", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			f.analyse(t, id, "tip", tipFiche, "go")
			const marker = "UNREADABLE-FICHE-MARKER"
			storetest.SetFicheJSON(t, f.dbPath, f.userID, id, `{"template":"tip","tip":["`+marker+`"]}`)
			resp := f.sync(t, testToken, "limit=100")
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

	t.Run("Content types are shared, their counts are the user's", func(t *testing.T) {
		t.Run("A type proposed for another user is synced with its reason", func(t *testing.T) {
			f := newFixture(t)
			theirs := f.syncLink(t, otherToken, false)
			storetest.AddProposedType(t, f.dbPath, f.otherID, theirs, storetest.NewProposedType{
				Key: "wine", Name: "Vin", Reason: "Une raison fictive",
			})
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.ContentTypes, "wine"), map[string]any{
				"status": "proposed", "proposal_reason": "Une raison fictive", "item_count": float64(0),
			})
		})

		t.Run("A content type counts the user's items only", func(t *testing.T) {
			f := newFixture(t)
			public, private, gone := f.syncLink(t, testToken, false), f.syncLink(t, testToken, true), f.syncLink(t, testToken, false)
			for _, id := range []string{public, private, gone} {
				storetest.SetItemType(t, f.dbPath, f.userID, id, "recipe")
			}
			storetest.DeleteItem(t, f.dbPath, f.userID, gone)
			for range 3 {
				storetest.SetItemType(t, f.dbPath, f.otherID, f.syncLink(t, otherToken, false), "recipe")
			}
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.ContentTypes, "recipe"), map[string]any{"item_count": float64(2)})
		})
	})

	t.Run("Categories and tags carry their counts and colours", func(t *testing.T) {
		t.Run("A category counts the items of its subcategories", func(t *testing.T) {
			f := newFixture(t)
			root := f.category(t, f.userID, "Racine", nil)
			sub := f.category(t, f.userID, "Sous", &root)
			f.inCategory(t, root, f.syncLink(t, testToken, false))
			gone := f.syncLink(t, testToken, false)
			f.inCategory(t, sub, f.syncLink(t, testToken, false), f.syncLink(t, testToken, false), gone)
			storetest.DeleteItem(t, f.dbPath, f.userID, gone)
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.Categories, idKey(root)), map[string]any{"item_count": float64(3)})
			assertMembers(t, row(t, p.Categories, idKey(sub)), map[string]any{"item_count": float64(2)})
		})

		t.Run("A category counts the items of every level below", func(t *testing.T) {
			f := newFixture(t)
			ids := f.branch(t, "Un", "Deux", "Trois")
			for _, id := range ids {
				f.inCategory(t, id, f.syncLink(t, testToken, false))
			}
			p := f.syncOK(t, testToken, "limit=100")
			for i, count := range []float64{3, 2, 1} {
				assertMembers(t, row(t, p.Categories, idKey(ids[i])), map[string]any{"item_count": count})
			}
		})

		t.Run("An item in several categories counts once in each and above them", func(t *testing.T) {
			f := newFixture(t)
			tech := f.under(t, 0, "Tech")
			dev, ia, cuisine := f.under(t, tech, "Dev"), f.under(t, tech, "IA"), f.categoryID(t, "Cuisine")
			f.filedAlso(t, dev, ia, cuisine)
			gone := f.filedAlso(t, dev, ia)
			storetest.DeleteItem(t, f.dbPath, f.userID, gone)
			p := f.syncOK(t, testToken, "limit=100")
			for _, id := range []int64{tech, dev, ia, cuisine} {
				assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"item_count": float64(1)})
			}
		})

		t.Run("A category inherits from the nearest category above that has a colour", func(t *testing.T) {
			f := newFixture(t)
			ids := f.branch(t, "Un", "Deux", "Trois")
			storetest.SetCategoryColor(t, f.dbPath, f.userID, ids[0], ptrTo("#3A7D44"))
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.Categories, idKey(ids[2])), map[string]any{"color": nil, "display_color": "#3A7D44"})
		})

		t.Run("A tag counts the user's live items", func(t *testing.T) {
			f := newFixture(t)
			gone := f.syncLink(t, testToken, false)
			tag := f.tag(t, f.userID, "compte", f.syncLink(t, testToken, false), f.syncLink(t, testToken, false), gone)
			storetest.DeleteItem(t, f.dbPath, f.userID, gone)
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.Tags, idKey(tag)), map[string]any{"item_count": float64(2)})
		})

		t.Run("A subcategory inherits the colour of its root", func(t *testing.T) {
			f := newFixture(t)
			root := f.category(t, f.userID, "Colorée", nil)
			plain := f.category(t, f.userID, "Sans couleur", &root)
			red := f.category(t, f.userID, "Rouge", &root)
			storetest.SetCategoryColor(t, f.dbPath, f.userID, root, ptrTo("#3A7D44"))
			storetest.SetCategoryColor(t, f.dbPath, f.userID, red, ptrTo("#AA0000"))
			p := f.syncOK(t, testToken, "limit=100")
			assertMembers(t, row(t, p.Categories, idKey(plain)), map[string]any{"color": nil, "display_color": "#3A7D44"})
			assertMembers(t, row(t, p.Categories, idKey(red)), map[string]any{"color": "#AA0000", "display_color": "#AA0000"})
		})

		t.Run("A category without any colour takes the default colour", func(t *testing.T) {
			f := newFixture(t)
			root := f.category(t, f.userID, "Terne", nil)
			sub := f.category(t, f.userID, "Terne aussi", &root)
			p := f.syncOK(t, testToken, "limit=100")
			for _, id := range []int64{root, sub} {
				assertMembers(t, row(t, p.Categories, idKey(id)), map[string]any{"color": nil, "display_color": devBlue})
			}
		})
	})

	t.Run("An incremental sync returns what changed since its token", func(t *testing.T) {
		t.Run("An incremental sync returns only what changed since the token", func(t *testing.T) {
			f := newFixture(t)
			made, kept := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			capturedItem(t, f.patchItem(t, testToken, made, `{"is_private": true}`), http.StatusOK)
			added := f.syncLink(t, testToken, false)
			tag := storetest.AddTag(t, f.dbPath, f.userID, "nouveau")
			p := all(f.syncPages(t, testToken, params("sync_token", token)))
			wantSameIDs(t, "items", keys(p.Items), made, added)
			wantIDs(t, "tags", keys(p.Tags), idKey(tag))
			if len(p.Categories)+len(p.ContentTypes) != 0 || slices.Contains(keys(p.Items), kept) {
				t.Errorf("categories %v, content types %v: want no other row", keys(p.Categories), keys(p.ContentTypes))
			}
			wantNoTombstone(t, p)
		})

		t.Run("Nothing changed returns an empty page with a new token", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			p := f.syncOK(t, testToken, params("sync_token", token))
			if len(p.entries()) != 0 || p.NextCursor != nil || p.SyncToken == nil {
				t.Errorf("page %v, next %v, token %v; want an empty last page with a token", p.entries(), p.NextCursor, p.SyncToken)
			}
			for _, name := range []string{"items", "categories", "content_types", "tags"} {
				if !bytes.Contains(p.raw, []byte(`"`+name+`":[]`)) {
					t.Errorf("%s is not an empty array: %s", name, p.raw)
				}
			}
		})

		t.Run("Deleted rows come as tombstones without content", func(t *testing.T) {
			f := newFixture(t)
			item := f.syncLink(t, testToken, false)
			cat := f.category(t, f.userID, "Vouée", nil)
			tag := f.tag(t, f.userID, "voue")
			_, token := f.fullSync(t)
			storetest.DeleteItem(t, f.dbPath, f.userID, item)
			storetest.DeleteCategory(t, f.dbPath, f.userID, cat)
			storetest.DeleteTag(t, f.dbPath, f.userID, tag)
			storetest.DeleteContentType(t, f.dbPath, "resource")
			p := all(f.syncPages(t, testToken, params("sync_token", token)))
			for _, c := range []struct {
				name string
				rows []map[string]any
				want string
			}{
				{"items", p.Deleted.Items, item},
				{"categories", p.Deleted.Categories, idKey(cat)},
				{"tags", p.Deleted.Tags, idKey(tag)},
				{"content_types", p.Deleted.ContentTypes, "resource"},
			} {
				if len(c.rows) != 1 || key(c.rows[0]) != c.want {
					t.Errorf("deleted.%s = %v, want %s", c.name, c.rows, c.want)
					continue
				}
				members := slices.Sorted(func(yield func(string) bool) {
					for name := range c.rows[0] {
						if !yield(name) {
							return
						}
					}
				})
				if !slices.Equal(members, []string{"deleted_at", "id"}) {
					t.Errorf("deleted.%s holds %v, want id and deleted_at only", c.name, members)
				}
			}
			if live := len(p.Items) + len(p.Categories) + len(p.Tags) + len(p.ContentTypes); live != 0 {
				t.Errorf("%d live rows, want none: %s", live, p.raw)
			}
		})

		t.Run("A row written twice since the token comes once", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": true}`), http.StatusOK)
			capturedItem(t, f.patchItem(t, testToken, id, `{"is_private": false}`), http.StatusOK)
			p := all(f.syncPages(t, testToken, params("sync_token", token)))
			wantIDs(t, "items", keys(p.Items), id)
			if len(p.Items) == 1 && p.Items[0]["is_private"] != false {
				t.Errorf("is_private = %v, want false", p.Items[0]["is_private"])
			}
		})
	})

	t.Run("Rows come page by page in modification order", func(t *testing.T) {
		t.Run("Rows come in modification order across tables", func(t *testing.T) {
			f := newFixture(t)
			changed := f.syncLink(t, testToken, false)
			cat := f.category(t, f.userID, "Vouée", nil)
			_, token := f.fullSync(t)
			first := f.syncLink(t, testToken, false)
			tag := storetest.AddTag(t, f.dbPath, f.userID, "ordre")
			storetest.DeleteCategory(t, f.dbPath, f.userID, cat)
			capturedItem(t, f.patchItem(t, testToken, changed, `{"is_private": true}`), http.StatusOK)
			pages := f.syncPages(t, testToken, params("sync_token", token, "limit", "1"))
			got := [][]string{}
			for _, p := range pages {
				got = append(got, p.entries())
			}
			want := [][]string{{"items:" + first}, {"tags:" + idKey(tag)}, {"deleted.categories:" + idKey(cat)}, {"items:" + changed}}
			if !reflect.DeepEqual(got, want) {
				t.Errorf("pages = %v, want %v", got, want)
			}
		})

		t.Run("limit counts rows and tombstones of every table", func(t *testing.T) {
			f := newFixture(t)
			cat := f.category(t, f.userID, "Vouée", nil)
			_, token := f.fullSync(t)
			f.syncLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			storetest.AddTag(t, f.dbPath, f.userID, "compte")
			storetest.DeleteCategory(t, f.dbPath, f.userID, cat)
			first := f.syncOK(t, testToken, params("sync_token", token, "limit", "3"))
			if len(first.entries()) != 3 || first.NextCursor == nil {
				t.Fatalf("first page %v, next %v; want 3 entries and a next cursor", first.entries(), first.NextCursor)
			}
			second := f.syncOK(t, testToken, params("sync_token", token, "limit", "3", "cursor", *first.NextCursor))
			if !reflect.DeepEqual(second.entries(), []string{"deleted.categories:" + idKey(cat)}) || second.NextCursor != nil {
				t.Errorf("second page %v, next %v; want the fourth entry and a null cursor", second.entries(), second.NextCursor)
			}
		})

		t.Run("Only the last page carries the token", func(t *testing.T) {
			f := newFixture(t)
			for range 29 {
				f.syncLink(t, testToken, false)
			}
			first := f.syncOK(t, testToken, "")
			if len(first.entries()) != 50 || first.NextCursor == nil || first.SyncToken != nil {
				t.Fatalf("first page of %d rows, next %v, token %v; want 50, a cursor and no token", len(first.entries()), first.NextCursor, first.SyncToken)
			}
			second := f.syncOK(t, testToken, params("cursor", *first.NextCursor))
			if len(second.entries()) != 10 || second.NextCursor != nil || second.SyncToken == nil {
				t.Errorf("second page of %d rows, next %v, token %v; want 10, no cursor and a token", len(second.entries()), second.NextCursor, second.SyncToken)
			}
		})

		t.Run("A sync limit out of bounds is refused", func(t *testing.T) {
			f := newFixture(t)
			for _, limit := range []string{"0", "101"} {
				wantBadRequest(t, f.sync(t, testToken, "limit="+limit))
			}
		})
	})

	t.Run("A write during the pages of a sync comes in the next sync", func(t *testing.T) {
		// readUpTo reads a full sync of limit=1 until the page that holds item, and returns the
		// items answered and the next cursor.
		readUpTo := func(t *testing.T, f fixture, item string) (items []string, cursor string) {
			t.Helper()
			items = []string{}
			q := "limit=1"
			for range 100 {
				p := f.syncOK(t, testToken, q)
				items = append(items, keys(p.Items)...)
				if p.NextCursor == nil {
					t.Fatalf("the sync ended before %s", item)
				}
				if slices.Contains(keys(p.Items), item) {
					return items, *p.NextCursor
				}
				q = params("limit", "1", "cursor", *p.NextCursor)
			}
			t.Fatal("more than 100 pages")
			return nil, ""
		}

		t.Run("A write between two pages arrives at the next sync", func(t *testing.T) {
			f := newFixture(t)
			first, second, third := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
			items, cursor := readUpTo(t, f, first)
			added := f.syncLink(t, testToken, false)
			capturedItem(t, f.patchItem(t, testToken, second, `{"is_private": true}`), http.StatusOK)
			rest := f.syncPages(t, testToken, params("limit", "1", "cursor", cursor))
			wantIDs(t, "full sync items", append(items, keys(all(rest).Items)...), first, third)
			next := all(f.syncPages(t, testToken, params("sync_token", *rest[len(rest)-1].SyncToken)))
			wantIDs(t, "next sync items", keys(next.Items), added, second)
			if len(next.Items) == 2 && next.Items[1]["is_private"] != true {
				t.Errorf("the second item is_private = %v, want true", next.Items[1]["is_private"])
			}
		})

		t.Run("A row deleted during the pages of a full sync comes as a tombstone next time", func(t *testing.T) {
			f := newFixture(t)
			first := f.syncLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			_, cursor := readUpTo(t, f, first)
			storetest.DeleteItem(t, f.dbPath, f.userID, first)
			rest := f.syncPages(t, testToken, params("limit", "1", "cursor", cursor))
			next := all(f.syncPages(t, testToken, params("sync_token", *rest[len(rest)-1].SyncToken)))
			wantIDs(t, "tombstones", keys(next.Deleted.Items), first)
		})
	})

	t.Run("A token or cursor that no longer matches the database is refused with 410", func(t *testing.T) {
		// firstCursor is the next_cursor of the first page of a full sync of the owner.
		firstCursor := func(t *testing.T, f fixture) string {
			t.Helper()
			p := f.syncOK(t, testToken, "limit=1")
			return *p.NextCursor
		}

		t.Run("A token older than 30 days answers 410", func(t *testing.T) {
			f := newFixture(t)
			_, token := f.fullSync(t)
			f.clock.Advance(31 * day)
			wantExpired(t, f.sync(t, testToken, params("sync_token", token)))
		})

		t.Run("A token younger than 30 days is accepted", func(t *testing.T) {
			f := newFixture(t)
			_, token := f.fullSync(t)
			f.clock.Advance(29 * day)
			f.syncOK(t, testToken, params("sync_token", token))
		})

		t.Run("A token from another database answers 410", func(t *testing.T) {
			f, other := newFixture(t), newFixture(t)
			_, token := other.fullSync(t)
			wantExpired(t, f.sync(t, testToken, params("sync_token", token)))
		})

		t.Run("A token ahead of the database answers 410", func(t *testing.T) {
			f := newFixture(t)
			f.stop(t)
			hand := filepath.Join(t.TempDir(), "hippo.db")
			copyDatabase(t, f.dbPath, hand)
			f = f.start(t)
			f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			f.stop(t)
			copyDatabase(t, hand, f.dbPath)
			f = f.start(t)
			wantExpired(t, f.sync(t, testToken, params("sync_token", token)))
		})

		t.Run("A token of an unknown version answers 410", func(t *testing.T) {
			f := newFixture(t)
			_, token := f.fullSync(t)
			wantExpired(t, f.sync(t, testToken, params("sync_token", withVersion(t, token, "2"))))
		})

		t.Run("A cursor older than 30 days answers 410", func(t *testing.T) {
			f := newFixture(t)
			cursor := firstCursor(t, f)
			f.clock.Advance(31 * day)
			wantExpired(t, f.sync(t, testToken, params("cursor", cursor)))
		})

		t.Run("A cursor from another database answers 410", func(t *testing.T) {
			f, other := newFixture(t), newFixture(t)
			wantExpired(t, f.sync(t, testToken, params("cursor", firstCursor(t, other))))
		})

		t.Run("A cursor ahead of the database answers 410", func(t *testing.T) {
			f := newFixture(t)
			f.stop(t)
			hand := filepath.Join(t.TempDir(), "hippo.db")
			copyDatabase(t, f.dbPath, hand)
			f = f.start(t)
			f.syncLink(t, testToken, false)
			cursor := firstCursor(t, f)
			f.stop(t)
			copyDatabase(t, hand, f.dbPath)
			f = f.start(t)
			wantExpired(t, f.sync(t, testToken, params("cursor", cursor)))
		})

		t.Run("A cursor of an unknown version answers 410", func(t *testing.T) {
			f := newFixture(t)
			wantExpired(t, f.sync(t, testToken, params("cursor", withVersion(t, firstCursor(t, f), "2"))))
		})

		t.Run("A token survives a restart of the service", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			f = f.restart(t)
			f.syncOK(t, testToken, params("sync_token", token))
		})
	})

	t.Run("A token older than a purged tombstone is refused with 410", func(t *testing.T) {
		t.Run("A token issued before a purged deletion answers 410", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			_, token := f.fullSync(t)
			f.deleted(t, id)
			f.purgeTombstones(t)
			wantExpired(t, f.sync(t, testToken, params("sync_token", token)))
		})

		t.Run("A token issued after the purged deletion is accepted", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			f.deleted(t, id)
			_, token := f.fullSync(t)
			f.purgeTombstones(t)
			f.syncOK(t, testToken, params("sync_token", token))
		})

		t.Run("A cursor issued before a purged deletion answers 410", func(t *testing.T) {
			f := newFixture(t)
			id := f.syncLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			p := f.syncOK(t, testToken, "limit=1")
			f.deleted(t, id)
			f.purgeTombstones(t)
			wantExpired(t, f.sync(t, testToken, params("limit", "1", "cursor", *p.NextCursor)))
		})
	})

	t.Run("An unreadable token or cursor is refused with 400", func(t *testing.T) {
		t.Run("An unreadable token is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.sync(t, testToken, "sync_token=garbage"))
		})

		t.Run("An unreadable sync cursor is refused", func(t *testing.T) {
			f := newFixture(t)
			wantBadRequest(t, f.sync(t, testToken, "cursor=garbage"))
		})

		t.Run("A list cursor is refused by the sync", func(t *testing.T) {
			f := newFixture(t)
			f.syncLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			next := f.list(t, "limit=1").Next
			if next == nil {
				t.Fatal("no list cursor")
			}
			wantBadRequest(t, f.sync(t, testToken, params("cursor", *next)))
		})

		t.Run("A cursor sent with another sync token is refused", func(t *testing.T) {
			f := newFixture(t)
			_, t1 := f.fullSync(t)
			f.syncLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			_, t2 := f.fullSync(t)
			cursor := f.syncOK(t, testToken, params("sync_token", t1, "limit", "1")).NextCursor
			if cursor == nil {
				t.Fatal("no next cursor")
			}
			wantBadRequest(t, f.sync(t, testToken, params("sync_token", t2, "cursor", *cursor)))
			wantBadRequest(t, f.sync(t, testToken, params("cursor", *cursor)))
		})

		t.Run("A cursor of a full sync sent with a token is refused", func(t *testing.T) {
			f := newFixture(t)
			_, token := f.fullSync(t)
			cursor := f.syncOK(t, testToken, "limit=1").NextCursor
			wantBadRequest(t, f.sync(t, testToken, params("sync_token", token, "cursor", *cursor)))
		})
	})

	t.Run("A token or cursor never reveals another user's rows", func(t *testing.T) {
		t.Run("A token used by another user returns only that user's rows", func(t *testing.T) {
			f := newFixture(t)
			_, token := f.fullSync(t)
			mine, theirs := f.syncLink(t, testToken, false), f.syncLink(t, otherToken, false)
			p := all(f.syncPages(t, otherToken, params("sync_token", token)))
			wantIDs(t, "items", keys(p.Items), theirs)
			if strings.Contains(string(p.raw), mine) || len(p.Categories)+len(p.Tags) != 0 {
				t.Errorf("the other user's sync answers a row of the user: %s", p.raw)
			}
		})

		t.Run("A cursor used by another user returns only that user's rows", func(t *testing.T) {
			f := newFixture(t)
			mine, theirs := f.syncLink(t, testToken, false), f.syncLink(t, otherToken, false)
			myTag, theirTag := f.tag(t, f.userID, "mien", mine), storetest.AddTag(t, f.dbPath, f.otherID, "sien")
			cursor := f.syncOK(t, testToken, "limit=1").NextCursor
			p := all(f.syncPages(t, otherToken, params("limit", "100", "cursor", *cursor)))
			theirCategories, err := f.store.Categories(context.Background(), f.otherID)
			if err != nil {
				t.Fatal(err)
			}
			want := []string{}
			for _, c := range theirCategories {
				want = append(want, idKey(c.ID))
			}
			wantSameIDs(t, "categories", keys(p.Categories), want...)
			wantIDs(t, "items", keys(p.Items), theirs)
			wantIDs(t, "tags", keys(p.Tags), idKey(theirTag))
			if strings.Contains(string(p.raw), mine) || slices.Contains(keys(p.Tags), idKey(myTag)) {
				t.Errorf("the other user's pages answer a row of the user: %s", p.raw)
			}
		})
	})

	t.Run("Neither the token nor the cursor is logged", func(t *testing.T) {
		t.Run("A sync logs neither its token nor its cursor", func(t *testing.T) {
			f, other := newFixture(t), newFixture(t)
			f.titled(t, "Tarte tatin")
			f.titled(t, "Tarte tatin bis")
			_, token := f.fullSync(t)
			cursor := *f.syncOK(t, testToken, "limit=1").NextCursor
			_, foreign := other.fullSync(t)
			f.syncOK(t, testToken, params("sync_token", token))
			f.syncOK(t, testToken, params("cursor", cursor))
			wantExpired(t, f.sync(t, testToken, params("sync_token", foreign)))
			logs := f.logs.String()
			for _, value := range []string{token, cursor, foreign, "Tarte tatin", strings.TrimPrefix(token, "t1."), strings.TrimPrefix(cursor, "s1.")} {
				if strings.Contains(logs, value) {
					t.Errorf("the logs hold %q", value)
				}
			}
			if !strings.Contains(logs, "/api/sync") {
				t.Error("no request line of the sync was logged: the test would prove nothing")
			}
		})
	})
}

// TestListRefusesSyncCursor follows « A sync cursor is refused by the list » of
// specs/item-reading.
func TestListRefusesSyncCursor(t *testing.T) {
	t.Parallel()
	t.Run("A sync cursor is refused by the list", func(t *testing.T) {
		f := newFixture(t)
		cursor := f.syncOK(t, testToken, "limit=1").NextCursor
		wantBadRequest(t, f.get(t, "/api/items?"+params("cursor", *cursor), testToken))
	})
}

func ptrTo[T any](v T) *T { return &v }
