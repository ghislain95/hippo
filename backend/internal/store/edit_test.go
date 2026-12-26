package store_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// editEnv is a store with a clock and two users, for the tests of EditItem (edit-and-delete
// design D2).
type editEnv struct {
	st           *store.Store
	path         string
	clock        *testClock
	owner, other string
	n            int
}

func newEditEnv(t *testing.T) *editEnv {
	t.Helper()
	clock := newClock()
	st, path, owner, other := openWithOwnerAndOther(t, clock)
	return &editEnv{st: st, path: path, clock: clock, owner: owner, other: other}
}

// link captures a link of userID at a URL of its own and returns the item.
func (e *editEnv) link(t *testing.T, userID string) store.Item {
	t.Helper()
	e.n++
	item, _ := capture(t, e.st, userID, link(fmt.Sprintf("https://example.com/e/%d", e.n)), nil)
	return item
}

// edit runs EditItem for the owner a minute after the previous write.
func (e *editEnv) edit(t *testing.T, itemID string, edit store.ItemEdit) (store.Item, error) {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.st.EditItem(context.Background(), e.owner, itemID, edit)
}

// mustEdit is edit, failing the test on an error.
func (e *editEnv) mustEdit(t *testing.T, itemID string, edit store.ItemEdit) store.Item {
	t.Helper()
	item, err := e.edit(t, itemID, edit)
	if err != nil {
		t.Fatalf("EditItem: %v", err)
	}
	return item
}

func (e *editEnv) item(t *testing.T, userID, itemID string) store.Item {
	t.Helper()
	item, err := e.st.Item(context.Background(), userID, itemID)
	if err != nil {
		t.Fatalf("Item: %v", err)
	}
	return item
}

// categoryID is the id of the owner's category name.
func (e *editEnv) categoryID(t *testing.T, name string) int64 {
	t.Helper()
	categories, err := e.st.Categories(context.Background(), e.owner)
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range categories {
		if c.Name == name {
			return c.ID
		}
	}
	t.Fatalf("no category %s", name)
	return 0
}

// set is a Change that sets value.
func set[T any](value T) store.Change[T] { return store.Change[T]{Set: true, Value: &value} }

// cleared is a Change that clears the member.
func cleared[T any]() store.Change[T] { return store.Change[T]{Set: true} }

// sameWrite fails unless after has the change_seq and updated_at of before.
func sameWrite(t *testing.T, before, after store.Item) {
	t.Helper()
	if after.ChangeSeq != before.ChangeSeq || !after.UpdatedAt.Equal(before.UpdatedAt) {
		t.Errorf("change_seq, updated_at = %d, %v; want %d, %v unchanged", after.ChangeSeq, after.UpdatedAt, before.ChangeSeq, before.UpdatedAt)
	}
}

// titleOf is a ProvisionalTitle that records its call and answers "<kind>:<note>".
func titleOf(called *int) func(kind string, note *string, createdAt time.Time) (string, bool) {
	return func(kind string, note *string, _ time.Time) (string, bool) {
		*called++
		if kind == "link" {
			return "", false
		}
		text := "-"
		if note != nil {
			text = *note
		}
		return kind + ":" + text, true
	}
}

func TestEditItem(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("refuses an unknown or deleted content type and writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		wine := e.link(t, e.owner)
		storetest.AddProposedType(t, e.path, e.owner, wine.ID, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
		storetest.DeleteContentType(t, e.path, "wine")
		for _, key := range []string{"podcast", "wine"} {
			_, err := e.edit(t, item.ID, store.ItemEdit{ContentType: &key, IsPinned: ptr(true)})
			if !errors.Is(err, store.ErrUnknownContentType) {
				t.Errorf("%s: err = %v, want ErrUnknownContentType", key, err)
			}
		}
		sameWrite(t, item, e.item(t, e.owner, item.ID))
	})

	t.Run("refuses an unknown, deleted or another user's category", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		deleted := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Ancienne", Status: "active"})
		storetest.DeleteCategory(t, e.path, e.owner, deleted)
		others, err := e.st.Categories(ctx, e.other)
		if err != nil || len(others) == 0 {
			t.Fatalf("Categories of the other user = %v, %v", others, err)
		}
		for what, id := range map[string]int64{"unknown": 999999, "deleted": deleted, "another user's": others[0].ID} {
			_, err := e.edit(t, item.ID, store.ItemEdit{CategoryID: set(id)})
			if !errors.Is(err, store.ErrUnknownCategory) {
				t.Errorf("%s category: err = %v, want ErrUnknownCategory", what, err)
			}
		}
		if got := e.item(t, e.owner, item.ID); got.CategoryID != nil {
			t.Errorf("category_id = %v, want nil", *got.CategoryID)
		}
	})

	t.Run("accepts a proposed category and a proposed type without accepting them", func(t *testing.T) {
		e := newEditEnv(t)
		item, carrier := e.link(t, e.owner), e.link(t, e.owner)
		storetest.AddProposedType(t, e.path, e.owner, carrier.ID, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
		proposed := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Œnologie", Status: "proposed"})
		got := e.mustEdit(t, item.ID, store.ItemEdit{ContentType: ptr("wine"), CategoryID: set(proposed)})
		if got.TypeKey == nil || *got.TypeKey != "wine" || got.CategoryID == nil || *got.CategoryID != proposed {
			t.Errorf("type %v, category %v; want wine and %d", got.TypeKey, got.CategoryID, proposed)
		}
		categories, err := e.st.Categories(ctx, e.owner)
		if err != nil {
			t.Fatal(err)
		}
		for _, c := range categories {
			if c.ID == proposed && c.Status != "proposed" {
				t.Errorf("category status = %s, want proposed", c.Status)
			}
		}
		types, err := e.st.ContentTypes(ctx)
		if err != nil {
			t.Fatal(err)
		}
		for _, ct := range types {
			if ct.Key == "wine" && ct.Status != "proposed" {
				t.Errorf("type status = %s, want proposed", ct.Status)
			}
		}
	})

	t.Run("records a correction only on a real change, once, in order", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		dev, cuisine := e.categoryID(t, "Dev"), e.categoryID(t, "Cuisine")
		storetest.SetItemCategory(t, e.path, e.owner, item.ID, &dev)
		storetest.SetItemType(t, e.path, e.owner, item.ID, "tip")
		before := e.item(t, e.owner, item.ID)

		same := e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(dev), ContentType: ptr("tip"), Tags: &[]string{}})
		if len(same.UserEdited) != 0 {
			t.Errorf("user_edited after the current values = %v, want empty", same.UserEdited)
		}
		sameWrite(t, before, same)

		e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(cuisine)})
		e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: cleared[int64](), Tags: &[]string{"go"}})
		got := e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(dev), ContentType: ptr("tutorial")})
		want := []string{"category", "tags", "content_type"}
		if !slices.Equal(got.UserEdited, want) {
			t.Errorf("user_edited = %v, want %v", got.UserEdited, want)
		}
	})

	t.Run("compares tags as a set and creates the missing ones only on a change", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		goTag, testingTag := storetest.AddTag(t, e.path, e.owner, "go"), storetest.AddTag(t, e.path, e.owner, "testing")
		storetest.AttachTag(t, e.path, e.owner, item.ID, testingTag)
		storetest.AttachTag(t, e.path, e.owner, item.ID, goTag)
		before := e.item(t, e.owner, item.ID)

		same := e.mustEdit(t, item.ID, store.ItemEdit{Tags: &[]string{"testing", "go"}})
		sameWrite(t, before, same)
		if len(same.UserEdited) != 0 {
			t.Errorf("user_edited = %v, want empty", same.UserEdited)
		}

		got := e.mustEdit(t, item.ID, store.ItemEdit{Tags: &[]string{"go", "spring-boot"}})
		tags := storetest.TagIDs(t, e.path, e.owner)
		want := []int64{goTag, tags["spring-boot"]}
		slices.Sort(want)
		if tags["spring-boot"] == 0 || !slices.Equal(got.TagIDs, want) || !slices.Equal(got.UserEdited, []string{"tags"}) {
			t.Errorf("tags %v, user_edited %v; want %v and [tags]", got.TagIDs, got.UserEdited, want)
		}

		got = e.mustEdit(t, item.ID, store.ItemEdit{Tags: &[]string{}})
		if len(got.TagIDs) != 0 {
			t.Errorf("tags after [] = %v, want none", got.TagIDs)
		}
	})

	t.Run("a body that changes nothing writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		storetest.SetPinned(t, e.path, e.owner, item.ID, true)
		storetest.SetAnnotations(t, e.path, e.owner, item.ID, ptr("déjà lu"))
		before := e.item(t, e.owner, item.ID)
		got := e.mustEdit(t, item.ID, store.ItemEdit{
			IsPinned: ptr(true), Annotations: set("déjà lu"), UserNote: cleared[string](), IsPrivate: ptr(false),
		})
		sameWrite(t, before, got)
	})

	t.Run("one write advances the sequence once and sets every member", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		before, err := e.st.SyncState(ctx)
		if err != nil {
			t.Fatal(err)
		}
		got := e.mustEdit(t, item.ID, store.ItemEdit{
			IsPinned: ptr(true), Annotations: set("voir la section 3"), UserNote: set("pour le projet X"), IsPrivate: ptr(true),
		})
		if !got.IsPinned || got.Annotations == nil || *got.Annotations != "voir la section 3" ||
			got.UserNote == nil || *got.UserNote != "pour le projet X" || !got.IsPrivate {
			t.Errorf("item = %+v, want every member applied", got)
		}
		if got.ChangeSeq != before.Sequence+1 || !got.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("change_seq %d, updated_at %v; want %d, %v", got.ChangeSeq, got.UpdatedAt, before.Sequence+1, e.clock.Now())
		}
		cleared := e.mustEdit(t, item.ID, store.ItemEdit{Annotations: cleared[string](), UserNote: cleared[string]()})
		if cleared.Annotations != nil || cleared.UserNote != nil {
			t.Errorf("annotations %v, note %v; want both cleared", cleared.Annotations, cleared.UserNote)
		}
	})

	t.Run("all or nothing: a refused member applies nothing and creates no tag", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		_, err := e.edit(t, item.ID, store.ItemEdit{IsPinned: ptr(true), Tags: &[]string{"rust"}, CategoryID: set[int64](999999)})
		if !errors.Is(err, store.ErrUnknownCategory) {
			t.Fatalf("err = %v, want ErrUnknownCategory", err)
		}
		after := e.item(t, e.owner, item.ID)
		sameWrite(t, item, after)
		if after.IsPinned {
			t.Error("the item is pinned, want unchanged")
		}
		if _, ok := storetest.TagIDs(t, e.path, e.owner)["rust"]; ok {
			t.Error("the tag rust was created")
		}
	})

	t.Run("the text of a note cannot be emptied", func(t *testing.T) {
		e := newEditEnv(t)
		n, _ := capture(t, e.st, e.owner, note("Courses"), nil)
		_, err := e.edit(t, n.ID, store.ItemEdit{UserNote: cleared[string]()})
		if !errors.Is(err, store.ErrEmptyNote) {
			t.Errorf("err = %v, want ErrEmptyNote", err)
		}
		sameWrite(t, n, e.item(t, e.owner, n.ID))
	})

	t.Run("the title follows the note only while the item was never analysed", func(t *testing.T) {
		e := newEditEnv(t)
		n, _ := capture(t, e.st, e.owner, note("Courses"), nil)
		calls := 0
		got := e.mustEdit(t, n.ID, store.ItemEdit{UserNote: set("Idées cadeaux"), ProvisionalTitle: titleOf(&calls)})
		if got.Title != "note:Idées cadeaux" {
			t.Errorf("title = %q, want the provisional title of the new note", got.Title)
		}
		l := e.link(t, e.owner)
		got = e.mustEdit(t, l.ID, store.ItemEdit{UserNote: set("Lire ce soir"), ProvisionalTitle: titleOf(&calls)})
		if got.Title != "example.com" {
			t.Errorf("link title = %q, want example.com", got.Title)
		}
		analysed, _ := capture(t, e.st, e.owner, note("Liste"), nil)
		at := time.Date(2026, 10, 28, 2, 0, 0, 0, time.UTC)
		storetest.SetAnalysisState(t, e.path, e.owner, analysed.ID, "analyzed", &at, 1)
		storetest.SetTitle(t, e.path, e.owner, analysed.ID, "Liste de courses de la semaine")
		before := calls
		got = e.mustEdit(t, analysed.ID, store.ItemEdit{UserNote: set("Autre texte"), ProvisionalTitle: titleOf(&calls)})
		if got.Title != "Liste de courses de la semaine" || calls != before {
			t.Errorf("analysed title = %q (%d calls), want the AI's title, no call", got.Title, calls-before)
		}
		// The same note: no title computed.
		before = calls
		e.mustEdit(t, n.ID, store.ItemEdit{UserNote: set("Idées cadeaux"), ProvisionalTitle: titleOf(&calls)})
		if calls != before {
			t.Error("the title was computed for an unchanged note")
		}
	})

	// capture-note design D7: what the note adds leaves with it, in the same write.
	t.Run("a note that changes keeps the addition only when it still says it", func(t *testing.T) {
		e := newEditEnv(t)
		const added = "Fictor déjà testé"
		calls := 0
		says := func(answer bool) func(added, former, note string) bool {
			return func(text, former, note string) bool {
				calls++
				if text != added || former != "à tester" || note != "testé" {
					t.Errorf("asked whether %q, after %q, says %q", note, former, text)
				}
				return answer
			}
		}
		for name, tc := range map[string]struct {
			edit  store.ItemEdit
			kept  bool
			calls int
		}{
			"a note that says it":           {store.ItemEdit{UserNote: set("testé"), SaysAddition: says(true)}, true, 1},
			"a note that no longer says it": {store.ItemEdit{UserNote: set("testé"), SaysAddition: says(false)}, false, 1},
			"nothing to tell it":            {store.ItemEdit{UserNote: set("testé")}, false, 0},
			"no note any more":              {store.ItemEdit{UserNote: cleared[string](), SaysAddition: says(true)}, false, 0},
			"the same note":                 {store.ItemEdit{UserNote: set("à tester"), IsPinned: ptr(true), SaysAddition: says(false)}, true, 0},
			"another member than the note":  {store.ItemEdit{IsPinned: ptr(true), SaysAddition: says(false)}, true, 0},
		} {
			item := e.link(t, e.owner)
			e.mustEdit(t, item.ID, store.ItemEdit{UserNote: set("à tester")})
			storetest.SetNoteTexts(t, e.path, e.owner, item.ID, "le bootcamp", added)
			calls = 0
			got := e.mustEdit(t, item.ID, tc.edit)
			if (got.NoteAdded != nil) != tc.kept || calls != tc.calls {
				t.Errorf("%s: addition %v after %d calls, want it kept %t after %d", name, got.NoteAdded, calls, tc.kept, tc.calls)
			}
			if got.NoteLeftOut == nil || *got.NoteLeftOut != "le bootcamp" {
				t.Errorf("%s: left out %v, want it kept", name, got.NoteLeftOut)
			}
		}
		// Without an addition, nothing is asked.
		item := e.link(t, e.owner)
		calls = 0
		if got := e.mustEdit(t, item.ID, store.ItemEdit{UserNote: set("testé"), SaysAddition: says(true)}); got.NoteAdded != nil || calls != 0 {
			t.Errorf("addition %v after %d calls, want none", got.NoteAdded, calls)
		}
	})

	t.Run("making an item private cancels its queued reanalysis", func(t *testing.T) {
		e := newEditEnv(t)
		item := e.link(t, e.owner)
		if written, err := e.st.WriteExtraction(ctx, e.owner, item.ID, store.Extraction{Mode: "fallback"}); err != nil || !written {
			t.Fatalf("WriteExtraction = %v, %v", written, err)
		}
		storetest.SetFicheJSON(t, e.path, e.owner, item.ID, `{"template":"generic","summary":"x"}`)
		got := e.mustEdit(t, item.ID, store.ItemEdit{IsPrivate: ptr(true)})
		if !got.IsPrivate || got.Status != "analyzed" {
			t.Errorf("private %v, status %s; want private and analyzed", got.IsPrivate, got.Status)
		}
	})

	t.Run("another user's, unknown or deleted item is not found", func(t *testing.T) {
		e := newEditEnv(t)
		other := e.link(t, e.other)
		deleted := e.link(t, e.owner)
		storetest.DeleteItem(t, e.path, e.owner, deleted.ID)
		for _, id := range []string{other.ID, deleted.ID, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8Z"} {
			if _, err := e.edit(t, id, store.ItemEdit{IsPinned: ptr(true)}); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("%s: err = %v, want ErrNotFound", id, err)
			}
		}
		if got := e.item(t, e.other, other.ID); got.IsPinned || got.ChangeSeq != other.ChangeSeq {
			t.Errorf("other user's item pinned %v, change_seq %d; want unchanged", got.IsPinned, got.ChangeSeq)
		}
	})
}
