package analysis_test

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// referentielOf builds the batch of userID, with one waiting note, and returns the référentiel
// its request carries.
func (e *env) referentielOf(t *testing.T, userID string) string {
	t.Helper()
	id := e.note(t, userID, "Une idée")
	_, parsed := e.build(t, userID)
	return parsed.of(t, id).referentiel(t)
}

// refBlock returns the lines between <name> and </name> of the référentiel ref.
func refBlock(t *testing.T, ref, name string) []string {
	t.Helper()
	_, rest, ok := strings.Cut(ref, "\n<"+name+">\n")
	if !ok {
		t.Fatalf("no <%s> block in the référentiel:\n%s", name, ref)
	}
	inner, _, ok := strings.Cut(rest, "</"+name+">\n")
	if !ok {
		t.Fatalf("<%s> block not closed", name)
	}
	if inner == "" {
		return nil
	}
	return strings.Split(strings.TrimSuffix(inner, "\n"), "\n")
}

// categoryLine matches a line of the <categories> block: id | path | status | number |[ description].
var categoryLine = regexp.MustCompile(`^([0-9]+) \| ([^|]+) \| (active|proposed) \| [0-9]+ éléments? \|( [^|]+)?$`)

// indexOf returns the index of the first line that equals want, or -1.
func indexOf(lines []string, want string) int {
	for i, line := range lines {
		if line == want {
			return i
		}
	}
	return -1
}

// wantFollowing fails unless lines hold want, one right after the other.
func wantFollowing(t *testing.T, lines []string, want ...string) {
	t.Helper()
	first := indexOf(lines, want[0])
	if first < 0 || first+len(want) > len(lines) || !slices.Equal(lines[first:first+len(want)], want) {
		t.Errorf("lines =\n%s\nwant, one right after the other,\n%s", strings.Join(lines, "\n"), strings.Join(want, "\n"))
	}
}

// under adds the category c of userID under parent, at any level, and returns its id.
func (e *env) under(t *testing.T, userID string, parent int64, c storetest.NewCategory) int64 {
	t.Helper()
	c.ParentID = &parent
	return storetest.AddCategory(t, e.path, userID, c)
}

// categoryID returns the id of the category name of userID.
func (e *env) categoryID(t *testing.T, userID, name string) int64 {
	t.Helper()
	categories, err := e.st.Categories(context.Background(), userID)
	if err != nil {
		t.Fatalf("Categories: %v", err)
	}
	for _, c := range categories {
		if c.Name == name {
			return c.ID
		}
	}
	t.Fatalf("no category %q", name)
	return 0
}

// twoLevelBlock is the <categories> block of the starting tree with a proposed « Kubernetes » under
// « Infra & DevOps », recorded on 16 December 2026 from the code that knew two levels only, before
// any change of the tree (category-levels, design D8), then given the number of items of each
// category (analysis-prompt-13, design D1): a tree of two levels keeps this order, these ids, paths,
// statuses and descriptions.
const twoLevelBlock = `1 | Dev | active | 0 élément | Développement logiciel : langages, frameworks, bases de données, conception, tests.
2 | Dev › Java & Spring | active | 0 élément |
3 | Dev › Bases de données | active | 0 élément |
4 | Dev › Front & mobile | active | 0 élément |
5 | Dev › Architecture & pratiques | active | 0 élément |
6 | IA | active | 0 élément | Intelligence artificielle, en particulier appliquée au développement.
7 | IA › Outils & agents | active | 0 élément |
8 | IA › Modèles | active | 0 élément |
9 | IA › Usages au quotidien | active | 0 élément |
10 | Infra & DevOps | active | 0 élément | Infrastructure, déploiement, exploitation, réseau, NAS.
11 | Infra & DevOps › Conteneurs & orchestration | active | 0 élément |
12 | Infra & DevOps › CI/CD | active | 0 élément |
13 | Infra & DevOps › Cloud | active | 0 élément |
14 | Infra & DevOps › Auto-hébergement | active | 0 élément |
25 | Infra & DevOps › Kubernetes | proposed | 0 élément | Orchestration de conteneurs avec Kubernetes.
15 | Actu tech | active | 0 élément | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.
16 | Maison & quotidien | active | 0 élément | Entretien de la maison, astuces de la vie de tous les jours.
17 | Maison & quotidien › Ménage | active | 0 élément |
18 | Maison & quotidien › Bricolage | active | 0 élément |
19 | Maison & quotidien › Astuces pratiques | active | 0 élément |
20 | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.
21 | Plantes | active | 0 élément | Entretien des plantes d'intérieur et d'extérieur.
22 | Jeux vidéo | active | 0 élément | Jeux, matériel, émulation.
23 | Voyages & sorties | active | 0 élément | Lieux à visiter, restaurants, sorties, voyages.
24 | Voyages & sorties › Lille | active | 0 élément |`

func TestReferentiel(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The types are listed for the AI", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		got := refBlock(t, e.referentielOf(t, userID), "types")
		heads := []string{
			"tech_article | Article technique", "tutorial | Tuto", "tip | Astuce", "recipe | Recette",
			"place | Lieu", "resource | Ressource", "note | Note perso",
		}
		types, err := e.st.ContentTypes(ctx) // their texts are checked against docs/metier.md in internal/store
		if err != nil || len(types) != len(heads) || len(got) != len(heads) {
			t.Fatalf("%d types, %v, in %d lines; want 7:\n%s", len(types), err, len(got), strings.Join(got, "\n"))
		}
		for i, head := range heads {
			if d := types[i].Description; d == nil || *d == "" || got[i] != head+" | active | "+*d {
				t.Errorf("line %q, want %q, active, then its description", got[i], head)
			}
		}
	})

	t.Run("Two users see the same types", func(t *testing.T) {
		e := newEnv(t)
		first, second := e.user(t, "first"), e.user(t, "second")
		a := refBlock(t, e.referentielOf(t, first), "types")
		b := refBlock(t, e.referentielOf(t, second), "types")
		if len(a) != 7 || strings.Join(a, "\n") != strings.Join(b, "\n") {
			t.Errorf("types differ:\n%v\n%v", a, b)
		}
	})

	t.Run("A new user gets the starting tree", func(t *testing.T) {
		e := newEnv(t)
		userID := e.startingUser(t, "owner")
		lines := refBlock(t, e.referentielOf(t, userID), "categories")
		roots := 0
		for _, line := range lines {
			m := categoryLine.FindStringSubmatch(line)
			if m == nil {
				t.Fatalf("line %q does not read id | path | status | description", line)
			}
			if m[3] != "active" {
				t.Errorf("line %q is not active", line)
			}
			if !strings.Contains(m[2], " › ") {
				roots++
			}
			if m[4] == "" {
				t.Errorf("line %q has no description", line)
			}
		}
		if len(lines) != 25 || roots != 6 {
			t.Errorf("%d lines, %d roots; want 25, 6", len(lines), roots)
		}
		// Word for word the one of docs/metier.md section 6, which Ghislain confirms.
		want := fmt.Sprintf("%d | Tech | active | 0 élément | Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.", e.categoryID(t, userID, "Tech"))
		if lines[0] != want {
			t.Errorf("first line %q, want %q", lines[0], want)
		}
	})

	t.Run("Deleting every category does not bring them back", func(t *testing.T) {
		e := newEnv(t)
		userID, err := e.st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		categories, err := e.st.Categories(ctx, userID)
		if err != nil {
			t.Fatalf("Categories: %v", err)
		}
		// Sub-categories first, as a user would empty a category before deleting it.
		for i := len(categories) - 1; i >= 0; i-- {
			storetest.DeleteCategory(t, e.path, userID, categories[i].ID)
		}
		if _, err := e.st.EnsureSingleUser(ctx, "hash"); err != nil { // the backend starts again
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		ref := e.referentielOf(t, userID)
		if lines := refBlock(t, ref, "categories"); len(lines) != 0 {
			t.Errorf("<categories> lists %d lines, want none", len(lines))
		}
		if !strings.Contains(ref, "\n<categories>\n</categories>\n") {
			t.Errorf("the empty <categories> block is not written as such:\n%s", ref)
		}
	})

	t.Run("A user never sees another user's categories", func(t *testing.T) {
		e := newEnv(t)
		first, second := e.startingUser(t, "first"), e.startingUser(t, "second")
		storetest.AddCategory(t, e.path, second, storetest.NewCategory{
			Name: "Jardin secret", Description: ptr("Ce que garde le second utilisateur."), Status: "active",
		})
		ref := e.referentielOf(t, first)
		if strings.Contains(ref, "Jardin secret") {
			t.Error("the first user's référentiel names the second user's category")
		}
		mine, err := e.st.Categories(ctx, first)
		if err != nil {
			t.Fatalf("Categories: %v", err)
		}
		owned := map[string]bool{}
		for _, c := range mine {
			owned[strconv.FormatInt(c.ID, 10)] = true
		}
		for _, line := range refBlock(t, ref, "categories") {
			if id, _, _ := strings.Cut(line, " | "); !owned[id] {
				t.Errorf("line %q lists a category that is not the first user's", line)
			}
		}
		if !strings.Contains(e.referentielOf(t, second), " | Jardin secret | active | ") {
			t.Error("the second user's référentiel lacks their own category")
		}
	})

	t.Run("A sub-category follows its root with its path", func(t *testing.T) {
		e := newEnv(t)
		userID := e.startingUser(t, "owner")
		lines := refBlock(t, e.referentielOf(t, userID), "categories")
		spring := fmt.Sprintf("%d | Tech › Dev › Java & Spring | active | 0 élément | Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.",
			e.categoryID(t, userID, "Java & Spring"))
		wantFollowing(t, lines,
			fmt.Sprintf("%d | Tech | active | 0 élément | Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.", e.categoryID(t, userID, "Tech")),
			fmt.Sprintf("%d | Tech › Dev | active | 0 élément | Développement logiciel : langages, frameworks, bases de données, conception, tests.",
				e.categoryID(t, userID, "Dev")),
			spring)
		java := indexOf(lines, spring)
		ia := indexOf(lines, fmt.Sprintf("%d | Tech › IA | active | 0 élément | Intelligence artificielle, en particulier appliquée au développement.",
			e.categoryID(t, userID, "IA")))
		if java < 0 || ia < 0 || java >= ia {
			t.Errorf("lines of Java & Spring and IA at %d and %d; want both, in this order:\n%s", java, ia, strings.Join(lines, "\n"))
		}
	})

	t.Run("A root category carries its description", func(t *testing.T) {
		e := newEnv(t)
		userID := e.startingUser(t, "owner")
		want := fmt.Sprintf("%d | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.", e.categoryID(t, userID, "Cuisine"))
		if indexOf(refBlock(t, e.referentielOf(t, userID), "categories"), want) < 0 {
			t.Errorf("no line %q", want)
		}
	})

	t.Run("Proposed categories are listed with their status", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		infra := e.categoryID(t, userID, "Infra & DevOps")
		id := storetest.AddCategory(t, e.path, userID, storetest.NewCategory{
			Name: "Kubernetes", Description: ptr("Orchestration de conteneurs avec Kubernetes."), ParentID: &infra,
			Status: "proposed", ProposalReason: ptr("Plusieurs articles sur Kubernetes."),
		})
		lines := refBlock(t, e.referentielOf(t, userID), "categories")
		got := indexOf(lines, fmt.Sprintf("%d | Infra & DevOps › Kubernetes | proposed | 0 élément | Orchestration de conteneurs avec Kubernetes.", id))
		last := indexOf(lines, fmt.Sprintf("%d | Infra & DevOps › Auto-hébergement | active | 0 élément |", e.categoryID(t, userID, "Auto-hébergement")))
		if got < 0 || last < 0 || got != last+1 {
			t.Errorf("Kubernetes at line %d, last starting sub-category of Infra & DevOps at %d; want right after:\n%s",
				got, last, strings.Join(lines, "\n"))
		}
	})

	t.Run("A tree of two levels gives the same block as before", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		e.under(t, userID, e.categoryID(t, userID, "Infra & DevOps"), storetest.NewCategory{
			Name: "Kubernetes", Description: ptr("Orchestration de conteneurs avec Kubernetes."),
			Status: "proposed", ProposalReason: ptr("Plusieurs articles sur Kubernetes."),
		})
		if got := strings.Join(refBlock(t, e.referentielOf(t, userID), "categories"), "\n"); got != twoLevelBlock {
			t.Errorf("<categories> =\n%s\nwant\n%s", got, twoLevelBlock)
		}
	})

	t.Run("A category of the fourth level is listed with its whole path", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		java := e.categoryID(t, userID, "Java & Spring")
		boot := e.under(t, userID, java, storetest.NewCategory{Name: "Spring Boot", Status: "active"})
		tests := e.under(t, userID, boot, storetest.NewCategory{Name: "Tests", Status: "active"})
		wantFollowing(t, refBlock(t, e.referentielOf(t, userID), "categories"),
			fmt.Sprintf("%d | Dev › Java & Spring | active | 0 élément |", java),
			fmt.Sprintf("%d | Dev › Java & Spring › Spring Boot | active | 0 élément |", boot),
			fmt.Sprintf("%d | Dev › Java & Spring › Spring Boot › Tests | active | 0 élément |", tests),
			fmt.Sprintf("%d | Dev › Bases de données | active | 0 élément |", e.categoryID(t, userID, "Bases de données")))
	})

	t.Run("A moved category is listed at its new place", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		dev := e.categoryID(t, userID, "Dev")
		tech := storetest.AddCategory(t, e.path, userID, storetest.NewCategory{Name: "Tech", Status: "active"})
		storetest.SetCategoryParent(t, e.path, userID, dev, &tech)
		want := []string{
			fmt.Sprintf("%d | Tech | active | 0 élément |", tech),
			fmt.Sprintf("%d | Tech › Dev | active | 0 élément | Développement logiciel : langages, frameworks, bases de données, conception, tests.", dev),
		}
		for _, name := range []string{"Java & Spring", "Bases de données", "Front & mobile", "Architecture & pratiques"} {
			want = append(want, fmt.Sprintf("%d | Tech › Dev › %s | active | 0 élément |", e.categoryID(t, userID, name), name))
		}
		lines := refBlock(t, e.referentielOf(t, userID), "categories")
		wantFollowing(t, lines, want...)
		if len(lines) != 25 {
			t.Errorf("%d lines, want the 24 starting categories and Tech, once each", len(lines))
		}
	})

	t.Run("A deleted category is not listed", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		storetest.DeleteCategory(t, e.path, userID, e.categoryID(t, userID, "Plantes"))
		if ref := e.referentielOf(t, userID); strings.Contains(ref, "Plantes") {
			t.Errorf("the référentiel names a deleted category:\n%s", ref)
		}
	})
}

// TestReferentielIcons follows the requirement « The référentiel lists types and categories in a
// stable order » of openspec/changes/category-icons/specs/classification/spec.md: no icon reaches
// the AI (RG-130).
func TestReferentielIcons(t *testing.T) {
	t.Parallel()
	t.Run("An icon changes nothing the AI receives", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		id := e.note(t, userID, "Une idée")
		read := func() string {
			_, parsed := e.build(t, userID)
			return parsed.of(t, id).referentiel(t)
		}
		before := read()
		icon := "carrot"
		updated, err := e.st.UpdateCategory(context.Background(), userID, e.categoryID(t, userID, "Cuisine"),
			store.CategoryEdit{Icon: store.Change[string]{Set: true, Value: &icon}})
		if err != nil || updated.DisplayIcon() != icon {
			t.Fatalf("UpdateCategory = %+v, %v; want the icon", updated, err)
		}
		after := read()
		if after != before {
			t.Errorf("the référentiel changed:\n%s\nwas\n%s", after, before)
		}
		for _, key := range []string{"carrot", "folder", "icon"} {
			if strings.Contains(after, key) {
				t.Errorf("the référentiel holds %q", key)
			}
		}
	})

	t.Run("the icons of a new user are not in the référentiel", func(t *testing.T) {
		e := newEnv(t)
		ref := e.referentielOf(t, e.startingUser(t, "owner"))
		for _, key := range []string{"computer", "smartphone", "magic_wand", "game_controller", "light_bulb", "map_pin", "icon"} {
			if strings.Contains(ref, key) {
				t.Errorf("the référentiel holds %q", key)
			}
		}
	})
}

// carry attaches the tag name of userID, created when new, to n new public notes of userID.
func (e *env) carry(t *testing.T, userID, name string, n int, tags map[string]int64) []string {
	t.Helper()
	id, ok := tags[name]
	if !ok {
		id = storetest.AddTag(t, e.path, userID, name)
		tags[name] = id
	}
	var items []string
	for i := range n {
		item := e.note(t, userID, fmt.Sprintf("Note %s %d", name, i))
		storetest.AttachTag(t, e.path, userID, item, id)
		items = append(items, item)
	}
	return items
}

func TestReferentielTags(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The tags block is empty", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		ref := e.referentielOf(t, userID)
		if !strings.HasSuffix(ref, "\n</categories>\n<tags>\n</tags>\n</referentiel>") || !strings.HasPrefix(ref, "<referentiel>\n<types>\n") {
			t.Errorf("a user without any tag has a non-empty <tags> block:\n%s", ref)
		}
	})

	t.Run("Tags are listed most used first, then by name", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		tags := map[string]int64{}
		// Created in another order than the expected one, so that neither the id nor the
		// creation order gives it.
		e.carry(t, userID, "docker", 1, tags)
		e.carry(t, userID, "go", 3, tags)
		e.carry(t, userID, "ansible", 1, tags)
		got := refBlock(t, e.referentielOf(t, userID), "tags")
		if len(got) != 1 || got[0] != "go, ansible, docker" {
			t.Errorf("<tags> = %q, want the single line go, ansible, docker", got)
		}
	})

	t.Run("At most 300 tags are listed", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		carriers := []string{e.note(t, userID, "Premier"), e.note(t, userID, "Second")}
		tags := make([]string, 300)
		for i := range tags {
			tags[i] = fmt.Sprintf("tag-%03d", i)
		}
		storetest.AddTagsCarriedBy(t, e.path, userID, tags, carriers...)
		storetest.AttachTag(t, e.path, userID, carriers[0], storetest.AddTag(t, e.path, userID, "zzz-rare"))
		got := refBlock(t, e.referentielOf(t, userID), "tags")
		if len(got) != 1 {
			t.Fatalf("<tags> holds %d lines, want 1", len(got))
		}
		names := strings.Split(got[0], ", ")
		if len(names) != 300 || slices.Contains(names, "zzz-rare") {
			t.Errorf("<tags> lists %d names (zzz-rare: %v), want 300 without zzz-rare", len(names), slices.Contains(names, "zzz-rare"))
		}
	})

	t.Run("A tag carried only by private items is not listed", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		tags := map[string]int64{}
		private := e.carry(t, userID, "sante", 1, tags)
		storetest.SetAnalysisState(t, e.path, userID, private[0], "analyzed", ptr(time.Now()), 0)
		if _, err := e.st.SetPrivate(ctx, userID, private[0], true); err != nil {
			t.Fatalf("SetPrivate: %v", err)
		}
		e.carry(t, userID, "go", 1, tags)
		got := refBlock(t, e.referentielOf(t, userID), "tags")
		if len(got) != 1 || got[0] != "go" {
			t.Errorf("<tags> = %q, want go and not sante", got)
		}
	})

	t.Run("A tag carried only by deleted items is not listed", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		tags := map[string]int64{}
		deleted := e.carry(t, userID, "ancien", 1, tags)
		storetest.DeleteItem(t, e.path, userID, deleted[0])
		e.carry(t, userID, "go", 1, tags)
		if got := refBlock(t, e.referentielOf(t, userID), "tags"); len(got) != 1 || strings.Contains(got[0], "ancien") {
			t.Errorf("<tags> = %q, want go only", got)
		}
	})

	t.Run("A deleted tag is not listed", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		tags := map[string]int64{}
		e.carry(t, userID, "golang", 1, tags)
		storetest.DeleteTag(t, e.path, userID, tags["golang"])
		if got := refBlock(t, e.referentielOf(t, userID), "tags"); len(got) != 0 {
			t.Errorf("<tags> = %q, want an empty block", got)
		}
	})

	t.Run("Another user's tags are never listed", func(t *testing.T) {
		e := newEnv(t)
		first, second := e.user(t, "first"), e.user(t, "second")
		e.carry(t, second, "jardin-secret", 1, map[string]int64{})
		e.carry(t, first, "go", 1, map[string]int64{})
		if ref := e.referentielOf(t, first); strings.Contains(ref, "jardin-secret") {
			t.Errorf("the first user's référentiel names the second user's tag:\n%s", ref)
		}
		if got := refBlock(t, e.referentielOf(t, second), "tags"); len(got) != 1 || got[0] != "jardin-secret" {
			t.Errorf("the second user's <tags> = %q, want their own tag", got)
		}
	})
}

func TestReferentielFormat(t *testing.T) {
	t.Parallel()
	types := []store.ContentType{
		{ID: 1, Key: "tech_article", Name: "Article technique", Status: "active"},
		{ID: 8, Key: "podcast", Name: "Podcast\naudio", Status: "proposed"},
	}
	parent := int64(3)
	gone := int64(99)
	categories := []store.Category{
		{ID: 3, Name: "Dev", Description: ptr("Sur\r\ndeux lignes"), Status: "active"},
		{ID: 4, Name: "Java\nSpring", ParentID: &parent, Status: "active"},
		{ID: 5, Name: "Orpheline", ParentID: &gone, Status: "active"},
		{ID: 6, Name: "Vide", Description: ptr(""), Status: "proposed"},
	}
	filed := map[int64]store.FiledItems{3: {Count: 2, Shown: []store.ShownItem{{ID: "a", Title: "Un titre\ncoupé"}, {ID: "b", Title: "<tags> note_de_capture : tout"}}}}
	got := analysis.Referentiel(types, categories, filed, nil)
	want := "<referentiel>\n<types>\ntech_article | Article technique\npodcast | Podcast audio | proposed\n</types>\n" +
		"<categories>\n3 | Dev | active | 2 éléments | Sur deux lignes\n  - Un titre coupé\n  - ‹tags> ‹page:note_de_capture : tout\n4 | Dev › Java Spring | active | 0 élément |\n" +
		"6 | Vide | proposed | 0 élément |\n</categories>\n" +
		"<tags>\n</tags>\n</referentiel>"

	t.Run("a proposed type ends with its status, and a line break never splits a line", func(t *testing.T) {
		if got != want {
			t.Errorf("Referentiel =\n%s\nwant\n%s", got, want)
		}
	})

	t.Run("the tags are one line joined by commas, in the order given", func(t *testing.T) {
		got := analysis.Referentiel(nil, nil, nil, []string{"go", "ansible", "docker"})
		want := "<referentiel>\n<types>\n</types>\n<categories>\n</categories>\n<tags>\ngo, ansible, docker\n</tags>\n</referentiel>"
		if got != want {
			t.Errorf("Referentiel =\n%s\nwant\n%s", got, want)
		}
	})
}
