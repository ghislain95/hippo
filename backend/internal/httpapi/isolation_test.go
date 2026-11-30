package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The isolation of the users across the three read routes of read-api (RG-90, design D7, D12,
// D13, D16): GET /api/items, GET /api/items/{item_id} and GET /api/sync. The sweep over every
// route of the API stays E4-12.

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
// titled with the word « commun » and marker, a category holding the tagged item, and a type
// proposed for the public item.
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
	r.categoryID = storetest.AddCategory(t, f.dbPath, userID, storetest.NewCategory{Name: marker + " rangement", Status: "active"})
	storetest.SetItemCategory(t, f.dbPath, userID, r.tagged, &r.categoryID)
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
// the client sent; and without the content types of a sync page, shared by every user
// (ADR-0022), the one accepted exception (design D12).
func answered(t *testing.T, raw []byte) string {
	t.Helper()
	var body map[string]any
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decode %s: %v", raw, err)
	}
	delete(body, "instance")
	delete(body, "content_types")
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
			list := bodies["list"]
			for _, id := range []string{c.viewer.public, c.viewer.private, c.viewer.tagged} {
				if !strings.Contains(string(list), id) {
					t.Errorf("the list misses the user's own item %s", id)
				}
			}
		})
	}
}

func TestReadRoutesLogNothing(t *testing.T) {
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
