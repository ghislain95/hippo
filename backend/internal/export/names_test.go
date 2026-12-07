package export

import (
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestCleanName(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"separators and Obsidian characters are replaced", "C# 12 : quoi de neuf ?", "C- 12 - quoi de neuf -"},
		{"a slash is replaced", "CI/CD", "CI-CD"},
		{"every forbidden character is replaced", `a/b\c:d*e?f"g<h>i|j#k^l[m]n`, "a-b-c-d-e-f-g-h-i-j-k-l-m-n"},
		{"control characters are replaced", "a\x00b\x1fc\x7fd", "a-b-c-d"},
		{"a line break is a control character", "un\ndeux", "un-deux"},
		{"runs of white space collapse to one space", "a  \u00a0b\u2028\u2029c", "a b c"},
		{"a leading dot is removed", ".NET", "NET"},
		{"leading and trailing dots and spaces are trimmed", " . notes . ", "notes"},
		{"two dots are empty", "..", "Sans titre"},
		{"three dots are empty", "...", "Sans titre"},
		{"an empty name is Sans titre", "", "Sans titre"},
		{"a name of spaces is Sans titre", "   ", "Sans titre"},
		{"inner dots are kept", "Go 1.22", "Go 1.22"},
		{"format characters are removed", "a\u200bb\u200e\u202ec\ufeff", "abc"},
		{"a name of format characters only is Sans titre", "\u200b\u200f\u2066\ufeff", "Sans titre"},
		{"an NFD name is written in NFC", "Cafe\u0301", "Café"},
		{"a long name is cut to 120 bytes on a rune boundary", strings.Repeat("é", 200), strings.Repeat("é", 60)},
		{"a cut never splits a rune", strings.Repeat("a", 119) + "é", strings.Repeat("a", 119)},
		{"a cut name is trimmed again", strings.Repeat("a", 118) + " .é", strings.Repeat("a", 118)},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := cleanName(tt.in, untitledItem); got != tt.want {
				t.Errorf("cleanName(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
	t.Run("an empty category is Sans nom", func(t *testing.T) {
		if got := cleanName("/", untitledCategory); got != "-" {
			t.Errorf("cleanName(%q) = %q, want %q", "/", got, "-")
		}
		if got := cleanName(" .. ", untitledCategory); got != "Sans nom" {
			t.Errorf("cleanName(%q) = %q, want Sans nom", " .. ", got)
		}
	})
}

const (
	idA = "01JF000000000000000000AAAA"
	idB = "01JF000000000000000000BBBB"
	idC = "01JF000000000000000000CCCC"
)

func TestItemNames(t *testing.T) {
	t.Run("titles that differ by case get a suffix, the first keeps the name", func(t *testing.T) {
		f := newFolder("Dev", 1)
		if got := f.itemFile("Go", idA); got != "Go.md" {
			t.Errorf("first = %q, want Go.md", got)
		}
		if got := f.itemFile("GO", idB); got != "GO (00BBBB).md" {
			t.Errorf("second = %q, want GO (00BBBB).md", got)
		}
	})
	t.Run("titles that differ by normalisation get a suffix", func(t *testing.T) {
		f := newFolder("Dev", 1)
		first, second := f.itemFile("Café", idA), f.itemFile("Cafe\u0301", idB)
		if first != "Café.md" || second != "Café (00BBBB).md" {
			t.Errorf("names = %q, %q, want Café.md and Café (00BBBB).md", first, second)
		}
	})
	t.Run("a title of dots does not climb the tree", func(t *testing.T) {
		f := newFolder("Dev", 1)
		first, second := f.itemFile("..", idA), f.itemFile("...", idB)
		if first != "Sans titre.md" || second != "Sans titre (00BBBB).md" {
			t.Errorf("names = %q, %q", first, second)
		}
	})
	t.Run("a name still colliding gets the full id", func(t *testing.T) {
		f := newFolder("Dev", 1)
		f.itemFile("Go (00BBBB)", idA)
		f.itemFile("Go", idC)
		if got := f.itemFile("go", idB); got != "go ("+idB+").md" {
			t.Errorf("name = %q, want the full id", got)
		}
	})
	t.Run("an item never takes the name of a sub-folder", func(t *testing.T) {
		f := newFolder("Dev", 1)
		f.take("Go.md")
		if got := f.itemFile("go", idA); got != "go (00AAAA).md" {
			t.Errorf("name = %q, want the suffix", got)
		}
	})
}

func categories(cs ...store.Category) []store.Category { return cs }

func root(id int64, name string) store.Category { return store.Category{ID: id, Name: name} }

func sub(id, parent int64, name string) store.Category {
	return store.Category{ID: id, Name: name, ParentID: &parent}
}

func folderPath(t *testing.T, tr *tree, id int64) string {
	t.Helper()
	f, ok := tr.folder(id)
	if !ok {
		t.Fatalf("category %d has no folder", id)
	}
	return f.path
}

func TestCategoryNames(t *testing.T) {
	t.Run("categories that clean to the same name get a suffix by id", func(t *testing.T) {
		tr := newTree()
		// Given out of id order: the smallest id keeps the name.
		tr.add(categories(root(9, "CI-CD"), root(4, "CI/CD")))
		if a, b := folderPath(t, tr, 4), folderPath(t, tr, 9); a != "CI-CD" || b != "CI-CD (9)" {
			t.Errorf("folders = %q, %q, want CI-CD and CI-CD (9)", a, b)
		}
	})
	t.Run("the reserved images and À trier always win", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(root(1, "Images"), root(2, "a TRIER"), root(3, "A\u0300 trier"), root(4, "Photos")))
		for id, want := range map[int64]string{1: "Images (1)", 2: "a TRIER", 3: "À trier (3)", 4: "Photos"} {
			if got := folderPath(t, tr, id); got != want {
				t.Errorf("folder of %d = %q, want %q", id, got, want)
			}
		}
	})
	t.Run("a sub-category is nested in its root, its depth counted", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(sub(2, 5, "Spring"), root(5, "Java")))
		f, ok := tr.folder(2)
		if !ok || f.path != "Java/Spring" || f.depth != 2 {
			t.Errorf("folder = %+v, want Java/Spring at depth 2", f)
		}
		if got := tr.categoryPath(2); strings.Join(got, "|") != "Java|Spring" {
			t.Errorf("category path = %v, want Java, Spring", got)
		}
		if tr.unsorted.path != "À trier" || tr.unsorted.depth != 1 {
			t.Errorf("À trier = %+v", tr.unsorted)
		}
	})
	t.Run("sub-categories of different roots may share a name", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(root(1, "Dev"), root(2, "IA"), sub(3, 1, "Outils"), sub(4, 2, "Outils")))
		if a, b := folderPath(t, tr, 3), folderPath(t, tr, 4); a != "Dev/Outils" || b != "IA/Outils" {
			t.Errorf("folders = %q, %q", a, b)
		}
	})
	t.Run("a category whose parent is gone sits at the root", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(sub(3, 99, "Orpheline")))
		if got := folderPath(t, tr, 3); got != "Orpheline" {
			t.Errorf("folder = %q, want Orpheline", got)
		}
	})
	t.Run("a tree read again keeps the folders already named and names the new ones", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(root(1, "Cuisine")))
		tr.add(categories(root(1, "Recettes"), root(2, "Cuisine"), sub(3, 1, "Desserts")))
		for id, want := range map[int64]string{1: "Cuisine", 2: "Cuisine (2)", 3: "Cuisine/Desserts"} {
			if got := folderPath(t, tr, id); got != want {
				t.Errorf("folder of %d = %q, want %q", id, got, want)
			}
		}
		if got := tr.categoryPath(3); strings.Join(got, "|") != "Recettes|Desserts" {
			t.Errorf("category path = %v, want the names last read", got)
		}
	})
	t.Run("an unknown category has no folder", func(t *testing.T) {
		tr := newTree()
		tr.add(categories(root(1, "Cuisine")))
		if _, ok := tr.folder(7); ok {
			t.Error("an unknown category has a folder")
		}
	})
}
