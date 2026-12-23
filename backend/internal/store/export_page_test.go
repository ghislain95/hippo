package store_test

import (
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// exportAll reads every export page of userID, limit items at a time, and returns the items in
// order and the number of pages read.
func exportAll(t *testing.T, st *store.Store, userID string, limit int) ([]store.ExportItem, int) {
	t.Helper()
	var (
		items []store.ExportItem
		after store.ExportCursor
		pages int
	)
	for {
		page, err := st.ExportPage(context.Background(), userID, after, limit)
		if err != nil {
			t.Fatalf("ExportPage: %v", err)
		}
		pages++
		if len(page.Items) > limit {
			t.Fatalf("page of %d items, want at most %d", len(page.Items), limit)
		}
		items = append(items, page.Items...)
		if page.Next == nil {
			return items, pages
		}
		after = *page.Next
		if pages > 100 {
			t.Fatal("ExportPage never ends")
		}
	}
}

func exportIDs(items []store.ExportItem) []string {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ID)
	}
	return ids
}

func TestExportPage(t *testing.T) {
	t.Parallel()
	t.Run("reads the live items in ascending capture order, by id within a date", func(t *testing.T) {
		e := newListEnv(t)
		a, b, c, d := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		base := time.Date(2026, 11, 1, 8, 0, 0, 0, time.UTC)
		// Out of capture order: d earliest, then a and c at the same instant, then b.
		storetest.SetCreatedAt(t, e.path, e.owner, d, base)
		storetest.SetCreatedAt(t, e.path, e.owner, c, base.Add(time.Hour))
		storetest.SetCreatedAt(t, e.path, e.owner, a, base.Add(time.Hour))
		storetest.SetCreatedAt(t, e.path, e.owner, b, base.Add(2*time.Hour))
		items, _ := exportAll(t, e.st, e.owner, 50)
		want := []string{d, a, c, b}
		if c < a {
			want = []string{d, c, a, b}
		}
		assertIDs(t, "export order", exportIDs(items), want...)
	})

	t.Run("a cursor carries the read across pages", func(t *testing.T) {
		e := newListEnv(t)
		var want []string
		for range 5 {
			want = append(want, e.item(t, e.owner, ""))
		}
		items, pages := exportAll(t, e.st, e.owner, 2)
		assertIDs(t, "items across pages", exportIDs(items), want...)
		if pages != 3 {
			t.Errorf("%d pages read, want 3", pages)
		}
	})

	t.Run("a last page of exactly limit items has no next cursor", func(t *testing.T) {
		e := newListEnv(t)
		e.item(t, e.owner, "")
		e.item(t, e.owner, "")
		items, pages := exportAll(t, e.st, e.owner, 2)
		if len(items) != 2 || pages != 1 {
			t.Errorf("%d items in %d pages, want 2 items in 1 page", len(items), pages)
		}
	})

	t.Run("a user without items gets one empty page", func(t *testing.T) {
		e := newListEnv(t)
		page, err := e.st.ExportPage(context.Background(), e.owner, store.ExportCursor{}, 2)
		if err != nil {
			t.Fatalf("ExportPage: %v", err)
		}
		if len(page.Items) != 0 || page.Next != nil {
			t.Errorf("page = %+v, want no item and no next cursor", page)
		}
	})

	t.Run("deleted items are left out", func(t *testing.T) {
		e := newListEnv(t)
		kept, gone := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.DeleteItem(t, e.path, e.owner, gone)
		items, _ := exportAll(t, e.st, e.owner, 50)
		assertIDs(t, "live items", exportIDs(items), kept)
	})

	t.Run("private items are included", func(t *testing.T) {
		e := newListEnv(t)
		in := link("https://example.com/private")
		in.IsPrivate = true
		private, _ := capture(t, e.st, e.owner, in, nil)
		items, _ := exportAll(t, e.st, e.owner, 50)
		if len(items) != 1 || items[0].ID != private.ID || !items[0].IsPrivate {
			t.Errorf("items = %+v, want the private item flagged private", items)
		}
	})

	t.Run("each item carries its fields, its type key and name, and no extracted content", func(t *testing.T) {
		e := newListEnv(t)
		in := link("https://example.com/recipe")
		in.UserNote = ptr("note marker")
		linked, _ := capture(t, e.st, e.owner, in, nil)
		analyzed := time.Date(2026, 12, 2, 2, 10, 0, 0, time.UTC)
		storetest.SetTitle(t, e.path, e.owner, linked.ID, "Pâtes au citron")
		storetest.SetAnalysisState(t, e.path, e.owner, linked.ID, "analyzed", &analyzed, 0)
		storetest.SetItemType(t, e.path, e.owner, linked.ID, "recipe")
		storetest.SetFicheJSON(t, e.path, e.owner, linked.ID, `{"template":"recipe"}`)
		storetest.SetAnnotations(t, e.path, e.owner, linked.ID, ptr("annotation marker"))
		category := e.category(t, e.owner, "Cuisine", nil)
		storetest.SetItemCategory(t, e.path, e.owner, linked.ID, &category)
		other := e.category(t, e.owner, "Desserts", nil)
		storetest.SetSecondaryCategories(t, e.path, e.owner, linked.ID, other)
		storetest.SetSearchText(t, e.path, e.owner, linked.ID, "search marker")
		waiting, _ := capture(t, e.st, e.owner, note("un texte"), nil)

		items, _ := exportAll(t, e.st, e.owner, 50)
		if len(items) != 2 {
			t.Fatalf("%d items, want 2", len(items))
		}
		got := items[0]
		read, err := e.st.Item(context.Background(), e.owner, linked.ID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		want := store.ExportItem{
			ID: linked.ID, Kind: "link", Title: "Pâtes au citron", URL: ptr("https://example.com/recipe"),
			UserNote: ptr("note marker"), Annotations: ptr("annotation marker"),
			TypeKey: ptr("recipe"), TypeName: ptr("Recette"), CategoryID: &category, SecondaryCategoryIDs: []int64{other}, Tags: []string{},
			CreatedAt: read.CreatedAt, UpdatedAt: read.UpdatedAt, AnalyzedAt: &analyzed,
			FicheJSON: []byte(`{"template":"recipe"}`), Assets: []store.Asset{},
		}
		if !reflect.DeepEqual(got, want) {
			t.Errorf("analysed item =\n%+v\nwant\n%+v", got, want)
		}

		w := items[1]
		if w.ID != waiting.ID || w.Kind != "note" || w.URL != nil || w.TypeKey != nil || w.TypeName != nil ||
			w.AnalyzedAt != nil || w.FicheJSON != nil || w.CategoryID != nil || w.SecondaryCategoryIDs == nil || len(w.SecondaryCategoryIDs) != 0 || w.UserNote == nil || *w.UserNote != "un texte" {
			t.Errorf("waiting note = %+v, want no url, type, analysis date, fiche nor category, and its text", w)
		}
		for _, field := range reflect.VisibleFields(reflect.TypeFor[store.ExportItem]()) {
			if strings.Contains(field.Name, "Content") || strings.Contains(field.Name, "Search") {
				t.Errorf("ExportItem has the field %s, want no extracted content", field.Name)
			}
		}
	})

	t.Run("only live tags are read, by name", func(t *testing.T) {
		e := newListEnv(t)
		item := e.item(t, e.owner, "")
		java, spring, gone := storetest.AddTag(t, e.path, e.owner, "spring-boot"), storetest.AddTag(t, e.path, e.owner, "java"),
			storetest.AddTag(t, e.path, e.owner, "ancien")
		for _, tag := range []int64{java, spring, gone} {
			storetest.AttachTag(t, e.path, e.owner, item, tag)
		}
		storetest.DeleteTag(t, e.path, e.owner, gone)
		items, _ := exportAll(t, e.st, e.owner, 50)
		if want := []string{"java", "spring-boot"}; len(items) != 1 || !slices.Equal(items[0].Tags, want) {
			t.Errorf("tags = %v, want %v", items[0].Tags, want)
		}
	})

	t.Run("the images of the page are read with their items", func(t *testing.T) {
		e := newListEnv(t)
		first, _ := capture(t, e.st, e.owner, image(t, e.st, e.owner, nil), nil)
		e.clock.Advance(time.Minute)
		plain := e.item(t, e.owner, "")
		e.clock.Advance(time.Minute)
		second, _ := capture(t, e.st, e.owner, image(t, e.st, e.owner, nil), nil)
		items, _ := exportAll(t, e.st, e.owner, 2)
		if len(items) != 3 {
			t.Fatalf("%d items, want 3", len(items))
		}
		for i, want := range [][]store.Asset{first.Assets, {}, second.Assets} {
			if !reflect.DeepEqual(items[i].Assets, want) {
				t.Errorf("assets of item %d = %+v, want %+v", i, items[i].Assets, want)
			}
		}
		if items[1].ID != plain {
			t.Errorf("second item %s, want the link %s", items[1].ID, plain)
		}
	})

	t.Run("another user's items, tags and images are never read", func(t *testing.T) {
		e := newListEnv(t)
		own := e.item(t, e.owner, "")
		ownTag := storetest.AddTag(t, e.path, e.owner, "mine")
		storetest.AttachTag(t, e.path, e.owner, own, ownTag)
		for i := range 3 {
			other := e.item(t, e.other, fmt.Sprintf("other marker %d", i))
			tag := storetest.AddTag(t, e.path, e.other, fmt.Sprintf("marker-%d", i))
			storetest.AttachTag(t, e.path, e.other, other, tag)
			capture(t, e.st, e.other, image(t, e.st, e.other, nil), nil)
		}
		items, _ := exportAll(t, e.st, e.owner, 2)
		assertIDs(t, "the owner's items", exportIDs(items), own)
		if !slices.Equal(items[0].Tags, []string{"mine"}) || len(items[0].Assets) != 0 {
			t.Errorf("owner's item = %+v, want only its own tag and no image", items[0])
		}
		others, _ := exportAll(t, e.st, e.other, 2)
		if len(others) != 6 {
			t.Errorf("%d items of the other user, want 6", len(others))
		}
		for _, item := range others {
			if slices.Contains(item.Tags, "mine") {
				t.Errorf("the other user's item %s carries the owner's tag", item.ID)
			}
		}
	})

	t.Run("refuses a limit out of bounds", func(t *testing.T) {
		e := newListEnv(t)
		for _, limit := range []int{0, -1, 101} {
			if _, err := e.st.ExportPage(context.Background(), e.owner, store.ExportCursor{}, limit); err == nil {
				t.Errorf("ExportPage with limit %d: no error", limit)
			}
		}
	})
}
