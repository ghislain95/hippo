package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// undescribedTypesBlock is the <types> block of the seven starting types, a proposed `event` and an
// accepted `podcast`, recorded on 22 December 2026 from the code that knew no description of a type
// (content-type-create, design D6): types without one keep these bytes, so the request does too.
const undescribedTypesBlock = `tech_article | Article technique
tutorial | Tuto
tip | Astuce
recipe | Recette
place | Lieu
resource | Ressource
note | Note perso
event | Évènement | proposed
podcast | Podcast`

// TestReferentielDescribedTypes follows the requirement « The référentiel lists types and categories
// in a stable order » of openspec/specs/classification/spec.md: the description of a type, and
// nothing else of it, reaches the AI (RG-12, RG-57).
func TestReferentielDescribedTypes(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	// sent sends the batch of the only public item of e, and returns its body and its types.
	sent := func(t *testing.T, e *passEnv, public string) ([]byte, []string) {
		t.Helper()
		e.run(t, e.passConfig(t))
		bodies := e.ai.Bodies()
		if len(bodies) != 1 || len(bodies[0].IDs()) != 1 || bodies[0].IDs()[0] != public {
			t.Fatalf("sent %v, want the public item %s alone", e.sentIDs(), public)
		}
		var parsed body
		if err := json.Unmarshal(bodies[0].Raw, &parsed); err != nil {
			t.Fatal(err)
		}
		return bodies[0].Raw, refBlock(t, parsed.of(t, public).referentiel(t), "types")
	}

	t.Run("A created type reaches the AI by its name and description only", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		created, err := e.st.CreateContentType(ctx, userID,
			store.ContentTypeCreate{Name: "Podcast", Description: ptr("Un épisode à écouter."), Key: "podcast"})
		if err != nil {
			t.Fatalf("CreateContentType: %v", err)
		}
		note := "zanzibar"
		private := e.capture(t, userID, store.NewItem{
			Kind: "note", Source: "manual", Status: "queued", Title: "zanzibar", UserNote: &note, IsPrivate: true,
		}, store.Extraction{Mode: "none"})
		storetest.SetItemType(t, e.path, userID, private, created.Key)
		raw, types := sent(t, e, e.link(t, userID, "https://example.com/public", nil, full))
		if last := types[len(types)-1]; last != "podcast | Podcast | active | Un épisode à écouter." {
			t.Errorf("last line of <types> = %q, want podcast with its status and its description", last)
		}
		for _, secret := range []string{"zanzibar", private} {
			if bytes.Contains(raw, []byte(secret)) {
				t.Errorf("the request holds %q of the private item", secret)
			}
		}
	})

	t.Run("A described proposed type is listed with its status, never its reason", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		public := e.link(t, userID, "https://example.com/public", nil, full)
		storetest.AddProposedType(t, e.path, userID, public, storetest.NewProposedType{Key: "event", Name: "Évènement", Reason: "zanzibar"})
		if _, err := e.st.UpdateContentType(ctx, userID, "event",
			store.ContentTypeEdit{Description: store.Change[string]{Set: true, Value: ptr("Une date,\nun lieu.")}}); err != nil {
			t.Fatalf("UpdateContentType: %v", err)
		}
		raw, types := sent(t, e, public)
		if last := types[len(types)-1]; last != "event | Évènement | proposed | Une date, un lieu." {
			t.Errorf("last line of <types> = %q, want event with its status and its description on one line", last)
		}
		if bytes.Contains(raw, []byte("zanzibar")) {
			t.Error("the request holds the reason of the proposal")
		}
	})

	t.Run("Types without a description give the same block as before", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		public := e.link(t, userID, "https://example.com/public", nil, full)
		for _, key := range []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note"} {
			if _, err := e.st.UpdateContentType(ctx, userID, key, store.ContentTypeEdit{Description: store.Change[string]{Set: true}}); err != nil {
				t.Fatalf("UpdateContentType: %v", err)
			}
		}
		storetest.AddProposedType(t, e.path, userID, public, storetest.NewProposedType{Key: "event", Name: "Évènement", Reason: "Raison fictive"})
		storetest.AddProposedType(t, e.path, userID, public, storetest.NewProposedType{Key: "podcast", Name: "Podcast", Reason: "Raison fictive"})
		if _, err := e.st.UpdateContentType(ctx, userID, "podcast", store.ContentTypeEdit{Accept: true}); err != nil {
			t.Fatalf("UpdateContentType: %v", err)
		}
		if _, types := sent(t, e, public); strings.Join(types, "\n") != undescribedTypesBlock {
			t.Errorf("<types> =\n%s\nwant\n%s", strings.Join(types, "\n"), undescribedTypesBlock)
		}
	})

	t.Run("a blank description is none", func(t *testing.T) {
		types := []store.ContentType{
			{ID: 1, Key: "tip", Name: "Astuce", Status: "active", Description: ptr(" \n ")},
			{ID: 2, Key: "event", Name: "Évènement", Status: "proposed", Description: ptr("")},
		}
		if got := analysis.Referentiel(types, nil, nil, nil); !strings.Contains(got, "<types>\ntip | Astuce\nevent | Évènement | proposed\n</types>") {
			t.Errorf("Referentiel =\n%s\nwant the lines of types without description", got)
		}
	})
}
