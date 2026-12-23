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

// listEnv is a store with a clock and two users, for the tests of the library.
type listEnv struct {
	st           *store.Store
	path         string
	clock        *testClock
	owner, other string
	n            int
}

func newListEnv(t *testing.T) *listEnv {
	t.Helper()
	clock := newClock()
	st, path, owner, other := openWithOwnerAndOther(t, clock)
	return &listEnv{st: st, path: path, clock: clock, owner: owner, other: other}
}

// item captures a link of userID a minute after the previous one and gives it title, unless
// empty. It returns its id.
func (e *listEnv) item(t *testing.T, userID, title string) string {
	t.Helper()
	e.n++
	e.clock.Advance(time.Minute)
	item, _ := capture(t, e.st, userID, link(fmt.Sprintf("https://example.com/l/%d", e.n)), nil)
	if title != "" {
		storetest.SetTitle(t, e.path, userID, item.ID, title)
	}
	return item.ID
}

// list returns the ids of the page of userID for q, reading 100 entries when q has no limit.
func (e *listEnv) list(t *testing.T, userID string, q store.ListQuery) []string {
	t.Helper()
	items := e.items(t, userID, q)
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ID)
	}
	return ids
}

func (e *listEnv) items(t *testing.T, userID string, q store.ListQuery) []store.Item {
	t.Helper()
	if q.Limit == 0 {
		q.Limit = 100
	}
	items, err := e.st.ListItems(context.Background(), userID, q)
	if err != nil {
		t.Fatalf("ListItems: %v", err)
	}
	return items
}

// category adds a category of userID named name, suffixed so that it never collides with a
// starting category of the user.
func (e *listEnv) category(t *testing.T, userID, name string, parentID *int64) int64 {
	t.Helper()
	return storetest.AddCategory(t, e.path, userID, storetest.NewCategory{Name: name + " (test)", ParentID: parentID, Status: "active"})
}

func assertIDs(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	if want == nil {
		want = []string{}
	}
	if !slices.Equal(got, want) {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}

func assertSameSet(t *testing.T, what string, got []string, want ...string) {
	t.Helper()
	got, want = slices.Sorted(slices.Values(got)), slices.Sorted(slices.Values(want))
	assertIDs(t, what, got, want...)
}

func words(q string) []string { return strings.Fields(q) }

func at(hour, minute int) time.Time { return time.Date(2026, 11, 2, hour, minute, 0, 0, time.UTC) }

func TestListItemsOrder(t *testing.T) {
	t.Parallel()
	t.Run("lists the user's live items newest first, then by greater id", func(t *testing.T) {
		e := newListEnv(t)
		x1, x2, x3 := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		d1, d2 := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		deleted := e.item(t, e.owner, "")
		e.item(t, e.other, "")
		storetest.SetCreatedAt(t, e.path, e.owner, x1, at(12, 0))
		storetest.SetCreatedAt(t, e.path, e.owner, x2, at(10, 0))
		storetest.SetCreatedAt(t, e.path, e.owner, x3, at(11, 0))
		storetest.SetCreatedAt(t, e.path, e.owner, d1, at(9, 0))
		storetest.SetCreatedAt(t, e.path, e.owner, d2, at(9, 0))
		storetest.DeleteItem(t, e.path, e.owner, deleted)

		assertIDs(t, "library", e.list(t, e.owner, store.ListQuery{}), x1, x3, x2, max(d1, d2), min(d1, d2))
	})

	t.Run("keyset pages follow each other, a capture between pages shifts nothing", func(t *testing.T) {
		e := newListEnv(t)
		var ids []string
		for range 5 {
			ids = append(ids, e.item(t, e.owner, ""))
		}
		first := e.items(t, e.owner, store.ListQuery{Limit: 2})
		assertIDs(t, "first page", []string{first[0].ID, first[1].ID}, ids[4], ids[3])
		e.item(t, e.owner, "")
		after := store.PositionOf(first[1])
		assertIDs(t, "second page", e.list(t, e.owner, store.ListQuery{After: &after, Limit: 2}), ids[2], ids[1])
		second := e.items(t, e.owner, store.ListQuery{After: &after, Limit: 2})
		after = store.PositionOf(second[1])
		assertIDs(t, "third page", e.list(t, e.owner, store.ListQuery{After: &after, Limit: 2}), ids[0])
	})

	t.Run("with a category, pinned items come first across keyset pages", func(t *testing.T) {
		e := newListEnv(t)
		c := e.category(t, e.owner, "Cuisine", nil)
		p1, p2, u1, u2 := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		for _, id := range []string{u2, p1, u1, p2} {
			storetest.SetItemCategory(t, e.path, e.owner, id, &c)
		}
		storetest.SetPinned(t, e.path, e.owner, p2, true)
		storetest.SetPinned(t, e.path, e.owner, p1, true)

		var got []string
		q := store.ListQuery{CategoryID: &c, Limit: 1}
		for range 5 {
			page := e.items(t, e.owner, q)
			if len(page) == 0 {
				break
			}
			got = append(got, page[0].ID)
			after := store.PositionOf(page[0])
			q.After = &after
		}
		assertIDs(t, "pages of the category", got, p2, p1, u2, u1)
		assertIDs(t, "library without category", e.list(t, e.owner, store.ListQuery{}), u2, u1, p2, p1)
		assertIDs(t, "À trier", e.list(t, e.owner, store.ListQuery{Unsorted: true}))
	})

	t.Run("PositionOf carries the pin, the stored date and the id", func(t *testing.T) {
		e := newListEnv(t)
		id := e.item(t, e.owner, "")
		storetest.SetPinned(t, e.path, e.owner, id, true)
		storetest.SetCreatedAt(t, e.path, e.owner, id, at(10, 0))
		got := store.PositionOf(e.items(t, e.owner, store.ListQuery{})[0])
		if want := (store.ListPosition{Pinned: true, CreatedAt: "2026-11-02T10:00:00.000Z", ID: id}); got != want {
			t.Errorf("PositionOf = %+v, want %+v", got, want)
		}
	})
}

func TestListItemsFilters(t *testing.T) {
	t.Parallel()
	t.Run("type selects the items of a live content type", func(t *testing.T) {
		e := newListEnv(t)
		recipe, tip := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.SetItemType(t, e.path, e.owner, recipe, "recipe")
		storetest.SetItemType(t, e.path, e.owner, tip, "tip")
		assertIDs(t, "type=recipe", e.list(t, e.owner, store.ListQuery{TypeKey: new("recipe")}), recipe)
		assertIDs(t, "unknown type", e.list(t, e.owner, store.ListQuery{TypeKey: new("unknown_type")}))
		storetest.DeleteContentType(t, e.path, "recipe")
		assertIDs(t, "deleted type", e.list(t, e.owner, store.ListQuery{TypeKey: new("recipe")}))
	})

	t.Run("category includes its live subcategories, of the user only", func(t *testing.T) {
		e := newListEnv(t)
		cuisine := e.category(t, e.owner, "Cuisine", nil)
		desserts := e.category(t, e.owner, "Desserts", &cuisine)
		dev := e.category(t, e.owner, "Dev", nil)
		inCuisine, inDesserts, inDev := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.SetItemCategory(t, e.path, e.owner, inCuisine, &cuisine)
		storetest.SetItemCategory(t, e.path, e.owner, inDesserts, &desserts)
		storetest.SetItemCategory(t, e.path, e.owner, inDev, &dev)
		e.item(t, e.owner, "")

		assertIDs(t, "Cuisine", e.list(t, e.owner, store.ListQuery{CategoryID: &cuisine}), inDesserts, inCuisine)
		assertIDs(t, "Desserts", e.list(t, e.owner, store.ListQuery{CategoryID: &desserts}), inDesserts)
		assertIDs(t, "another user's view of Cuisine", e.list(t, e.other, store.ListQuery{CategoryID: &cuisine}))
		storetest.DeleteCategory(t, e.path, e.owner, desserts)
		assertIDs(t, "Cuisine, Desserts deleted", e.list(t, e.owner, store.ListQuery{CategoryID: &cuisine}), inCuisine)
		assertIDs(t, "deleted Desserts", e.list(t, e.owner, store.ListQuery{CategoryID: &desserts}))
		unknown := int64(9999)
		assertIDs(t, "unknown category", e.list(t, e.owner, store.ListQuery{CategoryID: &unknown}))
	})

	t.Run("a deleted root category lists nothing, its subcategories included", func(t *testing.T) {
		e := newListEnv(t)
		cuisine := e.category(t, e.owner, "Cuisine", nil)
		desserts := e.category(t, e.owner, "Desserts", &cuisine)
		id := e.item(t, e.owner, "")
		storetest.SetItemCategory(t, e.path, e.owner, id, &desserts)
		storetest.DeleteCategory(t, e.path, e.owner, cuisine)
		assertIDs(t, "deleted Cuisine", e.list(t, e.owner, store.ListQuery{CategoryID: &cuisine}))
	})

	t.Run("another user's category set on an item by fixture answers nothing", func(t *testing.T) {
		e := newListEnv(t)
		foreign := e.category(t, e.other, "Ailleurs", nil)
		theirs := e.item(t, e.other, "")
		storetest.SetItemCategory(t, e.path, e.other, theirs, &foreign)
		mine := e.item(t, e.owner, "")
		storetest.SetItemCategory(t, e.path, e.owner, mine, &foreign)
		assertIDs(t, "owner, other's category", e.list(t, e.owner, store.ListQuery{CategoryID: &foreign}))
		assertIDs(t, "other, own category", e.list(t, e.other, store.ListQuery{CategoryID: &foreign}), theirs)
	})

	t.Run("tags are all required, live and the user's", func(t *testing.T) {
		e := newListEnv(t)
		goTag, testingTag := storetest.AddTag(t, e.path, e.owner, "go"), storetest.AddTag(t, e.path, e.owner, "testing")
		both, goOnly := e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.AttachTag(t, e.path, e.owner, both, goTag)
		storetest.AttachTag(t, e.path, e.owner, both, testingTag)
		storetest.AttachTag(t, e.path, e.owner, goOnly, goTag)
		theirTag := storetest.AddTag(t, e.path, e.other, "go")
		theirs := e.item(t, e.other, "")
		storetest.AttachTag(t, e.path, e.other, theirs, theirTag)

		assertIDs(t, "go and testing", e.list(t, e.owner, store.ListQuery{TagIDs: []int64{goTag, testingTag}}), both)
		assertIDs(t, "go", e.list(t, e.owner, store.ListQuery{TagIDs: []int64{goTag}}), goOnly, both)
		assertIDs(t, "another user's tag", e.list(t, e.owner, store.ListQuery{TagIDs: []int64{theirTag}}))
		assertIDs(t, "unknown tag", e.list(t, e.owner, store.ListQuery{TagIDs: []int64{9999}}))
		storetest.DeleteTag(t, e.path, e.owner, testingTag)
		assertIDs(t, "deleted tag", e.list(t, e.owner, store.ListQuery{TagIDs: []int64{testingTag}}))
	})

	t.Run("status, reading status, pinned and unsorted select their items", func(t *testing.T) {
		e := newListEnv(t)
		c := e.category(t, e.owner, "Cuisine", nil)
		analysed, read, pinned, sorted := e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, ""), e.item(t, e.owner, "")
		storetest.SetAnalysisState(t, e.path, e.owner, analysed, "analyzed", nil, 1)
		storetest.SetReadStatus(t, e.path, e.owner, read, "read")
		storetest.SetPinned(t, e.path, e.owner, pinned, true)
		storetest.SetItemCategory(t, e.path, e.owner, sorted, &c)

		assertIDs(t, "status=analyzed", e.list(t, e.owner, store.ListQuery{Status: new("analyzed")}), analysed)
		assertIDs(t, "read_status=read", e.list(t, e.owner, store.ListQuery{ReadStatus: new("read")}), read)
		assertIDs(t, "pinned", e.list(t, e.owner, store.ListQuery{Pinned: true}), pinned)
		assertIDs(t, "unsorted", e.list(t, e.owner, store.ListQuery{Unsorted: true}), pinned, read, analysed)
	})

	t.Run("filters combine with each other and with the search", func(t *testing.T) {
		e := newListEnv(t)
		cuisine := e.category(t, e.owner, "Cuisine", nil)
		want, tipTarte, unpinned, soupe := e.item(t, e.owner, "Tarte aux pommes"), e.item(t, e.owner, "Tarte fine"),
			e.item(t, e.owner, "Tarte tatin"), e.item(t, e.owner, "Soupe")
		for id, key := range map[string]string{want: "recipe", tipTarte: "tip", unpinned: "recipe", soupe: "recipe"} {
			storetest.SetItemCategory(t, e.path, e.owner, id, &cuisine)
			storetest.SetItemType(t, e.path, e.owner, id, key)
		}
		for _, id := range []string{want, tipTarte, soupe} {
			storetest.SetPinned(t, e.path, e.owner, id, true)
		}
		q := store.ListQuery{CategoryID: &cuisine, TypeKey: new("recipe"), Pinned: true, Words: words("tarte")}
		assertIDs(t, "combined", e.list(t, e.owner, q), want)
	})
}

func TestListItemsSearch(t *testing.T) {
	t.Parallel()
	t.Run("every word must match, from the start of a word, ignoring case and accents", func(t *testing.T) {
		e := newListEnv(t)
		both, kube := e.item(t, e.owner, "Kubernetes et Docker"), e.item(t, e.owner, "Kubernetes avancé")
		bouilloire := e.item(t, e.owner, "Détartrer la bouilloire")
		assertIDs(t, "kubernetes docker", e.list(t, e.owner, store.ListQuery{Words: words("kubernetes docker")}), both)
		assertSameSet(t, "kube", e.list(t, e.owner, store.ListQuery{Words: words("kube")}), both, kube)
		assertIDs(t, "bernetes", e.list(t, e.owner, store.ListQuery{Words: words("bernetes")}))
		assertIDs(t, "DETARTRER", e.list(t, e.owner, store.ListQuery{Words: words("DETARTRER")}), bouilloire)
		assertIDs(t, "AVANCE", e.list(t, e.owner, store.ListQuery{Words: words("AVANCE")}), kube)
	})

	t.Run("search words are plain text, never FTS5 syntax", func(t *testing.T) {
		e := newListEnv(t)
		orange, citron := e.item(t, e.owner, "Orange et citron"), e.item(t, e.owner, "Citron vert")
		cpp := e.item(t, e.owner, "Le C++ moderne")
		spring := e.item(t, e.owner, "")
		tag := storetest.AddTag(t, e.path, e.owner, "spring-boot")
		storetest.AttachTag(t, e.path, e.owner, spring, tag)

		assertIDs(t, "citron OR orange", e.list(t, e.owner, store.ListQuery{Words: words("citron OR orange")}), orange)
		for _, q := range []string{"NEAR citron", "NOT citron", "title:citron", "citron AND", `mo"derne`} {
			assertIDs(t, q, e.list(t, e.owner, store.ListQuery{Words: words(q)}))
		}
		assertSameSet(t, "citron", e.list(t, e.owner, store.ListQuery{Words: words("citron")}), orange, citron)
		for _, q := range []string{`"moderne`, `moderne*`, `-moderne`, `+moderne`, `(moderne)`, `moderne"`, `"moderne"`} {
			assertIDs(t, q, e.list(t, e.owner, store.ListQuery{Words: words(q)}), cpp)
		}
		// c++ is the prefix c: it finds « C++ », and « citron » too.
		if got := e.list(t, e.owner, store.ListQuery{Words: words("c++")}); !slices.Contains(got, cpp) || !slices.Contains(got, citron) {
			t.Errorf("c++ = %v, want the C++ item and the citron items among them", got)
		}
		for _, q := range []string{"spring-boot", "spring", "boot"} {
			assertIDs(t, q, e.list(t, e.owner, store.ListQuery{Words: words(q)}), spring)
		}
	})

	t.Run("the extracted content is not searched", func(t *testing.T) {
		e := newListEnv(t)
		extracted(t, e.st, e.owner, link("https://example.com/zanzibar"), store.Extraction{Mode: "full", ContentText: new("Voyage à zanzibar")})
		assertIDs(t, "zanzibar", e.list(t, e.owner, store.ListQuery{Words: words("zanzibar")}))
	})

	t.Run("private items are found, deleted and another user's items are not", func(t *testing.T) {
		e := newListEnv(t)
		private := e.item(t, e.owner, "Raclette privée")
		if _, err := e.st.SetPrivate(context.Background(), e.owner, private, true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
		deleted := e.item(t, e.owner, "Raclette supprimée")
		storetest.DeleteItem(t, e.path, e.owner, deleted)
		e.item(t, e.other, "Raclette de l'autre")
		items := e.items(t, e.owner, store.ListQuery{Words: words("raclette")})
		if len(items) != 1 || items[0].ID != private || !items[0].IsPrivate {
			t.Errorf("raclette = %v, want only the private item", items)
		}
	})

	t.Run("a title match ranks first, equal relevance falls back to newest first", func(t *testing.T) {
		e := newListEnv(t)
		titled := e.item(t, e.owner, "Levain maison")
		inFiche := e.item(t, e.owner, "Un pain")
		storetest.SetSearchText(t, e.path, e.owner, inFiche, "Une fiche qui parle du levain une fois")
		assertIDs(t, "levain", e.list(t, e.owner, store.ListQuery{Words: words("levain")}), titled, inFiche)

		older, newer := e.item(t, e.owner, "Pain de mie"), e.item(t, e.owner, "Pain de mie")
		got := e.list(t, e.owner, store.ListQuery{Words: words("mie")})
		assertIDs(t, "mie", got, newer, older)
	})

	t.Run("with a category, the search order ignores the pin", func(t *testing.T) {
		e := newListEnv(t)
		c := e.category(t, e.owner, "Pains", nil)
		pinned, titled := e.item(t, e.owner, "Une recette"), e.item(t, e.owner, "Levain")
		storetest.SetSearchText(t, e.path, e.owner, pinned, "Une fiche qui parle du levain")
		storetest.SetPinned(t, e.path, e.owner, pinned, true)
		storetest.SetItemCategory(t, e.path, e.owner, pinned, &c)
		storetest.SetItemCategory(t, e.path, e.owner, titled, &c)
		assertIDs(t, "levain in Pains", e.list(t, e.owner, store.ListQuery{CategoryID: &c, Words: words("levain")}), titled, pinned)
	})

	t.Run("search pages follow each other by offset", func(t *testing.T) {
		e := newListEnv(t)
		for _, w := range []string{"aux pommes", "tatin", "fine", "aux poires", "au citron"} {
			e.item(t, e.owner, "Tarte "+w)
		}
		single := e.list(t, e.owner, store.ListQuery{Words: words("tarte")})
		var paged []string
		for offset := 0; offset < 6; offset += 2 {
			paged = append(paged, e.list(t, e.owner, store.ListQuery{Words: words("tarte"), Offset: offset, Limit: 2})...)
		}
		if len(single) != 5 {
			t.Fatalf("single page = %v, want 5 items", single)
		}
		assertIDs(t, "pages", paged, single...)
	})
}

func TestListItemsLoading(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("a page of 100 items answers each item with exactly its own tags and assets", func(t *testing.T) {
		e := newListEnv(t)
		ids, names := make([]string, 0, 100), make([]string, 0, 100)
		for i := range 100 {
			e.clock.Advance(time.Second)
			item, _ := capture(t, e.st, e.owner, image(t, e.st, e.owner, nil), nil)
			ids, names = append(ids, item.ID), append(names, fmt.Sprintf("tag-%03d", i))
		}
		storetest.AddTagPerItem(t, e.path, e.owner, names, ids)
		gone := storetest.AddTag(t, e.path, e.owner, "gone")
		storetest.AttachTag(t, e.path, e.owner, ids[0], gone)
		storetest.DeleteTag(t, e.path, e.owner, gone)

		page := e.items(t, e.owner, store.ListQuery{Limit: 100})
		if len(page) != 100 {
			t.Fatalf("page = %d items, want 100", len(page))
		}
		for _, listed := range page {
			alone, err := e.st.Item(ctx, e.owner, listed.ID)
			if err != nil {
				t.Fatalf("Item: %v", err)
			}
			if !reflect.DeepEqual(listed, alone) {
				t.Errorf("listed item %s = %+v, want the detail %+v", listed.ID, listed, alone)
			}
			if len(listed.TagIDs) != 1 || len(listed.Assets) != 1 || listed.Assets[0].ItemID != listed.ID {
				t.Errorf("item %s: tags %v, assets %+v; want its own tag and asset", listed.ID, listed.TagIDs, listed.Assets)
			}
		}
	})

	t.Run("a read transaction held open does not delay a capture and does not see it", func(t *testing.T) {
		e := newListEnv(t)
		first := e.item(t, e.owner, "")
		list, done := store.HoldReadForTest(t, e.st, e.owner, store.ListQuery{Limit: 10})
		defer done()
		assertIDs(t, "held read", idsOf(list()), first)

		captured := make(chan error, 1)
		go func() {
			_, _, err := e.st.CaptureItem(ctx, e.owner, link("https://example.com/during"), nil)
			captured <- err
		}()
		select {
		case err := <-captured:
			if err != nil {
				t.Fatalf("capture during the read: %v", err)
			}
		case <-time.After(3 * time.Second):
			t.Fatal("the capture waited for the read transaction")
		}
		assertIDs(t, "held read after the capture", idsOf(list()), first)
		done()
		if got := e.list(t, e.owner, store.ListQuery{}); len(got) != 2 {
			t.Errorf("a new read = %v, want both items", got)
		}
	})

	t.Run("Item answers what the capture and the privacy switch answered", func(t *testing.T) {
		e := newListEnv(t)
		captured, _ := capture(t, e.st, e.owner, image(t, e.st, e.owner, nil), nil)
		got, err := e.st.Item(ctx, e.owner, captured.ID)
		if err != nil || !reflect.DeepEqual(got, captured) {
			t.Errorf("Item = %+v (%v), want the captured %+v", got, err, captured)
		}
		switched, err := e.st.SetPrivate(ctx, e.owner, captured.ID, true)
		if err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
		if got, err = e.st.Item(ctx, e.owner, captured.ID); err != nil || !reflect.DeepEqual(got, switched) {
			t.Errorf("Item = %+v (%v), want the switched %+v", got, err, switched)
		}
	})

	t.Run("a failed search returns an error without the query", func(t *testing.T) {
		e := newListEnv(t)
		e.item(t, e.owner, "Tarte tatin")
		storetest.DropSearchIndex(t, e.path)
		_, err := e.st.ListItems(ctx, e.owner, store.ListQuery{Words: words("tatin"), Limit: 10})
		if err == nil {
			t.Fatal("search without index succeeded")
		}
		if strings.Contains(err.Error(), "tatin") || !strings.Contains(err.Error(), "sqlite error") {
			t.Errorf("error = %q, want the SQLite code and not the query", err)
		}
	})

	t.Run("a query the store cannot read is refused", func(t *testing.T) {
		e := newListEnv(t)
		after := store.ListPosition{CreatedAt: "2026-11-02T10:00:00.000Z", ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}
		for name, q := range map[string]store.ListQuery{
			"no limit":                 {},
			"a keyset in search":       {Words: words("tarte"), After: &after, Limit: 1},
			"an offset without search": {Offset: 2, Limit: 1},
			"a negative offset":        {Words: words("tarte"), Offset: -1, Limit: 1},
			"an empty word":            {Words: []string{""}, Limit: 1},
			"21 tags":                  {TagIDs: make([]int64, 21), Limit: 1},
		} {
			if _, err := e.st.ListItems(ctx, e.owner, q); err == nil {
				t.Errorf("%s: accepted", name)
			}
		}
	})
}

func idsOf(items []store.Item) []string {
	ids := make([]string, 0, len(items))
	for _, item := range items {
		ids = append(ids, item.ID)
	}
	return ids
}

// TestSearchWordWithoutToken documents what FTS5 does with a word the library keeps (it holds a
// letter for Go) but unicode61 keeps nothing of: U+19B0 and U+1CF2 are letters for Go and
// separators for unicode61 (read-api design D4). The word is an empty phrase: no error, ignored
// next to other words, and alone it matches nothing.
func TestSearchWordWithoutToken(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	t.Run("a word the tokenizer keeps nothing of is ignored, and alone finds nothing", func(t *testing.T) {
		e := newListEnv(t)
		citron := e.item(t, e.owner, "Citron vert")
		for _, word := range []string{"\u19B0", "\u1CF2"} {
			items, err := e.st.ListItems(ctx, e.owner, store.ListQuery{Words: []string{word}, Limit: 10})
			if err != nil || len(items) != 0 {
				t.Errorf("%U alone = %v, %v; want no item and no error", []rune(word)[0], idsOf(items), err)
			}
			items, err = e.st.ListItems(ctx, e.owner, store.ListQuery{Words: []string{word, "citron"}, Limit: 10})
			if err != nil || !slices.Equal(idsOf(items), []string{citron}) {
				t.Errorf("%U citron = %v, %v; want the citron item", []rune(word)[0], idsOf(items), err)
			}
		}
	})
}
