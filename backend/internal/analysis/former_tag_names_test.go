package analysis_test

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow the requirements « An answer of the AI follows the former name of
// a tag » and « A former name never overrides a live tag nor reveals a private one » of
// openspec/changes/manage-types-and-tags/specs/tag-management (design D8), for the lines of a
// batch; the immediate answer and the tags typed by hand are in internal/httpapi. The renames and
// merges are the store's, as a user writes them.

// tagged attaches a new tag name of userID to a new item of userID, public or private, and
// returns the tag's id and the item's.
func (e *resultsEnv) tagged(t *testing.T, userID, name string, private bool) (int64, string) {
	t.Helper()
	tagID := storetest.AddTag(t, e.path, userID, name)
	return tagID, e.taggedWith(t, userID, tagID, private)
}

// taggedWith attaches the tag tagID of userID to a new item of userID, public or private, and
// returns the item's id.
func (e *resultsEnv) taggedWith(t *testing.T, userID string, tagID int64, private bool) string {
	t.Helper()
	itemID := e.items(t, userID, 1)[0]
	storetest.AttachTag(t, e.path, userID, itemID, tagID)
	if private {
		if _, err := e.st.EditItem(context.Background(), userID, itemID, store.ItemEdit{IsPrivate: ptr(true)}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
	}
	return itemID
}

// rename renames the tag id of userID with the store.
func (e *resultsEnv) rename(t *testing.T, userID string, id int64, name string) {
	t.Helper()
	if _, err := e.st.RenameTag(context.Background(), userID, id, name); err != nil {
		t.Fatalf("RenameTag: %v", err)
	}
}

// mergeTag merges the tag id of userID into targetID with the store.
func (e *resultsEnv) mergeTag(t *testing.T, userID string, id, targetID int64) {
	t.Helper()
	if merged, err := e.st.MergeTag(context.Background(), userID, id, targetID); err != nil || merged.AlreadyMerged {
		t.Fatalf("MergeTag = %+v, %v", merged, err)
	}
}

// answeredWith applies, in a new batch, a valid answer with tags for a new item of the user, and
// returns the item.
func (e *resultsEnv) answeredWith(t *testing.T, tags ...any) store.Item {
	t.Helper()
	b, ids := e.submitted(t, 1)
	e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("tags", tags)))
	it := e.item(t, e.userID, ids[0])
	if it.Status != "analyzed" || it.Attempts != 0 {
		t.Errorf("item %s with %d attempts, want analyzed without attempt", it.Status, it.Attempts)
	}
	return it
}

// wantCarries checks that it carries the tags named want, and only them.
func (e *resultsEnv) wantCarries(t *testing.T, it store.Item, want ...string) {
	t.Helper()
	slices.Sort(want)
	if got := e.tagNames(t, it); !slices.Equal(got, want) {
		t.Errorf("item carries %v, want %v", got, want)
	}
}

// wantNoTag fails when the user has a live tag name.
func (e *resultsEnv) wantNoTag(t *testing.T, name string) {
	t.Helper()
	if _, ok := storetest.TagIDs(t, e.path, e.userID)[name]; ok {
		t.Errorf("a tag %s exists", name)
	}
}

func TestFormerTagNames(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	// Requirement « An answer of the AI follows the former name of a tag ».
	t.Run("An answer carrying the former name of a renamed tag gets the tag", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		b, ids := e.submitted(t, 1)
		e.rename(t, e.userID, golang, "go") // after the batch left
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("tags", []any{"golang", "api"})))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" || it.Attempts != 0 || !slices.Contains(it.TagIDs, golang) {
			t.Errorf("item %s with %d attempts and tags %v, want analyzed, none, the renamed tag %d", it.Status, it.Attempts, it.TagIDs, golang)
		}
		e.wantCarries(t, it, "go", "api")
		e.wantNoTag(t, "golang")
	})

	t.Run("Successive renames and merges are followed", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		goTag := storetest.AddTag(t, e.path, e.userID, "go")
		e.rename(t, e.userID, golang, "go-lang")
		e.mergeTag(t, e.userID, golang, goTag)
		e.wantCarries(t, e.answeredWith(t, "golang", "api"), "go", "api")
	})

	t.Run("The last rename of a name wins", func(t *testing.T) {
		e := newResultsEnv(t)
		k8s, _ := e.tagged(t, e.userID, "k8s", false)
		e.rename(t, e.userID, k8s, "kubernetes")
		k8, _ := e.tagged(t, e.userID, "k8", false)
		e.rename(t, e.userID, k8, "k8s")
		e.rename(t, e.userID, k8, "k-8")
		e.wantCarries(t, e.answeredWith(t, "k8s", "api"), "k-8", "api")
	})

	t.Run("A tag renamed back and forth keeps its name", func(t *testing.T) {
		e := newResultsEnv(t)
		goTag, _ := e.tagged(t, e.userID, "go", false)
		e.rename(t, e.userID, goTag, "golang")
		e.rename(t, e.userID, goTag, "go")
		e.wantCarries(t, e.answeredWith(t, "go", "golang"), "go")
		e.wantNoTag(t, "golang")
	})

	t.Run("An answer whose former names lead to one tag is valid", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		goTag := storetest.AddTag(t, e.path, e.userID, "go")
		e.mergeTag(t, e.userID, golang, goTag)
		it := e.answeredWith(t, "go", "golang")
		if !slices.Equal(it.TagIDs, []int64{goTag}) {
			t.Errorf("item carries %v, want the single go (%d)", it.TagIDs, goTag)
		}
	})

	t.Run("A correction of the tags is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		e.rename(t, e.userID, golang, "go")
		b, ids := e.submitted(t, 1)
		if _, err := e.st.EditItem(ctx, e.userID, ids[0], store.ItemEdit{Tags: &[]string{"rust"}}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		before := storetest.TagIDs(t, e.path, e.userID)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("tags", []any{"golang", "api"})))
		e.wantCarries(t, e.item(t, e.userID, ids[0]), "rust")
		if after := storetest.TagIDs(t, e.path, e.userID); len(after) != len(before) {
			t.Errorf("tags %v → %v, want none created", before, after)
		}
	})

	// Requirement « A former name never overrides a live tag nor reveals a private one ».
	t.Run("A live tag of the name wins over a former name", func(t *testing.T) {
		e := newResultsEnv(t)
		goTag, _ := e.tagged(t, e.userID, "go", false)
		e.rename(t, e.userID, goTag, "golang")
		typed := e.items(t, e.userID, 1)[0]
		edited, err := e.st.EditItem(ctx, e.userID, typed, store.ItemEdit{Tags: &[]string{"go"}})
		if err != nil || len(edited.TagIDs) != 1 || edited.TagIDs[0] == goTag {
			t.Fatalf("EditItem = %v, %v; want a new tag go", edited.TagIDs, err)
		}
		it := e.answeredWith(t, "go", "api")
		e.wantCarries(t, it, "go", "api")
		if !slices.Contains(it.TagIDs, edited.TagIDs[0]) {
			t.Errorf("item carries %v, want the new go (%d)", it.TagIDs, edited.TagIDs[0])
		}
	})

	t.Run("A former name of a tag carried only by private items is not followed", func(t *testing.T) {
		e := newResultsEnv(t)
		secret, _ := e.tagged(t, e.userID, "go", true)
		e.taggedWith(t, e.userID, secret, true)
		e.rename(t, e.userID, secret, "projet-secret")
		it := e.answeredWith(t, "go", "api")
		e.wantCarries(t, it, "go", "api")
		if slices.Contains(it.TagIDs, secret) {
			t.Errorf("item carries projet-secret (%d)", secret)
		}
		tags := strings.Split(strings.Join(refBlock(t, e.referentielOf(t, e.userID), "tags"), ", "), ", ")
		if !slices.Contains(tags, "go") || slices.Contains(tags, "projet-secret") {
			t.Errorf("<tags> = %v, want go and not projet-secret", tags)
		}
	})

	t.Run("A former name of a tag carried by no item is not followed", func(t *testing.T) {
		e := newResultsEnv(t)
		goTag := storetest.AddTag(t, e.path, e.userID, "go")
		e.rename(t, e.userID, goTag, "golang")
		it := e.answeredWith(t, "go", "api")
		e.wantCarries(t, it, "go", "api")
		if slices.Contains(it.TagIDs, goTag) {
			t.Errorf("item carries golang (%d)", goTag)
		}
	})

	t.Run("A purged former name is not followed", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		e.rename(t, e.userID, golang, "go")
		e.clock.Advance(31 * 24 * time.Hour)
		if counts, err := e.st.PurgeTombstones(ctx, e.clock.Now().Add(-store.TombstoneRetention)); err != nil || counts.FormerTagNames != 1 {
			t.Fatalf("PurgeTombstones = %+v, %v; want the former name", counts, err)
		}
		it := e.answeredWith(t, "golang", "api")
		e.wantCarries(t, it, "golang", "api")
		if slices.Contains(it.TagIDs, golang) {
			t.Errorf("item carries go (%d)", golang)
		}
	})

	t.Run("A tag typed by hand under a former name takes the name over", func(t *testing.T) {
		e := newResultsEnv(t)
		golang, _ := e.tagged(t, e.userID, "golang", false)
		e.rename(t, e.userID, golang, "go")
		typed := e.items(t, e.userID, 1)[0]
		edited, err := e.st.EditItem(ctx, e.userID, typed, store.ItemEdit{Tags: &[]string{"golang"}})
		if err != nil || len(edited.TagIDs) != 1 {
			t.Fatalf("EditItem = %v, %v", edited.TagIDs, err)
		}
		rust := storetest.AddTag(t, e.path, e.userID, "rust")
		e.mergeTag(t, e.userID, edited.TagIDs[0], rust)
		e.wantCarries(t, e.answeredWith(t, "golang", "api"), "rust", "api")
	})

	t.Run("Another user's former name is not followed", func(t *testing.T) {
		e := newResultsEnv(t)
		other := e.user(t, "other")
		theirs, _ := e.tagged(t, other, "golang", false)
		e.rename(t, other, theirs, "go")
		otherTags := storetest.TagIDs(t, e.path, other)
		it := e.answeredWith(t, "golang", "api")
		e.wantCarries(t, it, "golang", "api")
		if slices.Contains(it.TagIDs, theirs) {
			t.Errorf("item carries the other user's tag %d", theirs)
		}
		if after := storetest.TagIDs(t, e.path, other); len(after) != len(otherTags) {
			t.Errorf("the other user's tags %v → %v", otherTags, after)
		}
	})
}
