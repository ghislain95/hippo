package httpapi_test

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The export of a fiche its user changed (RG-91, RG-145, RG-164): one subtest per scenario of
// openspec/changes/fiche-passages/specs/markdown-export, named after it.
func TestPassagesExported(t *testing.T) {
	t.Parallel()
	exported := func(t *testing.T, f fixture, id string) string {
		t.Helper()
		_, body := f.export(t).fileOf(t, id)
		return body
	}
	// ofUser is one text of a tip whose other passages are those of the example.
	between := func(t *testing.T, body, from, to string) string {
		t.Helper()
		_, rest, ok := strings.Cut(body, from)
		part, _, closed := strings.Cut(rest, to)
		if !ok || !closed {
			t.Fatalf("nothing between %q and %q in\n%s", from, to, body)
		}
		return part
	}

	t.Run("Each word of the user is marked", func(t *testing.T) {
		f := newExportFixture(t)
		id, item := f.exampleItem(t, "recipe")
		for _, record := range []members{
			did(t, item, 1, "changed", "ingredients/0", "linguine").with("quantity", "250 g"),
			did(t, item, 2, "annotated", "ingredients/1", "bio"),
			did(t, item, 3, "added", "ingredients/3", "sel"),
			did(t, item, 4, "changed", "steps/0", "Cuire les linguine."),
			did(t, item, 5, "added", "steps/0", "Garder un verre d'eau."),
			did(t, item, 6, "removed", "steps/1", nil),
			did(t, item, 7, "annotated", "steps/2", "deux tours de moulin"),
			did(t, item, 8, "removed", "tips/0", nil),
			did(t, item, 9, "removed", "extra_sections/0/body", nil),
		} {
			f.written(t, id, record)
		}
		body := exported(t, f, id)
		wantContains(t, body, "## Ingrédients\n\n"+
			"- [ ] 250 g linguine (modifié par toi)\n"+
			"- [ ] 1 citron non traité (zeste et jus) — Noté par toi : bio\n"+
			"- [ ] 40 g parmesan râpé\n"+
			"- [ ] poivre (au goût)\n"+
			"- [ ] sel (ajouté par toi)\n\n"+
			"## Étapes\n\n"+
			"1. Cuire les linguine. (modifié par toi)\n"+
			"2. Garder un verre d'eau. (ajouté par toi)\n"+
			"3. Ajouter les pâtes égouttées et poivrer. — Noté par toi : deux tours de moulin\n")
		for _, gone := range []string{"spaghetti", "eau salée", "Mélanger", "## Conseils", "Accord vin", "## Noté par toi"} {
			if strings.Contains(body, gone) {
				t.Errorf("the file holds %q:\n%s", gone, body)
			}
		}
	})

	t.Run("The words of the user cannot break the file", func(t *testing.T) {
		f := newExportFixture(t)
		id, item := f.exampleItem(t, "tip")
		const hostile = "# Un titre\n- une liste\n\n```\n`un code ouvert"
		f.written(t, id, did(t, item, 1, "changed", "tip", hostile))
		f.written(t, id, did(t, item, 2, "changed", "steps/1", hostile))
		f.written(t, id, did(t, item, 3, "annotated", "materials/0", hostile))
		f.written(t, id, did(t, item, 4, "annotated", "tip", hostile).with("path", "unknown_field"))
		f.patchOK(t, id, `{"annotations": "Mes annotations"}`)
		body := exported(t, f, id)
		if got, want := headings(t, body), []string{
			"# Un titre fictif", "## Astuce", "## Étapes", "## Matériel", "## Précautions", "## Noté par toi", "## Annotations",
		}; !slices.Equal(got, want) {
			t.Errorf("headings %q, want %q\n%s", got, want, body)
		}
		const text = "\\# Un titre\n\\- une liste\n\n\\`\\`\\`\n\\`un code ouvert"
		if got := between(t, body, "## Astuce\n\n", "\n\n## Étapes"); got != text+" (modifié par toi)" {
			t.Errorf("the text of the user:\n%s", got)
		}
		inList := strings.ReplaceAll(strings.ReplaceAll(text, "\n", "\n   "), "\n   \n", "\n\n")
		if got := between(t, body, "\n2. ", "\n3. "); got != inList+" (modifié par toi)" {
			t.Errorf("the text of the user in a list:\n%s", got)
		}
	})

	t.Run("What went down is between the links and the annotations", func(t *testing.T) {
		f := newExportFixture(t)
		id, item := f.exampleItem(t, "recipe")
		for _, record := range []members{
			did(t, item, 1, "changed", "ingredients/0", "linguine").with("quantity", "250 g"),
			did(t, item, 2, "annotated", "steps/2", "Deux tours\nde moulin."),
			did(t, item, 3, "added", "steps/0", "Garder un verre d'eau."),
			did(t, item, 4, "removed", "steps/1", nil),
		} {
			f.written(t, id, record)
		}
		f.patchOK(t, id, `{"annotations": "Mes annotations"}`)
		f.reanalysed(t, id)
		storetest.Relate(t, f.store, f.userID, id, f.analysedLink(t, "orane-sur-un-nas"), addsBackup)
		body := exported(t, f, id)
		if got, want := headings(t, body), []string{
			"# Un titre fictif", "## Astuce", "## Étapes", "## Dans tes autres fiches", "## Noté par toi", "## Annotations",
		}; !slices.Equal(got, want) {
			t.Errorf("headings %q, want %q\n%s", got, want, body)
		}
		if want := "\n\n## Noté par toi\n\n" +
			"À la place de : 200 g spaghetti\n\n250 g linguine\n\n" +
			"À propos de : Ajouter les pâtes égouttées et poivrer.\n\nDeux tours\nde moulin.\n\n" +
			"Ajouté par toi\n\nGarder un verre d'eau.\n\n" +
			"## Annotations\n\nMes annotations\n"; !strings.HasSuffix(body, want) {
			t.Errorf("the file does not end with\n%s\n%s", want, body)
		}
	})

	t.Run("a passage about nothing of Hippo names nothing", func(t *testing.T) {
		f := newExportFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.written(t, id, did(t, item, 1, "changed", "tip", "Des mots.").with("path", "unknown_field").with("hippo_text", " \n"))
		f.written(t, id, did(t, item, 2, "annotated", "tip", "D'autres mots.").with("path", "unknown_field").with("hippo_text", ""))
		if body, want := exported(t, f, id), "\n\n## Noté par toi\n\nDes mots.\n\nD'autres mots.\n"; !strings.HasSuffix(body, want) {
			t.Errorf("the file does not end with\n%s\n%s", want, body)
		}
	})

	t.Run("a step removed from a tutorial leaves with its title", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.extracted(t, "tutoriel")
		f.analyse(t, id, "tutorial", `{"template":"tutorial","goal":"But.","prerequisites":[],"steps":[
			{"title":"Un","body":"Corps un."},{"title":"Deux","body":"Corps deux."},{"title":"Trois","body":"Corps trois.","code":[{"language":"sh","code":"ls","caption":null}]}],
			"expected_result":null,"troubleshooting":[]}`)
		item := f.detail(t, id)
		f.written(t, id, did(t, item, 1, "removed", "steps/0/body", nil))
		body := exported(t, f, id)
		if got, want := headings(t, body), []string{"# Un titre fictif", "## Objectif", "## Étapes", "### 1. Deux", "### 2. Trois"}; !slices.Equal(got, want) {
			t.Errorf("headings %q, want %q\n%s", got, want, body)
		}
		// A step that keeps its code keeps its title.
		f.written(t, id, did(t, item, 2, "removed", "steps/2/body", nil))
		wantContains(t, exported(t, f, id), "\n### 2. Trois\n\n```sh\nls\n```\n")
	})

	t.Run("a tutorial whose every step is removed has no steps", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.extracted(t, "tutoriel")
		f.analyse(t, id, "tutorial", `{"template":"tutorial","goal":"But.","prerequisites":[],"steps":[{"title":"Un","body":"Corps un."}],"expected_result":null,"troubleshooting":[]}`)
		f.written(t, id, did(t, f.detail(t, id), 1, "removed", "steps/0/body", nil))
		if got, want := headings(t, exported(t, f, id)), []string{"# Un titre fictif", "## Objectif"}; !slices.Equal(got, want) {
			t.Errorf("headings %q, want %q", got, want)
		}
	})

	t.Run("the marks of the user take nothing from the text of Hippo", func(t *testing.T) {
		f := newExportFixture(t)
		id := f.extracted(t, "gras")
		f.analyse(t, id, "recipe", `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":null,
			"ingredients":[{"name":"**farine**","quantity":null,"group":null,"note":null},{"name":"**sel**","quantity":"3 g","group":null,"note":null}],
			"steps":["Pétrir **dix minutes**."],"tips":[],"extra_sections":[{"heading":"En plus","body":"Servir **tiède**."}]}`)
		item := f.detail(t, id)
		const lone = "deux ** et `un\n# titre"
		for n, path := range []string{"ingredients/0", "ingredients/1", "steps/0", "extra_sections/0/body"} {
			record := did(t, item, n, "annotated", path, lone)
			if hippo, ok := ficheAt(t, item["fiche"], path).(map[string]any); ok {
				record = record.with("hippo_text", hippo["name"])
			}
			f.written(t, id, record)
		}
		f.written(t, id, did(t, item, 9, "added", "extra_sections/0/body", "Ou ** froid."))
		wantContains(t, exported(t, f, id),
			"- [ ] **farine** — Noté par toi : deux \\*\\* et \\`un # titre\n",
			"- [ ] 3 g **sel** — Noté par toi : deux \\*\\* et \\`un # titre\n",
			"1. Pétrir **dix minutes**. — Noté par toi : deux \\*\\* et \\`un\n   \\# titre\n",
			"Servir **tiède**. — Noté par toi : deux \\*\\* et \\`un\n\\# titre\n\nOu \\*\\* froid. (ajouté par toi)\n")
	})

	t.Run("A fiche without passages is exported as before", func(t *testing.T) {
		f := newExportFixture(t)
		for _, template := range []string{"tech_article", "tutorial", "tip", "recipe", "place", "resource", "note", "generic"} {
			id := f.seed(t, f.userID, seed{analysed: true, typeKey: template, fiche: jsonOf(t, exampleFiche(t, template))}).id
			if template == "generic" {
				id = f.seed(t, f.userID, seed{analysed: true, fiche: jsonOf(t, exampleFiche(t, template))}).id
			}
			before := exported(t, f, id)
			if want := export.RenderFiche(json.RawMessage(jsonOf(t, exampleFiche(t, template)))); !strings.HasSuffix(before, "\n\n"+want) {
				t.Errorf("%s: the file does not end with the fiche of Hippo:\n%s", template, before)
			}
			// A passage put back leaves nothing behind.
			record := members{
				"id": passageID(1), "change": fiche.Annotated, "analyzed_at": f.detail(t, id)["analyzed_at"], "path": "unknown_field",
				"hippo_text": "", "hippo_quantity": nil, "text": "Vu.", "quantity": nil,
			}
			f.written(t, id, record)
			f.patchOK(t, id, members{"removed_passage": passageID(1)}.json(t))
			if after := exported(t, f, id); after != before {
				t.Errorf("%s: the file changed:\n%s\nwas\n%s", template, after, before)
			}
		}
	})
}
