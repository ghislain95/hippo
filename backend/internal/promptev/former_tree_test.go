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

func TestFormerTree(t *testing.T) {
	t.Parallel()
	t.Run("The eval set is played on the former starting tree", func(t *testing.T) {
		t.Parallel()
		service := analysistest.New(nil)
		service.ScriptMessages(analysistest.Answered(answered(t, tipAnswer())))
		play(t, service, linkCases(t, "01-link"), nil)
		var request struct {
			System []struct {
				Text string `json:"text"`
			} `json:"system"`
		}
		if err := json.Unmarshal(service.MessageBodies()[0], &request); err != nil {
			t.Fatalf("decode the request: %v", err)
		}
		var system strings.Builder
		for _, block := range request.System {
			system.WriteString(block.Text)
		}
		_, rest, found := strings.Cut(system.String(), "\n<categories>\n")
		got, _, closed := strings.Cut(rest, "\n</categories>\n")
		if !found || !closed {
			t.Fatal("the request holds no <categories> block")
		}
		if got != evalCategories {
			t.Errorf("<categories> =\n%s\nwant\n%s", got, evalCategories)
		}
	})
}
