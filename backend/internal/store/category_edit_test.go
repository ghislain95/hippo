package store_test

import (
	"context"
	"errors"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check what the API does not show of the writes of a category
// (manage-categories design D3 to D7): its normalised name, the sequence values, the columns left
// alone, the safety net of the unique index. The scenarios are in internal/httpapi.

// updateCategory runs UpdateCategory for the owner a minute after the previous write.
func (e *editEnv) updateCategory(t *testing.T, id int64, edit store.CategoryEdit) (store.SyncCategory, error) {
	t.Helper()
	e.clock.Advance(time.Minute)
	return e.st.UpdateCategory(context.Background(), e.owner, id, edit)
}

// mustUpdate is updateCategory, failing the test on an error.
func (e *editEnv) mustUpdate(t *testing.T, id int64, edit store.CategoryEdit) store.SyncCategory {
	t.Helper()
	updated, err := e.updateCategory(t, id, edit)
	if err != nil {
		t.Fatalf("UpdateCategory: %v", err)
	}
	return updated
}

// categoryRow is the stored row of the owner's category id, deleted or not.
func (e *editEnv) categoryRow(t *testing.T, id int64) store.CategoryRowForTest {
	t.Helper()
	for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
		if row.ID == id {
			return row
		}
	}
	t.Fatalf("no category %d", id)
	return store.CategoryRowForTest{}
}

// wantKeys fails unless every live category of the owner has the normalised name of its name, and
// none a null one: a missing one would switch the unique index off in silence.
func (e *editEnv) wantKeys(t *testing.T) {
	t.Helper()
	keys, nulls := store.CategoryKeysForTest(t, e.st, e.owner)
	if nulls != 0 {
		t.Errorf("%d categories without a normalised name", nulls)
	}
	for _, row := range store.CategoryRowsForTest(t, e.st, e.owner) {
		if !row.Deleted && keys[row.ID] != naming.CategoryKey(row.Name) {
			t.Errorf("category %d %q has the key %q", row.ID, row.Name, keys[row.ID])
		}
	}
}

// wantUnwritten runs do, which must fail with want, and checks that it wrote no category nor
// advanced the sequence.
func (e *editEnv) wantUnwritten(t *testing.T, want error, do func() error) {
	t.Helper()
	rows, sequence := storetest.CategoryRows(t, e.path), store.SequenceForTest(t, e.st)
	if err := do(); !errors.Is(err, want) {
		t.Errorf("err = %v, want %v", err, want)
	}
	if after := storetest.CategoryRows(t, e.path); !slices.Equal(after, rows) {
		t.Errorf("the categories changed:\nbefore %v\nafter  %v", rows, after)
	}
	if after := store.SequenceForTest(t, e.st); after != sequence {
		t.Errorf("sequence %d → %d, want unchanged", sequence, after)
	}
}

func TestListCategories(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("live categories of the user, in creation order, as a sync reads them", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive")
		e.mustMerge(t, ids[0], ids[1])
		listed, err := e.st.ListCategories(ctx, e.owner)
		if err != nil || len(listed) != len(formerTree)+1 {
			t.Fatalf("ListCategories = %d, %v; want the starting tree and one more", len(listed), err)
		}
		if !slices.IsSortedFunc(listed, func(a, b store.SyncCategory) int { return int(a.ID - b.ID) }) {
			t.Error("the categories are not in creation order")
		}
		page, err := e.st.ReadSync(ctx, e.owner, store.SyncWindow{Full: true, Limit: 1000})
		if err != nil {
			t.Fatal(err)
		}
		synced := page.Categories
		slices.SortFunc(synced, func(a, b store.SyncCategory) int { return int(a.ID - b.ID) })
		if !reflect.DeepEqual(listed, synced) {
			t.Errorf("listed %+v\nsynced %+v", listed, synced)
		}
	})

	t.Run("a user without categories lists an empty slice", func(t *testing.T) {
		e := newEditEnv(t)
		listed, err := e.st.ListCategories(ctx, "01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ")
		if err != nil || listed == nil || len(listed) != 0 {
			t.Errorf("ListCategories = %v, %v; want an empty slice", listed, err)
		}
	})
}

func TestCreateCategory(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("writes the normalised name, the dates and one change_seq", func(t *testing.T) {
		e := newEditEnv(t)
		dev, sequence := e.categoryID(t, "Dev"), store.SequenceForTest(t, e.st)
		created, err := e.st.CreateCategory(ctx, e.owner, store.NewCategory{Name: "Été  Photo", ParentID: &dev, Description: ptr("d"), Color: ptr("#AA0000")})
		if err != nil {
			t.Fatal(err)
		}
		row := e.categoryRow(t, created.ID)
		if row.Name != "Été  Photo" || row.Status != "active" || row.ProposalReason != nil || row.ChangeSeq != sequence+1 ||
			store.SequenceForTest(t, e.st) != sequence+1 || created.ChangeSeq != sequence+1 || !created.CreatedAt.Equal(e.clock.Now()) ||
			!created.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("row %+v, created %+v; want active, one change_seq after %d, dated now", row, created, sequence)
		}
		if keys, _ := store.CategoryKeysForTest(t, e.st, e.owner); keys[created.ID] != "ete photo" {
			t.Errorf("name_key = %q, want ete photo", keys[created.ID])
		}
		e.wantKeys(t)
	})

	t.Run("a refusal writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		java, theirs := e.categoryID(t, "Java & Spring"), int64(0)
		e.sub(t, java, "Spring Boot", "proposed")
		categories, err := e.st.Categories(ctx, e.other)
		if err != nil {
			t.Fatal(err)
		}
		theirs = categories[0].ID
		for _, c := range []struct {
			what string
			in   store.NewCategory
			want error
		}{
			{"unknown parent", store.NewCategory{Name: "Photo", ParentID: ptr(int64(999999))}, store.ErrUnknownCategory},
			{"another user's parent", store.NewCategory{Name: "Photo", ParentID: &theirs}, store.ErrUnknownCategory},
			{"name taken", store.NewCategory{Name: "CUISINE"}, store.ErrNameTaken},
			{"name taken on the third level", store.NewCategory{Name: "spring boot", ParentID: &java}, store.ErrNameTaken},
		} {
			t.Run(c.what, func(t *testing.T) {
				e.wantUnwritten(t, c.want, func() error { _, err := e.st.CreateCategory(ctx, e.owner, c.in); return err })
			})
		}
	})

	t.Run("the unique index is a taken name, its message kept out of the error", func(t *testing.T) {
		e := newEditEnv(t)
		storetest.RivalCategory(t, e.path, e.owner, "Photo")
		e.wantUnwritten(t, store.ErrNameTaken, func() error {
			_, err := e.st.CreateCategory(ctx, e.owner, store.NewCategory{Name: "Photo"})
			if err != nil && strings.Contains(err.Error(), "Photo") {
				t.Errorf("err = %v, quotes the name", err)
			}
			return err
		})
	})
}

func TestUpdateCategory(t *testing.T) {
	t.Parallel()
	t.Run("every member is one write, the normalised name included", func(t *testing.T) {
		e := newEditEnv(t)
		cloud, dev := e.categoryID(t, "Cloud"), e.categoryID(t, "Dev")
		before, sequence := e.categoryRow(t, cloud), store.SequenceForTest(t, e.st)
		updated := e.mustUpdate(t, cloud, store.CategoryEdit{
			Name: ptr("Nuagé"), ParentID: set(dev), Description: set("d"), Color: set("#AA0000"), Icon: set("cloud"), Accept: true,
		})
		if updated.ChangeSeq != sequence+1 || store.SequenceForTest(t, e.st) != sequence+1 || !updated.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("updated %+v; want one change_seq after %d, dated now", updated, sequence)
		}
		want := before
		want.Name, want.ParentID, want.Description, want.Color, want.Icon = "Nuagé", &dev, ptr("d"), ptr("#AA0000"), ptr("cloud")
		want.ChangeSeq, want.UpdatedAt = sequence+1, e.clock.Now().UTC().Format(store.TimeLayout)
		if after := e.categoryRow(t, cloud); !reflect.DeepEqual(after, want) {
			t.Errorf("row = %+v, want %+v", after, want)
		}
		if keys, _ := store.CategoryKeysForTest(t, e.st, e.owner); keys[cloud] != "nuage" {
			t.Errorf("name_key = %q, want nuage", keys[cloud])
		}
		e.wantKeys(t)
	})

	t.Run("an edit that changes nothing writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		cuisine, cloud := e.categoryID(t, "Cuisine"), e.categoryID(t, "Cloud")
		description := *e.categoryRow(t, cuisine).Description
		infra := e.categoryID(t, "Infra & DevOps")
		for what, edit := range map[string]store.CategoryEdit{
			"every current value": {
				Name: ptr("Cuisine"), ParentID: cleared[int64](), Description: set(description), Color: set(startingColor(t, "Cuisine")), Accept: true,
			},
			"nothing": {},
		} {
			t.Run(what, func(t *testing.T) {
				e.wantUnwritten(t, nil, func() error { _, err := e.updateCategory(t, cuisine, edit); return err })
			})
		}
		e.wantUnwritten(t, nil, func() error {
			_, err := e.updateCategory(t, cloud, store.CategoryEdit{ParentID: set(infra), Description: cleared[string](), Color: cleared[string]()})
			return err
		})
	})

	t.Run("edge spaces of the stored name and description are no change", func(t *testing.T) {
		e := newEditEnv(t)
		id := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: " Photo ", Description: ptr("  Images.\n"), Status: "proposed"})
		blank := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Vide fictive", Description: ptr("  "), Status: "proposed"})
		e.wantUnwritten(t, nil, func() error {
			_, err := e.updateCategory(t, id, store.CategoryEdit{Name: ptr("Photo"), Description: set("Images.")})
			return err
		})
		e.wantUnwritten(t, nil, func() error {
			_, err := e.updateCategory(t, blank, store.CategoryEdit{Description: cleared[string]()})
			return err
		})
		// Another member then leaves both as they are stored.
		e.mustUpdate(t, id, store.CategoryEdit{Name: ptr("Photo"), Color: set("#AA0000")})
		if row := e.categoryRow(t, id); row.Name != " Photo " || *row.Description != "  Images.\n" || row.Status != "proposed" {
			t.Errorf("row = %+v, want its name and description as stored, proposed", row)
		}
	})

	t.Run("an upper-case correction is no collision", func(t *testing.T) {
		e := newEditEnv(t)
		id := e.categoryID(t, "Cuisine")
		if updated := e.mustUpdate(t, id, store.CategoryEdit{Name: ptr("CUISINE")}); updated.Name != "CUISINE" {
			t.Errorf("name = %q", updated.Name)
		}
		e.wantKeys(t)
	})

	t.Run("an unchanged parent is not checked", func(t *testing.T) {
		e := newEditEnv(t)
		lille, voyages := e.categoryID(t, "Lille"), e.categoryID(t, "Voyages & sorties")
		storetest.DeleteCategory(t, e.path, e.owner, voyages) // only a fixture deletes a root that holds one
		updated := e.mustUpdate(t, lille, store.CategoryEdit{ParentID: set(voyages), Color: set("#AA0000")})
		if updated.ParentID == nil || *updated.ParentID != voyages {
			t.Errorf("parent = %v, want unchanged", updated.ParentID)
		}
	})

	t.Run("a refusal writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		cuisine, dev, java := e.categoryID(t, "Cuisine"), e.categoryID(t, "Dev"), e.categoryID(t, "Java & Spring")
		boot := e.sub(t, java, "Spring Boot", "active")
		gone := e.newCategories(t, "Supprimée fictive")[0]
		e.mustDelete(t, gone)
		for _, c := range []struct {
			what string
			id   int64
			edit store.CategoryEdit
			want error
		}{
			{"unknown", 999999, store.CategoryEdit{Name: ptr("Photo")}, store.ErrNotFound},
			{"deleted", gone, store.CategoryEdit{Name: ptr("Photo")}, store.ErrNotFound},
			{"unknown parent", cuisine, store.CategoryEdit{ParentID: set(int64(999999))}, store.ErrUnknownCategory},
			{"deleted parent", cuisine, store.CategoryEdit{ParentID: set(gone)}, store.ErrUnknownCategory},
			{"itself as parent", cuisine, store.CategoryEdit{ParentID: set(cuisine)}, store.ErrCategoryLoop},
			{"its own subcategory as parent", dev, store.CategoryEdit{ParentID: set(java)}, store.ErrCategoryLoop},
			{"a category two levels below as parent", dev, store.CategoryEdit{ParentID: set(boot)}, store.ErrCategoryLoop},
			{"a name taken in a loop", dev, store.CategoryEdit{ParentID: set(boot), Name: ptr("Cuisine")}, store.ErrCategoryLoop},
			{"name taken", cuisine, store.CategoryEdit{Name: ptr("plantes")}, store.ErrNameTaken},
			{"a taken name refuses every member", cuisine, store.CategoryEdit{Name: ptr("plantes"), Color: set("#AA0000")}, store.ErrNameTaken},
		} {
			t.Run(c.what, func(t *testing.T) {
				e.wantUnwritten(t, c.want, func() error { _, err := e.updateCategory(t, c.id, c.edit); return err })
			})
		}
		e.wantUnwritten(t, store.ErrNotFound, func() error {
			_, err := e.st.UpdateCategory(context.Background(), e.other, cuisine, store.CategoryEdit{Name: ptr("Photo")})
			return err
		})
	})

	t.Run("two crossed moves at once: one is refused, no loop is made", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive")
		for range 10 { // from two roots each time, for more than one interleaving
			errs := make([]error, 2)
			var wg sync.WaitGroup
			for i := range ids {
				wg.Go(func() {
					_, errs[i] = e.st.UpdateCategory(context.Background(), e.owner, ids[i], store.CategoryEdit{ParentID: set(ids[1-i])})
				})
			}
			wg.Wait()
			done := slices.Index(errs, nil)
			if done < 0 || !errors.Is(errs[1-done], store.ErrCategoryLoop) {
				t.Fatalf("errors = %v, want one move done and the other refused as a loop", errs)
			}
			tree := store.ReadCategoryTreeForTest(t, e.st, e.owner)
			for _, id := range ids {
				if root, found := tree.RootOf(id); !found || root != ids[1-done] {
					t.Fatalf("root of %d = %d, %v; want %d", id, root, found, ids[1-done])
				}
			}
			e.mustUpdate(t, ids[done], store.CategoryEdit{ParentID: cleared[int64]()})
		}
	})

	t.Run("the unique index is a taken name, its message kept out of the error", func(t *testing.T) {
		e := newEditEnv(t)
		cuisine := e.categoryID(t, "Cuisine")
		storetest.RivalCategory(t, e.path, e.owner, "Photo")
		e.wantUnwritten(t, store.ErrNameTaken, func() error {
			_, err := e.updateCategory(t, cuisine, store.CategoryEdit{Name: ptr("Photo")})
			if err != nil && strings.Contains(err.Error(), "Photo") {
				t.Errorf("err = %v, quotes the name", err)
			}
			return err
		})
	})

	t.Run("a recoloured root writes its inheriting subcategories after it, by id", func(t *testing.T) {
		e := newEditEnv(t)
		root := e.newCategories(t, "Racine fictive")[0]
		add := func(name string) int64 {
			return storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: name, ParentID: &root, Status: "proposed", Description: ptr("d")})
		}
		first, coloured, second, gone := add("Une"), add("Deux"), add("Trois"), add("Quatre")
		storetest.SetCategoryColor(t, e.path, e.owner, coloured, ptr("#AA0000"))
		e.mustDelete(t, gone)
		rows := map[int64]store.CategoryRowForTest{}
		for _, id := range []int64{first, coloured, second, gone} {
			rows[id] = e.categoryRow(t, id)
		}
		sequence := store.SequenceForTest(t, e.st)
		e.mustUpdate(t, root, store.CategoryEdit{Color: set("#3A7D44")})
		if got := e.categoryRow(t, root).ChangeSeq; got != sequence+1 {
			t.Errorf("the root has change_seq %d, want %d", got, sequence+1)
		}
		date := e.clock.Now().UTC().Format(store.TimeLayout)
		for i, id := range []int64{first, second} {
			want := rows[id]
			want.ChangeSeq, want.UpdatedAt = sequence+2+int64(i), date
			if got := e.categoryRow(t, id); !reflect.DeepEqual(got, want) {
				t.Errorf("subcategory = %+v, want %+v", got, want)
			}
		}
		for _, id := range []int64{coloured, gone} {
			if got := e.categoryRow(t, id); !reflect.DeepEqual(got, rows[id]) {
				t.Errorf("category = %+v, want %+v unchanged", got, rows[id])
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence+3 {
			t.Errorf("sequence = %d, want %d", got, sequence+3)
		}

		// Renaming it, or giving it the same colour again, writes the root alone.
		sequence = store.SequenceForTest(t, e.st)
		e.mustUpdate(t, root, store.CategoryEdit{Name: ptr("Autre racine"), Color: set("#3A7D44")})
		if got := store.SequenceForTest(t, e.st); got != sequence+1 {
			t.Errorf("sequence = %d, want %d: the root alone", got, sequence+1)
		}
	})
}

func TestDeleteCategory(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("writes a tombstone without content, with one change_seq", func(t *testing.T) {
		e := newEditEnv(t)
		dev := e.categoryID(t, "Dev")
		id := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{
			Name: "Photo", ParentID: &dev, Description: ptr("d"), ProposalReason: ptr("r"), Status: "proposed",
		})
		storetest.SetCategoryColor(t, e.path, e.owner, id, ptr("#AA0000"))
		want, sequence := e.categoryRow(t, id), store.SequenceForTest(t, e.st)
		e.clock.Advance(time.Minute)
		if deleted, err := e.st.DeleteCategory(ctx, e.owner, id); err != nil || !deleted {
			t.Fatalf("DeleteCategory = %v, %v; want deleted", deleted, err)
		}
		date := e.clock.Now().UTC().Format(store.TimeLayout)
		want.Name, want.Description, want.ProposalReason, want.Color = "", nil, nil, nil
		want.Deleted, want.UpdatedAt, want.ChangeSeq = true, date, sequence+1
		if got := e.categoryRow(t, id); !reflect.DeepEqual(got, want) {
			t.Errorf("tombstone = %+v, want %+v", got, want)
		}
		if keys, nulls := store.CategoryKeysForTest(t, e.st, e.owner); keys[id] != "" || nulls != 0 {
			t.Errorf("name_key = %q, %d null; want an empty one, none null", keys[id], nulls)
		}
		if got := store.SequenceForTest(t, e.st); got != sequence+1 {
			t.Errorf("sequence = %d, want %d", got, sequence+1)
		}
	})

	// Requirement « A category has an icon of its own or the nearest one above » of category-icons.
	t.Run("A deleted or merged category keeps no icon", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive")
		for _, id := range ids {
			e.mustUpdate(t, id, store.CategoryEdit{Icon: set("book")})
			if icon := e.categoryRow(t, id).Icon; icon == nil || *icon != "book" {
				t.Fatalf("icon of %d = %v, want book", id, icon)
			}
		}
		e.mustDelete(t, ids[0])
		e.mustMerge(t, ids[1], ids[2])
		for _, id := range ids[:2] {
			if row := e.categoryRow(t, id); !row.Deleted || row.Icon != nil {
				t.Errorf("tombstone = %+v, want no icon", row)
			}
		}
		if icon := e.categoryRow(t, ids[2]).Icon; icon == nil || *icon != "book" {
			t.Errorf("icon of the target = %v, want book", icon)
		}
	})

	t.Run("a deleted or merged category keeps no position", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive")
		e.mustArrange(t, store.CategoryArrangement{Orders: []store.CategoryOrder{{IDs: ids}}})
		e.mustDelete(t, ids[0])
		e.mustMerge(t, ids[1], ids[2])
		for _, id := range ids[:2] {
			if row := e.categoryRow(t, id); !row.Deleted || row.Position != nil {
				t.Errorf("tombstone = %+v, want no position", row)
			}
		}
		if position := e.categoryRow(t, ids[2]).Position; position == nil || *position != 3 {
			t.Errorf("position of the target = %v, want 3", position)
		}
	})

	t.Run("a category already deleted or merged writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		ids := e.newCategories(t, "Une fictive", "Deux fictive", "Trois fictive")
		e.mustDelete(t, ids[0])
		e.mustMerge(t, ids[1], ids[2])
		for _, id := range ids[:2] {
			e.wantUnwritten(t, nil, func() error {
				deleted, err := e.st.DeleteCategory(ctx, e.owner, id)
				if deleted {
					t.Errorf("category %d was deleted again", id)
				}
				return err
			})
		}
		// The redirection of the merged one is still followed.
		if target, found := store.FinalTargetForTest(t, e.st, e.owner, ids[1]); !found || target != ids[2] {
			t.Errorf("final target = %d, %v; want %d", target, found, ids[2])
		}
	})

	t.Run("a refusal writes nothing", func(t *testing.T) {
		e := newEditEnv(t)
		plantes, dev := e.categoryID(t, "Plantes"), e.categoryID(t, "Dev")
		item := e.link(t, e.owner)
		e.mustEdit(t, item.ID, store.ItemEdit{CategoryID: set(plantes)})
		for _, c := range []struct {
			what, userID string
			id           int64
			want         error
		}{
			{"an item", e.owner, plantes, store.ErrCategoryNotEmpty},
			{"a subcategory", e.owner, dev, store.ErrCategoryNotEmpty},
			{"unknown", e.owner, 999999, store.ErrNotFound},
			{"another user's", e.other, e.categoryID(t, "Cuisine"), store.ErrNotFound},
		} {
			t.Run(c.what, func(t *testing.T) {
				e.wantUnwritten(t, c.want, func() error { _, err := e.st.DeleteCategory(ctx, c.userID, c.id); return err })
			})
		}
	})

	t.Run("another user's item does not keep the category", func(t *testing.T) {
		// items.category_id references the id alone: no store function writes such an item.
		e := newEditEnv(t)
		plantes := e.categoryID(t, "Plantes")
		theirs := e.link(t, e.other)
		storetest.SetItemCategory(t, e.path, e.other, theirs.ID, &plantes)
		if _, err := e.st.DeleteCategory(ctx, e.owner, plantes); err != nil {
			t.Errorf("DeleteCategory: %v", err)
		}
	})
}
