package promptev_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
)

// evalCategories is the <categories> block every request of the eval set carries, recorded on
// 16 December 2026 from the code before the starting tree changed (category-icons, design D5): the
// expected paths of the cases and the cost of the past runs are those of this tree. Pinned again once,
// on 23 December 2026, with the number of items of each category and the descriptions of the
// sub-categories (analysis-prompt-13, design D1 and D11).
const evalCategories = `1 | Dev | active | 0 élément | Développement logiciel : langages, frameworks, bases de données, conception, tests.
2 | Dev › Java & Spring | active | 0 élément | Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.
3 | Dev › Bases de données | active | 0 élément | SQL et NoSQL : modélisation, requêtes, index, performances, migrations.
4 | Dev › Front & mobile | active | 0 élément | Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.
5 | Dev › Architecture & pratiques | active | 0 élément | Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.
6 | IA | active | 0 élément | Intelligence artificielle, en particulier appliquée au développement.
7 | IA › Outils & agents | active | 0 élément | Assistants de code, agents et outils construits sur l'IA.
8 | IA › Modèles | active | 0 élément | Modèles d'IA : sorties, comparaisons, capacités, prix, fonctionnement.
9 | IA › Usages au quotidien | active | 0 élément | Se servir de l'IA hors du développement : écrire, chercher, s'organiser.
10 | Infra & DevOps | active | 0 élément | Infrastructure, déploiement, exploitation, réseau, NAS.
11 | Infra & DevOps › Conteneurs & orchestration | active | 0 élément | Docker, images, Compose, Kubernetes, Helm.
12 | Infra & DevOps › CI/CD | active | 0 élément | Intégration et déploiement continus : pipelines, GitHub Actions, livraison.
13 | Infra & DevOps › Cloud | active | 0 élément | Services des hébergeurs cloud : GCP, AWS, Azure, coûts.
14 | Infra & DevOps › Auto-hébergement | active | 0 élément | Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.
15 | Actu tech | active | 0 élément | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.
16 | Maison & quotidien | active | 0 élément | Entretien de la maison, astuces de la vie de tous les jours.
17 | Maison & quotidien › Ménage | active | 0 élément | Nettoyer, laver, détacher, désodoriser.
18 | Maison & quotidien › Bricolage | active | 0 élément | Réparer, monter, peindre, choisir ses outils et ses matériaux.
19 | Maison & quotidien › Astuces pratiques | active | 0 élément | Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.
20 | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.
21 | Plantes | active | 0 élément | Entretien des plantes d'intérieur et d'extérieur.
22 | Jeux vidéo | active | 0 élément | Jeux, matériel, émulation.
23 | Voyages & sorties | active | 0 élément | Lieux à visiter, restaurants, sorties, voyages.
24 | Voyages & sorties › Lille | active | 0 élément | Restaurants, sorties et lieux de Lille et de ses environs.`

// deepCategories is the <categories> block of a case played on the tree of four levels, kept byte
// for byte for the same reasons (proposal-depth design D4).
const deepCategories = `1 | Tech | active | 0 élément | Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.
2 | Tech › Dev | active | 0 élément | Développement logiciel : langages, frameworks, bases de données, conception, tests.
3 | Tech › Dev › Java & Spring | active | 0 élément | Le langage Java, Spring et Spring Boot : versions, bibliothèques, build, tests.
4 | Tech › Dev › Java & Spring › Spring Boot | active | 0 élément |
5 | Tech › Dev › Bases de données | active | 0 élément | SQL et NoSQL : modélisation, requêtes, index, performances, migrations.
6 | Tech › Dev › Front & mobile | active | 0 élément | Interfaces web et applications mobiles : React, JavaScript, TypeScript, CSS.
7 | Tech › Dev › Architecture & pratiques | active | 0 élément | Conception, API, tests, revue de code et méthodes de travail, quel que soit le langage.
8 | Tech › IA | active | 0 élément | Intelligence artificielle, en particulier appliquée au développement.
9 | Tech › IA › Outils & agents | active | 0 élément | Assistants de code, agents et outils construits sur l'IA.
10 | Tech › IA › Modèles | active | 0 élément | Modèles d'IA : sorties, comparaisons, capacités, prix, fonctionnement.
11 | Tech › IA › Usages au quotidien | active | 0 élément | Se servir de l'IA hors du développement : écrire, chercher, s'organiser.
12 | Tech › Infra & DevOps | active | 0 élément | Infrastructure, déploiement, exploitation, réseau, NAS.
13 | Tech › Infra & DevOps › Conteneurs & orchestration | active | 0 élément | Docker, images, Compose, Kubernetes, Helm.
14 | Tech › Infra & DevOps › CI/CD | active | 0 élément | Intégration et déploiement continus : pipelines, GitHub Actions, livraison.
15 | Tech › Infra & DevOps › Cloud | active | 0 élément | Services des hébergeurs cloud : GCP, AWS, Azure, coûts.
16 | Tech › Infra & DevOps › Auto-hébergement | active | 0 élément | Services installés chez soi : NAS, serveur maison, sauvegardes, réseau.
17 | Tech › Actus | active | 0 élément | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.
18 | Loisirs | active | 0 élément | Ce qui se fait pour le plaisir, chez soi ou dehors.
19 | Loisirs › Jeux vidéo | active | 0 élément | Jeux, matériel, émulation.
20 | Loisirs › Voyages & sorties | active | 0 élément | Lieux à visiter, restaurants, sorties, voyages.
21 | Loisirs › Voyages & sorties › Lille | active | 0 élément | Restaurants, sorties et lieux de Lille et de ses environs.
22 | Cuisine | active | 0 élément | Recettes, techniques et astuces de cuisine.
23 | Maison & quotidien | active | 0 élément | Entretien de la maison, astuces de la vie de tous les jours.
24 | Maison & quotidien › Ménage | active | 0 élément | Nettoyer, laver, détacher, désodoriser.
25 | Maison & quotidien › Bricolage | active | 0 élément | Réparer, monter, peindre, choisir ses outils et ses matériaux.
26 | Maison & quotidien › Astuces pratiques | active | 0 élément | Petites solutions du quotidien qui ne sont ni du ménage ni du bricolage.
27 | Plantes | active | 0 élément | Entretien des plantes d'intérieur et d'extérieur.`

func TestTrees(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct{ name, tree, want string }{
		{"The eval set is played on the former starting tree", "", evalCategories},
		{"A case that names the deep tree is played on it", "deep", deepCategories},
	} {
		t.Run(tt.name, func(t *testing.T) {
			t.Parallel()
			service := analysistest.New(nil)
			service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
			folder, input := t.TempDir(), linkInput
			if tt.tree != "" {
				input = input.with("tree", tt.tree)
			}
			writeCase(t, folder, "01-link", input, linkExpected, nil)
			play(t, service, load(t, folder), nil)
			if got := categoriesBlock(t, service.MessageBodies()[0]); got != tt.want {
				t.Errorf("<categories> =\n%s\nwant\n%s", got, tt.want)
			}
		})
	}
}

// categoriesBlock returns the lines of the <categories> block of a request.
func categoriesBlock(t *testing.T, body []byte) string {
	t.Helper()
	var request struct {
		System []struct {
			Text string `json:"text"`
		} `json:"system"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		t.Fatalf("decode the request: %v", err)
	}
	var system strings.Builder
	for _, block := range request.System {
		system.WriteString(block.Text)
	}
	_, rest, found := strings.Cut(system.String(), "\n<categories>\n")
	block, _, closed := strings.Cut(rest, "\n</categories>\n")
	if !found || !closed {
		t.Fatal("the request holds no <categories> block")
	}
	return block
}
