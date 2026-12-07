package httpapi_test

import (
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/manage-types-and-tags/specs/tag-management/
// spec.md for the HTTP operations: one subtest per scenario, named after it, grouped by
// requirement. The answers of the AI that meet a former name are in internal/analysis, but the
// immediate one, in merged_type_test.go.

const problemUnknownTag = "urn:hippo:problem:unknown-tag"

// unknownTagID is an id no tag has.
const unknownTagID = int64(999999)

func tagPath(id int64) string { return "/api/tags/" + strconv.FormatInt(id, 10) }

func (f fixture) patchTag(t *testing.T, token string, id int64, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPatch, tagPath(id), token, "application/json", body)
}

func (f fixture) postTagMerge(t *testing.T, token string, id int64, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, tagPath(id)+"/merge", token, "application/json", body)
}

// wantTag checks the status of a tag answer and its schema, and returns its members.
func wantTag(t *testing.T, resp *http.Response, status int) map[string]any {
	t.Helper()
	raw, tag := capturedItem(t, resp, status)
	wantSchema(t, "Tag", raw)
	return tag
}

// renamedTag renames the owner's tag id and returns it.
func (f fixture) renamedTag(t *testing.T, id int64, name string) map[string]any {
	t.Helper()
	return wantTag(t, f.patchTag(t, testToken, id, members{"name": name}.json(t)), http.StatusOK)
}

// mergedTag merges the owner's tag id into target and returns the answer.
func (f fixture) mergedTag(t *testing.T, id, target int64) map[string]any {
	t.Helper()
	return wantTag(t, f.postTagMerge(t, testToken, id, members{"target_id": target}.json(t)), http.StatusOK)
}

// tagsOf is GET /api/tags for the owner of token, a 200 TagList of the contract, and the raw body.
func (f fixture) tagsOf(t *testing.T, token string) ([]map[string]any, string) {
	t.Helper()
	resp := f.get(t, "/api/tags", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/tags: status = %d, want 200; body %s", resp.StatusCode, raw)
	}
	wantSchema(t, "TagList", raw)
	var list struct {
		Tags []map[string]any `json:"tags"`
	}
	if err := json.Unmarshal(raw, &list); err != nil {
		t.Fatalf("decode tags: %v", err)
	}
	return list.Tags, string(raw)
}

// tagNames are the names of the owner's listed tags, in their order.
func (f fixture) tagNames(t *testing.T) []string {
	t.Helper()
	rows, _ := f.tagsOf(t, testToken)
	names := make([]string, 0, len(rows))
	for _, r := range rows {
		name, _ := r["name"].(string)
		names = append(names, name)
	}
	return names
}

// listedTag is the owner's listed tag id.
func (f fixture) listedTag(t *testing.T, id int64) map[string]any {
	t.Helper()
	rows, _ := f.tagsOf(t, testToken)
	return row(t, rows, idKey(id))
}

// refusedTag runs resp, a refused request of the owner, and checks that it writes nothing and
// leaves the list unchanged.
func (f fixture) refusedTag(t *testing.T, resp func() *http.Response, status int, problemType string) {
	t.Helper()
	_, before := f.tagsOf(t, testToken)
	f.writesNothing(t, func() { assertProblemType(t, resp(), status, problemType) })
	if _, after := f.tagsOf(t, testToken); after != before {
		t.Errorf("the list changed:\nbefore %s\nafter  %s", before, after)
	}
}

func (f fixture) refusedRename(t *testing.T, id int64, body string, status int, problemType string) {
	t.Helper()
	f.refusedTag(t, func() *http.Response { return f.patchTag(t, testToken, id, body) }, status, problemType)
}

func (f fixture) refusedTagMerge(t *testing.T, id int64, body string, status int, problemType string) {
	t.Helper()
	f.refusedTag(t, func() *http.Response { return f.postTagMerge(t, testToken, id, body) }, status, problemType)
}

// carriesTags checks that the owner's item id carries the tags ids, in any order.
func (f fixture) carriesTags(t *testing.T, id string, ids ...int64) {
	t.Helper()
	got := f.storedItem(t, f.userID, id).TagIDs
	slices.Sort(ids)
	if !slices.Equal(got, ids) {
		t.Errorf("item %s carries %v, want %v", id, got, ids)
	}
}

func TestListTags(t *testing.T) {
	t.Parallel()
	// Requirement « The tags are listed by name with their counts ».
	t.Run("The tags are listed by name", func(t *testing.T) {
		f := newFixture(t)
		for _, name := range []string{"kubernetes", "go", "docker"} {
			f.tag(t, f.userID, name)
		}
		if got := f.tagNames(t); !slices.Equal(got, []string{"docker", "go", "kubernetes"}) {
			t.Errorf("tags %v, want docker, go, kubernetes", got)
		}
	})

	t.Run("The list counts live items, private ones included", func(t *testing.T) {
		f := newFixture(t)
		public, private, gone := f.syncLink(t, testToken, false), f.syncLink(t, testToken, true), f.syncLink(t, testToken, false)
		goTag := f.tag(t, f.userID, "go", public, private, gone)
		storetest.DeleteItem(t, f.dbPath, f.userID, gone)
		vieux := f.tag(t, f.userID, "vieux")
		assertMembers(t, f.listedTag(t, goTag), map[string]any{"name": "go", "item_count": float64(2)})
		assertMembers(t, f.listedTag(t, vieux), map[string]any{"name": "vieux", "item_count": float64(0)})
	})

	t.Run("Merged tags and another user's tags are not listed", func(t *testing.T) {
		f := newFixture(t)
		golang, goTag := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go")
		f.mergedTag(t, golang, goTag)
		f.tag(t, f.otherID, "jardin-secret")
		if got := f.tagNames(t); !slices.Equal(got, []string{"go"}) {
			t.Errorf("tags %v, want go only", got)
		}
	})

	t.Run("a tag is listed as the sync answers it", func(t *testing.T) {
		f := newFixture(t)
		f.tag(t, f.userID, "go", f.syncLink(t, testToken, false))
		pages, _ := f.fullSync(t)
		rows, _ := f.tagsOf(t, testToken)
		for _, listed := range rows {
			assertMembers(t, listed, row(t, all(pages).Tags, key(listed)))
		}
	})
}

func TestRenameTag(t *testing.T) {
	t.Parallel()
	// Requirement « A tag is renamed to its normalised name ».
	t.Run("A tag is renamed", func(t *testing.T) {
		f := newFixture(t)
		first, second := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
		golang := f.tag(t, f.userID, "golang", first, second)
		statuses := f.statusesOf(t, f.userID, first, second)
		got := f.renamedTag(t, golang, "Go Lang")
		assertMembers(t, got, map[string]any{"id": float64(golang), "name": "go-lang", "item_count": float64(2)})
		f.carriesTags(t, first, golang)
		f.carriesTags(t, second, golang)
		f.wantSameStatuses(t, f.userID, statuses)
	})

	t.Run("A renamed tag is found by its new name", func(t *testing.T) {
		f := newFixture(t)
		id := f.syncLink(t, testToken, false)
		golang := f.tag(t, f.userID, "golang", id)
		f.renamedTag(t, golang, "go-lang")
		wantIDs(t, "search go-lang", f.search(t, "go-lang").IDs, id)
		wantIDs(t, "search golang", f.search(t, "golang").IDs)
	})

	t.Run("A long name is cut to 40 characters", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		assertMembers(t, f.renamedTag(t, goTag, strings.Repeat("a", 45)), map[string]any{"name": strings.Repeat("a", 40)})
	})

	t.Run("A name invalid once normalised is refused", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		for _, name := range []string{"c++", "cœur", " ", "---"} {
			f.refusedRename(t, goTag, members{"name": name}.json(t), http.StatusBadRequest, invalidTagType)
		}
		assertMembers(t, f.listedTag(t, goTag), map[string]any{"name": "go"})
	})

	t.Run("The same normalised name writes nothing", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		f.writesNothing(t, func() { assertMembers(t, f.renamedTag(t, goTag, "Go"), map[string]any{"name": "go"}) })
	})

	// Requirement « A tag name is unique for its user ».
	t.Run("A name taken is refused", func(t *testing.T) {
		f := newFixture(t)
		goTag, golang := f.tag(t, f.userID, "go"), f.tag(t, f.userID, "golang")
		f.refusedRename(t, golang, members{"name": "GO"}.json(t), http.StatusConflict, problemNameTaken)
		assertMembers(t, f.listedTag(t, goTag), map[string]any{"name": "go"})
		assertMembers(t, f.listedTag(t, golang), map[string]any{"name": "golang"})
	})

	t.Run("The name of a merged tag is free", func(t *testing.T) {
		f := newFixture(t)
		golang, goTag, langageGo := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go"), f.tag(t, f.userID, "langage-go")
		f.mergedTag(t, golang, goTag)
		assertMembers(t, f.renamedTag(t, langageGo, "golang"), map[string]any{"name": "golang"})
	})

	t.Run("Another user's name is free", func(t *testing.T) {
		f := newFixture(t)
		f.tag(t, f.otherID, "rust")
		assertMembers(t, f.renamedTag(t, f.tag(t, f.userID, "rustlang"), "rust"), map[string]any{"name": "rust"})
	})

	// Requirement « The tombstone of a tag holds no name ».
	t.Run("A merged tag is not renamed", func(t *testing.T) {
		f := newFixture(t)
		golang, goTag := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go")
		f.mergedTag(t, golang, goTag)
		f.refusedRename(t, golang, members{"name": "golang-2"}.json(t), http.StatusNotFound, blankType)
	})

	// Requirement « A former name never overrides a live tag nor reveals a private one ».
	t.Run("A tag typed by hand does not follow a former name", func(t *testing.T) {
		f := newFixture(t)
		golang := f.tag(t, f.userID, "golang", f.syncLink(t, testToken, false))
		f.renamedTag(t, golang, "go")
		id := f.syncLink(t, testToken, false)
		item := f.patchOK(t, id, `{"tags": ["golang", "api"]}`)
		got := tagIDsOf(t, item)
		created := storetest.TagIDs(t, f.dbPath, f.userID)
		if len(got) != 2 || slices.Contains(got, golang) || !slices.Contains(got, created["golang"]) || !slices.Contains(got, created["api"]) {
			t.Errorf("item carries %v, want a new golang and api, not go (%d)", got, golang)
		}
	})
}

func TestMergeTag(t *testing.T) {
	t.Parallel()
	// Requirement « A tag merge puts the target in place of the tag ».
	t.Run("A tag is merged into another", func(t *testing.T) {
		f := newFixture(t)
		public, private, third := f.syncLink(t, testToken, false), f.syncLink(t, testToken, true), f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", public, private), f.tag(t, f.userID, "go", third)
		got := f.mergedTag(t, golang, goTag)
		assertMembers(t, got, map[string]any{"id": float64(goTag), "name": "go", "item_count": float64(3)})
		for _, id := range []string{public, private, third} {
			f.carriesTags(t, id, goTag)
		}
		if got := f.tagNames(t); slices.Contains(got, "golang") {
			t.Errorf("tags %v, want golang not listed", got)
		}
	})

	t.Run("An item carrying both tags keeps one", func(t *testing.T) {
		f := newFixture(t)
		id := f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", id), f.tag(t, f.userID, "go", id)
		others := []int64{f.tag(t, f.userID, "api", id), f.tag(t, f.userID, "docker", id), f.tag(t, f.userID, "linux", id)}
		f.mergedTag(t, golang, goTag)
		f.carriesTags(t, id, append(others, goTag)...)
	})

	t.Run("Corrections and statuses are kept", func(t *testing.T) {
		f := newFixture(t)
		corrected := f.syncLink(t, testToken, false)
		f.analyse(t, corrected, "tip", tipFiche, "go", "testing")
		f.patchOK(t, corrected, `{"tags": ["golang", "api"]}`)
		submitted := f.extracted(t, "submitted")
		f.submit(t, submitted)
		tags := storetest.TagIDs(t, f.dbPath, f.userID)
		storetest.AttachTag(t, f.dbPath, f.userID, submitted, tags["golang"])
		before := f.storedItem(t, f.userID, corrected)
		queue := f.queueOf(t, f.userID)
		f.mergedTag(t, tags["golang"], tags["go"])
		after := f.storedItem(t, f.userID, corrected)
		f.carriesTags(t, corrected, tags["go"], tags["api"])
		if !slices.Equal(after.UserEdited, before.UserEdited) || after.Status != "analyzed" {
			t.Errorf("user_edited %v → %v, status %s; want the same, analyzed", before.UserEdited, after.UserEdited, after.Status)
		}
		if status := f.storedItem(t, f.userID, submitted).Status; status != "submitted" {
			t.Errorf("the submitted item is %s", status)
		}
		if got := f.queueOf(t, f.userID); !slices.Equal(got, queue) {
			t.Errorf("queue %v, want %v unchanged", got, queue)
		}
	})

	t.Run("A merged tag is found by the target's name", func(t *testing.T) {
		f := newFixture(t)
		id := f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", id), f.tag(t, f.userID, "go")
		f.mergedTag(t, golang, goTag)
		wantIDs(t, "search go", f.search(t, "go").IDs, id)
		wantIDs(t, "search golang", f.search(t, "golang").IDs)
	})

	t.Run("A tag merge that fails writes nothing", func(t *testing.T) {
		f := newFixture(t)
		first, second := f.syncLink(t, testToken, false), f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", first, second), f.tag(t, f.userID, "go")
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, max(first, second), "")
		assertProblem(t, f.postTagMerge(t, testToken, golang, members{"target_id": goTag}.json(t)), http.StatusInternalServerError)
		f.carriesTags(t, first, golang)
		f.carriesTags(t, second, golang)
		f.listedTag(t, golang)
	})

	// Requirement « A tag merge is refused in a fixed order ».
	t.Run("A tag is not merged into itself", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		f.refusedTagMerge(t, goTag, members{"target_id": goTag}.json(t), http.StatusBadRequest, problemInvalidMergeTarget)
	})

	t.Run("An unknown target tag is refused", func(t *testing.T) {
		f := newFixture(t)
		id := f.syncLink(t, testToken, false)
		goTag := f.tag(t, f.userID, "go", id)
		rustlang, rust := f.tag(t, f.userID, "rustlang"), f.tag(t, f.userID, "rust")
		f.mergedTag(t, rustlang, rust)
		theirs := f.tag(t, f.otherID, "jardin")
		for _, target := range []int64{unknownTagID, rustlang, theirs} {
			f.refusedTagMerge(t, goTag, members{"target_id": target}.json(t), http.StatusBadRequest, problemUnknownTag)
		}
		assertMembers(t, f.listedTag(t, goTag), map[string]any{"item_count": float64(1)})
	})

	t.Run("The refusals of a tag merge come in a fixed order", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		f.refusedTagMerge(t, unknownTagID, `{}`, http.StatusBadRequest, blankType)
		f.refusedTagMerge(t, unknownTagID, members{"target_id": unknownTagID}.json(t), http.StatusNotFound, blankType)
		f.refusedTagMerge(t, goTag, members{"target_id": goTag}.json(t), http.StatusBadRequest, problemInvalidMergeTarget)
		f.refusedTagMerge(t, goTag, members{"target_id": unknownTagID}.json(t), http.StatusBadRequest, problemUnknownTag)
	})

	// Requirement « A tag merge sent again answers its target ».
	t.Run("A tag merge sent twice", func(t *testing.T) {
		f := newFixture(t)
		golang, goTag := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go")
		first := f.mergedTag(t, golang, goTag)
		f.writesNothing(t, func() { assertMembers(t, f.mergedTag(t, golang, goTag), first) })
	})

	t.Run("A tag merge sent again after the target was merged", func(t *testing.T) {
		f := newFixture(t)
		golang, goLang, goTag, rust := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go-lang"), f.tag(t, f.userID, "go"),
			f.tag(t, f.userID, "rust")
		f.mergedTag(t, golang, goLang)
		f.mergedTag(t, goLang, goTag)
		f.writesNothing(t, func() {
			for _, target := range []int64{goLang, goTag} {
				assertMembers(t, f.mergedTag(t, golang, target), map[string]any{"id": float64(goTag), "name": "go"})
			}
			assertProblemType(t, f.postTagMerge(t, testToken, golang, members{"target_id": rust}.json(t)), http.StatusNotFound, blankType)
		})
	})

	// Requirement « The tombstone of a tag holds no name ».
	t.Run("A merged tag leaves no name in the tags", func(t *testing.T) {
		f := newFixture(t)
		zanzibar, goTag := f.tag(t, f.userID, "zanzibar"), f.tag(t, f.userID, "go")
		f.mergedTag(t, zanzibar, goTag)
		if rows := strings.Join(storetest.TagRows(t, f.dbPath), "\n"); strings.Contains(rows, "zanzibar") {
			t.Errorf("tags hold zanzibar:\n%s", rows)
		}
	})
}

func TestTagBodies(t *testing.T) {
	t.Parallel()
	// Requirement « The tag bodies follow the contract strictly ».
	t.Run("A rename outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		goTag := f.tag(t, f.userID, "go")
		for _, body := range []string{`{}`, `{"name": ""}`, `{"name": null}`, `{"name": 3}`, `{"name": "golang", "id": 2}`, `{"name": "golang"} {}`} {
			f.refusedRename(t, goTag, body, http.StatusBadRequest, blankType)
		}
		assertMembers(t, f.listedTag(t, goTag), map[string]any{"name": "go"})
	})

	t.Run("A tag merge outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		goTag, rust := f.tag(t, f.userID, "go"), f.tag(t, f.userID, "rust")
		for _, body := range []string{`{}`, `{"target_id": null}`, `{"target_id": 0}`, `{"target_id": ` + idKey(rust) + `, "force": true}`} {
			f.refusedTagMerge(t, goTag, body, http.StatusBadRequest, blankType)
		}
		f.refused(t, func() *http.Response {
			return f.do(t, http.MethodPost, "/api/tags/abc/merge", testToken, "application/json", members{"target_id": rust}.json(t))
		}, http.StatusBadRequest, blankType)
		f.listedTag(t, goTag)
	})
}

func TestTagGuards(t *testing.T) {
	t.Parallel()
	// Requirement « Only the owner manages a tag, and nothing reaches the AI nor the logs ».
	t.Run("The tag operations need the token", func(t *testing.T) {
		f := newFixture(t)
		golang, goTag := f.tag(t, f.userID, "golang"), f.tag(t, f.userID, "go")
		requests := []categoryRequest{
			{"list", http.MethodGet, "/api/tags", ""},
			{"rename", http.MethodPatch, tagPath(golang), `{"name": "go-lang"}`},
			{"merge", http.MethodPost, tagPath(golang) + "/merge", `{"target_id": ` + idKey(goTag) + `}`},
		}
		f.writesNothing(t, func() {
			for _, r := range requests {
				for _, token := range []string{"", "wrong-token-0123456789abcdef0123"} {
					assertProblem(t, f.sendCategory(t, token, r), http.StatusUnauthorized)
				}
			}
		})
	})

	t.Run("Another user's tag is not found", func(t *testing.T) {
		f := newFixture(t)
		theirs := f.syncLink(t, otherToken, false)
		jardin, other := f.tag(t, f.otherID, "jardin", theirs), f.tag(t, f.otherID, "potager")
		mine := f.tag(t, f.userID, "go")
		before, item := storetest.TagRows(t, f.dbPath), f.storedItem(t, f.otherID, theirs)
		f.refusedRename(t, jardin, members{"name": "intrus"}.json(t), http.StatusNotFound, blankType)
		f.refusedTagMerge(t, jardin, members{"target_id": mine}.json(t), http.StatusNotFound, blankType)
		f.refusedTagMerge(t, jardin, members{"target_id": other}.json(t), http.StatusNotFound, blankType)
		if after := storetest.TagRows(t, f.dbPath); !slices.Equal(after, before) {
			t.Errorf("the other user's tags %v → %v", before, after)
		}
		if got := f.storedItem(t, f.otherID, theirs); got.ChangeSeq != item.ChangeSeq || !slices.Equal(got.TagIDs, item.TagIDs) {
			t.Errorf("the other user's item changed: %+v", got)
		}
	})

	t.Run("Managing tags sends nothing to the AI", func(t *testing.T) {
		f := newAnalysisFixture(t)
		analysed, waiting := f.syncLink(t, testToken, false), f.extracted(t, "waiting")
		f.analyse(t, analysed, "tip", tipFiche, "golang", "api")
		private := f.extractedItem(t, f.userID, linkTo("https://example.com/private"))
		f.patchOK(t, private, `{"is_private": true}`)
		tags := storetest.TagIDs(t, f.dbPath, f.userID)
		storetest.AttachTag(t, f.dbPath, f.userID, waiting, tags["golang"])
		storetest.AttachTag(t, f.dbPath, f.userID, private, tags["api"])
		statuses, queue := f.statusesOf(t, f.userID, analysed, waiting, private), f.queueOf(t, f.userID)
		f.tagsOf(t, testToken)
		f.renamedTag(t, tags["api"], "apis")
		f.mergedTag(t, tags["golang"], f.tag(t, f.userID, "go"))
		if calls := f.ai.Calls(); calls != 0 {
			t.Errorf("the AI service received %d calls, want none", calls)
		}
		f.wantSameStatuses(t, f.userID, statuses)
		if got := f.queueOf(t, f.userID); !slices.Equal(got, queue) {
			t.Errorf("queue %v, want %v unchanged", got, queue)
		}
	})

	t.Run("Managing tags logs no content", func(t *testing.T) {
		f := newFixture(t)
		f.logLevel.Set(slog.LevelDebug)
		const marker = "zanzibar"
		id := f.syncLink(t, testToken, false)
		storetest.SetTitle(t, f.dbPath, f.userID, id, marker)
		zanzibar, goTag := f.tag(t, f.userID, marker, id), f.tag(t, f.userID, "go")
		var problems []string
		send := func(resp *http.Response) {
			t.Helper()
			raw, err := io.ReadAll(resp.Body)
			if err != nil {
				t.Fatal(err)
			}
			if resp.StatusCode >= http.StatusBadRequest {
				problems = append(problems, string(raw))
			}
		}
		send(f.get(t, "/api/tags", testToken))
		send(f.patchTag(t, testToken, zanzibar, `{"name": "`+marker+`-2"}`))
		send(f.patchTag(t, testToken, zanzibar, `{"name": "`+marker+`", "id": 1}`)) // outside the contract
		send(f.patchTag(t, testToken, zanzibar, `{"name": "`+marker+`++"}`))        // invalid
		send(f.patchTag(t, testToken, zanzibar, `{"name": "go"}`))                  // taken
		send(f.patchTag(t, testToken, unknownTagID, `{"name": "`+marker+`"}`))      // not found
		send(f.postTagMerge(t, testToken, zanzibar, `{"target_id": `+idKey(zanzibar)+`}`))
		send(f.postTagMerge(t, testToken, zanzibar, `{"target_id": `+idKey(unknownTagID)+`}`))
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, id, "")
		send(f.postTagMerge(t, testToken, zanzibar, `{"target_id": `+idKey(goTag)+`}`)) // a database error
		storetest.ExecWithoutSequence(t, f.dbPath, `DROP TRIGGER storetest_refuse_item_`+id)
		send(f.postTagMerge(t, testToken, zanzibar, `{"target_id": `+idKey(goTag)+`}`))
		logs := f.logs.String()
		if !strings.Contains(logs, `"msg":"merge tag"`) || !strings.Contains(logs, `"msg":"handler failed"`) || len(problems) != 7 {
			t.Errorf("%d problems, logs:\n%s", len(problems), logs)
		}
		for _, text := range append(problems, logs) {
			if strings.Contains(text, marker) {
				t.Errorf("a log line or a body holds %s:\n%s", marker, text)
			}
		}
	})
}
