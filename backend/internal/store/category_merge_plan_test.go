package store_test

import (
	"errors"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestMergePlan follows design D5 of category-levels: what a merge will write, read before any
// write. A tree is written as paths, each category under the one its path names; every path is
// unique as it is spelled.
func TestMergePlan(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		name         string
		tree         []string
		source, into string
		pairs        []string // « from > into », in the order of the plan
		moved        []string // « category > new parent »
		want         error
	}{
		{
			name: "subcategories reunited on three levels",
			tree: []string{
				"But", "But/Outils", "But/Outils/Tests", "But/Outils/Tests/Unitaires",
				"Source", "Source/outils", "Source/outils/TESTS", "Source/outils/TESTS/unitaires",
			},
			source: "Source", into: "But",
			pairs: []string{
				"Source > But", "Source/outils > But/Outils", "Source/outils/TESTS > But/Outils/Tests",
				"Source/outils/TESTS/unitaires > But/Outils/Tests/Unitaires",
			},
		},
		{
			name:   "a branch without twin moves whole",
			tree:   []string{"But", "But/Outils", "Source", "Source/Photo", "Source/Photo/Outils", "Source/Photo/Outils/Tests"},
			source: "Source", into: "But",
			pairs: []string{"Source > But"},
			moved: []string{"Source/Photo > But"},
		},
		{
			name: "pairs level after level, what moves under the twin it has",
			tree: []string{
				"But", "But/A", "But/B", "But/B/C",
				"Source", "Source/B", "Source/A", "Source/B/D", "Source/B/C", "Source/A/C",
			},
			source: "Source", into: "But",
			pairs: []string{"Source > But", "Source/B > But/B", "Source/A > But/A", "Source/B/C > But/B/C"},
			moved: []string{"Source/B/D > But/B", "Source/A/C > But/A"},
		},
		{
			name:   "the merged category is no twin of the one it holds",
			tree:   []string{"Infra", "Infra/Cloud", "Infra/Cloud/cloud"},
			source: "Infra/Cloud", into: "Infra",
			pairs: []string{"Infra/Cloud > Infra"},
			moved: []string{"Infra/Cloud/cloud > Infra"},
		},
		{
			name:   "the merged category is no twin inside the branch it leaves",
			tree:   []string{"Tech", "Tech/Dev", "Tech/Dev/Outils", "Tech/Dev/Outils/Dev", "Tech/Dev/Outils/Dev/Outils"},
			source: "Tech/Dev/Outils", into: "Tech",
			pairs: []string{"Tech/Dev/Outils > Tech", "Tech/Dev/Outils/Dev > Tech/Dev"},
			moved: []string{"Tech/Dev/Outils/Dev/Outils > Tech/Dev"},
		},
		{
			name:   "a target directly below is refused",
			tree:   []string{"Source", "Source/But"},
			source: "Source", into: "Source/But", want: store.ErrInvalidMergeTarget,
		},
		{
			name:   "a target three levels below is refused",
			tree:   []string{"Source", "Source/A", "Source/A/B", "Source/A/B/But"},
			source: "Source", into: "Source/A/B/But", want: store.ErrInvalidMergeTarget,
		},
		{
			name:   "itself is refused",
			tree:   []string{"Source"},
			source: "Source", into: "Source", want: store.ErrInvalidMergeTarget,
		},
	} {
		t.Run(c.name, func(t *testing.T) {
			e := newEditEnv(t)
			ids, paths := e.paths(t, c.tree...)
			plan, err := store.PlanMergeForTest(t, e.st, e.owner, ids[c.source], ids[c.into])
			if !errors.Is(err, c.want) {
				t.Fatalf("err = %v, want %v", err, c.want)
			}
			if got := named(plan.Pairs, paths); !slices.Equal(got, c.pairs) {
				t.Errorf("pairs = %q, want %q", got, c.pairs)
			}
			if got := named(plan.Moved, paths); !slices.Equal(got, c.moved) {
				t.Errorf("moved = %q, want %q", got, c.moved)
			}
		})
	}

	t.Run("two loops of the same names end", func(t *testing.T) {
		e := newEditEnv(t)
		ids, paths := e.paths(t, "Un", "Un/Deux", "Autre", "Autre/Un", "Autre/Un/Deux")
		one, two := ids["Un/Deux"], ids["Autre/Un/Deux"]
		storetest.SetCategoryParent(t, e.path, e.owner, ids["Un"], &one)
		storetest.SetCategoryParent(t, e.path, e.owner, ids["Autre/Un"], &two)
		plan, err := store.PlanMergeForTest(t, e.st, e.owner, ids["Un"], ids["Autre/Un"])
		if err != nil {
			t.Fatal(err)
		}
		if got, want := named(plan.Pairs, paths), []string{"Un > Autre/Un", "Un/Deux > Autre/Un/Deux"}; !slices.Equal(got, want) || len(plan.Moved) != 0 {
			t.Errorf("pairs = %q, moved %v; want %q, none", got, plan.Moved, want)
		}
	})
}

// paths adds categories of the owner from their paths, a parent before those it holds, and returns
// their ids by path and their paths by id.
func (e *editEnv) paths(t *testing.T, tree ...string) (ids map[string]int64, paths map[int64]string) {
	t.Helper()
	ids, paths = map[string]int64{}, map[int64]string{}
	for _, path := range tree {
		c := storetest.NewCategory{Name: path, Status: "active"}
		if at := strings.LastIndex(path, "/"); at >= 0 {
			parent, ok := ids[path[:at]]
			if !ok {
				t.Fatalf("no parent for %q", path)
			}
			c.Name, c.ParentID = path[at+1:], &parent
		}
		id := storetest.AddCategory(t, e.path, e.owner, c)
		ids[path], paths[id] = id, path
	}
	return ids, paths
}

// named writes pairs of ids as their paths.
func named(pairs [][2]int64, paths map[int64]string) []string {
	var names []string
	for _, pair := range pairs {
		names = append(names, paths[pair[0]]+" > "+paths[pair[1]])
	}
	return names
}
