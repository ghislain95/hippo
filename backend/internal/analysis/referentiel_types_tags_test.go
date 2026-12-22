package analysis_test

import (
	"context"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestReferentielFollowsTypesAndTags follows the requirement « The référentiel follows the changes
// of the types and tags » of openspec/changes/manage-types-and-tags/specs/classification: the
// changes are the store's, as a user writes them.
func TestReferentielFollowsTypesAndTags(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A renamed, accepted and merged type reach the référentiel", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		for _, p := range []storetest.NewProposedType{{Key: "podcast", Name: "Podcast"}, {Key: "audio", Name: "Audio"}} {
			p.Reason = "Raison fictive"
			storetest.AddProposedType(t, e.path, userID, e.note(t, userID, "Une note "+p.Key), p)
		}
		name := "Astuce rapide"
		if _, err := e.st.UpdateContentType(ctx, userID, "tip", store.ContentTypeEdit{Name: &name}); err != nil {
			t.Fatalf("UpdateContentType: %v", err)
		}
		if _, err := e.st.UpdateContentType(ctx, userID, "podcast", store.ContentTypeEdit{Accept: true}); err != nil {
			t.Fatalf("UpdateContentType: %v", err)
		}
		if _, err := e.st.MergeContentType(ctx, userID, "audio", "resource"); err != nil {
			t.Fatalf("MergeContentType: %v", err)
		}
		lines := refBlock(t, e.referentielOf(t, userID), "types")
		for _, want := range []string{"tip | Astuce rapide | active | Conseil court et pratique.", "podcast | Podcast"} {
			if !slices.Contains(lines, want) {
				t.Errorf("<types> = %v, want the line %s", lines, want)
			}
		}
		if slices.ContainsFunc(lines, func(line string) bool { return strings.HasPrefix(line, "audio") }) {
			t.Errorf("<types> = %v, want no line audio", lines)
		}
	})

	t.Run("A renamed or merged tag is listed under its current name only", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		tagged := func(name string) int64 {
			t.Helper()
			id := storetest.AddTag(t, e.path, userID, name)
			storetest.AttachTag(t, e.path, userID, e.note(t, userID, "Une note "+name), id)
			return id
		}
		golang, k8s, kubernetes := tagged("golang"), tagged("k8s"), tagged("kubernetes")
		if _, err := e.st.RenameTag(ctx, userID, golang, "go"); err != nil {
			t.Fatalf("RenameTag: %v", err)
		}
		if _, err := e.st.MergeTag(ctx, userID, k8s, kubernetes); err != nil {
			t.Fatalf("MergeTag: %v", err)
		}
		tags := strings.Split(strings.Join(refBlock(t, e.referentielOf(t, userID), "tags"), ", "), ", ")
		for _, want := range []string{"go", "kubernetes"} {
			if !slices.Contains(tags, want) {
				t.Errorf("<tags> = %v, want %s", tags, want)
			}
		}
		for _, former := range []string{"golang", "k8s"} {
			if slices.Contains(tags, former) {
				t.Errorf("<tags> = %v, want no %s", tags, former)
			}
		}
	})
}
