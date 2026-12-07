package httpapi_test

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// Problem types of the edits (api/openapi.yaml, edit-and-delete design D10).
const (
	unknownCategoryType    = "urn:hippo:problem:unknown-category"
	unknownContentTypeType = "urn:hippo:problem:unknown-content-type"
	invalidTagType         = "urn:hippo:problem:invalid-tag"
	tooManyTagsType        = "urn:hippo:problem:too-many-tags"
	emptyNoteType          = "urn:hippo:problem:empty-note"
)

// patchOK sends PATCH /api/items/{id} for the owner and reads its 200 item.
func (f fixture) patchOK(t *testing.T, id, body string) map[string]any {
	t.Helper()
	_, item := capturedItem(t, f.patchItem(t, testToken, id, body), http.StatusOK)
	return item
}

// analysedLink is a public link of the owner analysed as a tip in Dev, with the tags given.
func (f fixture) analysedLink(t *testing.T, name string, tags ...string) string {
	t.Helper()
	id := f.extracted(t, name)
	f.analyse(t, id, "tip", tipFiche, tags...)
	return id
}

// userEdited is the user_edited member of an item answer.
func userEdited(t *testing.T, item map[string]any) []string {
	t.Helper()
	raw, ok := item["user_edited"].([]any)
	if !ok {
		t.Fatalf("user_edited = %v, want an array", item["user_edited"])
	}
	fields := make([]string, 0, len(raw))
	for _, v := range raw {
		s, _ := v.(string)
		fields = append(fields, s)
	}
	return fields
}

// tagIDsOf is the tag_ids member of an item answer.
func tagIDsOf(t *testing.T, item map[string]any) []int64 {
	t.Helper()
	raw, ok := item["tag_ids"].([]any)
	if !ok {
		t.Fatalf("tag_ids = %v, want an array", item["tag_ids"])
	}
	ids := make([]int64, 0, len(raw))
	for _, v := range raw {
		n, _ := v.(float64)
		ids = append(ids, int64(n))
	}
	return ids
}

// categoryOf is the owner's or another user's category name.
func (f fixture) categoryOf(t *testing.T, userID, name string) int64 {
	t.Helper()
	categories, err := f.store.Categories(context.Background(), userID)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		if c.Name == name {
			return c.ID
		}
	}
	t.Fatalf("no category %s", name)
	return 0
}

// categoryStatus is the status of the owner's category id.
func (f fixture) categoryStatus(t *testing.T, id int64) string {
	t.Helper()
	categories, err := f.store.Categories(context.Background(), f.userID)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		if c.ID == id {
			return c.Status
		}
	}
	t.Fatalf("no category %d", id)
	return ""
}

// typeStatus is the status of the live content type key.
func (f fixture) typeStatus(t *testing.T, key string) string {
	t.Helper()
	types, err := f.store.ContentTypes(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	for _, ct := range types {
		if ct.Key == key {
			return ct.Status
		}
	}
	t.Fatalf("no content type %s", key)
	return ""
}

// wantStored fails unless the owner's item has the change_seq and updated_at of before.
func (f fixture) wantStored(t *testing.T, id string, before store.Item) {
	t.Helper()
	after := f.storedItem(t, f.userID, id)
	if after.ChangeSeq != before.ChangeSeq || !after.UpdatedAt.Equal(before.UpdatedAt) {
		t.Errorf("change_seq, updated_at = %d, %v; want %d, %v unchanged", after.ChangeSeq, after.UpdatedAt, before.ChangeSeq, before.UpdatedAt)
	}
}

// TestItemCorrections follows the ADDED requirements of
// openspec/changes/edit-and-delete/specs/item-editing/spec.md: one subtest per scenario, named
// after it, grouped by requirement. The field a category correction adds to user_edited is
// `category`, the value of CorrectedField in the contract, which the analysis honours (RG-61).
func TestItemCorrections(t *testing.T) {
	t.Parallel()
	t.Run("A PATCH applies every member it carries, all or nothing", func(t *testing.T) {
		t.Run("Several members are applied together", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetAnalysisState(t, f.dbPath, f.userID, id, "analyzed", &analysedAt, 1)
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Minute)
			item := f.patchOK(t, id, `{"is_pinned": true, "annotations": "voir la section 3", "is_private": true}`)
			assertMembers(t, item, map[string]any{"is_pinned": true, "annotations": "voir la section 3", "is_private": true})
			if after := f.storedItem(t, f.userID, id); after.ChangeSeq <= before.ChangeSeq {
				t.Errorf("change_seq = %d, want above %d", after.ChangeSeq, before.ChangeSeq)
			}
		})

		t.Run("A refused member applies nothing", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Minute)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"is_pinned": true, "category_id": 999999}`), http.StatusBadRequest, unknownCategoryType)
			f.wantStored(t, id, before)
			if f.storedItem(t, f.userID, id).IsPinned {
				t.Error("the item is pinned, want unchanged")
			}
		})

		t.Run("A body that changes nothing writes nothing", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetPinned(t, f.dbPath, f.userID, id, true)
			storetest.SetAnnotations(t, f.dbPath, f.userID, id, ptrTo("déjà lu"))
			before := f.storedItem(t, f.userID, id)
			f.clock.Advance(time.Minute)
			f.patchOK(t, id, `{"is_pinned": true, "annotations": "déjà lu"}`)
			f.wantStored(t, id, before)
		})
	})

	t.Run("The content type can be corrected", func(t *testing.T) {
		t.Run("The type of an analysed item is corrected", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a")
			item := f.patchOK(t, id, `{"content_type": "tutorial"}`)
			assertMembers(t, item, map[string]any{"content_type": "tutorial", "status": "analyzed"})
			if fiche, _ := item["fiche"].(map[string]any); fiche["template"] != "tip" {
				t.Errorf("fiche template = %v, want tip", fiche["template"])
			}
			if got := userEdited(t, item); !slices.Equal(got, []string{"content_type"}) {
				t.Errorf("user_edited = %v, want [content_type]", got)
			}
		})

		t.Run("A proposed type can be chosen", func(t *testing.T) {
			f := newFixture(t)
			carrier, id := f.newLink(t, testToken, false), f.syncLink(t, testToken, false)
			storetest.AddProposedType(t, f.dbPath, f.userID, carrier, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "Des fiches de vins."})
			assertMembers(t, f.patchOK(t, id, `{"content_type": "wine"}`), map[string]any{"content_type": "wine"})
			if got := f.typeStatus(t, "wine"); got != "proposed" {
				t.Errorf("type wine status = %s, want proposed", got)
			}
		})

		t.Run("An unknown type is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"content_type": "podcast"}`), http.StatusBadRequest, unknownContentTypeType)
		})

		t.Run("A merged type is refused", func(t *testing.T) {
			f := newFixture(t)
			carrier, id := f.newLink(t, testToken, false), f.syncLink(t, testToken, false)
			storetest.AddProposedType(t, f.dbPath, f.userID, carrier, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
			storetest.DeleteContentType(t, f.dbPath, "wine")
			assertProblemType(t, f.patchItem(t, testToken, id, `{"content_type": "wine"}`), http.StatusBadRequest, unknownContentTypeType)
		})
	})

	t.Run("The category can be corrected or cleared", func(t *testing.T) {
		t.Run("An item is filed in another category", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a")
			cuisine := f.categoryOf(t, f.userID, "Cuisine")
			item := f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, cuisine))
			assertMembers(t, item, map[string]any{"category_id": float64(cuisine)})
			if got := userEdited(t, item); !slices.Equal(got, []string{"category"}) {
				t.Errorf("user_edited = %v, want [category]", got)
			}
		})

		t.Run("An item is moved to À trier", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a")
			item := f.patchOK(t, id, `{"category_id": null}`)
			assertMembers(t, item, map[string]any{"category_id": nil})
			if got := userEdited(t, item); !slices.Equal(got, []string{"category"}) {
				t.Errorf("user_edited = %v, want [category]", got)
			}
		})

		t.Run("A private item is given a category", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, true)
			if written, err := f.store.WriteExtraction(context.Background(), f.userID, id, store.Extraction{Mode: "fallback"}); err != nil || !written {
				t.Fatalf("WriteExtraction = %v, %v", written, err)
			}
			maison := f.categoryOf(t, f.userID, "Maison & quotidien")
			assertMembers(t, f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, maison)),
				map[string]any{"category_id": float64(maison), "is_private": true, "status": "extracted"})
		})

		t.Run("A proposed category can be chosen", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			proposed := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{Name: "Œnologie", Status: "proposed"})
			assertMembers(t, f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, proposed)), map[string]any{"category_id": float64(proposed)})
			if got := f.categoryStatus(t, proposed); got != "proposed" {
				t.Errorf("category status = %s, want proposed", got)
			}
		})

		t.Run("Another user's category is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			before := f.storedItem(t, f.userID, id)
			others := f.categoryOf(t, f.otherID, "Cuisine")
			assertProblemType(t, f.patchItem(t, testToken, id, fmt.Sprintf(`{"category_id": %d}`, others)), http.StatusBadRequest, unknownCategoryType)
			f.wantStored(t, id, before)
		})

		t.Run("A deleted category is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			deleted := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{Name: "Ancienne", Status: "active"})
			storetest.DeleteCategory(t, f.dbPath, f.userID, deleted)
			assertProblemType(t, f.patchItem(t, testToken, id, fmt.Sprintf(`{"category_id": %d}`, deleted)), http.StatusBadRequest, unknownCategoryType)
		})
	})

	t.Run("The tags are replaced by name", func(t *testing.T) {
		t.Run("Tags are normalised, merged and created", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			goTag := storetest.AddTag(t, f.dbPath, f.userID, "go")
			storetest.AttachTag(t, f.dbPath, f.userID, id, goTag)
			item := f.patchOK(t, id, `{"tags": ["Go", "Spring Boot", "spring_boot"]}`)
			spring := storetest.TagIDs(t, f.dbPath, f.userID)["spring-boot"]
			want := []int64{goTag, spring}
			slices.Sort(want)
			if got := tagIDsOf(t, item); spring == 0 || !slices.Equal(got, want) {
				t.Errorf("tag_ids = %v, want %v (go, then the new spring-boot)", got, want)
			}
			if got := userEdited(t, item); !slices.Equal(got, []string{"tags"}) {
				t.Errorf("user_edited = %v, want [tags]", got)
			}
		})

		t.Run("Every tag is removed", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			for _, name := range []string{"go", "testing"} {
				storetest.AttachTag(t, f.dbPath, f.userID, id, storetest.AddTag(t, f.dbPath, f.userID, name))
			}
			item := f.patchOK(t, id, `{"tags": []}`)
			if got := tagIDsOf(t, item); len(got) != 0 {
				t.Errorf("tag_ids = %v, want []", got)
			}
			if got := userEdited(t, item); !slices.Equal(got, []string{"tags"}) {
				t.Errorf("user_edited = %v, want [tags]", got)
			}
		})

		t.Run("A tag that stays invalid is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"tags": ["c++"]}`), http.StatusBadRequest, invalidTagType)
			if tags := storetest.TagIDs(t, f.dbPath, f.userID); len(tags) != 0 {
				t.Errorf("tags created: %v", tags)
			}
		})

		t.Run("A blank tag is refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"tags": ["  "]}`), http.StatusBadRequest, invalidTagType)
			// An empty name is no shape error: the normalisation decides (no minLength in the contract).
			assertProblemType(t, f.patchItem(t, testToken, id, `{"tags": [""]}`), http.StatusBadRequest, invalidTagType)
		})

		t.Run("Six tags are refused", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"tags": ["a", "b", "c", "d", "e", "f"]}`), http.StatusBadRequest, tooManyTagsType)
			if tags := storetest.TagIDs(t, f.dbPath, f.userID); len(tags) != 0 {
				t.Errorf("tags created: %v", tags)
			}
		})

		t.Run("Five tags written twice are accepted", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			item := f.patchOK(t, id, `{"tags": ["a", "b", "c", "d", "e", "A", "B"]}`)
			if got := tagIDsOf(t, item); len(got) != 5 {
				t.Errorf("tag_ids = %v, want five", got)
			}
		})

		t.Run("A new tag is synced", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			_, token := f.fullSync(t)
			f.patchOK(t, id, `{"tags": ["rust"]}`)
			next := all(f.syncPages(t, testToken, params("sync_token", token)))
			wantIDs(t, "synced items", keys(next.Items), id)
			names := []string{}
			for _, tag := range next.Tags {
				name, _ := tag["name"].(string)
				names = append(names, name)
			}
			if !slices.Equal(names, []string{"rust"}) {
				t.Errorf("synced tags = %v, want [rust]", names)
			}
		})
	})

	t.Run("Only a real change is a manual correction", func(t *testing.T) {
		t.Run("The current category sent again is not a correction", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a")
			before := f.storedItem(t, f.userID, id)
			item := f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, f.categoryOf(t, f.userID, "Dev")))
			if got := userEdited(t, item); len(got) != 0 {
				t.Errorf("user_edited = %v, want empty", got)
			}
			f.wantStored(t, id, before)
		})

		t.Run("The same tags in another order are not a correction", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a", "go", "testing")
			if got := userEdited(t, f.patchOK(t, id, `{"tags": ["testing", "Go"]}`)); len(got) != 0 {
				t.Errorf("user_edited = %v, want empty", got)
			}
		})

		t.Run("A correction is recorded once", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedLink(t, "a")
			storetest.SetUserEdited(t, f.dbPath, f.userID, id, "category")
			f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, f.categoryOf(t, f.userID, "Cuisine")))
			item := f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, f.categoryOf(t, f.userID, "Plantes")))
			if got := userEdited(t, item); !slices.Equal(got, []string{"category"}) {
				t.Errorf("user_edited = %v, want [category]", got)
			}
		})

		t.Run("Pin, annotations and note are not corrections", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			if got := userEdited(t, f.patchOK(t, id, `{"is_pinned": true, "annotations": "x", "user_note": "y"}`)); len(got) != 0 {
				t.Errorf("user_edited = %v, want empty", got)
			}
		})

		t.Run("A corrected category survives a nightly reanalysis", func(t *testing.T) {
			f := newAnalysisFixture(t)
			ctx := context.Background()
			id := f.analysedLink(t, "a", "go", "testing")
			cuisine := f.categoryOf(t, f.userID, "Cuisine")
			f.patchOK(t, id, fmt.Sprintf(`{"category_id": %d}`, cuisine))
			capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
			if err := f.pass.Run(ctx); err != nil {
				t.Fatalf("Run: %v", err)
			}
			batches, err := f.store.BatchesToFollow(ctx, f.userID)
			if err != nil || len(batches) != 1 || batches[0].AnthropicBatchID == nil {
				t.Fatalf("batches to follow = %+v, %v; want the nightly batch", batches, err)
			}
			const newFiche = `{"template":"tip","tip":"Une astuce zephyrine.","steps":["Faire cela."],"materials":[],"warnings":[]}`
			result := analysis.Result{
				CustomID: id, Kind: analysis.ResultSucceeded, StopReason: "tool_use",
				ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: f.classifyInput(t, newFiche)}}, // filed in Dev
			}
			f.ai.ScriptStates(*batches[0].AnthropicBatchID, analysistest.Ended(f.clock.Now()))
			f.ai.ScriptResults(*batches[0].AnthropicBatchID, analysistest.Download{Lines: analysistest.Lines(result)})
			if err := f.pass.Follow(ctx); err != nil {
				t.Fatalf("Follow: %v", err)
			}
			stored := f.storedItem(t, f.userID, id)
			if stored.Status != "analyzed" || !strings.Contains(string(stored.FicheJSON), "zephyrine") {
				t.Errorf("item %s with fiche %s, want analyzed with its new fiche", stored.Status, stored.FicheJSON)
			}
			if stored.CategoryID == nil || *stored.CategoryID != cuisine {
				t.Errorf("category_id = %v, want %d (Cuisine)", stored.CategoryID, cuisine)
			}
		})
	})

	t.Run("The pin can be set and removed", func(t *testing.T) {
		t.Run("An item is pinned", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.syncLink(t, testToken, false)
			assertMembers(t, f.patchOK(t, id, `{"is_pinned": true}`), map[string]any{"is_pinned": true})
			if got := f.list(t, "pinned=true").IDs; !slices.Equal(got, []string{id}) {
				t.Errorf("pinned items = %v, want [%s]", got, id)
			}
		})

		t.Run("An item is unpinned", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			storetest.SetPinned(t, f.dbPath, f.userID, id, true)
			assertMembers(t, f.patchOK(t, id, `{"is_pinned": false}`), map[string]any{"is_pinned": false})
		})
	})

	t.Run("Annotations are trimmed and searchable", func(t *testing.T) {
		t.Run("Annotations are trimmed and found", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertMembers(t, f.patchOK(t, id, `{"annotations": "  à relire avant zanzibar  "}`),
				map[string]any{"annotations": "à relire avant zanzibar"})
			if got := f.search(t, "zanzibar").IDs; !slices.Equal(got, []string{id}) {
				t.Errorf("search zanzibar = %v, want [%s]", got, id)
			}
		})

		t.Run("Blank annotations are cleared", func(t *testing.T) {
			f := newFixture(t)
			first, second := f.newLink(t, testToken, false), f.syncLink(t, testToken, false)
			for _, id := range []string{first, second} {
				storetest.SetAnnotations(t, f.dbPath, f.userID, id, ptrTo("à relire"))
			}
			assertMembers(t, f.patchOK(t, first, `{"annotations": " \n "}`), map[string]any{"annotations": nil})
			assertMembers(t, f.patchOK(t, second, `{"annotations": null}`), map[string]any{"annotations": nil})
		})
	})

	t.Run("The capture note and the text of a note can be changed", func(t *testing.T) {
		t.Run("The capture note of a link is changed", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertMembers(t, f.patchOK(t, id, `{"user_note": "  pour le projet X \n"}`), map[string]any{"user_note": "pour le projet X"})
		})

		t.Run("The capture note of an image is cleared", func(t *testing.T) {
			f := newFixture(t)
			_, image := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(8, 8)), field("user_note", "Tarte")), http.StatusCreated)
			id, _ := image["id"].(string)
			assertMembers(t, f.patchOK(t, id, `{"user_note": "   "}`), map[string]any{"user_note": nil})
		})

		t.Run("The text of a note cannot be emptied", func(t *testing.T) {
			f := newFixture(t)
			_, created := capturedItem(t, f.capture(t, testToken, `{"note": "Courses"}`), http.StatusCreated)
			id, _ := created["id"].(string)
			before := f.storedItem(t, f.userID, id)
			for _, body := range []string{`{"user_note": " "}`, `{"user_note": null}`} {
				assertProblemType(t, f.patchItem(t, testToken, id, body), http.StatusBadRequest, emptyNoteType)
			}
			if after := f.storedItem(t, f.userID, id); after.UserNote == nil || *after.UserNote != "Courses" {
				t.Errorf("note = %v, want Courses", after.UserNote)
			}
			f.wantStored(t, id, before)
		})
	})

	t.Run("A provisional title follows the new note", func(t *testing.T) {
		t.Run("The title of a note not analysed yet follows its text", func(t *testing.T) {
			f := newFixture(t)
			_, created := capturedItem(t, f.capture(t, testToken, `{"note": "Courses"}`), http.StatusCreated)
			id, _ := created["id"].(string)
			if written, err := f.store.WriteExtraction(context.Background(), f.userID, id, store.Extraction{Mode: "none"}); err != nil || !written {
				t.Fatalf("WriteExtraction = %v, %v", written, err)
			}
			assertMembers(t, f.patchOK(t, id, `{"user_note": "Idées cadeaux\n- livre"}`), map[string]any{"title": "Idées cadeaux"})
		})

		t.Run("An image without note keeps the day of its capture", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(time.Date(2026, 10, 28, 10, 0, 0, 0, time.UTC))
			_, image := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(8, 8)), field("user_note", "Tarte")), http.StatusCreated)
			id, _ := image["id"].(string)
			f.clock.Set(time.Date(2026, 12, 2, 10, 0, 0, 0, time.UTC))
			assertMembers(t, f.patchOK(t, id, `{"user_note": null}`), map[string]any{"title": "Image du 28 octobre 2026"})
		})

		t.Run("The title of an analysed note stays", func(t *testing.T) {
			f := newFixture(t)
			_, created := capturedItem(t, f.capture(t, testToken, `{"note": "Courses"}`), http.StatusCreated)
			id, _ := created["id"].(string)
			storetest.SetAnalysisState(t, f.dbPath, f.userID, id, "analyzed", &analysedAt, 1)
			storetest.SetTitle(t, f.dbPath, f.userID, id, "Liste de courses de la semaine")
			assertMembers(t, f.patchOK(t, id, `{"user_note": "Autre texte"}`),
				map[string]any{"title": "Liste de courses de la semaine", "status": "analyzed"})
		})

		t.Run("The title of a link never follows its note", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			assertMembers(t, f.patchOK(t, id, `{"user_note": "Lire ce soir"}`), map[string]any{"title": "example.com"})
		})
	})

	t.Run("Edits keep item content out of the logs", func(t *testing.T) {
		t.Run("Annotations, note and tags are not logged", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.patchOK(t, id, `{"annotations": "zanzibar-annot", "user_note": "zanzibar-note", "tags": ["zanzibar-tag"]}`)
			// A refused edit logs no value either.
			assertProblemType(t, f.patchItem(t, testToken, id, `{"tags": ["zanzibar+"]}`), http.StatusBadRequest, invalidTagType)
			logs := f.logs.String()
			if strings.Contains(logs, "zanzibar") {
				t.Errorf("logs hold a value of the edit:\n%s", logs)
			}
			if !strings.Contains(logs, `"route":"PATCH /api/items/{item_id}"`) {
				t.Errorf("logs have no request line of the edit:\n%s", logs)
			}
		})
	})
}
