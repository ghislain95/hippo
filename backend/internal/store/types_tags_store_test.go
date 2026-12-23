package store_test

import (
	"context"
	"errors"
	"reflect"
	"sync"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The store halves of the type and tag operations of manage-types-and-tags (design D4, D6): what
// the scenarios of internal/httpapi cannot see from the API.

func TestUpdateContentType(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	name := func(s string) *string { return &s }

	t.Run("a real change writes one sequence value, accepts, and keeps the key and reason", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast ")
		before := store.SequenceForTest(t, e.st)
		got, err := e.st.UpdateContentType(ctx, e.users[0], "podcast", store.ContentTypeEdit{Name: name("Podcasts")})
		if err != nil || got.Key != "podcast" || got.Name != "Podcasts" || got.Status != "active" || got.ProposalReason == nil ||
			got.ChangeSeq != before+1 {
			t.Errorf("UpdateContentType = %+v, %v; want podcast « Podcasts », active, its reason, sequence %d", got, err, before+1)
		}
		if after := store.SequenceForTest(t, e.st); after != before+1 {
			t.Errorf("sequence %d → %d, want one value", before, after)
		}
	})

	t.Run("the stored name trimmed is no change and nothing is written", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "  Podcast ")
		before := store.SequenceForTest(t, e.st)
		got, err := e.st.UpdateContentType(ctx, e.users[0], "podcast", store.ContentTypeEdit{Name: name("Podcast")})
		if err != nil || got.Status != "proposed" || got.Name != "  Podcast " || store.SequenceForTest(t, e.st) != before {
			t.Errorf("UpdateContentType = %+v, %v; want unchanged and nothing written", got, err)
		}
	})

	t.Run("a name taken is checked on a real change only", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "recipes", "Recette")
		if _, err := e.st.UpdateContentType(ctx, e.users[0], "tip", store.ContentTypeEdit{Name: name("recette")}); !errors.Is(err, store.ErrNameTaken) {
			t.Errorf("rename tip « recette »: %v, want ErrNameTaken", err)
		}
		if got, err := e.st.UpdateContentType(ctx, e.users[0], "recipes", store.ContentTypeEdit{Name: name("Recette"), Accept: true}); err != nil ||
			got.Status != "active" {
			t.Errorf("accept recipes under its name: %+v, %v; want active", got, err)
		}
	})

	t.Run("an unknown or merged key is not found", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast")
		storetest.MergeContentType(t, e.path, "podcast", "resource", e.clock.Now())
		for _, key := range []string{"book", "podcast"} {
			if _, err := e.st.UpdateContentType(ctx, e.users[0], key, store.ContentTypeEdit{Accept: true}); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("edit %s: %v, want ErrNotFound", key, err)
			}
		}
	})
}

func TestCreateContentTypeStore(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	podcast := store.ContentTypeCreate{Name: "Podcast", Key: "podcast"}

	t.Run("one sequence value, the row of a type deleted by hand taken back", func(t *testing.T) {
		e := newResultsEnv(t)
		described := podcast
		described.Description = ptr("Un épisode à écouter.")
		before := store.SequenceForTest(t, e.st)
		created, err := e.st.CreateContentType(ctx, e.users[0], described)
		if err != nil || created.Key != "podcast" || created.ChangeSeq != before+1 || created.Description == nil {
			t.Fatalf("CreateContentType = %+v, %v; want podcast, described, sequence %d", created, err, before+1)
		}
		if deleted, id, err := e.st.DeleteContentType(ctx, "podcast"); err != nil || !deleted || id != created.ID {
			t.Fatalf("DeleteContentType = %t, %d, %v; want podcast (%d) deleted", deleted, id, err, created.ID)
		}
		rows := len(store.ContentTypeRowsForTest(t, e.st))
		again, err := e.st.CreateContentType(ctx, e.users[1], podcast)
		if err != nil || again.ID != created.ID || again.Key != "podcast" || again.Description != nil || again.ChangeSeq != before+3 {
			t.Errorf("created again = %+v, %v; want the row %d, no description, sequence %d", again, err, created.ID, before+3)
		}
		if after := len(store.ContentTypeRowsForTest(t, e.st)); after != rows {
			t.Errorf("%d rows of types → %d, want none added", rows, after)
		}
	})

	t.Run("two creations of one name sent together give one type", func(t *testing.T) {
		e := newResultsEnv(t)
		var (
			wg   sync.WaitGroup
			errs [2]error
		)
		for i := range 2 {
			wg.Go(func() { _, errs[i] = e.st.CreateContentType(ctx, e.users[i], podcast) })
		}
		wg.Wait()
		if (errs[0] == nil) == (errs[1] == nil) || !errors.Is(errors.Join(errs[0], errs[1]), store.ErrNameTaken) {
			t.Errorf("creations: %v and %v, want one done and one ErrNameTaken", errs[0], errs[1])
		}
	})

	t.Run("a creation never takes a merged key, even once its target was deleted by hand", func(t *testing.T) {
		e := newResultsEnv(t)
		if _, err := e.st.CreateContentType(ctx, e.users[0], podcast); err != nil {
			t.Fatal(err)
		}
		_, itemID := e.proposedType(t, "son", "Son")
		if _, err := e.st.MergeContentType(ctx, e.users[0], "son", "podcast"); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.DeleteItem(ctx, e.users[0], itemID); err != nil {
			t.Fatal(err)
		}
		if deleted, _, err := e.st.DeleteContentType(ctx, "podcast"); err != nil || !deleted {
			t.Fatalf("DeleteContentType = %t, %v; want podcast deleted", deleted, err)
		}
		for _, c := range []struct{ name, key, want string }{{"Son", "son", "son_2"}, {"Podcast", "podcast", "podcast"}} {
			if got, err := e.st.CreateContentType(ctx, e.users[0], store.ContentTypeCreate{Name: c.name, Key: c.key}); err != nil || got.Key != c.want {
				t.Errorf("create « %s » = %+v, %v; want the key %s", c.name, got, err, c.want)
			}
		}
	})
}

func TestDeleteContentTypeStore(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the refusals come in their order and write nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		_, itemID := e.proposedType(t, "podcast", "Podcast")
		storetest.SetItemType(t, e.path, e.users[0], itemID, "tip")
		theirs := e.captured(t, e.users[1])
		storetest.SetItemType(t, e.path, e.users[1], theirs, "podcast")
		before := store.SequenceForTest(t, e.st)
		for _, c := range []struct {
			key  string
			want error
		}{{"book", store.ErrNotFound}, {"tip", store.ErrTypeHasTemplate}, {"note", store.ErrTypeHasTemplate}, {"podcast", store.ErrTypeNotEmpty}} {
			if deleted, _, err := e.st.DeleteContentType(ctx, c.key); deleted || !errors.Is(err, c.want) {
				t.Errorf("delete %s: %t, %v; want %v", c.key, deleted, err, c.want)
			}
		}
		if after := store.SequenceForTest(t, e.st); after != before {
			t.Errorf("sequence %d → %d, want nothing written", before, after)
		}
	})

	t.Run("one sequence value, a tombstone that leads nowhere, then nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		_, itemID := e.proposedType(t, "podcast", "Podcast")
		if _, err := e.st.DeleteItem(ctx, e.users[0], itemID); err != nil {
			t.Fatal(err)
		}
		before := store.SequenceForTest(t, e.st)
		for i, want := range []bool{true, false} {
			if deleted, id, err := e.st.DeleteContentType(ctx, "podcast"); err != nil || deleted != want || id != e.typeID(t, "podcast") {
				t.Errorf("delete %d = %t, %d, %v; want %t", i+1, deleted, id, err, want)
			}
		}
		if after := store.SequenceForTest(t, e.st); after != before+1 {
			t.Errorf("sequence %d → %d, want one value", before, after)
		}
		rows := store.ContentTypeRowsForTest(t, e.st)
		if last := rows[len(rows)-1]; last.Key != "podcast" || !last.Deleted || last.Name != "" || last.ProposalReason != nil {
			t.Errorf("tombstone %+v, want podcast deleted, no name nor reason", last)
		}
		if _, err := e.st.MergeContentType(ctx, e.users[0], "podcast", "resource"); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("merge a type deleted by hand: %v, want ErrNotFound", err)
		}
	})
}

func TestMergeContentTypeStore(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the refusals come in their order and write nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast")
		before := store.SequenceForTest(t, e.st)
		for _, c := range []struct {
			key, target string
			want        error
		}{
			{"book", "book", store.ErrNotFound},
			{"tip", "tip", store.ErrInvalidMergeTarget},
			{"tip", "book", store.ErrUnknownContentType},
			{"podcast", "book", store.ErrUnknownContentType},
			{"tip", "resource", store.ErrTypeHasTemplate},
		} {
			if _, err := e.st.MergeContentType(ctx, e.users[0], c.key, c.target); !errors.Is(err, c.want) {
				t.Errorf("merge %s into %s: %v, want %v", c.key, c.target, err, c.want)
			}
		}
		if after := store.SequenceForTest(t, e.st); after != before {
			t.Errorf("sequence %d → %d, want nothing written", before, after)
		}
	})

	t.Run("every user's items move, the tombstone last, the other columns untouched", func(t *testing.T) {
		e := newResultsEnv(t)
		_, mine := e.proposedType(t, "podcast", "Podcast")
		theirs := e.captured(t, e.users[1])
		storetest.SetItemType(t, e.path, e.users[1], theirs, "podcast")
		storetest.SetPinned(t, e.path, e.users[1], theirs, true)
		storetest.SetUserEdited(t, e.path, e.users[1], theirs, "content_type")
		befores := map[string]store.Item{mine: e.item(t, e.users[0], mine), theirs: e.item(t, e.users[1], theirs)}
		merged, err := e.st.MergeContentType(ctx, e.users[0], "podcast", "resource")
		if err != nil || merged.MovedItems != 2 || merged.Users != 2 || merged.Target.Key != "resource" || merged.Target.ItemCount != 1 ||
			merged.SourceID != e.typeID(t, "podcast") {
			t.Fatalf("MergeContentType = %+v, %v; want 2 items of 2 users, resource counted 1", merged, err)
		}
		var highest int64
		for id, userID := range map[string]string{mine: e.users[0], theirs: e.users[1]} {
			after, before := e.item(t, userID, id), befores[id]
			if after.TypeKey == nil || *after.TypeKey != "resource" || after.ChangeSeq <= before.ChangeSeq {
				t.Errorf("item %s of type %v, seq %d → %d", id, after.TypeKey, before.ChangeSeq, after.ChangeSeq)
			}
			highest = max(highest, after.ChangeSeq)
			after.TypeKey, after.ChangeSeq, after.UpdatedAt = before.TypeKey, before.ChangeSeq, before.UpdatedAt
			if !sameItem(after, before) {
				t.Errorf("item %s changed beyond its type:\n%+v\n%+v", id, before, after)
			}
		}
		for _, row := range store.ContentTypeRowsForTest(t, e.st) {
			if row.Key != "podcast" {
				continue
			}
			if !row.Deleted || row.Name != "" || row.ProposalReason != nil || row.ChangeSeq <= highest {
				t.Errorf("tombstone %+v, want deleted, no name nor reason, after the items (%d)", row, highest)
			}
		}
	})

	t.Run("two merges of one type sent together write it once", func(t *testing.T) {
		e := newResultsEnv(t)
		e.proposedType(t, "podcast", "Podcast")
		var (
			wg      sync.WaitGroup
			results [2]store.ContentTypeMerge
			errs    [2]error
		)
		for i := range 2 {
			wg.Go(func() { results[i], errs[i] = e.st.MergeContentType(ctx, e.users[0], "podcast", "resource") })
		}
		wg.Wait()
		if errs[0] != nil || errs[1] != nil || results[0].AlreadyMerged == results[1].AlreadyMerged {
			t.Errorf("merges = %+v, %v; want one merge and one replay", results, errs)
		}
	})
}

// sameItem tells whether two items read by the store are equal, field by field.
func sameItem(a, b store.Item) bool {
	return reflect.DeepEqual(a, b)
}

func TestRenameTagStore(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("the old name is recorded, and dropped when a live tag takes it", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		golang, _ := e.carried(t, owner, "golang", false)
		before := store.SequenceForTest(t, e.st)
		got, err := e.st.RenameTag(ctx, owner, golang, "go")
		if err != nil || got.ID != golang || got.Name != "go" || got.ItemCount != 1 || store.SequenceForTest(t, e.st) != before+1 {
			t.Fatalf("RenameTag = %+v, %v; want go, one sequence value", got, err)
		}
		if names := storetest.FormerTagNames(t, e.path, owner); len(names) != 1 || names["golang"] != golang {
			t.Errorf("former names %v, want golang", names)
		}
		if _, err := e.st.EditItem(ctx, owner, e.captured(t, owner), store.ItemEdit{Tags: &[]string{"golang"}}); err != nil {
			t.Fatalf("EditItem: %v", err)
		}
		if names := storetest.FormerTagNames(t, e.path, owner); len(names) != 0 {
			t.Errorf("former names %v, want golang dropped by the new tag", names)
		}
	})

	t.Run("the same name writes nothing, a taken one is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		goTag, golang := storetest.AddTag(t, e.path, owner, "go"), storetest.AddTag(t, e.path, owner, "golang")
		before := store.SequenceForTest(t, e.st)
		if got, err := e.st.RenameTag(ctx, owner, goTag, "go"); err != nil || got.Name != "go" {
			t.Errorf("RenameTag to its name = %+v, %v", got, err)
		}
		if _, err := e.st.RenameTag(ctx, owner, golang, "go"); !errors.Is(err, store.ErrNameTaken) {
			t.Errorf("RenameTag to go: %v, want ErrNameTaken", err)
		}
		if after := store.SequenceForTest(t, e.st); after != before {
			t.Errorf("sequence %d → %d, want nothing written", before, after)
		}
	})

	t.Run("the unique index behind the check answers name taken", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		golang := storetest.AddTag(t, e.path, owner, "golang")
		// A rival written in the same statement: what the check made in the transaction leaves no
		// other way to reach.
		storetest.ExecWithoutSequence(t, e.path, `CREATE TRIGGER rival BEFORE UPDATE OF name ON tags WHEN NEW.name = 'go'
			BEGIN INSERT INTO tags (user_id, name, updated_at, change_seq) VALUES (NEW.user_id, 'go', NEW.updated_at, NEW.change_seq); END`)
		if _, err := e.st.RenameTag(ctx, owner, golang, "go"); !errors.Is(err, store.ErrNameTaken) {
			t.Errorf("RenameTag: %v, want ErrNameTaken", err)
		}
	})

	t.Run("an unknown, merged or another user's tag is not found", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		golang, goTag, theirs := storetest.AddTag(t, e.path, owner, "golang"), storetest.AddTag(t, e.path, owner, "go"),
			storetest.AddTag(t, e.path, e.users[1], "rust")
		storetest.MergeTag(t, e.path, owner, golang, goTag, e.clock.Now())
		for _, id := range []int64{99999, golang, theirs} {
			if _, err := e.st.RenameTag(ctx, owner, id, "autre"); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("RenameTag(%d): %v, want ErrNotFound", id, err)
			}
		}
	})
}

func TestMergeTagStore(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("items move once, former names follow, the tombstone comes last", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		golang, both := e.carried(t, owner, "golang", false)
		goTag := storetest.AddTag(t, e.path, owner, "go")
		storetest.AttachTag(t, e.path, owner, both, goTag)
		alone := e.carrying(t, owner, golang, true)
		storetest.AddFormerTagName(t, e.path, owner, "lang-go", golang, e.clock.Now())
		merged, err := e.st.MergeTag(ctx, owner, golang, goTag)
		if err != nil || merged.MovedItems != 2 || merged.Reunited != 1 || merged.Target.ID != goTag || merged.Target.ItemCount != 2 {
			t.Fatalf("MergeTag = %+v, %v; want 2 moved, 1 reunited, go counted 2", merged, err)
		}
		var highest int64
		for _, id := range []string{both, alone} {
			it := e.item(t, owner, id)
			if len(it.TagIDs) != 1 || it.TagIDs[0] != goTag {
				t.Errorf("item %s carries %v, want go once", id, it.TagIDs)
			}
			highest = max(highest, it.ChangeSeq)
		}
		if names := storetest.FormerTagNames(t, e.path, owner); len(names) != 2 || names["golang"] != goTag || names["lang-go"] != goTag {
			t.Errorf("former names %v, want golang and lang-go to go", names)
		}
		for _, row := range store.TagRowsForTest(t, e.st, owner) {
			if row.ID == golang && (!row.Deleted || row.Name != "-" || row.ChangeSeq <= highest) {
				t.Errorf("tombstone %+v, want deleted, named -, after the items (%d)", row, highest)
			}
		}
	})

	t.Run("the refusals come in their order and write nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		owner := e.users[0]
		goTag, rustlang, rust := storetest.AddTag(t, e.path, owner, "go"), storetest.AddTag(t, e.path, owner, "rustlang"),
			storetest.AddTag(t, e.path, owner, "rust")
		theirs := storetest.AddTag(t, e.path, e.users[1], "jardin")
		storetest.MergeTag(t, e.path, owner, rustlang, rust, e.clock.Now())
		before := store.SequenceForTest(t, e.st)
		for _, c := range []struct {
			id, target int64
			want       error
		}{
			{99999, 99999, store.ErrNotFound},
			{theirs, goTag, store.ErrNotFound},
			{rustlang, goTag, store.ErrNotFound},
			{goTag, goTag, store.ErrInvalidMergeTarget},
			{goTag, 99999, store.ErrUnknownTag},
			{goTag, rustlang, store.ErrUnknownTag},
			{goTag, theirs, store.ErrUnknownTag},
		} {
			if _, err := e.st.MergeTag(ctx, owner, c.id, c.target); !errors.Is(err, c.want) {
				t.Errorf("merge %d into %d: %v, want %v", c.id, c.target, err, c.want)
			}
		}
		if got, err := e.st.MergeTag(ctx, owner, rustlang, rust); err != nil || !got.AlreadyMerged || got.Target.ID != rust {
			t.Errorf("replay = %+v, %v; want rust, already merged", got, err)
		}
		if after := store.SequenceForTest(t, e.st); after != before {
			t.Errorf("sequence %d → %d, want nothing written", before, after)
		}
	})
}
