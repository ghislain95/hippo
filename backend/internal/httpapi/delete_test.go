package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/edit-and-delete/specs/item-deletion/spec.md
// (deletion; the purge and the start-up cleanup are tested with cmd/hippo) and the ADDED
// requirement of specs/item-capture: one subtest per scenario, named after it, grouped by
// requirement.

// deleteItem sends DELETE /api/items/{id}.
func (f fixture) deleteItem(t *testing.T, token, id string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodDelete, "/api/items/"+id, token, "", "")
}

// deleted sends DELETE /api/items/{id} for the owner and checks its empty 204.
func (f fixture) deleted(t *testing.T, id string) {
	t.Helper()
	resp := f.deleteItem(t, testToken, id)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	if resp.StatusCode != http.StatusNoContent || len(raw) != 0 {
		t.Fatalf("DELETE: status %d, body %q; want an empty 204", resp.StatusCode, raw)
	}
}

// wantItemGone checks that GET /api/items/{id} answers 404 to the owner.
func (f fixture) wantItemGone(t *testing.T, id string) {
	t.Helper()
	assertProblemType(t, f.get(t, "/api/items/"+id, testToken), http.StatusNotFound, blankType)
}

// zanzibarFiche is a valid tip fiche that holds the word zanzibar.
const zanzibarFiche = `{"template":"tip","tip":"Une astuce zanzibar.","steps":["Faire ceci."],"materials":[],"warnings":[]}`

func TestItemDeletion(t *testing.T) {
	t.Parallel()
	t.Run("Deleting an item removes it for good", func(t *testing.T) {
		t.Run("A deleted item is gone from reading and search", func(t *testing.T) {
			f := newFixture(t)
			id := f.extracted(t, "zanzibar-page")
			f.analyse(t, id, "tip", zanzibarFiche)
			f.patchOK(t, id, `{"annotations": "zanzibar annotation"}`)
			if got := f.search(t, "zanzibar").IDs; len(got) != 1 {
				t.Fatalf("search before the deletion = %v, want the item", got)
			}
			f.deleted(t, id)
			f.wantItemGone(t, id)
			if ids := f.list(t, "limit=100").IDs; strings.Contains(strings.Join(ids, " "), id) {
				t.Errorf("the list still holds %s", id)
			}
			if got := f.search(t, "zanzibar").IDs; len(got) != 0 {
				t.Errorf("search after the deletion = %v, want nothing", got)
			}
		})

		t.Run("A deleted item comes as a tombstone in the next sync", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.patchOK(t, id, `{"tags": ["zanzibar"], "is_pinned": true}`)
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.deleted(t, id)
			pages := f.syncPages(t, testToken, params("sync_token", token, "limit", "100"))
			found := 0
			for _, p := range pages {
				for _, row := range p.Deleted.Items {
					if row["id"] == id {
						found++
						if row["deleted_at"] != f.clock.Now().UTC().Format(time.RFC3339) {
							t.Errorf("deleted_at = %v, want %v", row["deleted_at"], f.clock.Now())
						}
					}
				}
				if n := bytes.Count(p.raw, []byte(id)); n > len(p.Deleted.Items) {
					t.Errorf("the page holds the id %d times: %s", n, p.raw)
				}
				for _, item := range p.Items {
					if item["id"] == id {
						t.Errorf("the item is still answered as live: %v", item)
					}
				}
			}
			if found != 1 {
				t.Errorf("deleted.items holds the item %d times, want once", found)
			}
		})

		t.Run("A deleted item leaves its other categories empty", func(t *testing.T) {
			f := newFixture(t)
			plantes := f.categoryID(t, "Plantes")
			id := f.filedAlso(t, f.categoryID(t, "IA"), plantes)
			f.deleted(t, id)
			f.deletedCategory(t, plantes)
		})

		t.Run("A tag no longer counts a deleted item", func(t *testing.T) {
			f := newFixture(t)
			kept, gone := f.newLink(t, testToken, false), f.readItem(t, testToken, "")
			for _, id := range []string{kept, gone} {
				f.patchOK(t, id, `{"tags": ["partage"]}`)
			}
			f.deleted(t, gone)
			pages, _ := f.fullSync(t)
			counted := false
			for _, p := range pages {
				for _, tag := range p.Tags {
					if tag["name"] == "partage" {
						counted = true
						if tag["item_count"] != float64(1) {
							t.Errorf("item_count = %v, want 1", tag["item_count"])
						}
					}
				}
			}
			if !counted {
				t.Error("the tag is not answered")
			}
		})

		t.Run("Patching or reading progress of a deleted item answers 404", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.deleted(t, id)
			assertProblemType(t, f.patchItem(t, testToken, id, `{"is_pinned": true}`), http.StatusNotFound, blankType)
			assertProblemType(t, f.putProgress(t, testToken, id, `{"read_progress": 0.5}`), http.StatusNotFound, blankType)
		})
	})

	t.Run("The images of a deleted item are removed from disk", func(t *testing.T) {
		t.Run("The image file of a deleted item is removed", func(t *testing.T) {
			f := newFixture(t)
			_, item := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(64, 48))), http.StatusCreated)
			id, _ := item["id"].(string)
			assetID, _ := singleAsset(t, item)["id"].(string)
			if files := f.assetFiles(t); len(files) != 1 {
				t.Fatalf("files before = %v, want one", files)
			}
			f.deleted(t, id)
			assertProblemType(t, f.get(t, "/api/assets/"+assetID, testToken), http.StatusNotFound, blankType)
			if files := f.assetFiles(t); len(files) != 0 {
				t.Errorf("files after = %v, want none", files)
			}
		})
	})

	t.Run("Deleting is repeatable and limited to the owner", func(t *testing.T) {
		t.Run("A delete sent twice", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, false)
			f.deleted(t, id)
			first := storetest.TombstoneOf(t, f.dbPath, f.userID, id)
			f.clock.Advance(time.Minute)
			f.deleted(t, id)
			if again := storetest.TombstoneOf(t, f.dbPath, f.userID, id); again.DeletedAt != first.DeletedAt || again.ChangeSeq != first.ChangeSeq {
				t.Errorf("tombstone %s at %d → %s at %d; want it unchanged", first.DeletedAt, first.ChangeSeq, again.DeletedAt, again.ChangeSeq)
			}
		})

		t.Run("Another user's item", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, otherToken, false)
			assertProblemType(t, f.deleteItem(t, testToken, id), http.StatusNotFound, blankType)
			capturedItem(t, f.get(t, "/api/items/"+id, otherToken), http.StatusOK)
		})

		t.Run("Unknown item", func(t *testing.T) {
			f := newFixture(t)
			assertProblemType(t, f.deleteItem(t, testToken, unknownItemID), http.StatusNotFound, blankType)
		})

		t.Run("a malformed item id answers 404", func(t *testing.T) {
			f := newFixture(t)
			assertProblemType(t, f.deleteItem(t, testToken, "not-a-ulid"), http.StatusNotFound, blankType)
		})
	})

	t.Run("An item can be deleted at any processing status", func(t *testing.T) {
		t.Run("A submitted item is deleted", func(t *testing.T) {
			f := newFixture(t)
			ctx := context.Background()
			id := f.extracted(t, "submitted")
			batchID := f.submit(t, id)
			if err := f.store.MarkBatchSent(ctx, f.userID, batchID, "msgbatch_sent"); err != nil {
				t.Fatal(err)
			}
			f.deleted(t, id)
			written, err := f.store.WriteAnalysis(ctx, f.userID, batchID, id, 0, store.Analysis{
				Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: f.categoryID(t, "Dev")},
				Title: "Un titre fictif", FicheJSON: json.RawMessage(tipFiche), SearchText: "Une astuce fictive.",
				Language: "en", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
			})
			if err != nil || written.Settlement != store.SettledDeleted {
				t.Errorf("WriteAnalysis = %+v, %v; want the deleted settlement", written, err)
			}
			f.wantItemGone(t, id)
			if storetest.TombstoneOf(t, f.dbPath, f.userID, id).Status == "analyzed" {
				t.Error("the tombstone was analysed")
			}
		})

		t.Run("A private item is deleted", func(t *testing.T) {
			f := newFixture(t)
			id := f.newLink(t, testToken, true)
			f.deleted(t, id)
			f.wantItemGone(t, id)
		})
	})

	t.Run("Deletion and purge keep content out of the logs", func(t *testing.T) {
		t.Run("A deletion logs no content", func(t *testing.T) {
			f := newFixture(t)
			id := f.noteItem(t, "zanzibar", false)
			f.deleted(t, id)
			logs := f.logs.String()
			if strings.Contains(logs, "zanzibar") {
				t.Errorf("logs hold content of the item:\n%s", logs)
			}
			if !strings.Contains(logs, `"msg":"delete item"`) || !strings.Contains(logs, id) {
				t.Errorf("logs have no delete item line with the item id:\n%s", logs)
			}
		})
	})
}

func TestCaptureAfterDeletion(t *testing.T) {
	t.Parallel()
	t.Run("A capture after a deletion creates a new item", func(t *testing.T) {
		t.Run("A replayed capture after the deletion of its item creates a new item", func(t *testing.T) {
			f := newFixture(t)
			body := `{"url": "https://example.com/a", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}`
			_, first := capturedItem(t, f.capture(t, testToken, body), http.StatusCreated)
			firstID, _ := first["id"].(string)
			f.deleted(t, firstID)
			_, again := capturedItem(t, f.capture(t, testToken, body), http.StatusCreated)
			if again["id"] == firstID {
				t.Errorf("the replay answered the deleted item %s", firstID)
			}
			f.wantItemGone(t, firstID)
		})

		t.Run("A replayed image capture after deletion stores the image again", func(t *testing.T) {
			f := newFixture(t)
			png := imagetest.PNG(32, 24)
			parts := []part{imagePart(png), field("client_id", imageClientID)}
			_, first := capturedItem(t, f.captureImage(t, testToken, parts...), http.StatusCreated)
			firstID, _ := first["id"].(string)
			firstAsset, _ := singleAsset(t, first)["id"].(string)
			f.deleted(t, firstID)
			_, again := capturedItem(t, f.captureImage(t, testToken, parts...), http.StatusCreated)
			assetID, _ := singleAsset(t, again)["id"].(string)
			if again["id"] == firstID || assetID == firstAsset {
				t.Errorf("the replay answered %v with asset %s, want a new item and a new asset", again["id"], assetID)
			}
			resp := f.get(t, "/api/assets/"+assetID, testToken)
			raw, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK || !bytes.Equal(raw, png) {
				t.Errorf("GET asset: %d, %d bytes, %v; want the image byte for byte", resp.StatusCode, len(raw), err)
			}
			if files := f.assetFiles(t); len(files) != 1 {
				t.Errorf("files = %v, want the new image only", files)
			}
		})

		t.Run("A link captured again after its deletion creates a new item", func(t *testing.T) {
			f := newFixture(t)
			_, first := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/a", "user_note": "zanzibar"}`), http.StatusCreated)
			firstID, _ := first["id"].(string)
			f.patchOK(t, firstID, `{"category_id": `+idKey(f.categoryID(t, "Dev"))+`, "content_type": "tip"}`)
			f.deleted(t, firstID)
			_, again := capturedItem(t, f.capture(t, testToken, `{"url": "https://example.com/a/?utm_source=x"}`), http.StatusCreated)
			if again["id"] == firstID {
				t.Fatalf("the capture answered the deleted item %s", firstID)
			}
			assertMembers(t, again, map[string]any{"status": "queued", "user_note": nil, "category_id": nil, "content_type": nil})
		})
	})
}
