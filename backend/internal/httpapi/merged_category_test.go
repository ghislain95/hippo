package httpapi_test

import (
	"encoding/json"
	"net/http"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
)

// TestMergedCategoryImmediateAnswer is the immediate half of the requirement « An answer naming a
// merged category is filed under its target » of openspec/changes/manage-categories/specs/
// item-analysis; its other scenarios are in internal/analysis.
func TestMergedCategoryImmediateAnswer(t *testing.T) {
	t.Parallel()
	t.Run("An immediate answer naming a merged category is filed in the target", func(t *testing.T) {
		f := newAnalysisFixture(t)
		id := f.extracted(t, "a")
		cuisine, plantes := f.categoryID(t, "Cuisine"), f.categoryID(t, "Plantes")
		raw, err := json.Marshal(envelopetest.Filled(map[string]any{
			"type": map[string]any{"key": "tip"}, "category": map[string]any{"id": cuisine},
			"tags": []any{"go", "testing"}, "title": "Un titre fictif", "fiche": json.RawMessage(newTipFiche),
			"language": "en", "freshness": "timeless", "content_ok": true, "content_issue": nil,
		}))
		if err != nil {
			t.Fatal(err)
		}
		f.ai.ScriptMessages(analysistest.Answered(analysis.Result{
			StopReason: "tool_use", ToolCalls: []analysis.ToolCall{{Name: "classify_item", Input: raw}},
			Usage: analysis.Usage{Input: 1000, Output: 200},
		}))
		release, wait := f.heldAnswer(t, id)
		f.merged(t, cuisine, plantes)
		release()
		status, body := wait()
		var item httpapi.Item
		if err := json.Unmarshal(body, &item); status != http.StatusOK || err != nil {
			t.Fatalf("status = %d, body decoded with %v; want 200 and an item", status, err)
		}
		if got := item.CategoryId.GetOrEmpty(); item.Status != "analyzed" || got != plantes || item.Attempts != 0 {
			t.Errorf("item %s in %d, %d attempts; want analyzed in Plantes (%d), none", item.Status, got, item.Attempts, plantes)
		}
	})
}
