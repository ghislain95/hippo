package httpapi_test

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/httpapi"
)

// The tests of this file follow openspec/changes/category-icons/specs/category-management/spec.md:
// what a user just created gets, one subtest per scenario, named after it. The users of the other
// fixtures have the former starting tree (docs/dev/testing.md).

// startingTree is the tree of docs/metier.md section 6, in the order of its table: the path of each
// category, its icon, and its colour when it carries one of the palette (category-icons design D6).
// It is the oracle of the tests, written apart from the store's.
var startingTree = []struct{ path, icon, color string }{
	{path: "Tech", icon: "computer", color: "#3F71D3"},
	{path: "Tech › Dev", icon: "code"},
	{path: "Tech › Dev › Java & Spring", icon: "cup"},
	{path: "Tech › Dev › Bases de données", icon: "database"},
	{path: "Tech › Dev › Front & mobile", icon: "smartphone"},
	{path: "Tech › Dev › Architecture & pratiques", icon: "layers"},
	{path: "Tech › IA", icon: "sparkles", color: "#895FC9"},
	{path: "Tech › IA › Outils & agents", icon: "magic_wand"},
	{path: "Tech › IA › Modèles", icon: "brain"},
	{path: "Tech › IA › Usages au quotidien", icon: "person"},
	{path: "Tech › Infra & DevOps", icon: "server", color: "#088187"},
	{path: "Tech › Infra & DevOps › Conteneurs & orchestration", icon: "package"},
	{path: "Tech › Infra & DevOps › CI/CD", icon: "cycle"},
	{path: "Tech › Infra & DevOps › Cloud", icon: "cloud"},
	{path: "Tech › Infra & DevOps › Auto-hébergement", icon: "hard_drive"},
	{path: "Tech › Actus", icon: "newspaper", color: "#667789"},
	{path: "Cuisine", icon: "cutlery", color: "#BC5805"},
	{path: "Jeux vidéo", icon: "game_controller", color: "#AD52A7"},
	{path: "Maison & quotidien", icon: "house", color: "#946F04"},
	{path: "Maison & quotidien › Ménage", icon: "bubbles"},
	{path: "Maison & quotidien › Bricolage", icon: "hammer"},
	{path: "Maison & quotidien › Astuces pratiques", icon: "light_bulb"},
	{path: "Plantes", icon: "leaf", color: "#32851B"},
	{path: "Voyages & sorties", icon: "airplane", color: "#C64955"},
	{path: "Voyages & sorties › Lille", icon: "map_pin"},
}

// newUserFixture is newFixture whose owner was just created, as the service does at its first start.
func newUserFixture(t *testing.T) fixture {
	t.Helper()
	return newFixtureAt(t, filepath.Join(t.TempDir(), "hippo.db"))
}

func TestStartingTree(t *testing.T) {
	t.Parallel()
	// walk gives each listed category with its line of the table and the colour it displays.
	walk := func(t *testing.T, check func(i int, listed map[string]any, color, display string)) {
		t.Helper()
		rows := newUserFixture(t).categories(t)
		if len(rows) != 25 || len(startingTree) != 25 {
			t.Fatalf("%d categories listed, %d in the table; want 25", len(rows), len(startingTree))
		}
		shown := map[string]string{}
		for i, want := range startingTree {
			display := want.color
			if display == "" {
				display = shown[want.path[:strings.LastIndex(want.path, " › ")]]
			}
			shown[want.path] = display
			check(i, rows[i], want.color, display)
		}
	}

	// Requirement « The categories are listed flat ».
	t.Run("The starting tree is listed", func(t *testing.T) {
		ids, last := map[string]any{}, int64(0)
		walk(t, func(i int, listed map[string]any, color, display string) {
			path := startingTree[i].path
			want := map[string]any{"name": path, "parent_id": nil, "status": "active", "item_count": float64(0), "color": nil, "display_color": display}
			if at := strings.LastIndex(path, " › "); at >= 0 {
				want["name"], want["parent_id"] = path[at+len(" › "):], ids[path[:at]]
			}
			if color != "" {
				want["color"] = color
			}
			assertMembers(t, listed, want)
			ids[path] = listed["id"]
			if id := idOf(t, listed); id <= last {
				t.Errorf("category %d is listed after %d, want in creation order", id, last)
			} else {
				last = id
			}
		})
		if ids["Tech › Dev › Java & Spring"] == nil {
			t.Error("Java & Spring is not under Dev, under Tech")
		}
	})

	// Requirement « The starting roots carry the colours of the category palette ».
	t.Run("A new user's starting roots carry their palette colour", func(t *testing.T) {
		carried := map[string]string{}
		walk(t, func(i int, listed map[string]any, color, display string) {
			if color == "" {
				assertMembers(t, listed, map[string]any{"color": nil, "display_color": display})
				return
			}
			assertMembers(t, listed, map[string]any{"color": color, "display_color": color})
			carried[startingTree[i].path] = color
			if path := startingTree[i].path; strings.HasPrefix(path, "Tech › Dev") {
				t.Errorf("%s carries a colour, want it to show the one of Tech", path)
			}
		})
		// One category per colour of the palette, the one of Dev now carried by Tech.
		colors := map[string]bool{}
		for _, color := range startingPalette {
			colors[color] = true
		}
		for path, color := range carried {
			if !colors[color] {
				t.Errorf("%s carries %s, which is no other colour of the palette", path, color)
			}
			delete(colors, color)
		}
		if len(carried) != 9 || len(colors) != 0 {
			t.Errorf("%d categories carry a colour, %v left; want the nine", len(carried), colors)
		}
	})

	// Requirement « The starting categories carry their icon ».
	t.Run("A new user's starting categories carry their icon", func(t *testing.T) {
		walk(t, func(i int, listed map[string]any, _, _ string) {
			icon := startingTree[i].icon
			assertMembers(t, listed, map[string]any{"icon": icon, "display_icon": icon})
			if key, ok := listed["icon"].(string); !ok || !httpapi.CategoryIcon(key).Valid() {
				t.Errorf("%v is no icon of the contract", listed["icon"])
			}
		})
	})
}
