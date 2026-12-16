package analysis_test

import (
	"context"
	"encoding/json"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
)

// « A resource fiche gets its second pass » (RG-12, RG-39, RG-81, RG-103; free-sections design D8).
func TestSecondPassOfAResource(t *testing.T) {
	t.Parallel()

	const (
		versionPassage = "Il faut Java 21."
		optionPassage  = "La propriété outil.max-keys borne la mémoire."
		compatibility  = `{"heading":"Compatibilité","body":"Java 21 minimum."}`
		limits         = `{"heading":"Limites","body":"Les limites sont perdues quand le serveur s'arrête, et chaque instance a les siennes."}`
	)
	first := json.RawMessage(resourceFiche)
	second := withSections(first, `[`+compatibility+`,{"heading":"Configuration","body":"La clé `+"`outil.max-keys`"+` borne la mémoire.","code":[]}]`)

	// newResource is a link whose content holds both passages, whose calls are answered by fiches, each
	// for 0.002 $.
	newResource := func(t *testing.T, fiches ...json.RawMessage) *secondPassEnv {
		t.Helper()
		e := &secondPassEnv{immediateEnv: newImmediateEnv(t)}
		e.id = e.link(t, e.userID, "https://example.com/outil", nil, source("Un outil.\n"+versionPassage+"\n"+optionPassage))
		answers := make([]analysistest.Answer, 0, len(fiches))
		for _, fiche := range fiches {
			r := valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}).with("fiche", fiche))
			r.Usage = analysis.Usage{Input: 1000, Output: 200}
			answers = append(answers, analysistest.Answered(r))
		}
		e.ai.ScriptMessages(answers...)
		return e
	}

	t.Run("A second pass adds the lost versions of a resource", func(t *testing.T) {
		e := newResource(t, first, second)
		e.wantFiche(t, e.mustAnalyze(t, e.id), second, 2)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want exactly two", len(bodies))
		}
		if got := passages(t, bodies[1]); !slices.Equal(got, []string{versionPassage, optionPassage}) {
			t.Errorf("missing passages %q, want both", got)
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "item_id": e.id, "outcome": "completed"})
	})

	t.Run("A second answer that drops a free section is dropped", func(t *testing.T) {
		kept := `{"heading":"Configuration","body":"La clé outil.max-keys borne la mémoire."}`
		stored := withSections(first, `[`+kept+`,`+limits+`]`)
		// Long enough not to be refused as a shorter text.
		dropped := withSections(first, `[{"heading":"Configuration","body":"Il faut Java 21. La clé outil.max-keys borne la mémoire. `+
			`Les limites sont perdues quand le serveur s'arrête, et chaque instance garde les siennes, sans partage."}]`)
		e := newResource(t, stored, dropped)
		e.wantFiche(t, e.mustAnalyze(t, e.id), stored, 2)
		e.wantLog(t, map[string]string{"msg": "second pass", "item_id": e.id, "outcome": "list_shortened"})
	})

	t.Run("A resource made private is not sent again", func(t *testing.T) {
		e := newResource(t, first, second)
		e.hooked(t, func(ctx context.Context, userID, itemID string) {
			if _, err := e.st.SetPrivate(ctx, userID, itemID, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		it := e.mustAnalyze(t, e.id)
		e.wantFiche(t, it, first, 1)
		if !it.IsPrivate {
			t.Error("the item is not private")
		}
		e.wantLog(t, map[string]string{"msg": "second pass", "item_id": e.id, "outcome": "private_item"})
	})

	t.Run("A resource gets no second pass once the budget is reached", func(t *testing.T) {
		e := newResource(t, first, second)
		endedBatch(t, e.passEnv, e.userID, 0, passStart.Add(-48*time.Hour), 4.999) // the first call costs 0.002
		e.wantFiche(t, e.mustAnalyze(t, e.id), first, 1)
		e.wantLog(t, map[string]string{"msg": "second pass", "item_id": e.id, "outcome": "budget_reached"})
	})
}
