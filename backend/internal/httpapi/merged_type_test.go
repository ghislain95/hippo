package httpapi_test

import (
	"encoding/json"
	"net/http"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// answerWith scripts the next direct call to answer a valid classify_item of the type key with
// fiche and tags, filed in Dev.
func (f fixture) answerWith(t *testing.T, key, fiche string, tags ...any) {
	t.Helper()
	raw, err := json.Marshal(envelopetest.Filled(map[string]any{
		"type": map[string]any{"key": key}, "category": map[string]any{"id": f.categoryID(t, "Dev")},
		"tags": tags, "title": "Un titre fictif", "fiche": json.RawMessage(fiche),
		"language": "en", "freshness": "timeless", "content_ok": true, "content_issue": nil,
	}))
	if err != nil {
		t.Fatal(err)
	}
	f.ai.ScriptMessages(analysistest.Answered(analysis.Result{
		StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: raw}},
		Usage: analysis.Usage{Input: 1000, Output: 200},
	}))
}

// TestMergedTypeAndTagImmediateAnswers is the immediate half of the requirement « An answer naming
// a merged type is filed under its target » of specs/item-analysis, and of « An answer of the AI
// follows the former name of a tag » of specs/tag-management (manage-types-and-tags design D7,
// D8); their other scenarios are in internal/analysis.
func TestMergedTypeAndTagImmediateAnswers(t *testing.T) {
	t.Parallel()
	t.Run("An immediate answer choosing a merged type is filed under the target", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.answerWith(t, "podcast", genericFiche, "go", "testing")
		release, wait := f.heldAnswer(t, id)
		f.mergedType(t, "podcast", "resource")
		release()
		status, body := wait()
		var item httpapi.Item
		if err := json.Unmarshal(body, &item); status != http.StatusOK || err != nil {
			t.Fatalf("status = %d, body decoded with %v; want 200 and an item", status, err)
		}
		if item.Status != "analyzed" || item.ContentType.GetOrEmpty() != "resource" || item.Attempts != 0 {
			t.Errorf("item %s of type %v, %d attempts; want analyzed, resource, none", item.Status, item.ContentType, item.Attempts)
		}
		wantFiche(t, f.patchOK(t, id, `{"is_pinned": false}`), genericFiche)
	})

	t.Run("An answer carrying the name of a merged tag gets the target", func(t *testing.T) {
		f := newAnalysisFixture(t)
		carrier := f.syncLink(t, testToken, false)
		golang, goTag := f.tag(t, f.userID, "golang", carrier), f.tag(t, f.userID, "go")
		wantTag(t, f.postTagMerge(t, testToken, golang, members{"target_id": goTag}.json(t)), http.StatusOK)
		id := f.extracted(t, "a")
		f.answerWith(t, "tip", tipFiche, "golang", "api")
		raw, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
		wantItemSchema(t, raw)
		if got := tagIDsOf(t, item); len(got) != 2 || !slices.Contains(got, goTag) || slices.Contains(got, golang) {
			t.Errorf("item carries %v, want go (%d) and api", got, goTag)
		}
		if _, ok := storetest.TagIDs(t, f.dbPath, f.userID)["golang"]; ok {
			t.Error("a tag golang was created")
		}
	})
}
