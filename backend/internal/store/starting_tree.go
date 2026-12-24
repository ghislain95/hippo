package store

import (
	"context"
	"database/sql"
	"fmt"
	"time"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// StartingCategory is a category of a starting tree: its description given to the AI (RG-52) and
// its colour of the category palette (#RRGGBB in upper case, RG-59) and its icon, a key of the
// contract's list (RG-130), each NULL when empty, and the categories directly under it, in their
// order.
type StartingCategory struct {
	Name, Description, Color, Icon string
	Children                       []StartingCategory
}

// startingTree is the tree a new user gets, once (seedCategories): the table of docs/metier.md
// section 6, in its order. The user makes it as deep as they want (RG-51). No writer of a category
// makes a loop: a new one (a starting tree, resolveProposedCategory, CreateCategory) has nothing
// below it, UpdateCategory refuses a parent below the category, and MergeCategory a target below
// it.
//
// Every category has the description the AI reads (RG-52). *_analysis_subjects.sql repeats those of
// the sub-categories in SQL for the trees seeded before it; a test proves both agree.
//
// Nine categories carry the nine colours of the category palette chosen by Ghislain on 7 December
// 2026, the stored colours of app/src/ui/categoryPalette.ts: Tech has the blue, which Dev inherits
// (category-icons design D6). Each carries its icon (RG-130).
var startingTree = []StartingCategory{
	{
		Name: "Tech", Description: "Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.", Color: "#3F71D3", Icon: "computer",
		Children: []StartingCategory{
			{
				Name: "Dev", Description: "Développement logiciel : langages, frameworks, bases de données, conception, tests.", Icon: "code",
				Children: []StartingCategory{
					{Name: "Java & Spring", Description: "Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.", Icon: "cup"},
					{Name: "Bases de données", Description: "SQL et NoSQL : modélisation, requêtes, index, performances, migrations.", Icon: "database"},
					{Name: "Front & mobile", Description: "Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.", Icon: "smartphone"},
					{Name: "Architecture & pratiques", Description: "Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.", Icon: "layers"},
				},
			},
			{
				Name: "IA", Description: "Intelligence artificielle, en particulier appliquée au développement.", Color: "#895FC9", Icon: "sparkles",
				Children: []StartingCategory{
					{Name: "Outils & agents", Description: "Assistants de code, agents et outils construits sur l'IA.", Icon: "magic_wand"},
					{Name: "Modèles", Description: "Modèles d'IA : sorties, comparaisons, capacités, prix, fonctionnement.", Icon: "brain"},
					{Name: "Usages au quotidien", Description: "Se servir de l'IA hors du développement : écrire, chercher, s'organiser.", Icon: "person"},
				},
			},
			{
				Name: "Infra & DevOps", Description: "Infrastructure, déploiement, exploitation, réseau, NAS.", Color: "#088187", Icon: "server",
				Children: []StartingCategory{
					{Name: "Conteneurs & orchestration", Description: "Docker, images, Compose, Kubernetes, Helm.", Icon: "package"},
					{Name: "CI/CD", Description: "Intégration et déploiement continus : pipelines, GitHub Actions, livraison.", Icon: "cycle"},
					{Name: "Cloud", Description: "Services des hébergeurs cloud : GCP, AWS, Azure, coûts.", Icon: "cloud"},
					{Name: "Auto-hébergement", Description: "Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.", Icon: "hard_drive"},
				},
			},
			{Name: "Actus", Description: "Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.", Color: "#667789", Icon: "newspaper"},
		},
	},
	{Name: "Cuisine", Description: "Recettes, techniques et astuces de cuisine.", Color: "#BC5805", Icon: "cutlery"},
	{Name: "Jeux vidéo", Description: "Jeux, matériel, émulation.", Color: "#AD52A7", Icon: "game_controller"},
	{
		Name: "Maison & quotidien", Description: "Entretien de la maison, astuces de la vie de tous les jours.", Color: "#946F04", Icon: "house",
		Children: []StartingCategory{
			{Name: "Ménage", Description: "Nettoyer, laver, détacher, désodoriser.", Icon: "bubbles"},
			{Name: "Bricolage", Description: "Réparer, monter, peindre, choisir ses outils et ses matériaux.", Icon: "hammer"},
			{Name: "Astuces pratiques", Description: "Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.", Icon: "light_bulb"},
		},
	},
	{Name: "Plantes", Description: "Entretien des plantes d'intérieur et d'extérieur.", Color: "#32851B", Icon: "leaf"},
	{
		Name: "Voyages & sorties", Description: "Lieux à visiter, restaurants, sorties, voyages.", Color: "#C64955", Icon: "airplane",
		Children: []StartingCategory{
			{Name: "Lille", Description: "Restaurants, sorties et lieux de Lille et de ses environs.", Icon: "map_pin"},
		},
	},
}

// FormerStartingTree is the starting tree of before 16 December 2026 (category-icons design D5):
// 24 categories on two levels, the tree of every user created until then. It is frozen and never
// given to a new user. The eval set is played on it (internal/promptev), but for the cases that name
// another tree, so that its requests keep their bytes, hence their cost and the paths its cases
// expect; the shared users of the tests have it too.
//
// Each root carries its colour of the category palette (change category-palette): the stored
// colours of app/src/ui/categoryPalette.ts, in the same order, the app holding how they are drawn.
// Migration 00014_category_palette.sql repeats the nine name and colour pairs in SQL for the trees
// seeded before it; a test proves both agree. It has no icon: 00016_category_icons.sql gave theirs
// to the users who have it.
var FormerStartingTree = []StartingCategory{
	{
		Name: "Dev", Description: "Développement logiciel : langages, frameworks, bases de données, conception, tests.", Color: "#3F71D3",
		Children: []StartingCategory{{Name: "Java & Spring"}, {Name: "Bases de données"}, {Name: "Front & mobile"}, {Name: "Architecture & pratiques"}},
	},
	{
		Name: "IA", Description: "Intelligence artificielle, en particulier appliquée au développement.", Color: "#895FC9",
		Children: []StartingCategory{{Name: "Outils & agents"}, {Name: "Modèles"}, {Name: "Usages au quotidien"}},
	},
	{
		Name: "Infra & DevOps", Description: "Infrastructure, déploiement, exploitation, réseau, NAS.", Color: "#088187",
		Children: []StartingCategory{{Name: "Conteneurs & orchestration"}, {Name: "CI/CD"}, {Name: "Cloud"}, {Name: "Auto-hébergement"}},
	},
	{Name: "Actu tech", Description: "Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.", Color: "#667789"},
	{
		Name: "Maison & quotidien", Description: "Entretien de la maison, astuces de la vie de tous les jours.", Color: "#946F04",
		Children: []StartingCategory{{Name: "Ménage"}, {Name: "Bricolage"}, {Name: "Astuces pratiques"}},
	},
	{Name: "Cuisine", Description: "Recettes, techniques et astuces de cuisine.", Color: "#BC5805"},
	{Name: "Plantes", Description: "Entretien des plantes d'intérieur et d'extérieur.", Color: "#32851B"},
	{Name: "Jeux vidéo", Description: "Jeux, matériel, émulation.", Color: "#AD52A7"},
	{
		Name: "Voyages & sorties", Description: "Lieux à visiter, restaurants, sorties, voyages.", Color: "#C64955",
		Children: []StartingCategory{{Name: "Lille"}},
	},
}

// seedCategories inserts tree for userID inside tx, at any depth, each category before those under
// it and the siblings in their order, so that ids read as the tree is written, each row with its
// own change_seq. It sets the user's categories_seeded_at, so that a tree is seeded once: a user
// who later deletes every category does not get it back.
func seedCategories(ctx context.Context, tx *sql.Tx, userID string, tree []StartingCategory, now time.Time) error {
	date := now.Format(TimeLayout)
	var seed func(siblings []StartingCategory, parentID *int64) error
	seed = func(siblings []StartingCategory, parentID *int64) error {
		for _, c := range siblings {
			id, err := insertStartingCategory(ctx, tx, userID, c, parentID, date)
			if err != nil {
				return err
			}
			if err := seed(c.Children, &id); err != nil {
				return err
			}
		}
		return nil
	}
	if err := seed(tree, nil); err != nil {
		return err
	}
	if _, err := tx.ExecContext(ctx, `UPDATE users SET categories_seeded_at = ? WHERE id = ?`, date, userID); err != nil {
		return fmt.Errorf("seed categories: %w", err)
	}
	return nil
}

// insertStartingCategory inserts one category of a starting tree, active, under parentID, nil for
// a root. What it does not carry is NULL: it inherits its colour and its icon
// (RG-59, RG-130).
func insertStartingCategory(ctx context.Context, tx *sql.Tx, userID string, c StartingCategory, parentID *int64, date string) (int64, error) {
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return 0, err
	}
	var id int64
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO categories (user_id, name, name_key, description, color, icon, parent_id, status, created_at, updated_at, change_seq)
		 VALUES (?, ?, ?, NULLIF(?, ''), NULLIF(?, ''), NULLIF(?, ''), ?, 'active', ?, ?, ?) RETURNING id`,
		userID, c.Name, naming.CategoryKey(c.Name), c.Description, c.Color, c.Icon, parentID, date, date, seq).Scan(&id); err != nil {
		return 0, fmt.Errorf("seed category: %w", err)
	}
	return id, nil
}
