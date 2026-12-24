package store_test

import (
	"context"
	"reflect"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// startingCategory is a category of a starting tree: its parent, "" for a root, the description
// given to the AI, and the colour and the icon of its own, "" for none.
type startingCategory struct {
	name, parent, description, color, icon string
}

// startingTree is the tree of a new user: docs/metier.md section 6, in the order of its table, with
// the colours of design D6 of category-icons. It is the oracle of the seeding, written apart from
// the store's startingTree.
var startingTree = []startingCategory{
	{name: "Tech", description: "Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.", color: "#3F71D3", icon: "computer"},
	{name: "Dev", parent: "Tech", description: "Développement logiciel : langages, frameworks, bases de données, conception, tests.", icon: "code"},
	{name: "Java & Spring", parent: "Dev", description: "Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.", icon: "cup"},
	{name: "Bases de données", parent: "Dev", description: "SQL et NoSQL : modélisation, requêtes, index, performances, migrations.", icon: "database"},
	{name: "Front & mobile", parent: "Dev", description: "Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.", icon: "smartphone"},
	{name: "Architecture & pratiques", parent: "Dev", description: "Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.", icon: "layers"},
	{name: "IA", parent: "Tech", description: "Intelligence artificielle, en particulier appliquée au développement.", color: "#895FC9", icon: "sparkles"},
	{name: "Outils & agents", parent: "IA", description: "Assistants de code, agents et outils construits sur l'IA.", icon: "magic_wand"},
	{name: "Modèles", parent: "IA", description: "Modèles d'IA : sorties, comparaisons, capacités, prix, fonctionnement.", icon: "brain"},
	{name: "Usages au quotidien", parent: "IA", description: "Se servir de l'IA hors du développement : écrire, chercher, s'organiser.", icon: "person"},
	{name: "Infra & DevOps", parent: "Tech", description: "Infrastructure, déploiement, exploitation, réseau, NAS.", color: "#088187", icon: "server"},
	{name: "Conteneurs & orchestration", parent: "Infra & DevOps", description: "Docker, images, Compose, Kubernetes, Helm.", icon: "package"},
	{name: "CI/CD", parent: "Infra & DevOps", description: "Intégration et déploiement continus : pipelines, GitHub Actions, livraison.", icon: "cycle"},
	{name: "Cloud", parent: "Infra & DevOps", description: "Services des hébergeurs cloud : GCP, AWS, Azure, coûts.", icon: "cloud"},
	{name: "Auto-hébergement", parent: "Infra & DevOps", description: "Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.", icon: "hard_drive"},
	{name: "Actus", parent: "Tech", description: "Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.", color: "#667789", icon: "newspaper"},
	{name: "Cuisine", description: "Recettes, techniques et astuces de cuisine.", color: "#BC5805", icon: "cutlery"},
	{name: "Jeux vidéo", description: "Jeux, matériel, émulation.", color: "#AD52A7", icon: "game_controller"},
	{name: "Maison & quotidien", description: "Entretien de la maison, astuces de la vie de tous les jours.", color: "#946F04", icon: "house"},
	{name: "Ménage", parent: "Maison & quotidien", description: "Nettoyer, laver, détacher, désodoriser.", icon: "bubbles"},
	{name: "Bricolage", parent: "Maison & quotidien", description: "Réparer, monter, peindre, choisir ses outils et ses matériaux.", icon: "hammer"},
	{name: "Astuces pratiques", parent: "Maison & quotidien", description: "Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.", icon: "light_bulb"},
	{name: "Plantes", description: "Entretien des plantes d'intérieur et d'extérieur.", color: "#32851B", icon: "leaf"},
	{name: "Voyages & sorties", description: "Lieux à visiter, restaurants, sorties, voyages.", color: "#C64955", icon: "airplane"},
	{name: "Lille", parent: "Voyages & sorties", description: "Restaurants, sorties et lieux de Lille et de ses environs.", icon: "map_pin"},
}

// startingTypeDescriptions is the column « Quand l'utiliser » of docs/metier.md section 7 for each
// starting type, by key. It is the oracle of *_analysis_subjects.sql, written apart from it.
var startingTypeDescriptions = map[string]string{
	"tech_article": "Article, annonce, notes de version, billet de blog technique.",
	"tutorial":     "Marche à suivre pour obtenir un résultat.",
	"tip":          "Conseil court et pratique.",
	"recipe":       "Recette de cuisine.",
	"place":        "Endroit à visiter : restaurant, bar, musée, balade, ville.",
	"resource":     "Outil, librairie, dépôt, site ou service à retenir.",
	"note":         "Idée, chose entendue, réflexion personnelle.",
}

// formerTree is the starting tree of before 16 December 2026 (docs/metier.md section 6 until
// then), depth-first: each root followed by its sub-categories, each root with its colour of the
// category palette chosen on 7 December 2026 (category-palette proposal; the stored colours of
// app/src/ui/categoryPalette.ts, in the same order). The shared users of the tests have it
// (newUser). It is the oracle of migration 00014, written independently of the store's
// FormerStartingTree.
var formerTree = []startingCategory{
	{name: "Dev", description: "Développement logiciel : langages, frameworks, bases de données, conception, tests.", color: "#3F71D3"},
	{name: "Java & Spring", parent: "Dev"},
	{name: "Bases de données", parent: "Dev"},
	{name: "Front & mobile", parent: "Dev"},
	{name: "Architecture & pratiques", parent: "Dev"},
	{name: "IA", description: "Intelligence artificielle, en particulier appliquée au développement.", color: "#895FC9"},
	{name: "Outils & agents", parent: "IA"},
	{name: "Modèles", parent: "IA"},
	{name: "Usages au quotidien", parent: "IA"},
	{name: "Infra & DevOps", description: "Infrastructure, déploiement, exploitation, réseau, NAS.", color: "#088187"},
	{name: "Conteneurs & orchestration", parent: "Infra & DevOps"},
	{name: "CI/CD", parent: "Infra & DevOps"},
	{name: "Cloud", parent: "Infra & DevOps"},
	{name: "Auto-hébergement", parent: "Infra & DevOps"},
	{name: "Actu tech", description: "Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.", color: "#667789"},
	{name: "Maison & quotidien", description: "Entretien de la maison, astuces de la vie de tous les jours.", color: "#946F04"},
	{name: "Ménage", parent: "Maison & quotidien"},
	{name: "Bricolage", parent: "Maison & quotidien"},
	{name: "Astuces pratiques", parent: "Maison & quotidien"},
	{name: "Cuisine", description: "Recettes, techniques et astuces de cuisine.", color: "#BC5805"},
	{name: "Plantes", description: "Entretien des plantes d'intérieur et d'extérieur.", color: "#32851B"},
	{name: "Jeux vidéo", description: "Jeux, matériel, émulation.", color: "#AD52A7"},
	{name: "Voyages & sorties", description: "Lieux à visiter, restaurants, sorties, voyages.", color: "#C64955"},
	{name: "Lille", parent: "Voyages & sorties"},
}

// startingColor is the palette colour of the root name of the former starting tree in the oracle.
func startingColor(t *testing.T, name string) string {
	t.Helper()
	for _, c := range formerTree {
		if c.name == name && c.parent == "" {
			return c.color
		}
	}
	t.Fatalf("%q is no starting root", name)
	return ""
}

// assertTree checks that the categories of userID are exactly tree, once, with ids in depth-first
// order, each with the parent, the description and the colour of its own tree gives it.
func assertTree(t *testing.T, st *store.Store, userID string, tree []startingCategory) []store.CategoryRowForTest {
	t.Helper()
	rows := store.CategoryRowsForTest(t, st, userID)
	if len(rows) != len(tree) {
		t.Fatalf("categories = %d, want %d", len(rows), len(tree))
	}
	idByName := map[string]int64{}
	for i, row := range rows {
		want := tree[i]
		idByName[row.Name] = row.ID
		if row.Name != want.name || row.UserID != userID || row.Status != "active" || row.Deleted || row.ProposalReason != nil {
			t.Errorf("category %d = %+v, want %q of the user, active, without reason", i, row, want.name)
		}
		var parentID *int64
		if want.parent != "" {
			parentID = ptr(idByName[want.parent])
		}
		if !equalPtr(row.ParentID, parentID) || !equalPtr(row.Description, textOrNil(want.description)) ||
			!equalPtr(row.Color, textOrNil(want.color)) || !equalPtr(row.Icon, textOrNil(want.icon)) {
			t.Errorf("category %q: parent %v, description %v, colour %v, icon %v; want parent %q, %q, %q and %q",
				row.Name, row.ParentID, row.Description, row.Color, row.Icon, want.parent, want.description, want.color, want.icon)
		}
	}
	return rows
}

// newStartingUser creates a user as production does, with the tree of a new user.
func newStartingUser(t *testing.T, st *store.Store, name string) string {
	t.Helper()
	id, err := st.CreateUser(context.Background(), name, "hash-"+name)
	if err != nil {
		t.Fatalf("CreateUser: %v", err)
	}
	return id
}

func TestCategorySeeding(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("A user created before the categories gets them once", func(t *testing.T) {
		st, userID, _, _ := openVersion5(t)

		for range 2 {
			id, err := st.EnsureSingleUser(ctx, "hash")
			if err != nil {
				t.Fatalf("EnsureSingleUser: %v", err)
			}
			if id != userID {
				t.Fatalf("EnsureSingleUser = %q, want the existing user %q", id, userID)
			}
		}
		assertTree(t, st, userID, startingTree)
		if store.CategoriesSeededAtForTest(t, st, userID) == nil {
			t.Error("categories_seeded_at is NULL after the catch-up")
		}
	})

	// Requirement « Every user starts with the tree of metier.md §6 » of category-icons.
	t.Run("The starting tree has three levels", func(t *testing.T) {
		st := storetest.Open(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		rows := assertTree(t, st, userID, startingTree)
		byID, byName := map[int64]store.CategoryRowForTest{}, map[string]store.CategoryRowForTest{}
		for _, row := range rows {
			byID[row.ID], byName[row.Name] = row, row
		}
		above := func(row store.CategoryRowForTest) []string {
			var names []string
			for row.ParentID != nil {
				row = byID[*row.ParentID]
				names = append(names, row.Name)
			}
			return names
		}
		for name, want := range map[string][]string{
			"Tech": nil, "Dev": {"Tech"}, "IA": {"Tech"}, "Infra & DevOps": {"Tech"}, "Actus": {"Tech"}, "Java & Spring": {"Dev", "Tech"},
		} {
			if got := above(byName[name]); !slices.Equal(got, want) {
				t.Errorf("above %q: %q, want %q", name, got, want)
			}
		}
		for _, row := range rows {
			if names := above(row); len(names) > 2 {
				t.Errorf("%q has %d categories above it: %q", row.Name, len(names), names)
			}
		}
	})

	t.Run("A user who has the former tree keeps it", func(t *testing.T) {
		st := storetest.Open(t)
		userID, err := st.CreateUserWithTree(ctx, "owner", "hash", store.FormerStartingTree)
		if err != nil {
			t.Fatalf("CreateUserWithTree: %v", err)
		}
		before, sequence := assertTree(t, st, userID, formerTree), store.SequenceForTest(t, st)
		if id, err := st.EnsureSingleUser(ctx, "hash"); err != nil || id != userID { // the backend starts
			t.Fatalf("EnsureSingleUser = %q, %v; want %q", id, err, userID)
		}
		if after := assertTree(t, st, userID, formerTree); !reflect.DeepEqual(after, before) || store.SequenceForTest(t, st) != sequence {
			t.Errorf("the categories changed:\nbefore %+v\nafter  %+v", before, after)
		}
	})

	t.Run("a new user's category of a former name has the icon the migration gives it", func(t *testing.T) {
		st := storetest.Open(t)
		found := map[string]bool{}
		for _, row := range store.CategoryRowsForTest(t, st, newStartingUser(t, st, "first")) {
			name := row.Name
			if name == "Actus" {
				name = "Actu tech"
			}
			want, former := formerIcons[name]
			if !former {
				if name != "Tech" {
					t.Errorf("%q is neither a former name nor Tech", name)
				}
				continue
			}
			found[name] = true
			if row.Icon == nil || *row.Icon != want {
				t.Errorf("%q has the icon %v, the migration gives %s", row.Name, row.Icon, want)
			}
		}
		if len(found) != len(formerIcons) {
			t.Errorf("%d former names in the new tree, want %d", len(found), len(formerIcons))
		}
	})

	t.Run("CreateUser seeds the starting tree, one change_seq per category, and sets the marker", func(t *testing.T) {
		st, clock := openWithClock(t)
		before := store.SequenceForTest(t, st)

		userID := newStartingUser(t, st, "first")

		rows := assertTree(t, st, userID, startingTree)
		if got := store.SequenceForTest(t, st); got != before+int64(len(startingTree)) {
			t.Errorf("sequence = %d, want %d (one value per category)", got, before+int64(len(startingTree)))
		}
		date := clock.Now().UTC().Format(store.TimeLayout)
		seen := map[int64]bool{}
		for _, row := range rows {
			if row.ChangeSeq <= before || seen[row.ChangeSeq] {
				t.Errorf("category %q change_seq = %d, want a distinct value above %d", row.Name, row.ChangeSeq, before)
			}
			seen[row.ChangeSeq] = true
			if row.CreatedAt != date || row.UpdatedAt != date {
				t.Errorf("category %q dates = %s, %s; want %s from the store clock", row.Name, row.CreatedAt, row.UpdatedAt, date)
			}
		}
		if marker := store.CategoriesSeededAtForTest(t, st, userID); marker == nil || *marker != date {
			t.Errorf("categories_seeded_at = %v, want %s", marker, date)
		}
	})

	t.Run("each user gets their own starting tree", func(t *testing.T) {
		st := storetest.Open(t)
		first := newStartingUser(t, st, "first")
		second := newStartingUser(t, st, "second")

		firstRows := assertTree(t, st, first, startingTree)
		secondRows := assertTree(t, st, second, startingTree)
		firstIDs := map[int64]bool{}
		for _, row := range firstRows {
			firstIDs[row.ID] = true
		}
		for _, row := range secondRows {
			if firstIDs[row.ID] || (row.ParentID != nil && firstIDs[*row.ParentID]) {
				t.Errorf("second user's category %q (id %d, parent %v) shares an id with the first user's", row.Name, row.ID, row.ParentID)
			}
		}
	})

	t.Run("a token rotation and the catch-up happen in the same start", func(t *testing.T) {
		st, userID, _, _ := openVersion5(t)

		id, err := st.EnsureSingleUser(ctx, "new-hash")
		if err != nil || id != userID {
			t.Fatalf("EnsureSingleUser = %q, %v; want %q", id, err, userID)
		}
		if got := store.TokenHashForTest(t, st, userID); got != "new-hash" {
			t.Errorf("token hash = %q, want new-hash", got)
		}
		assertTree(t, st, userID, startingTree)
	})

	t.Run("a seeded user is not seeded again at the next start", func(t *testing.T) {
		st := storetest.Open(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		sequence := store.SequenceForTest(t, st)
		if _, err := st.EnsureSingleUser(ctx, "hash"); err != nil {
			t.Fatalf("EnsureSingleUser again: %v", err)
		}
		assertTree(t, st, userID, startingTree)
		if got := store.SequenceForTest(t, st); got != sequence {
			t.Errorf("sequence = %d after a second start, want %d unchanged", got, sequence)
		}
	})
	t.Run("a tree of any depth is seeded, each category before those under it, in their order", func(t *testing.T) {
		st, clock := openWithClock(t)
		before := store.SequenceForTest(t, st)
		userID, err := st.CreateUserWithTree(ctx, "first", "hash", []store.StartingCategory{
			{Name: "Une", Description: "La première.", Color: "#AA0000", Children: []store.StartingCategory{
				{Name: "Deux", Description: "La deuxième.", Children: []store.StartingCategory{{Name: "Trois", Color: "#3A7D44"}, {Name: "Quatre"}}},
				{Name: "Cinq"},
			}},
			{Name: "Six"},
		})
		if err != nil {
			t.Fatalf("CreateUserWithTree: %v", err)
		}
		rows := assertTree(t, st, userID, []startingCategory{
			{name: "Une", description: "La première.", color: "#AA0000"},
			{name: "Deux", parent: "Une", description: "La deuxième."},
			{name: "Trois", parent: "Deux", color: "#3A7D44"},
			{name: "Quatre", parent: "Deux"},
			{name: "Cinq", parent: "Une"},
			{name: "Six"},
		})
		for i, row := range rows {
			if row.ID != rows[0].ID+int64(i) || row.ChangeSeq != before+int64(i)+1 {
				t.Errorf("category %q: id %d, change_seq %d; want the next ones", row.Name, row.ID, row.ChangeSeq)
			}
		}
		if marker := store.CategoriesSeededAtForTest(t, st, userID); marker == nil || *marker != clock.Now().UTC().Format(store.TimeLayout) {
			t.Errorf("categories_seeded_at = %v, want the date of the seeding", marker)
		}
	})

	t.Run("the former starting tree is the one of before 16 December 2026", func(t *testing.T) {
		st := storetest.Open(t)
		assertTree(t, st, newUser(t, st, "first"), formerTree)
	})
}

func TestContentTypes(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("lists the seven starting types in the order of metier.md, for every user alike", func(t *testing.T) {
		st := storetest.Open(t)
		newUser(t, st, "first")
		newUser(t, st, "second")

		types, err := st.ContentTypes(ctx)
		if err != nil {
			t.Fatalf("ContentTypes: %v", err)
		}
		want := []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note"}
		if len(types) != len(want) {
			t.Fatalf("ContentTypes = %d types, want %d", len(types), len(want))
		}
		for i, ct := range types {
			if ct.ID != int64(i+1) || ct.Key != want[i] || ct.Status != "active" || !ct.HasTemplate || ct.ChangeSeq == 0 {
				t.Errorf("type %d = %+v, want id %d %s active with a template and a change_seq", i, ct, i+1, want[i])
			}
		}
		if types[0].Name != "Article technique" || types[6].Name != "Note perso" {
			t.Errorf("names = %q … %q, want Article technique … Note perso", types[0].Name, types[6].Name)
		}
	})
}

func TestCategories(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("lists the starting tree of a new user by id", func(t *testing.T) {
		st := storetest.Open(t)
		userID := newStartingUser(t, st, "first")

		categories, err := st.Categories(ctx, userID)
		if err != nil {
			t.Fatalf("Categories: %v", err)
		}
		rows := store.CategoryRowsForTest(t, st, userID)
		if len(categories) != len(rows) {
			t.Fatalf("Categories = %d, want %d", len(categories), len(rows))
		}
		for i, c := range categories {
			row := rows[i]
			if c.ID != row.ID || c.Name != row.Name || c.Status != row.Status || c.ChangeSeq != row.ChangeSeq ||
				!equalPtr(c.Description, row.Description) || !equalPtr(c.ParentID, row.ParentID) {
				t.Errorf("category %d = %+v, want %+v", i, c, row)
			}
		}
	})

	t.Run("lists only the user's categories", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		first := newUser(t, st, "first")
		second := newUser(t, st, "second")
		secret := storetest.AddCategory(t, path, second, storetest.NewCategory{Name: "Jardin secret", Status: "active"})

		categories, err := st.Categories(ctx, first)
		if err != nil {
			t.Fatalf("Categories: %v", err)
		}
		own := map[int64]bool{}
		for _, row := range store.CategoryRowsForTest(t, st, first) {
			own[row.ID] = true
		}
		if len(categories) != len(formerTree) {
			t.Errorf("first user's categories = %d, want %d", len(categories), len(formerTree))
		}
		for _, c := range categories {
			if !own[c.ID] || c.ID == secret || c.Name == "Jardin secret" {
				t.Errorf("first user's list holds %+v, which is not theirs", c)
			}
		}
		others, err := st.Categories(ctx, second)
		if err != nil || len(others) != len(formerTree)+1 || others[len(others)-1].ID != secret {
			t.Errorf("second user's categories = %d (%v), want %d ending with Jardin secret", len(others), err, len(formerTree)+1)
		}
	})

	t.Run("leaves deleted categories out and lists proposed ones with their status", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID := newUser(t, st, "first")
		idByName := map[string]int64{}
		for _, row := range store.CategoryRowsForTest(t, st, userID) {
			idByName[row.Name] = row.ID
		}
		storetest.DeleteCategory(t, path, userID, idByName["Plantes"])
		kubernetes := storetest.AddCategory(t, path, userID, storetest.NewCategory{
			Name: "Kubernetes", Description: ptr("Orchestration de conteneurs."), ParentID: ptr(idByName["Infra & DevOps"]),
			Status: "proposed", ProposalReason: ptr("Plusieurs éléments sur Kubernetes."),
		})

		categories, err := st.Categories(ctx, userID)
		if err != nil {
			t.Fatalf("Categories: %v", err)
		}
		if len(categories) != len(formerTree) {
			t.Fatalf("Categories = %d, want %d (one deleted, one proposed)", len(categories), len(formerTree))
		}
		for _, c := range categories {
			if c.Name == "Plantes" {
				t.Error("the deleted category Plantes is listed")
			}
		}
		last := categories[len(categories)-1]
		if last.ID != kubernetes || last.Status != "proposed" || last.ParentID == nil || *last.ParentID != idByName["Infra & DevOps"] {
			t.Errorf("last category = %+v, want Kubernetes, proposed, under Infra & DevOps", last)
		}
	})

	t.Run("a user whose categories were all deleted does not get them back at the next start", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		rows := store.CategoryRowsForTest(t, st, userID)
		for i := len(rows) - 1; i >= 0; i-- {
			storetest.DeleteCategory(t, path, userID, rows[i].ID)
		}

		if _, err := st.EnsureSingleUser(ctx, "hash"); err != nil {
			t.Fatalf("EnsureSingleUser again: %v", err)
		}
		categories, err := st.Categories(ctx, userID)
		if err != nil || len(categories) != 0 {
			t.Errorf("Categories after a restart = %+v (%v), want none", categories, err)
		}
	})
}
