package promptev

import (
	"fmt"
	"slices"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// treeDeep is the name a case gives to be played on deepTree.
const treeDeep = "deep"

// deepTree is the tree of a user who arranged their categories on four levels (proposal-depth
// design D4). It is invented, and frozen like the former starting tree: a case played on it keeps
// the bytes of its request and the paths it expects, whatever tree a new user gets.
var deepTree = []store.StartingCategory{
	{
		Name: "Tech", Description: "Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.",
		Children: []store.StartingCategory{
			{
				Name: "Dev", Description: "Développement logiciel : langages, frameworks, bases de données, conception, tests.",
				Children: []store.StartingCategory{
					{Name: "Java & Spring", Children: []store.StartingCategory{{Name: "Spring Boot"}}},
					{Name: "Bases de données"},
					{Name: "Front & mobile"},
					{Name: "Architecture & pratiques"},
				},
			},
			{
				Name: "IA", Description: "Intelligence artificielle, en particulier appliquée au développement.",
				Children: []store.StartingCategory{{Name: "Outils & agents"}, {Name: "Modèles"}, {Name: "Usages au quotidien"}},
			},
			{
				Name: "Infra & DevOps", Description: "Infrastructure, déploiement, exploitation, réseau, NAS.",
				Children: []store.StartingCategory{{Name: "Conteneurs & orchestration"}, {Name: "CI/CD"}, {Name: "Cloud"}, {Name: "Auto-hébergement"}},
			},
			{Name: "Actus", Description: "Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis."},
		},
	},
	{
		Name: "Loisirs", Description: "Ce qui se fait pour le plaisir, chez soi ou dehors.",
		Children: []store.StartingCategory{
			{Name: "Jeux vidéo", Description: "Jeux, matériel, émulation."},
			{
				Name: "Voyages & sorties", Description: "Lieux à visiter, restaurants, sorties, voyages.",
				Children: []store.StartingCategory{{Name: "Lille"}},
			},
		},
	},
	{Name: "Cuisine", Description: "Recettes, techniques et astuces de cuisine."},
	{
		Name: "Maison & quotidien", Description: "Entretien de la maison, astuces de la vie de tous les jours.",
		Children: []store.StartingCategory{{Name: "Ménage"}, {Name: "Bricolage"}, {Name: "Astuces pratiques"}},
	},
	{Name: "Plantes", Description: "Entretien des plantes d'intérieur et d'extérieur."},
}

// startingDescriptions are the descriptions of the starting sub-categories, by name, as every user has
// them since migration *_analysis_subjects.sql (analysis-prompt-13 design D8, D11). Both trees get
// them, frozen in their turn: without them, a run would not measure what the service sends.
var startingDescriptions = map[string]string{
	"Java & Spring":              "Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.",
	"Bases de données":           "SQL et NoSQL : modélisation, requêtes, index, performances, migrations.",
	"Front & mobile":             "Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.",
	"Architecture & pratiques":   "Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.",
	"Outils & agents":            "Assistants de code, agents et outils construits sur l'IA.",
	"Modèles":                    "Modèles d'IA : sorties, comparaisons, capacités, prix, fonctionnement.",
	"Usages au quotidien":        "Se servir de l'IA hors du développement : écrire, chercher, s'organiser.",
	"Conteneurs & orchestration": "Docker, images, Compose, Kubernetes, Helm.",
	"CI/CD":                      "Intégration et déploiement continus : pipelines, GitHub Actions, livraison.",
	"Cloud":                      "Services des hébergeurs cloud : GCP, AWS, Azure, coûts.",
	"Auto-hébergement":           "Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.",
	"Ménage":                     "Nettoyer, laver, détacher, désodoriser.",
	"Bricolage":                  "Réparer, monter, peindre, choisir ses outils et ses matériaux.",
	"Astuces pratiques":          "Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.",
	"Lille":                      "Restaurants, sorties et lieux de Lille et de ses environs.",
}

// described returns a copy of tree whose categories without a description have that of
// startingDescriptions, when it holds one.
func described(tree []store.StartingCategory) []store.StartingCategory {
	tree = slices.Clone(tree)
	for i, c := range tree {
		if c.Description == "" {
			tree[i].Description = startingDescriptions[c.Name]
		}
		tree[i].Children = described(c.Children)
	}
	return tree
}

// Tree returns the categories that the user of the case starts with: the former starting tree,
// frozen, so that the requests keep their bytes and the paths the cases expect stay true
// (category-icons design D5), unless the case names another one.
func (c Case) Tree() ([]store.StartingCategory, error) {
	switch c.Input.Tree {
	case "":
		return described(store.FormerStartingTree), nil
	case treeDeep:
		return described(deepTree), nil
	}
	return nil, fmt.Errorf("tree: %q is unknown, want %s or none", c.Input.Tree, treeDeep)
}
