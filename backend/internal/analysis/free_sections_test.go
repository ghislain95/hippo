package analysis_test

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The tests of this file play the free sections of a fiche (RG-103) through the batch, on a real
// database; their second pass is in second_pass_resource_test.go.

// withSections is fiche with the member extra_sections last, as written in raw.
func withSections(fiche json.RawMessage, raw string) json.RawMessage {
	return json.RawMessage(strings.TrimSuffix(string(fiche), "}") + `,"extra_sections":` + raw + `}`)
}

// Fiches of the types that have their own template, without free sections.
const (
	recipeFiche = `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":45,` +
		`"ingredients":[{"name":"courge","quantity":null}],"steps":["Cuire."],"tips":[]}`
	noteFiche  = `{"template":"note","idea":"Une idée fictive.","key_points":[],"leads":[]}`
	placeFiche = `{"template":"place","name":"Lieu fictif","place_kind":"parc","city":null,"address":null,"what_to_do":"Marcher.",` +
		`"practical_info":[],"best_time":null,"website":null,"maps_query":"Lieu fictif"}`
	resourceFiche = `{"template":"resource","name":"Outil","what_it_is":"Un outil fictif.","use_cases":["Limiter."],` +
		`"when_to_use":null,"url":null,"pricing":null,"alternatives":[]}`
)

// writtenWith applies to one item the answer choosing the type key with fiche, and returns the item.
func (e *resultsEnv) writtenWith(t *testing.T, key string, fiche json.RawMessage) store.Item {
	t.Helper()
	b, ids := e.submitted(t, 1)
	e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": key}).with("fiche", fiche)))
	return e.item(t, e.userID, ids[0])
}

// wantAnalysed checks that it is analysed at its first attempt with the fiche want, byte for byte.
func wantAnalysed(t *testing.T, it store.Item, want json.RawMessage) {
	t.Helper()
	if it.Status != "analyzed" || it.Attempts != 0 || string(it.FicheJSON) != string(want) {
		t.Errorf("item %s, %d attempts, fiche %s\nwant analyzed, 0, %s", it.Status, it.Attempts, it.FicheJSON, want)
	}
}

// « A fiche may end with free sections »; its scenario on a fiche stored before is in internal/httpapi.
func TestFreeSections(t *testing.T) {
	t.Parallel()

	t.Run("Free sections are stored with the fiche", func(t *testing.T) {
		e := newResultsEnv(t)
		fiche := withSections(json.RawMessage(resourceFiche), `[{"heading":"Compatibilité","body":"Java 21 minimum"},`+
			`{"heading":"Configuration","body":"La limite.","code":[{"language":"text","code":"outil.max-keys=10000"}]}]`)
		it := e.writtenWith(t, "resource", fiche)
		wantAnalysed(t, it, fiche)
		if it.SchemaVersion == nil || *it.SchemaVersion != 2 {
			t.Errorf("schema version %v, want 2", it.SchemaVersion)
		}
	})

	t.Run("A fiche keeps every free section", func(t *testing.T) {
		e := newResultsEnv(t)
		sections := make([]string, 9)
		for i := range sections {
			sections[i] = fmt.Sprintf(`{"heading":"Sujet %d","body":"Le texte du sujet %d."}`, i+1, i+1)
		}
		fiche := withSections(json.RawMessage(resourceFiche), "["+strings.Join(sections, ",")+"]")
		wantAnalysed(t, e.writtenWith(t, "resource", fiche), fiche)
	})

	t.Run("A free section is found by the search", func(t *testing.T) {
		e := newResultsEnv(t)
		it := e.writtenWith(t, "recipe", withSections(json.RawMessage(recipeFiche), `[{"heading":"Accord","body":"Un jurançon sec."}]`))
		e.writtenWith(t, "recipe", json.RawMessage(recipeFiche))
		found, err := e.st.ListItems(context.Background(), e.userID, store.ListQuery{Words: []string{"jurancon"}, Limit: 10})
		if err != nil || len(found) != 1 || found[0].ID != it.ID {
			t.Errorf("search = %v, %v; want the item", found, err)
		}
	})

	t.Run("A response without free sections is valid", func(t *testing.T) {
		e := newResultsEnv(t)
		it := e.writtenWith(t, "tip", tipFiche)
		wantAnalysed(t, it, tipFiche)
	})

	t.Run("A free section without text rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		it := e.writtenWith(t, "resource", withSections(json.RawMessage(resourceFiche), `[{"heading":"Compatibilité"}]`))
		e.wantRejected(t, it.ID, 1)
	})

	t.Run("repeated free sections reject the response, empty ones too", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, raw := range []string{`[]`, `[{"heading":"Accord","body":"Un vin."}]`} {
			it := e.writtenWith(t, "recipe", withSections(withSections(json.RawMessage(recipeFiche), raw), `[]`))
			e.wantRejected(t, it.ID, 1)
		}
	})

	// Neither type has any, but a section that would only repeat the fiche is removed as any unknown member.
	t.Run("new free sections of a technical article or of a generic fiche reject the response", func(t *testing.T) {
		e := newResultsEnv(t)
		section := `[{"heading":"Licence","body":"Libre, sauf pour un usage commercial."}]`
		e.wantRejected(t, e.writtenWith(t, "tech_article", withSections(json.RawMessage(techFiche("", "")), section)).ID, 1)
		b, ids := e.submitted(t, 1)
		generic := withSections(json.RawMessage(`{"template":"generic","summary":"Un résumé.","sections":[],"key_points":[]}`), section)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("type", event).with("fiche", generic)))
		e.wantRejected(t, ids[0], 1)
	})
}

// « An empty list of free sections is not stored ».
func TestEmptyFreeSections(t *testing.T) {
	t.Parallel()

	t.Run("An empty list leaves no member", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", withSections(tipFiche, "[]"))))
		e.followAll(t, e.cfg)
		it := e.item(t, e.userID, ids[0])
		wantAnalysed(t, it, tipFiche)
		if !strings.Contains(string(it.FicheJSON), `"warnings":[]`) {
			t.Errorf("fiche %s, want its empty warnings", it.FicheJSON)
		}
		counted := false
		for _, line := range e.logLines(t) {
			removed, ok := line["removed_members"].(float64)
			counted = counted || ok
			if removed != 0 {
				t.Errorf("the empty list is counted as a removed member: %v", line)
			}
		}
		if !counted {
			t.Errorf("no line counts the removed members:\n%s", e.logs)
		}
	})

	t.Run("A null list of free sections does not reject the response", func(t *testing.T) {
		e := newResultsEnv(t)
		wantAnalysed(t, e.writtenWith(t, "note", withSections(json.RawMessage(noteFiche), "null")), json.RawMessage(noteFiche))
	})

	t.Run("an empty code in a free section is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		fiche := withSections(json.RawMessage(placeFiche), `[{"heading":"Accès","body":"Par le quai.","code":[]}]`)
		wantAnalysed(t, e.writtenWith(t, "place", fiche), fiche)
	})
}
