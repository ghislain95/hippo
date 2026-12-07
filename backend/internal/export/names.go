package export

import (
	"cmp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// maxNameBytes is the length of a cleaned name before its suffix and its extension (design
	// D3): with a suffix and .md, a component stays under the 255 bytes of APFS and ext4.
	maxNameBytes = 120
	// untitledItem and untitledCategory name what cleans to nothing (design D3).
	untitledItem     = "Sans titre"
	untitledCategory = "Sans nom"
	// unsortedFolder holds the items without a category, or whose category is gone (glossary,
	// RG-13, RG-35). imagesFolder holds every image. Both are reserved at the root folder.
	unsortedFolder = "À trier"
	imagesFolder   = "images"
	// itemSuffixLength is how many trailing characters of its ULID tell an item apart.
	itemSuffixLength = 6
)

// forbiddenInNames are replaced by "-": the path separators, the characters Finder maps, and
// those Obsidian refuses in a file name (design D3).
const forbiddenInNames = `/\:*?"<>|#^[]`

// cleanName makes s a safe file or folder name (design D3): NFC, format characters (Cf)
// removed, each control and forbidden character replaced by "-", each run of white space collapsed to one space, spaces and dots
// trimmed at both ends (no hidden name, no . or ..), cut to maxNameBytes on a rune boundary and
// trimmed again; empty is replaced by untitled.
func cleanName(s, untitled string) string {
	var b strings.Builder
	space := false
	for _, r := range naming.NFC(s) {
		switch {
		case unicode.Is(unicode.Cf, r):
			// Format characters (zero width, direction marks and overrides, BOM) are invisible:
			// dropped, so that a name never hides what it shows.
			continue
		case unicode.IsControl(r) || strings.ContainsRune(forbiddenInNames, r):
			r = '-'
		case unicode.IsSpace(r):
			space = true
			continue
		}
		if space {
			b.WriteByte(' ')
			space = false
		}
		b.WriteRune(r)
	}
	name := trimName(b.String())
	if len(name) > maxNameBytes {
		cut := maxNameBytes
		for cut > 0 && !utf8.RuneStart(name[cut]) {
			cut--
		}
		name = trimName(name[:cut])
	}
	if name == "" {
		return untitled
	}
	return name
}

func trimName(s string) string { return strings.Trim(s, " .") }

// folder is one folder of the archive, relative to its root folder, with the collision keys of
// the entries already named in it (design D3: about 100 bytes per entry).
type folder struct {
	path  string // "" for the root folder
	depth int    // components of path: how many ../ lead back to the root folder
	taken map[string]struct{}
}

func newFolder(path string, depth int) *folder {
	return &folder{path: path, depth: depth, taken: map[string]struct{}{}}
}

// take names an entry of the folder if no entry of the same key holds it yet, and tells
// whether it did.
func (f *folder) take(name string) bool {
	key := naming.FileKey(name)
	if _, ok := f.taken[key]; ok {
		return false
	}
	f.taken[key] = struct{}{}
	return true
}

// child is the path of the entry name in the folder.
func (f *folder) child(name string) string {
	if f.path == "" {
		return name
	}
	return f.path + "/" + name
}

// itemFile names the Markdown file of the item id titled title in the folder, items being named
// in capture order (design D3): the first keeps the cleaned title, a later one gets the last
// characters of its ULID, then its whole ULID if that still collides.
func (f *folder) itemFile(title, id string) string {
	name := cleanName(title, untitledItem)
	short := id[max(0, len(id)-itemSuffixLength):]
	for _, candidate := range []string{name, name + " (" + short + ")", name + " (" + id + ")"} {
		if f.take(candidate + ".md") {
			return candidate + ".md"
		}
	}
	for n := 2; ; n++ {
		candidate := name + " (" + id + "-" + strconv.Itoa(n) + ")" + ".md"
		if f.take(candidate) {
			return candidate
		}
	}
}

// tree names the category folders of one export (design D2, D3). Folders are named once: a
// category renamed while the export runs keeps the folder it got, while the front matter reads
// the names last read.
type tree struct {
	root, unsorted *folder
	categories     map[int64]store.Category
	folders        map[int64]*folder
}

func newTree() *tree {
	t := &tree{
		root:       newFolder("", 0),
		unsorted:   newFolder(unsortedFolder, 1),
		categories: map[int64]store.Category{},
		folders:    map[int64]*folder{},
	}
	t.root.take(imagesFolder)
	t.root.take(unsortedFolder)
	return t
}

// add records categories, as read by store.Categories, and names the folders of those not named
// yet: level by level, so that siblings are named together, by ascending id within a folder, the
// smallest id keeping a name. A category whose parent is unknown sits at the root.
func (t *tree) add(categories []store.Category) {
	for _, c := range categories {
		t.categories[c.ID] = c
	}
	for {
		var ready []store.Category
		for _, c := range t.categories {
			if _, named := t.folders[c.ID]; named {
				continue
			}
			if c.ParentID == nil || t.parentGone(c) {
				ready = append(ready, c)
				continue
			}
			if _, ok := t.folders[*c.ParentID]; ok {
				ready = append(ready, c)
			}
		}
		if len(ready) == 0 {
			return
		}
		slices.SortFunc(ready, func(a, b store.Category) int { return cmp.Compare(a.ID, b.ID) })
		for _, c := range ready {
			t.name(c)
		}
	}
}

// parentGone tells whether the parent of c is in no read of the tree.
func (t *tree) parentGone(c store.Category) bool {
	_, ok := t.categories[*c.ParentID]
	return !ok
}

func (t *tree) name(c store.Category) {
	parent := t.root
	if c.ParentID != nil {
		if f, ok := t.folders[*c.ParentID]; ok {
			parent = f
		}
	}
	name := cleanName(c.Name, untitledCategory)
	suffix := " (" + strconv.FormatInt(c.ID, 10) + ")"
	for !parent.take(name) {
		name += suffix
	}
	t.folders[c.ID] = newFolder(parent.child(name), parent.depth+1)
}

// folder returns the folder of the category id, false when no read of the tree holds it.
func (t *tree) folder(id int64) (*folder, bool) {
	f, ok := t.folders[id]
	return f, ok
}

// categoryPath returns the names of the category id and its parents, root first, as stored.
func (t *tree) categoryPath(id int64) []string {
	var names []string
	seen := map[int64]bool{}
	for {
		c, ok := t.categories[id]
		if !ok || seen[id] {
			break
		}
		seen[id] = true
		names = append(names, c.Name)
		if c.ParentID == nil {
			break
		}
		id = *c.ParentID
	}
	slices.Reverse(names)
	return names
}
