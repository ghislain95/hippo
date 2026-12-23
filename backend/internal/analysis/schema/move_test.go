package schema_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// The tests of this file move the useful members that the model wrote in the wrong place to the free
// sections (RG-35, RG-103, free-sections design D15). Their shapes are those of the gate runs.

const (
	movedHead = `{"type":{"key":"resource"},"category":{"id":5},"tags":["a-b","c-d"],"title":"Vannelle","fiche":`
	movedTail = `,"language":"fr","freshness":"dated","content_ok":true,"content_issue":null,` + envelopetest.Rest + `}`
	// movedFiche is a resource with one free section, without its end.
	movedFiche = `{"template":"resource","name":"Vannelle","what_it_is":"Une librairie.","use_cases":["Limiter."],"when_to_use":null,` +
		`"url":null,"pricing":null,"alternatives":[]`
	configuration = `{"heading":"Configuration","body":"Une clé."}`
)

// sectionsJSON is the member of the free sections, after the others.
func sectionsJSON(sections ...string) string {
	return `,"extra_sections":[` + strings.Join(sections, ",") + `]}`
}

func TestRepairMoves(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}
	const (
		limits = `["Avec trois instances, jusqu'à 30 appels.","Compteurs perdus au redémarrage."]`                               //nolint:misspell // French
		points = `{"heading":"Points clés","body":"Avec trois instances, jusqu'à 30 appels.\nCompteurs perdus au redémarrage."}` //nolint:misspell // French
		own    = movedFiche + `,"extra_sections":[` + configuration + `]`
	)
	long := strings.Repeat("é", 121)
	text := func(fiche, rest string) string {
		raw, err := json.Marshal(fiche + rest)
		if err != nil {
			t.Fatal(err)
		}
		return string(raw)
	}
	for _, tc := range []struct {
		name  string
		fiche string // as written, what is beside it included
		want  string // the fiche repaired; empty: refused
		moved int
		gone  int // removed
	}{
		{"a list of texts, one a line", own + `,"key_points":` + limits + `}`, movedFiche + sectionsJSON(configuration, points), 1, 0},
		{"a fiche without free sections", movedFiche + `,"key_points":` + limits + `}`, movedFiche + sectionsJSON(points), 1, 0},
		{"with an empty list of free sections", movedFiche + `,"extra_sections":[],"key_points":` + limits + `}`, movedFiche + sectionsJSON(points), 1, 0},
		{"written before the free sections", movedFiche + `,"key_points":` + limits + `,"extra_sections":[` + configuration + `]}`, movedFiche + sectionsJSON(configuration, points), 1, 0},
		{"a text, word for word", own + `,"pitfalls":" **Ne** pas ` + "`partager`" + ` \n- la limite. "}`, movedFiche + sectionsJSON(configuration, `{"heading":"Pièges","body":" **Ne** pas `+"`partager`"+` \n- la limite. "}`), 1, 0},
		{
			"sections, under their own headings", movedFiche + `,"details":[{"heading":"Limites","body":"Une seule instance."},` +
				`{"heading":"Essai","code":[{"language":"sql","code":"SELECT 1","caption":""}],"body":"Lancer ceci."}]}`,
			movedFiche + sectionsJSON(`{"heading":"Limites","body":"Une seule instance."}`,
				`{"heading":"Essai","code":[{"language":"sql","code":"SELECT 1","caption":null}],"body":"Lancer ceci."}`), 1, 0,
		},
		{
			"several, in their order, beside the fiche last", own + `,"warnings":["Ne pas partager la limite."],"key_points":["HTTP 429 au-delà."]},"summary":"Pour une seule instance."`,
			movedFiche + sectionsJSON(configuration, `{"heading":"Attention","body":"Ne pas partager la limite."}`,
				`{"heading":"Points clés","body":"HTTP 429 au-delà."}`, `{"heading":"En bref","body":"Pour une seule instance."}`), 3, 0,
		},
		{"blank entries aside", movedFiche + `,"tips":[""," ","Mettre une clé."]}`, movedFiche + sectionsJSON(`{"heading":"Astuces","body":"Mettre une clé."}`), 1, 0},
		{"one repeats, one is new", own + `,"summary":"Vannelle, une librairie.","key_points":` + limits + `}`, movedFiche + sectionsJSON(configuration, points), 1, 1},
		{
			"after a fiche as text", text(own+`}`, `, "best_time": "", "key_points": `+limits+`, "summary": "Une librairie.", "tldr": "Pour une seule instance."}`),
			movedFiche + sectionsJSON(configuration, points, `{"heading":"En bref","body":"Pour une seule instance."}`), 2, 2,
		},
		{
			"a second copy beside the fiche, with an empty text inside", strings.Replace(own, `"alternatives":[]`, `"alternatives":[{"name":"Guichet","note":""}]`, 1) +
				`},"alternatives":[{"name":"Guichet","note":""}]`,
			strings.Replace(movedFiche, `"alternatives":[]`, `"alternatives":[{"name":"Guichet","note":null}]`, 1) + sectionsJSON(configuration), 0, 1,
		},
		// The number of sections has no bound (RG-103, analysis-prompt-13 design D9).
		{
			"a fifth section", own + `,"details":[{"heading":"a","body":"Un de plus."},{"heading":"b","body":"Deux de plus."},{"heading":"c","body":"Trois de plus."}],"tips":["Quatre de plus."]}`,
			movedFiche + sectionsJSON(configuration, `{"heading":"a","body":"Un de plus."}`, `{"heading":"b","body":"Deux de plus."}`,
				`{"heading":"c","body":"Trois de plus."}`, `{"heading":"Astuces","body":"Quatre de plus."}`), 2, 0,
		},
		{
			"a fiche that has five of its own", movedFiche + `,"extra_sections":[` + configuration + strings.Repeat(`,{"heading":"Autre","body":"Deux mots."}`, 4) + `],"key_points":` + limits + `}`,
			movedFiche + `,"extra_sections":[` + configuration + strings.Repeat(`,{"heading":"Autre","body":"Deux mots."}`, 4) + "," + points + `]}`, 1, 0,
		},

		{"a name that no type knows", own + `,"remarks":["Une seule instance."]}`, "", 0, 0},
		{"a name of another type left out of the table", own + `,"city":"Lille centre"}`, "", 0, 0},
		{"a name of the envelope", own + `,"title":"Un autre titre"}`, "", 0, 0},
		{"a number", own + `,"summary":42}`, "", 0, 0},
		{"a true", own + `,"summary":true}`, "", 0, 0},
		{"an object", own + `,"summary":{"body":"Une seule instance."}}`, "", 0, 0},
		{"a list with a number", own + `,"key_points":["Une seule instance.",42]}`, "", 0, 0},
		{"a list with a null", own + `,"key_points":["Une seule instance.",null]}`, "", 0, 0},
		{"texts and sections together", own + `,"key_points":["Une seule instance.",{"heading":"a","body":"Deux mots."}]}`, "", 0, 0},
		{"steps, which are no sections", own + `,"details":[{"title":"Un","body":"Faire ceci."}]}`, "", 0, 0},
		{"a section with another member", own + `,"details":[{"heading":"Un","body":"Faire ceci.","note":"non"}]}`, "", 0, 0},
		{"a section without text", own + `,"details":[{"heading":"Un","body":""}]}`, "", 0, 0},
		{"texts under a name whose sections have their own headings", own + `,"details":["Une seule instance."]}`, "", 0, 0},
		{"a single word", own + `,"warnings":"none"}`, "", 0, 0},
		{"a heading too long", own + `,"details":[{"heading":"` + long + `","body":"Faire ceci."}]}`, "", 0, 0},
		{"a heading that the fiche has", own + `,"details":[{"heading":" configuration ","body":"Une seule instance."}]}`, "", 0, 0},
		{"two members under one heading", own + `,"summary":"Une seule instance.","tldr":"Pas de partage."}`, "", 0, 0},
		{"one section that is no list", own + `,"details":{"heading":"Un","body":"Faire ceci."}}`, "", 0, 0},
		{"one that can move beside one that cannot", own + `,"key_points":` + limits + `,"remarks":["Une seule instance."]}`, "", 0, 0},
		{"a member of its own type beside the fiche", own + `},"when_to_use":"Pour une seule instance."`, "", 0, 0},
		{"a member of its own type after a fiche as text", text(own+`}`, `, "when_to_use": "Pour une seule instance."}`), "", 0, 0},
		{"a name that no type knows after a fiche as text", text(own+`}`, `, "remarks": "Une seule instance."}`), "", 0, 0},
		{"free sections that are no list", movedFiche + `,"extra_sections":"Une clé.","key_points":` + limits + `}`, "", 0, 0},
		{
			"a technical article", `{"template":"tech_article","tldr":"Java 25.","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[],"links":[],` +
				`"key_points":["Une seule instance."]}`, "", 0, 0,
		},
		{"a generic fiche", `{"template":"generic","summary":"Un résumé.","sections":[],"key_points":[],"warnings":["Une seule instance."]}`, "", 0, 0},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, err := v.Repair(json.RawMessage(movedHead+tc.fiche+movedTail), factcheck.Repeats)
			if err != nil {
				t.Fatalf("Repair: %v", err)
			}
			valid := v.Validate(decode(t, got.Answer)) == nil
			if got.Moved != tc.moved {
				t.Errorf("%d moved, want %d", got.Moved, tc.moved)
			}
			if tc.want == "" {
				if valid {
					t.Errorf("accepted as\n%s", got.Answer)
				}
				return
			}
			if want := movedHead + tc.want + movedTail; !valid || string(got.Answer) != want || got.Removed != tc.gone {
				t.Errorf("valid %t, %d removed\n%s\nwant %d\n%s", valid, got.Removed, got.Answer, tc.gone, want)
			}
			again, err := v.Repair(got.Answer, factcheck.Repeats)
			if err != nil || string(again.Answer) != string(got.Answer) || again.Moved+again.Removed != 0 || again.FicheAsText {
				t.Errorf("a second Repair gives %+v, %v", again, err)
			}
		})
	}
}
