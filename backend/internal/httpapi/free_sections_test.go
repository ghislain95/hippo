package httpapi_test

import (
	"net/http"
	"testing"
)

// The free sections of a fiche (RG-103) as the API returns them; their writing is tested in
// internal/analysis.
func TestFreeSections(t *testing.T) {
	t.Parallel()

	t.Run("A fiche stored before the free sections is still served", func(t *testing.T) {
		f := newFixture(t)
		const place = `{"template":"place","name":"Parc fictif","place_kind":"parc","city":null,"address":null,"what_to_do":"Marcher.",` +
			`"practical_info":[],"best_time":null,"website":null,"maps_query":"Parc fictif"}`
		id := f.extracted(t, "a")
		f.analyse(t, id, "place", place) // with the schema version 1
		raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		wantItemSchema(t, raw)
		wantFiche(t, item, place)
		assertMembers(t, item, map[string]any{"schema_version": float64(1)})
	})

	t.Run("the free sections are served with the fiche", func(t *testing.T) {
		f := newAnalysisFixture(t)
		const resource = `{"template":"resource","name":"Outil","what_it_is":"Un outil fictif.","use_cases":["Limiter."],"when_to_use":null,` +
			`"url":null,"pricing":null,"alternatives":[],"extra_sections":[{"heading":"Compatibilité","body":"Java 21 minimum"},` +
			`{"heading":"Configuration","body":"La limite.","code":[{"language":"text","code":"outil.max-keys=10000"}]}]}`
		id := f.extracted(t, "a")
		f.answerWith(t, "resource", resource, "java", "outil")
		f.analyzeNow(t, testToken, id)
		raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
		wantItemSchema(t, raw)
		wantFiche(t, item, resource)
		assertMembers(t, item, map[string]any{"status": "analyzed", "schema_version": float64(2)})
	})
}
