package store_test

import (
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestFinalTypeAndTag follows design D2 of manage-types-and-tags: the live content type or tag an
// id is or ends at; for tags, every hop filtered by the user (RG-74, RG-90).
func TestFinalTypeAndTag(t *testing.T) {
	t.Parallel()
	wantType := func(t *testing.T, e *resultsEnv, id, target int64) {
		t.Helper()
		got, found := store.FinalTypeForTest(t, e.st, id)
		if got != target || found != (target != 0) {
			t.Errorf("final type of %d = %d, %v; want %d", id, got, found, target)
		}
	}
	wantTag := func(t *testing.T, e *resultsEnv, userID string, id, target int64) {
		t.Helper()
		got, found := store.FinalTagForTest(t, e.st, userID, id)
		if got != target || found != (target != 0) {
			t.Errorf("final tag of %d = %d, %v; want %d", id, got, found, target)
		}
	}

	t.Run("a live type is its own, one and two merges are followed", func(t *testing.T) {
		e := newResultsEnv(t)
		podcast, _ := e.proposedType(t, "podcast", "Podcast")
		audio, _ := e.proposedType(t, "audio", "Audio")
		resource := e.typeID(t, "resource")
		wantType(t, e, resource, resource)
		wantType(t, e, podcast, podcast)
		storetest.MergeContentType(t, e.path, "podcast", "audio", e.clock.Now())
		wantType(t, e, podcast, audio)
		storetest.MergeContentType(t, e.path, "audio", "resource", e.clock.Now())
		wantType(t, e, podcast, resource)
		wantType(t, e, audio, resource)
	})

	t.Run("a type tombstone without redirection and an unknown id have none", func(t *testing.T) {
		e := newResultsEnv(t)
		podcast, _ := e.proposedType(t, "podcast", "Podcast")
		storetest.DeleteContentType(t, e.path, "podcast")
		wantType(t, e, podcast, 0)
		wantType(t, e, 99999, 0)
	})

	t.Run("a live tag is its own, one and two merges are followed", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		golang, goLang, goTag := storetest.AddTag(t, e.path, owner, "golang"), storetest.AddTag(t, e.path, owner, "go-lang"),
			storetest.AddTag(t, e.path, owner, "go")
		wantTag(t, e, owner, goTag, goTag)
		storetest.MergeTag(t, e.path, owner, golang, goLang, e.clock.Now())
		wantTag(t, e, owner, golang, goLang)
		storetest.MergeTag(t, e.path, owner, goLang, goTag, e.clock.Now())
		wantTag(t, e, owner, golang, goTag)
		wantTag(t, e, owner, goLang, goTag)
	})

	t.Run("a tag tombstone without redirection and an unknown id have none", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		old := storetest.AddTag(t, e.path, owner, "vieux")
		storetest.DeleteTag(t, e.path, owner, old)
		wantTag(t, e, owner, old, 0)
		wantTag(t, e, owner, 99999, 0)
	})

	t.Run("another user's tag is never reached, at any hop", func(t *testing.T) {
		e := newResultsEnv(t)
		owner, other := e.users[0], e.users[1]
		mine, theirs := storetest.AddTag(t, e.path, owner, "golang"), storetest.AddTag(t, e.path, other, "go")
		wantTag(t, e, owner, theirs, 0)
		wantTag(t, e, other, mine, 0)
		// A redirection no merge of the store writes: towards another user's tag.
		storetest.DeleteTag(t, e.path, owner, mine)
		storetest.ExecWithoutSequence(t, e.path, `UPDATE tags SET merged_into_id = ? WHERE id = ?`, theirs, mine)
		wantTag(t, e, owner, mine, 0)
	})
}
