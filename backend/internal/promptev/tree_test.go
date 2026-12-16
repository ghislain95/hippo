package promptev_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
)

// evalCategories is the <categories> block every request of the eval set carries, recorded on
// 16 December 2026 from the code before the starting tree changed (category-icons, design D5): the
// expected paths of the cases and the cost of the past runs are those of this tree.
const evalCategories = `1 | Dev | active | Développement logiciel : langages, frameworks, bases de données, conception, tests.
2 | Dev › Java & Spring | active |
3 | Dev › Bases de données | active |
4 | Dev › Front & mobile | active |
5 | Dev › Architecture & pratiques | active |
6 | IA | active | Intelligence artificielle, en particulier appliquée au développement.
7 | IA › Outils & agents | active |
8 | IA › Modèles | active |
9 | IA › Usages au quotidien | active |
10 | Infra & DevOps | active | Infrastructure, déploiement, exploitation, réseau, NAS.
11 | Infra & DevOps › Conteneurs & orchestration | active |
12 | Infra & DevOps › CI/CD | active |
13 | Infra & DevOps › Cloud | active |
14 | Infra & DevOps › Auto-hébergement | active |
15 | Actu tech | active | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.
16 | Maison & quotidien | active | Entretien de la maison, astuces de la vie de tous les jours.
17 | Maison & quotidien › Ménage | active |
18 | Maison & quotidien › Bricolage | active |
19 | Maison & quotidien › Astuces pratiques | active |
20 | Cuisine | active | Recettes, techniques et astuces de cuisine.
21 | Plantes | active | Entretien des plantes d'intérieur et d'extérieur.
22 | Jeux vidéo | active | Jeux, matériel, émulation.
23 | Voyages & sorties | active | Lieux à visiter, restaurants, sorties, voyages.
24 | Voyages & sorties › Lille | active |`

// deepCategories is the <categories> block of a case played on the tree of four levels, kept byte
// for byte for the same reasons (proposal-depth design D4).
const deepCategories = `1 | Tech | active | Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories.
2 | Tech › Dev | active | Développement logiciel : langages, frameworks, bases de données, conception, tests.
3 | Tech › Dev › Java & Spring | active |
4 | Tech › Dev › Java & Spring › Spring Boot | active |
5 | Tech › Dev › Bases de données | active |
6 | Tech › Dev › Front & mobile | active |
7 | Tech › Dev › Architecture & pratiques | active |
8 | Tech › IA | active | Intelligence artificielle, en particulier appliquée au développement.
9 | Tech › IA › Outils & agents | active |
10 | Tech › IA › Modèles | active |
11 | Tech › IA › Usages au quotidien | active |
12 | Tech › Infra & DevOps | active | Infrastructure, déploiement, exploitation, réseau, NAS.
13 | Tech › Infra & DevOps › Conteneurs & orchestration | active |
14 | Tech › Infra & DevOps › CI/CD | active |
15 | Tech › Infra & DevOps › Cloud | active |
16 | Tech › Infra & DevOps › Auto-hébergement | active |
17 | Tech › Actus | active | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis.
18 | Loisirs | active | Ce qui se fait pour le plaisir, chez soi ou dehors.
19 | Loisirs › Jeux vidéo | active | Jeux, matériel, émulation.
20 | Loisirs › Voyages & sorties | active | Lieux à visiter, restaurants, sorties, voyages.
21 | Loisirs › Voyages & sorties › Lille | active |
22 | Cuisine | active | Recettes, techniques et astuces de cuisine.
23 | Maison & quotidien | active | Entretien de la maison, astuces de la vie de tous les jours.
24 | Maison & quotidien › Ménage | active |
25 | Maison & quotidien › Bricolage | active |
26 | Maison & quotidien › Astuces pratiques | active |
27 | Plantes | active | Entretien des plantes d'intérieur et d'extérieur.`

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
