package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"maps"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The isolation of the users (RG-90) across the three read routes of read-api (design D7, D12,
// D13, D16), GET /api/items, GET /api/items/{item_id} and GET /api/sync, across GET /api/review
// (morning-review), GET /api/categories (manage-categories) and GET /api/export (markdown-export).
// The sweep of every operation of the contract is isolation_sweep_test.go (E4-12).

// reader is a user of the isolation tests and what they own.
type reader struct {
	token, userID, marker             string
	public, private, deleted, tagged  string // item ids
	tagName                           string
	tagID, categoryID                 int64
	typeKey, typeReason               string
	listCursor, syncCursor, syncToken string
	titles                            []string
}

// readerOf seeds, for the owner of token, a public, a private, a deleted and a tagged item, all
// titled with the word « commun » and marker, a proposed category holding the tagged item, and a
// type proposed for the public item. The public, private and tagged items are to review.
func (f fixture) readerOf(t *testing.T, token, userID, marker string) *reader {
	t.Helper()
	r := &reader{token: token, userID: userID, marker: marker}
	titled := func(private bool, what string) string {
		id := f.syncLink(t, token, private)
		title := "commun " + marker + " " + what
		storetest.SetTitle(t, f.dbPath, userID, id, title)
		r.titles = append(r.titles, title)
		return id
	}
	r.public, r.private, r.deleted, r.tagged = titled(false, "public"), titled(true, "privé"), titled(false, "supprimé"), titled(false, "étiqueté")
	storetest.DeleteItem(t, f.dbPath, userID, r.deleted)
	r.tagName = strings.ToLower(marker) + "-etiquette"
	r.tagID = f.tag(t, userID, r.tagName, r.tagged)
	r.categoryID = storetest.AddCategory(t, f.dbPath, userID, storetest.NewCategory{Name: marker + " rangement", Status: "proposed"})
	storetest.SetItemCategory(t, f.dbPath, userID, r.tagged, &r.categoryID)
	for _, id := range []string{r.public, r.private, r.tagged} {
		storetest.SetAnalysisState(t, f.dbPath, userID, id, "analyzed", &analysedAt, 0)
	}
	r.typeKey, r.typeReason = strings.ToLower(marker)+"_type", "Raison du type "+strings.ToLower(marker)
	storetest.AddProposedType(t, f.dbPath, userID, r.public, storetest.NewProposedType{Key: r.typeKey, Name: "Type " + marker, Reason: r.typeReason})
	return r
}

// tokens takes the list cursor, the sync cursor and the sync token of r, after its seeding.
func (f fixture) tokens(t *testing.T, r *reader) {
	t.Helper()
	list := f.listItems(t, r.token, params("q", "commun", "limit", "1"))
	r.listCursor = *list.Next
	r.syncCursor = *f.syncOK(t, r.token, "limit=1").NextCursor
	pages := f.syncPages(t, r.token, "limit=100")
	r.syncToken = *pages[len(pages)-1].SyncToken
}

// readBodies sends, as viewer, every request of the three read routes, the other's ids, token
// and cursors included, and returns each body by request; start is a token of viewer from
// before the seeding, for an incremental sync.
func (f fixture) readBodies(t *testing.T, viewer, other *reader, start string) map[string][]byte {
	t.Helper()
	bodies := map[string][]byte{}
	read := func(what, path string, status int) {
		t.Helper()
		resp := f.get(t, path, viewer.token)
		raw, err := io.ReadAll(resp.Body)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != status {
			t.Fatalf("%s: status %d, want %d; %s", what, resp.StatusCode, status, raw)
		}
		bodies[what] = raw
	}
	read("list", "/api/items?limit=100", http.StatusOK)
	read("search", "/api/items?"+params("q", "commun", "limit", "100"), http.StatusOK)
	read("the other's category", "/api/items?"+params("category", idKey(other.categoryID)), http.StatusOK)
	read("the other's tag", "/api/items?"+params("tag", idKey(other.tagID)), http.StatusOK)
	read("the other's list cursor", "/api/items?"+params("q", "commun", "limit", "1", "cursor", other.listCursor), http.StatusOK)
	for _, id := range []string{other.public, other.private, other.deleted, other.tagged} {
		read("the other's item "+id, "/api/items/"+id, http.StatusNotFound)
	}
	read("an own item", "/api/items/"+viewer.public, http.StatusOK)
	read("review", "/api/review", http.StatusOK)
	read("categories", "/api/categories", http.StatusOK)
	read("tags", "/api/tags", http.StatusOK)
	read("content types", "/api/content-types", http.StatusOK)
	for what, query := range map[string]string{
		"full sync":                       "limit=100",
		"incremental sync":                params("sync_token", start, "limit", "100"),
		"the other's sync token":          params("sync_token", other.syncToken, "limit", "100"),
		"the other's sync cursor":         params("cursor", other.syncCursor, "limit", "100"),
		"the own sync cursor":             params("cursor", viewer.syncCursor, "limit", "100"),
		"incremental sync, default limit": params("sync_token", start),
	} {
		for i, p := range f.syncPages(t, viewer.token, query) {
			bodies[what+" page "+idKey(int64(i))] = p.raw
		}
	}
	return bodies
}

// answered is raw without what the request itself chose: the instance of a problem, the path
// the client sent; and without the content types of a sync page and of a review, shared by every
// user (ADR-0022), the one accepted exception (design D12).
func answered(t *testing.T, raw []byte) string {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decode %s: %v", raw, err)
	}
	delete(body, "instance")
	delete(body, "content_types")
	delete(body, "proposed_content_types")
	if deleted, ok := body["deleted"].(map[string]any); ok {
		delete(deleted, "content_types")
	}
	out, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return string(out)
}

func TestReadRoutesIsolateUsers(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	ctx := context.Background()
	ownerStart := *f.syncPages(t, testToken, "limit=100")[0].SyncToken
	otherStart := *f.syncPages(t, otherToken, "limit=100")[0].SyncToken
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")
	f.tokens(t, owner)
	f.tokens(t, other)

	for _, c := range []struct {
		viewer, other *reader
		start         string
	}{{owner, other, ownerStart}, {other, owner, otherStart}} {
		t.Run("as "+c.viewer.marker, func(t *testing.T) {
			bodies := f.readBodies(t, c.viewer, c.other, c.start)
			foreign := []string{c.other.public, c.other.private, c.other.deleted, c.other.tagged, c.other.marker, c.other.tagName}
			foreign = append(foreign, c.other.titles...)
			for what, raw := range bodies {
				text := answered(t, raw)
				for _, value := range foreign {
					if strings.Contains(text, value) {
						t.Errorf("%s answers %q of the other user: %s", what, value, raw)
					}
				}
			}
			own, err := f.store.Categories(ctx, c.viewer.userID)
			if err != nil {
				t.Fatal(err)
			}
			ownCategories := map[int64]bool{}
			for _, cat := range own {
				ownCategories[cat.ID] = true
			}
			sharedReason := false
			for what, raw := range bodies {
				var page syncPage
				if !strings.Contains(what, "sync") || json.Unmarshal(raw, &page) != nil {
					continue
				}
				for _, rows := range [][]map[string]any{page.Categories, page.Deleted.Categories} {
					for _, row := range rows {
						if id, _ := row["id"].(float64); !ownCategories[int64(id)] {
							t.Errorf("%s answers the category %v, not the user's", what, row["id"])
						}
					}
				}
				for _, rows := range [][]map[string]any{page.Tags, page.Deleted.Tags} {
					for _, row := range rows {
						if id, _ := row["id"].(float64); int64(id) != c.viewer.tagID {
							t.Errorf("%s answers the tag %v, not the user's", what, row["id"])
						}
					}
				}
				for _, ct := range page.ContentTypes {
					if ct["key"] == c.other.typeKey && ct["proposal_reason"] == c.other.typeReason && ct["item_count"] == float64(0) {
						sharedReason = true
					}
				}
			}
			// The accepted V1 limit (design D12): a type proposed for the other user's item is
			// shared, its reason included, counted for the user's items only.
			if !sharedReason {
				t.Error("the type proposed for the other user is not synced with its reason and a count of 0")
			}
			for _, what := range []string{"list", "review"} {
				for _, id := range []string{c.viewer.public, c.viewer.private, c.viewer.tagged} {
					if !strings.Contains(string(bodies[what]), id) {
						t.Errorf("the %s misses the user's own item %s", what, id)
					}
				}
			}
			for _, what := range []string{"review", "categories"} {
				if !strings.Contains(string(bodies[what]), c.viewer.marker+" rangement") {
					t.Errorf("the %s misses the user's own proposed category: %s", what, bodies[what])
				}
			}
		})
	}
}

// TestExportIsolatesUsers extends the isolation to GET /api/export (markdown-export): each user's
// archive holds nothing of the other, names, contents and images alike.
func TestExportIsolatesUsers(t *testing.T) {
	t.Parallel()
	t.Run("The export holds only the user's data", func(t *testing.T) {
		t.Run("Another user's data is not in the archive", func(t *testing.T) {
			f := newExportFixture(t)
			owner := f.readerOf(t, testToken, f.userID, "Pomme")
			other := f.readerOf(t, otherToken, f.otherID, "Poire")
			images := map[*reader]seeded{
				owner: f.seed(t, owner.userID, seed{kind: "image", title: "Image Pomme", image: pngImage("octets Pomme")}),
				other: f.seed(t, other.userID, seed{kind: "image", title: "Image Poire", image: pngImage("octets Poire")}),
			}
			for _, c := range []struct{ viewer, other *reader }{{owner, other}, {other, owner}} {
				t.Run("as "+c.viewer.marker, func(t *testing.T) {
					_, a := f.exportOf(t, c.viewer.token)
					foreign := []string{
						c.other.marker, c.other.tagName, c.other.public, c.other.private, c.other.deleted, c.other.tagged,
						images[c.other].id, images[c.other].assetID,
					}
					for _, value := range append(foreign, c.other.titles...) {
						if found := a.holding(t, value); len(found) != 0 {
							t.Errorf("entries %v hold %q of the other user", found, value)
						}
					}
					for _, id := range []string{c.viewer.public, c.viewer.private, c.viewer.tagged, images[c.viewer].id} {
						if !a.hasItem(t, id) {
							t.Errorf("the archive misses the user's own item %s", id)
						}
					}
					if _, ok := a.files[exportRoot+"images/"+images[c.viewer].assetID+".png"]; !ok {
						t.Errorf("the archive misses the user's own image: %v", a.names())
					}
					if len(a.markdown()) != 4 {
						t.Errorf("Markdown files %v, want the user's four live items", a.markdown())
					}
				})
			}
		})
	})
}

func TestReadRoutesLogNothing(t *testing.T) {
	t.Parallel()
	f, elsewhere := newFixture(t), newFixture(t)
	ownerStart := *f.syncPages(t, testToken, "limit=100")[0].SyncToken
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")
	f.tokens(t, owner)
	f.tokens(t, other)
	f.readBodies(t, owner, other, ownerStart)
	_, foreignToken := elsewhere.fullSync(t)
	// Refusals and failures log nothing of the request either.
	wantExpired(t, f.sync(t, testToken, params("sync_token", foreignToken)))
	wantBadRequest(t, f.sync(t, testToken, params("cursor", owner.listCursor)))
	wantBadRequest(t, f.get(t, "/api/items?"+params("q", "commun", "cursor", owner.syncCursor), testToken))
	storetest.SetFicheJSON(t, f.dbPath, f.userID, owner.public, `{"template":"tip","tip":["broken"]}`)
	assertProblem(t, f.sync(t, testToken, "limit=100"), http.StatusInternalServerError)
	storetest.DropSearchIndex(t, f.dbPath)
	assertProblem(t, f.get(t, "/api/items?"+params("q", "commun"), testToken), http.StatusInternalServerError)

	logs := f.logs.String()
	values := []string{
		"commun", owner.listCursor, owner.syncCursor, owner.syncToken, other.listCursor, other.syncCursor,
		other.syncToken, ownerStart, foreignToken, owner.tagName, other.tagName,
	}
	values = append(append(values, owner.titles...), other.titles...)
	for _, value := range values {
		if strings.Contains(logs, value) {
			t.Errorf("the logs hold %q", value)
		}
	}
	if lines := strings.Count(logs, "\n"); lines < 20 || !slices.ContainsFunc(strings.Split(logs, "\n"), func(l string) bool {
		return strings.Contains(l, "handler failed")
	}) {
		t.Errorf("%d log lines without a handler failed line: the test would prove nothing", lines)
	}
}

// The isolation of the users across the three write routes of edit-and-delete (RG-90, design
// D13): PATCH /api/items/{item_id}, PUT /api/items/{item_id}/progress and
// DELETE /api/items/{item_id}; then across the four writes of a category (manage-categories).

// writeRequests are the writes sent on another user's item; each must answer 404.
var writeRequests = []struct{ method, suffix, body string }{
	{http.MethodPatch, "", `{"is_pinned": true, "annotations": "intrus"}`},
	{http.MethodPut, "/progress", `{"read_status": "read"}`},
	{http.MethodDelete, "", ""},
}

// stateOf is what a write would change of the items of r, deleted ones included: the change_seq
// of each row, read by SQL.
func (f fixture) stateOf(t *testing.T, r *reader) map[string]int64 {
	t.Helper()
	state := map[string]int64{}
	for _, id := range []string{r.public, r.private, r.tagged} {
		state[id] = f.storedItem(t, r.userID, id).ChangeSeq
	}
	state[r.deleted] = storetest.TombstoneOf(t, f.dbPath, r.userID, r.deleted).ChangeSeq
	return state
}

func TestWriteRoutesIsolateUsers(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")

	for _, c := range []struct{ viewer, other *reader }{{owner, other}, {other, owner}} {
		t.Run("as "+c.viewer.marker, func(t *testing.T) {
			before := f.stateOf(t, c.other)
			own := f.stateOf(t, c.viewer)
			foreign := append([]string{c.other.marker, c.other.tagName}, c.other.titles...)
			for _, id := range []string{c.other.public, c.other.private, c.other.deleted, c.other.tagged} {
				for _, w := range writeRequests {
					contentType := ""
					if w.body != "" {
						contentType = "application/json"
					}
					resp := f.do(t, w.method, "/api/items/"+id+w.suffix, c.viewer.token, contentType, w.body)
					raw, err := io.ReadAll(resp.Body)
					if err != nil {
						t.Fatal(err)
					}
					if resp.StatusCode != http.StatusNotFound {
						t.Fatalf("%s %s of the other's item: status %d, want 404; %s", w.method, w.suffix, resp.StatusCode, raw)
					}
					text := answered(t, raw)
					for _, value := range foreign {
						if strings.Contains(text, value) {
							t.Errorf("%s %s answers %q of the other user: %s", w.method, w.suffix, value, raw)
						}
					}
				}
			}
			// The other's category on the user's own item is refused, as an unknown one.
			assertProblemType(t, f.patchItem(t, c.viewer.token, c.viewer.public, `{"category_id": `+idKey(c.other.categoryID)+`}`),
				http.StatusBadRequest, "urn:hippo:problem:unknown-category")
			for what, state := range map[string][2]map[string]int64{
				"the other's items": {before, f.stateOf(t, c.other)},
				"the own items":     {own, f.stateOf(t, c.viewer)},
			} {
				for id, seq := range state[0] {
					if state[1][id] != seq {
						t.Errorf("%s: %s moved from seq %d to %d", what, id, seq, state[1][id])
					}
				}
			}
			capturedItem(t, f.get(t, "/api/items/"+c.other.public, c.other.token), http.StatusOK)
		})
	}
}

// TestCategoryWritesIsolateUsers sends, as each user, the five writes of a category on the other's
// category, and on an own one with the other's as parent or target: nothing of either changes, and
// no answer holds anything of the other.
func TestCategoryWritesIsolateUsers(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")

	for _, c := range []struct{ viewer, other *reader }{{owner, other}, {other, owner}} {
		t.Run("as "+c.viewer.marker, func(t *testing.T) {
			rows, items := storetest.CategoryRows(t, f.dbPath), f.stateOf(t, c.other)
			theirs, own := c.other.categoryID, c.viewer.categoryID
			target := members{"target_id": theirs}.json(t)
			for _, r := range []struct {
				what, method, path, body string
				status                   int
				problemType              string
			}{
				{"edit theirs", http.MethodPatch, categoryPath(theirs), `{"name": "Intruse", "status": "active"}`, http.StatusNotFound, blankType},
				{"delete theirs", http.MethodDelete, categoryPath(theirs), "", http.StatusNotFound, blankType},
				{"merge theirs into an own one", http.MethodPost, categoryPath(theirs) + "/merge", members{"target_id": own}.json(t), http.StatusNotFound, blankType},
				{"merge theirs into itself", http.MethodPost, categoryPath(theirs) + "/merge", target, http.StatusNotFound, blankType},
				{"merge an own one into theirs", http.MethodPost, categoryPath(own) + "/merge", target, http.StatusBadRequest, problemUnknownCategory},
				{"create under theirs", http.MethodPost, "/api/categories", members{"name": "Intruse", "parent_id": theirs}.json(t), http.StatusBadRequest, problemUnknownCategory},
				{"arrange theirs", http.MethodPatch, "/api/categories", arrangement([]members{move(theirs, 0)}, nil).json(t), http.StatusBadRequest, problemUnknownCategory},
				{"arrange an own one under theirs", http.MethodPatch, "/api/categories", arrangement([]members{move(own, theirs)}, nil).json(t), http.StatusBadRequest, problemUnknownCategory},
				{"order theirs among own ones", http.MethodPatch, "/api/categories", arrangement(nil, []members{order(0, own, theirs)}).json(t), http.StatusBadRequest, problemUnknownCategory},
				{"move an own one under theirs", http.MethodPatch, categoryPath(own), members{"parent_id": theirs}.json(t), http.StatusBadRequest, problemUnknownCategory},
			} {
				contentType := ""
				if r.body != "" {
					contentType = "application/json"
				}
				resp := f.do(t, r.method, r.path, c.viewer.token, contentType, r.body)
				raw, err := io.ReadAll(resp.Body)
				if err != nil {
					t.Fatal(err)
				}
				if resp.StatusCode != r.status || !strings.Contains(string(raw), r.problemType) {
					t.Errorf("%s: status %d, %s; want %d %s", r.what, resp.StatusCode, raw, r.status, r.problemType)
				}
				if strings.Contains(string(raw), c.other.marker) {
					t.Errorf("%s answers something of the other user: %s", r.what, raw)
				}
			}
			if after := storetest.CategoryRows(t, f.dbPath); !slices.Equal(after, rows) {
				t.Errorf("the categories changed:\nbefore %v\nafter  %v", rows, after)
			}
			if after := f.stateOf(t, c.other); !maps.Equal(after, items) {
				t.Errorf("the other's items changed: %v → %v", items, after)
			}
			// The owner of the category still manages it.
			wantCategory(t, f.patchCategory(t, c.other.token, theirs, `{"color": "#AA0000"}`), http.StatusOK)
		})
	}
}

// TestTypeAndTagWritesIsolateUsers extends the isolation to the six operations of
// manage-types-and-tags (design D12): the other user's tag is not found, nor a target; a type is
// shared (ADR-0022), but its merge writes each user's items under their own user_id, and answers
// the caller's counts only.
func TestTypeAndTagWritesIsolateUsers(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")

	for _, c := range []struct{ viewer, other *reader }{{owner, other}, {other, owner}} {
		t.Run("as "+c.viewer.marker, func(t *testing.T) {
			rows, items := storetest.TagRows(t, f.dbPath), f.stateOf(t, c.other)
			theirs, own := c.other.tagID, c.viewer.tagID
			for _, r := range []struct {
				what, method, path, body string
				status                   int
				problemType              string
			}{
				{"rename theirs", http.MethodPatch, tagPath(theirs), `{"name": "intrus"}`, http.StatusNotFound, blankType},
				{"merge theirs into an own one", http.MethodPost, tagPath(theirs) + "/merge", members{"target_id": own}.json(t), http.StatusNotFound, blankType},
				{"merge theirs into itself", http.MethodPost, tagPath(theirs) + "/merge", members{"target_id": theirs}.json(t), http.StatusNotFound, blankType},
				{"merge an own one into theirs", http.MethodPost, tagPath(own) + "/merge", members{"target_id": theirs}.json(t), http.StatusBadRequest, problemUnknownTag},
				{"rename an own one to their name", http.MethodPatch, tagPath(own), members{"name": c.other.tagName}.json(t), http.StatusOK, ""},
			} {
				resp := f.do(t, r.method, r.path, c.viewer.token, "application/json", r.body)
				raw, err := io.ReadAll(resp.Body)
				if err != nil {
					t.Fatal(err)
				}
				if resp.StatusCode != r.status || !strings.Contains(string(raw), r.problemType) {
					t.Errorf("%s: status %d, %s; want %d %s", r.what, resp.StatusCode, raw, r.status, r.problemType)
				}
			}
			// Back to its name, so that the other half of the test starts from the seeding.
			wantTag(t, f.patchTag(t, c.viewer.token, own, members{"name": c.viewer.tagName}.json(t)), http.StatusOK)
			theirRows := func(rows []string) []string {
				var out []string
				for _, r := range rows {
					if strings.Contains(r, c.other.userID) {
						out = append(out, r)
					}
				}
				return out
			}
			if after := storetest.TagRows(t, f.dbPath); !slices.Equal(theirRows(after), theirRows(rows)) {
				t.Errorf("the other's tags changed:\nbefore %v\nafter  %v", rows, after)
			}
			if after := f.stateOf(t, c.other); !maps.Equal(after, items) {
				t.Errorf("the other's items changed: %v → %v", items, after)
			}
		})
	}

	t.Run("a type merge answers the caller's count and moves each user's items", func(t *testing.T) {
		// owner.typeKey is given to the owner's public item; the other user gets one too.
		f.typed(t, f.otherID, owner.typeKey, false)
		got := wantType(t, f.postTypeMerge(t, otherToken, owner.typeKey, members{"target_key": "resource"}.json(t)), http.StatusOK)
		assertMembers(t, got, map[string]any{"key": "resource"})
		if key := f.typeOf(t, f.userID, owner.public); key != "resource" {
			t.Errorf("the owner's item is of type %s, want resource", key)
		}
		mine := f.listedType(t, "resource")
		theirs, _ := f.contentTypesOf(t, otherToken)
		if mine["item_count"] != float64(1) || row(t, theirs, "resource")["item_count"] != got["item_count"] {
			t.Errorf("counts %v for the owner, %v answered to the other; want 1 and the other's", mine["item_count"], got["item_count"])
		}
	})
}

func TestWriteRoutesLogNothing(t *testing.T) {
	t.Parallel()
	f := newFixture(t)
	owner := f.readerOf(t, testToken, f.userID, "Pomme")
	other := f.readerOf(t, otherToken, f.otherID, "Poire")
	// The positions sent are not checked here: a duration of a request line could hold their
	// digits. editing's own tests check that the update reading line holds none.
	values := []string{"zanzibar-annotation", "zanzibar-note", "zanzibar-tag", "intrus"}
	f.patchOK(t, owner.public, `{"annotations": "zanzibar-annotation", "user_note": "zanzibar-note", "tags": ["zanzibar-tag"]}`)
	f.progressOK(t, owner.public, `{"read_progress": 0.4321}`)
	f.progressOK(t, owner.tagged, `{"read_status": "read", "read_progress": 0.9876}`)
	// Refusals log nothing of the request either.
	wantBadRequest(t, f.putProgress(t, testToken, owner.public, `{"read_progress": 0.4321, "zanzibar-note": 1}`))
	assertProblemType(t, f.patchItem(t, testToken, owner.public, `{"tags": ["zanzibar-tag+"]}`), http.StatusBadRequest,
		"urn:hippo:problem:invalid-tag")
	for _, w := range writeRequests {
		contentType := ""
		if w.body != "" {
			contentType = "application/json"
		}
		assertProblem(t, f.do(t, w.method, "/api/items/"+other.public+w.suffix, testToken, contentType, w.body), http.StatusNotFound)
	}
	f.deleted(t, owner.public)
	f.deleted(t, owner.tagged)

	logs := f.logs.String()
	values = append(append(values, owner.titles...), owner.tagName, other.tagName)
	values = append(values, other.titles...)
	for _, value := range values {
		if strings.Contains(logs, value) {
			t.Errorf("the logs hold %q", value)
		}
	}
	for _, route := range []string{"PATCH /api/items/{item_id}", "PUT /api/items/{item_id}/progress", "DELETE /api/items/{item_id}"} {
		if !strings.Contains(logs, `"route":"`+route+`"`) {
			t.Errorf("no request line of %s: the test would prove nothing\n%s", route, logs)
		}
	}
	if !strings.Contains(logs, `"msg":"delete item"`) {
		t.Errorf("no delete item line:\n%s", logs)
	}
}
