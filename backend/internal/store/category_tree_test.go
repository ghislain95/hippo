package store_test

import (
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// deepTree is a branch of four levels of the owner, beside the starting tree:
//
//	un
//	├── deuxA ── trois ── quatre
//	└── deuxB
//
// deuxB is created before deuxA is given its children, and trois before quatre, so that the ids
// alone do not give the order of a walk: un, deuxA, deuxB, trois, quatre by id.
type deepTree struct{ un, deuxA, deuxB, trois, quatre int64 }

func (e *editEnv) deepTree(t *testing.T) deepTree {
	t.Helper()
	var d deepTree
	d.un = e.newCategories(t, "Un fictif")[0]
	d.deuxA, d.deuxB = e.sub(t, d.un, "Deux A", "active"), e.sub(t, d.un, "Deux B", "proposed")
	d.trois = e.sub(t, d.deuxA, "Trois", "active")
	d.quatre = e.sub(t, d.trois, "Quatre", "active")
	return d
}

// TestCategoryTree follows design D1 of category-levels: the walks of the tree of a user, at any
// depth, each ending on a loop (RG-51, RG-59, RG-90, RG-130).
func TestCategoryTree(t *testing.T) {
	t.Parallel()
	read := func(t *testing.T, e *editEnv) store.CategoryTreeForTest {
		t.Helper()
		return store.ReadCategoryTreeForTest(t, e.st, e.owner)
	}
	wantBelow := func(t *testing.T, tree store.CategoryTreeForTest, id int64, want ...int64) {
		t.Helper()
		if got := tree.Below(id); !slices.Equal(got, want) {
			t.Errorf("below %d = %v, want %v", id, got, want)
		}
	}
	wantRoot := func(t *testing.T, tree store.CategoryTreeForTest, id, want int64) {
		t.Helper()
		if got, found := tree.RootOf(id); got != want || found != (want != 0) {
			t.Errorf("root of %d = %d, %v; want %d", id, got, found, want)
		}
	}
	wantColor := func(t *testing.T, tree store.CategoryTreeForTest, id int64, want string) {
		t.Helper()
		got := "none"
		if color := tree.InheritedColor(id); color != nil {
			got = *color
		}
		if got != want {
			t.Errorf("inherited colour of %d = %s, want %s", id, got, want)
		}
	}

	wantIcon := func(t *testing.T, tree store.CategoryTreeForTest, id int64, want string) {
		t.Helper()
		got := "none"
		if icon := tree.InheritedIcon(id); icon != nil {
			got = *icon
		}
		if got != want {
			t.Errorf("inherited icon of %d = %s, want %s", id, got, want)
		}
	}
	setIcon := func(t *testing.T, e *editEnv, id int64, icon string) {
		t.Helper()
		e.mustUpdate(t, id, store.CategoryEdit{Icon: set(icon)})
	}

	t.Run("four levels", func(t *testing.T) {
		e := newEditEnv(t)
		d := e.deepTree(t)
		storetest.SetCategoryColor(t, e.path, e.owner, d.un, ptr("#3A7D44"))
		storetest.SetCategoryColor(t, e.path, e.owner, d.trois, ptr("#AA0000"))
		setIcon(t, e, d.un, "book") // the icon stops on another level than the colour
		setIcon(t, e, d.deuxA, "film")
		tree := read(t, e)

		wantBelow(t, tree, d.un, d.deuxA, d.trois, d.quatre, d.deuxB)
		wantBelow(t, tree, d.deuxA, d.trois, d.quatre)
		wantBelow(t, tree, d.quatre)
		for _, c := range []struct {
			id, ancestor int64
			want         bool
		}{
			{d.quatre, d.trois, true},
			{d.quatre, d.deuxA, true},
			{d.quatre, d.un, true},
			{d.quatre, d.deuxB, false},
			{d.un, d.quatre, false},
			{d.un, d.un, false},
			{d.quatre, e.categoryID(t, "Dev"), false},
		} {
			if got := tree.IsBelow(c.id, c.ancestor); got != c.want {
				t.Errorf("%d below %d = %v, want %v", c.id, c.ancestor, got, c.want)
			}
		}
		for _, id := range []int64{d.un, d.deuxA, d.deuxB, d.trois, d.quatre} {
			wantRoot(t, tree, id, d.un)
		}
		// The colour of a category is not one it inherits.
		wantColor(t, tree, d.un, "none")
		wantColor(t, tree, d.deuxA, "#3A7D44")
		wantColor(t, tree, d.deuxB, "#3A7D44")
		wantColor(t, tree, d.trois, "#3A7D44")
		wantColor(t, tree, d.quatre, "#AA0000")
		wantIcon(t, tree, d.un, "none")
		wantIcon(t, tree, d.deuxA, "book")
		wantIcon(t, tree, d.deuxB, "book")
		wantIcon(t, tree, d.trois, "film")
		wantIcon(t, tree, d.quatre, "film")
	})

	t.Run("a loop, with a category below it", func(t *testing.T) {
		e := newEditEnv(t)
		d := e.deepTree(t)
		storetest.SetCategoryColor(t, e.path, e.owner, d.deuxB, ptr("#AA0000")) // out of the loop's way up
		storetest.SetCategoryColor(t, e.path, e.owner, d.trois, ptr("#3A7D44"))
		setIcon(t, e, d.trois, "film")
		storetest.SetCategoryParent(t, e.path, e.owner, d.un, &d.trois) // un → trois → deuxA → un
		tree := read(t, e)

		wantBelow(t, tree, d.un, d.deuxA, d.trois, d.quatre, d.deuxB)
		wantBelow(t, tree, d.trois, d.un, d.deuxA, d.deuxB, d.quatre)
		for _, pair := range [][2]int64{{d.un, d.trois}, {d.trois, d.un}, {d.deuxA, d.trois}, {d.quatre, d.un}} {
			if !tree.IsBelow(pair[0], pair[1]) {
				t.Errorf("%d is not below %d", pair[0], pair[1])
			}
		}
		if tree.IsBelow(d.un, d.quatre) || tree.IsBelow(d.un, d.un) {
			t.Error("a category of the loop is below one that is under it, or below itself")
		}
		for _, id := range []int64{d.un, d.deuxA, d.deuxB, d.trois, d.quatre} {
			wantRoot(t, tree, id, 0)
		}
		wantColor(t, tree, d.un, "#3A7D44")
		wantColor(t, tree, d.quatre, "#3A7D44")
		wantColor(t, tree, d.trois, "none")
		wantIcon(t, tree, d.un, "film")
		wantIcon(t, tree, d.quatre, "film")
		wantIcon(t, tree, d.trois, "none")
	})

	t.Run("a deleted parent", func(t *testing.T) {
		e := newEditEnv(t)
		d := e.deepTree(t)
		storetest.SetCategoryColor(t, e.path, e.owner, d.un, ptr("#3A7D44"))
		setIcon(t, e, d.un, "book")
		storetest.DeleteCategory(t, e.path, e.owner, d.deuxA) // only a fixture deletes one that holds others
		tree := read(t, e)

		wantBelow(t, tree, d.un, d.deuxB)
		wantBelow(t, tree, d.trois, d.quatre)
		wantRoot(t, tree, d.trois, 0)
		wantRoot(t, tree, d.quatre, 0)
		wantRoot(t, tree, d.deuxA, 0)
		if tree.IsBelow(d.quatre, d.un) || tree.IsBelow(d.trois, d.deuxA) || !tree.IsBelow(d.quatre, d.trois) {
			t.Error("a deleted category still holds those it had")
		}
		wantColor(t, tree, d.quatre, "none")
		wantIcon(t, tree, d.quatre, "none")
		wantIcon(t, tree, d.deuxB, "book")
	})

	t.Run("another user's tree beside it", func(t *testing.T) {
		e := newEditEnv(t)
		d := e.deepTree(t)
		theirs := storetest.AddCategory(t, e.path, e.other, storetest.NewCategory{Name: "Autre fictive", Status: "active"})
		storetest.SetCategoryColor(t, e.path, e.other, theirs, ptr("#AA0000"))
		under := storetest.AddCategory(t, e.path, e.other, storetest.NewCategory{Name: "Autre dessous", ParentID: &theirs, Status: "active"})
		if _, err := e.st.UpdateCategory(t.Context(), e.other, theirs, store.CategoryEdit{Icon: set("book")}); err != nil {
			t.Fatalf("UpdateCategory: %v", err)
		}
		tree := read(t, e)

		wantBelow(t, tree, d.un, d.deuxA, d.trois, d.quatre, d.deuxB)
		wantBelow(t, tree, theirs)
		wantRoot(t, tree, theirs, 0)
		wantRoot(t, tree, under, 0)
		wantColor(t, tree, under, "none")
		wantIcon(t, tree, under, "none")
		if tree.IsBelow(under, theirs) {
			t.Error("the owner's tree holds another user's categories")
		}
		if got, found := store.ReadCategoryTreeForTest(t, e.st, e.other).RootOf(under); !found || got != theirs {
			t.Errorf("root of theirs = %d, %v; want %d", got, found, theirs)
		}
	})

	t.Run("a category up to a level", func(t *testing.T) {
		e := newEditEnv(t)
		d := e.deepTree(t)
		tree := read(t, e)
		for _, tc := range []struct {
			id    int64
			level int
			want  int64
		}{
			{d.un, 2, d.un},
			{d.deuxA, 2, d.deuxA},
			{d.trois, 2, d.deuxA},
			{d.quatre, 2, d.deuxA},
			{d.quatre, 3, d.trois},
			{d.quatre, 4, d.quatre},
			{d.quatre, 5, d.quatre},
		} {
			if got, found := tree.UpToLevel(tc.id, tc.level); !found || got != tc.want {
				t.Errorf("%d up to level %d = %d, %v; want %d", tc.id, tc.level, got, found, tc.want)
			}
		}
	})

	t.Run("an unknown category", func(t *testing.T) {
		tree := read(t, newEditEnv(t))
		wantBelow(t, tree, 999999)
		wantRoot(t, tree, 999999, 0)
		wantColor(t, tree, 999999, "none")
		wantIcon(t, tree, 999999, "none")
		if tree.IsBelow(999999, 999999) {
			t.Error("an unknown category is below itself")
		}
	})
}
