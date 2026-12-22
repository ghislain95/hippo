package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// Requirement « An analysis keeps one to three subjects of the item » of
// openspec/changes/analysis-prompt-13/specs/item-analysis, and what « An analysis keeps the question
// to search, for a link only » says of the API (RG-34).
func TestSubjectsAndQuestion(t *testing.T) {
	t.Parallel()

	t.Run("The subjects are served nowhere", func(t *testing.T) {
		t.Parallel()
		f := newExportFixture(t)
		id := f.extracted(t, "page")
		batchID := f.submit(t, id)
		question := "Que voir à zanzibar ?"
		written, err := f.store.WriteAnalysis(context.Background(), f.userID, batchID, id, 0, store.Analysis{
			Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: f.categoryID(t, "Dev")},
			Tags: []string{"voyage"}, Title: "Un titre fictif", FicheJSON: json.RawMessage(tipFiche), SearchText: "Une astuce fictive.",
			Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
			Subjects: []string{"zanzibar"}, WebQuestion: &question,
		})
		if err != nil || written.Settlement != store.SettledAnalyzed {
			t.Fatalf("WriteAnalysis = %+v, %v", written, err)
		}
		if got := storetest.Subjects(t, f.dbPath, f.userID, id); len(got) != 1 || storetest.WebQuestion(t, f.dbPath, f.userID, id) == nil {
			t.Fatalf("set-up: subjects %q, want one, and a question", got)
		}

		for _, path := range []string{"/api/items/" + id, "/api/items", "/api/sync", "/api/categories", "/api/tags", "/api/review"} {
			resp := f.get(t, path, testToken)
			body, err := io.ReadAll(resp.Body)
			if err != nil || resp.StatusCode != http.StatusOK {
				t.Fatalf("GET %s: status %d, %v", path, resp.StatusCode, err)
			}
			if strings.Contains(string(body), "zanzibar") {
				t.Errorf("GET %s holds zanzibar:\n%s", path, body)
			}
		}
		if got := f.search(t, "zanzibar").IDs; len(got) != 0 {
			t.Errorf("the search of zanzibar finds %v", got)
		}
		archive := f.export(t)
		for _, name := range archive.names() {
			if strings.Contains(name+archive.read(t, name), "zanzibar") {
				t.Errorf("the file %s of the export holds zanzibar", name)
			}
		}
	})
}
