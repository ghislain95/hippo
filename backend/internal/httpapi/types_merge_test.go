package httpapi_test

import (
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// genericFiche is a generic fiche the schema of the AI's answer accepts.
const genericFiche = `{"template":"generic","summary":"Un résumé fictif.","sections":[{"heading":"Programme","body":"Un corps fictif."}],` +
	`"key_points":["Un point fictif."]}`

func TestMergeContentType(t *testing.T) {
	t.Parallel()
	// Requirement « A merge moves the items of a type without its own template, then deletes it ».
	t.Run("A proposed type is merged into an active type", func(t *testing.T) {
		f := newFixture(t)
		first := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.analyse(t, first, "podcast", genericFiche)
		private := f.typed(t, f.userID, "podcast", true)[0]
		mine := f.typed(t, f.userID, "resource", false)[0]
		before := f.listedType(t, "resource")
		got := f.mergedType(t, "podcast", "resource")
		before["item_count"] = float64(3)
		assertMembers(t, got, before)
		for _, id := range []string{first, private, mine} {
			if key := f.typeOf(t, f.userID, id); key != "resource" {
				t.Errorf("item %s of type %s, want resource", id, key)
			}
		}
		f.typeNotListed(t, "podcast")
		if proposed := f.review(t, testToken).ProposedContentTypes; slices.Contains(keys(proposed), "podcast") {
			t.Error("the review lists podcast")
		}
	})

	t.Run("A proposed type is merged into a proposed type", func(t *testing.T) {
		f := newFixture(t)
		podcast := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.proposedType(t, "audio", "Audio", "Raison fictive")
		got := f.mergedType(t, "podcast", "audio")
		assertMembers(t, got, map[string]any{"key": "audio", "status": "proposed", "item_count": float64(2)})
		if key := f.typeOf(t, f.userID, podcast); key != "audio" {
			t.Errorf("the item of podcast is of type %s, want audio", key)
		}
	})

	t.Run("The items of another user move too", func(t *testing.T) {
		f := newFixture(t)
		mine := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		theirs := f.typed(t, f.otherID, "podcast", false, true)
		before := map[string]store.Item{}
		for _, id := range theirs {
			before[id] = f.storedItem(t, f.otherID, id)
		}
		got := f.mergedType(t, "podcast", "resource")
		assertMembers(t, got, map[string]any{"item_count": float64(1)})
		if key := f.typeOf(t, f.userID, mine); key != "resource" {
			t.Errorf("the user's item is of type %s, want resource", key)
		}
		for _, id := range theirs {
			after := f.storedItem(t, f.otherID, id)
			if after.TypeKey == nil || *after.TypeKey != "resource" || after.ChangeSeq <= before[id].ChangeSeq {
				t.Errorf("the other user's item %s of type %v, seq %d → %d; want resource and a new sequence", id, after.TypeKey,
					before[id].ChangeSeq, after.ChangeSeq)
			}
			b, a := before[id], after
			b.TypeKey, b.ChangeSeq, b.UpdatedAt = a.TypeKey, a.ChangeSeq, a.UpdatedAt
			if !sameJSON(t, a, b) {
				t.Errorf("the other user's item %s changed beyond its type:\n%+v\n%+v", id, before[id], after)
			}
		}
	})

	t.Run("A merge that fails writes nothing", func(t *testing.T) {
		f := newFixture(t)
		first := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		second := f.typed(t, f.userID, "podcast", false)[0]
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, max(first, second), "")
		assertProblem(t, f.postTypeMerge(t, testToken, "podcast", members{"target_key": "resource"}.json(t)), http.StatusInternalServerError)
		for _, id := range []string{first, second} {
			if key := f.typeOf(t, f.userID, id); key != "podcast" {
				t.Errorf("item %s of type %s, want podcast", id, key)
			}
		}
		f.listedType(t, "podcast")
	})

	t.Run("A created type is merged into an active type", func(t *testing.T) {
		f := newFixture(t)
		f.createdType(t, members{"name": "Podcast", "description": "Un épisode à écouter."})
		public, private := f.extracted(t, "public"), f.extracted(t, "private")
		for _, id := range []string{public, private} {
			f.analyse(t, id, "podcast", genericFiche)
		}
		f.patchOK(t, private, `{"is_private": true}`)
		before, queue := f.listedType(t, "tutorial"), f.queueOf(t, f.userID)
		before["item_count"] = float64(2)
		assertMembers(t, f.mergedType(t, "podcast", "tutorial"), before)
		for _, id := range []string{public, private} {
			it := f.storedItem(t, f.userID, id)
			if it.TypeKey == nil || *it.TypeKey != "tutorial" || string(it.FicheJSON) != genericFiche || it.Status != "analyzed" {
				t.Errorf("item %s of type %v, fiche %s; want analyzed, tutorial, its generic fiche", it.Status, it.TypeKey, it.FicheJSON)
			}
		}
		if got := f.queueOf(t, f.userID); !slices.Equal(got, queue) {
			t.Errorf("queue %v, want %v unchanged", got, queue)
		}
		f.typeNotListed(t, "podcast")
	})

	// Requirement « A type merge keeps fiches, statuses and corrections ».
	t.Run("A merge queues nothing", func(t *testing.T) {
		f := newFixture(t)
		analysed := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.analyse(t, analysed, "podcast", genericFiche)
		storetest.SetReading(t, f.dbPath, f.userID, analysed, "in_progress", 0.4)
		extracted := f.extracted(t, "extracted")
		failed := f.failed(t, "failed")
		submitted := f.extracted(t, "submitted")
		f.submit(t, submitted)
		for _, id := range []string{extracted, failed, submitted} {
			storetest.SetItemType(t, f.dbPath, f.userID, id, "podcast")
		}
		ids := []string{analysed, extracted, failed, submitted}
		statuses, queue := f.statusesOf(t, f.userID, ids...), f.queueOf(t, f.userID)
		before := f.storedItem(t, f.userID, analysed)
		f.mergedType(t, "podcast", "resource")
		f.wantSameStatuses(t, f.userID, statuses)
		for _, id := range ids {
			if key := f.typeOf(t, f.userID, id); key != "resource" {
				t.Errorf("item %s of type %s, want resource", id, key)
			}
		}
		after := f.storedItem(t, f.userID, analysed)
		if string(after.FicheJSON) != genericFiche || after.ReadProgress != before.ReadProgress || after.ReadStatus != before.ReadStatus ||
			!after.AnalyzedAt.Equal(*before.AnalyzedAt) {
			t.Errorf("the analysed item: fiche %s, reading %s %v, analysed %v; want them kept", after.FicheJSON, after.ReadStatus,
				after.ReadProgress, after.AnalyzedAt)
		}
		if got := f.queueOf(t, f.userID); !slices.Equal(got, queue) {
			t.Errorf("queue %v, want %v unchanged", got, queue)
		}
	})

	t.Run("A corrected type stays locked on the target", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		id := f.extracted(t, "corrected")
		f.patchOK(t, id, `{"content_type": "podcast"}`)
		f.mergedType(t, "podcast", "resource")
		// The answer names another type, its fiche in the format of the corrected one (RG-60).
		f.analyse(t, id, "tip", `{"template":"resource","name":"Vannelle","what_it_is":"Une librairie fictive.","use_cases":[],`+
			`"when_to_use":null,"url":null,"pricing":null,"alternatives":[]}`)
		it := f.storedItem(t, f.userID, id)
		if it.TypeKey == nil || *it.TypeKey != "resource" || !slices.Contains(it.UserEdited, "content_type") {
			t.Errorf("item of type %v, user_edited %v; want resource, content_type locked", it.TypeKey, it.UserEdited)
		}
	})

	t.Run("A merge brings nothing back to the review", func(t *testing.T) {
		f := newFixture(t)
		id := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.analyse(t, id, "podcast", genericFiche)
		f.clock.Advance(1)
		f.completed(t, doneBody(f.clock.Now()))
		f.mergedType(t, "podcast", "resource")
		if items := f.review(t, testToken).Items; len(items) != 0 {
			t.Errorf("the review lists %v, want no item", keys(items))
		}
	})

	// Requirement « A type merge is refused for fixed reasons, in a fixed order ».
	t.Run("A type is not merged into itself", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.refusedTypeMerge(t, "podcast", members{"target_key": "podcast"}.json(t), http.StatusBadRequest, problemInvalidMergeTarget)
	})

	t.Run("An unknown or merged target is refused", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.proposedType(t, "audio", "Audio", "Raison fictive")
		f.mergedType(t, "audio", "resource")
		for _, target := range []string{"book", "audio"} {
			f.refusedTypeMerge(t, "podcast", members{"target_key": target}.json(t), http.StatusBadRequest, problemUnknownContentType)
		}
		f.listedType(t, "podcast")
	})

	t.Run("A type with its own template is not merged", func(t *testing.T) {
		f := newFixture(t)
		ids := f.typed(t, f.userID, "tip", false)
		f.refusedTypeMerge(t, "tip", members{"target_key": "resource"}.json(t), http.StatusConflict, problemTypeHasTemplate)
		assertMembers(t, f.listedType(t, "tip"), map[string]any{"item_count": float64(1)})
		if key := f.typeOf(t, f.userID, ids[0]); key != "tip" {
			t.Errorf("the item of tip is of type %s", key)
		}
	})

	t.Run("An unknown type is not found", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeMerge(t, "book", members{"target_key": "resource"}.json(t), http.StatusNotFound, blankType)
	})

	t.Run("The refusals come in a fixed order", func(t *testing.T) {
		f := newFixture(t)
		f.refusedTypeMerge(t, "book", `{}`, http.StatusBadRequest, blankType)
		f.refusedTypeMerge(t, "book", members{"target_key": "book"}.json(t), http.StatusNotFound, blankType)
		f.refusedTypeMerge(t, "tip", members{"target_key": "tip"}.json(t), http.StatusBadRequest, problemInvalidMergeTarget)
		f.refusedTypeMerge(t, "tip", members{"target_key": "book"}.json(t), http.StatusBadRequest, problemUnknownContentType)
	})

	// Requirement « A type merge sent again answers its target ».
	t.Run("A type merge sent twice", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		first := f.mergedType(t, "podcast", "resource")
		f.writesNothing(t, func() { assertMembers(t, f.mergedType(t, "podcast", "resource"), first) })
	})

	t.Run("A type merge sent again after the target was merged", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.proposedType(t, "audio", "Audio", "Raison fictive")
		f.mergedType(t, "podcast", "audio")
		f.mergedType(t, "audio", "resource")
		f.writesNothing(t, func() {
			for _, target := range []string{"audio", "resource"} {
				assertMembers(t, f.mergedType(t, "podcast", target), map[string]any{"key": "resource", "status": "active"})
			}
			assertProblemType(t, f.postTypeMerge(t, testToken, "podcast", members{"target_key": "tip"}.json(t)), http.StatusNotFound, blankType)
		})
	})

	t.Run("A purged type merge is not found", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		f.clock.Advance(31 * day)
		if counts, err := f.store.PurgeTombstones(context.Background(), f.clock.Now().Add(-store.TombstoneRetention)); err != nil ||
			counts.ContentTypes != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the merged type", counts, err)
		}
		f.refusedTypeMerge(t, "podcast", members{"target_key": "resource"}.json(t), http.StatusNotFound, blankType)
	})

	// Requirement « The tombstone of a merged or deleted type keeps no content ».
	t.Run("A merged or deleted type leaves no content", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Zanzibar", "zanzibar")
		empty := f.proposedType(t, "audio", "Zanzibar audio", "zanzibar")
		f.patchOK(t, empty, `{"content_type": "resource"}`)
		for _, key := range []string{"podcast", "audio"} {
			f.editedType(t, key, members{"description": "Tout sur zanzibar."})
		}
		f.mergedType(t, "podcast", "resource")
		f.deletedType(t, "audio")
		if rows := strings.Join(storetest.ContentTypeRows(t, f.dbPath), "\n"); strings.Contains(strings.ToLower(rows), "zanzibar") {
			t.Errorf("content types hold zanzibar:\n%s", rows)
		}
	})

	t.Run("A merged type is not edited", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		f.createdType(t, members{"name": "Audio"})
		f.deletedType(t, "audio")
		for _, key := range []string{"podcast", "audio"} {
			f.refusedTypeEdit(t, key, members{"status": "active"}.json(t), http.StatusNotFound, blankType)
		}
	})

	t.Run("A merged type cannot be chosen by hand", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.mergedType(t, "podcast", "resource")
		id := f.syncLink(t, testToken, false)
		before := f.storedItem(t, f.userID, id)
		assertProblemType(t, f.patchItem(t, testToken, id, `{"content_type": "podcast"}`), http.StatusBadRequest, problemUnknownContentType)
		f.assertUnchanged(t, id, before)
	})
}

// sameJSON tells whether a and b encode alike.
func sameJSON(t *testing.T, a, b any) bool {
	t.Helper()
	ra, err := json.Marshal(a)
	if err != nil {
		t.Fatal(err)
	}
	rb, err := json.Marshal(b)
	if err != nil {
		t.Fatal(err)
	}
	return string(ra) == string(rb)
}

func TestContentTypeGuards(t *testing.T) {
	t.Parallel()
	// Requirement « Managing types needs the token, holds for every user and logs no content ».
	t.Run("The type operations need the token", func(t *testing.T) {
		f := newFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		requests := []categoryRequest{
			{"list", http.MethodGet, "/api/content-types", ""},
			{"create", http.MethodPost, "/api/content-types", `{"name": "Émission"}`},
			{"edit", http.MethodPatch, typePath("podcast"), `{"status": "active"}`},
			{"merge", http.MethodPost, typePath("podcast") + "/merge", `{"target_key": "resource"}`},
			{"delete", http.MethodDelete, typePath("podcast"), ""},
		}
		f.writesNothing(t, func() {
			for _, r := range requests {
				for _, token := range []string{"", "wrong-token-0123456789abcdef0123"} {
					assertProblem(t, f.sendCategory(t, token, r), http.StatusUnauthorized)
				}
			}
		})
	})

	t.Run("A type accepted by one user is active for another", func(t *testing.T) {
		f := newAnalysisFixture(t)
		f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		wantType(t, f.patchType(t, otherToken, "podcast", `{"status": "active"}`), http.StatusOK)
		assertMembers(t, f.listedType(t, "podcast"), map[string]any{"status": "active"})
		if lines := referentielBlock(t, f.nextReferentiel(t, f.userID), "types"); !slices.Contains(lines, "podcast | Podcast") {
			t.Errorf("<types> = %v, want podcast | Podcast, active", lines)
		}
	})

	t.Run("Managing types sends nothing to the AI", func(t *testing.T) {
		f := newAnalysisFixture(t)
		podcast := f.proposedType(t, "podcast", "Podcast", "Raison fictive")
		f.analyse(t, podcast, "podcast", genericFiche)
		waiting := f.extracted(t, "waiting")
		private := f.extractedItem(t, f.userID, linkTo("https://example.com/private"))
		f.patchOK(t, private, `{"is_private": true}`)
		theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs"))
		for _, id := range []string{waiting, private} {
			storetest.SetItemType(t, f.dbPath, f.userID, id, "podcast")
		}
		storetest.SetItemType(t, f.dbPath, f.otherID, theirs, "podcast")
		f.proposedType(t, "audio", "Audio", "Raison fictive")
		mine := f.statusesOf(t, f.userID, podcast, waiting, private)
		other := f.statusesOf(t, f.otherID, theirs)
		queues := [][]string{f.queueOf(t, f.userID), f.queueOf(t, f.otherID)}

		f.contentTypes(t)
		f.createdType(t, members{"name": "Émission", "description": "Une émission à regarder."})
		f.editedType(t, "podcast", members{"description": "Un épisode à écouter."})
		f.editedType(t, "tip", members{"name": "Astuce rapide"})
		f.editedType(t, "audio", members{"status": "active"})
		f.mergedType(t, "podcast", "resource")
		f.deletedType(t, "emission")

		if calls := f.ai.Calls(); calls != 0 {
			t.Errorf("the AI service received %d calls, want none", calls)
		}
		f.wantSameStatuses(t, f.userID, mine)
		f.wantSameStatuses(t, f.otherID, other)
		if got := [][]string{f.queueOf(t, f.userID), f.queueOf(t, f.otherID)}; !slices.Equal(got[0], queues[0]) || !slices.Equal(got[1], queues[1]) {
			t.Errorf("next batches %v, want %v", got, queues)
		}
	})

	t.Run("Managing types logs no content", func(t *testing.T) {
		f := newFixture(t)
		f.logLevel.Set(slog.LevelDebug)
		const marker = "zanzibar"
		id := f.proposedType(t, marker, marker, marker)
		storetest.SetTitle(t, f.dbPath, f.userID, id, marker)
		f.proposedType(t, marker+"_bis", marker+" bis", marker)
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
		send(f.get(t, "/api/content-types", testToken))
		send(f.postType(t, testToken, `{"name": "Zanzibar 2", "description": "Tout sur zanzibar."}`))
		send(f.postType(t, testToken, `{"name": "Zanzibar 2"}`))                               // name taken
		send(f.postType(t, testToken, `{"name": "`+strings.Repeat(marker, 6)+`"}`))            // outside the contract
		send(f.patchType(t, testToken, marker, `{"description": "Tout sur zanzibar."}`))       // described
		send(f.patchType(t, testToken, marker+"_bis", `{"name": "Zanzibar 3"}`))               // renaming accepts it
		send(f.patchType(t, testToken, marker, `{"name": "`+marker+`", "key": "`+marker+`"}`)) // outside the contract
		send(f.patchType(t, testToken, marker, `{"name": "Recette"}`))                         // name taken
		send(f.postTypeMerge(t, testToken, marker, `{"target_key": "`+marker+`"}`))            // into itself
		send(f.postTypeMerge(t, testToken, marker, `{"target_key": "`+marker+`_ter"}`))        // unknown target
		send(f.postTypeMerge(t, testToken, "tip", `{"target_key": "`+marker+`"}`))             // its own template
		send(f.deleteType(t, testToken, marker))                                               // not empty
		send(f.deleteType(t, testToken, marker+"_ter"))                                        // not found
		send(f.patchType(t, testToken, marker+"_ter", `{"status": "active"}`))                 // not found
		storetest.RefuseItemWrites(t, f.dbPath, f.userID, id, "")
		send(f.postTypeMerge(t, testToken, marker, `{"target_key": "resource"}`)) // a database error
		storetest.ExecWithoutSequence(t, f.dbPath, `DROP TRIGGER storetest_refuse_item_`+id)
		send(f.postTypeMerge(t, testToken, marker, `{"target_key": "resource"}`))
		send(f.patchType(t, testToken, marker, `{"status": "active"}`)) // merged
		send(f.deleteType(t, testToken, marker))                        // merged already
		send(f.deleteType(t, testToken, marker+"_2"))                   // empty
		for _, line := range []string{"create content type", "edit content type", "merge content type", "delete content type", "handler failed"} {
			if !strings.Contains(f.logs.String(), `"msg":"`+line+`"`) {
				t.Errorf("the logs lack %q:\n%s", line, f.logs.String())
			}
		}
		if len(problems) != 12 {
			t.Errorf("%d problems, want 12: %v", len(problems), problems)
		}
		for _, text := range append(problems, f.logs.String()) {
			if strings.Contains(strings.ToLower(text), marker) {
				t.Errorf("a log line or a body holds %s:\n%s", marker, text)
			}
		}
	})
}
