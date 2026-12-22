package analysis_test

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file follow openspec/changes/analysis-prompt-13/specs: the other categories, the
// subjects and the question that an answer gives (design D5 and D6), one subtest per scenario, named
// after it.

// also is in with ids as other categories.
func (in input) also(ids ...int64) input {
	return in.with("secondary_category_ids", append([]int64{}, ids...))
}

// about is in with the subjects names.
func (in input) about(names ...string) input {
	return in.with("subjects", append([]string{}, names...))
}

// asking is in with the question to search on the internet.
func (in input) asking(question string) input { return in.with("web_question", question) }

// wantFiling checks that the item id of the user is analysed without an attempt, in main, nil for À
// trier, and in others as other categories.
func (e *resultsEnv) wantFiling(t *testing.T, id string, main *int64, others ...int64) {
	t.Helper()
	it := e.item(t, e.userID, id)
	slices.Sort(others)
	if it.Status != "analyzed" || it.Attempts != 0 || (main == nil) != (it.CategoryID == nil) ||
		main != nil && *it.CategoryID != *main || !slices.Equal(it.SecondaryCategoryIDs, others) {
		t.Errorf("item %s, %d attempts, in %v and %v; want analyzed, 0, in %v and %v", it.Status, it.Attempts,
			deref(it.CategoryID), it.SecondaryCategoryIDs, deref(main), others)
	}
}

// deref is the value of p to print, 0 for nil.
func deref(p *int64) int64 {
	if p == nil {
		return 0
	}
	return *p
}

// wantSubjects checks the subjects kept of the item id of the user, in their order.
func (e *resultsEnv) wantSubjects(t *testing.T, id string, want ...string) {
	t.Helper()
	if got := storetest.Subjects(t, e.path, e.userID, id); !slices.Equal(got, want) {
		t.Errorf("subjects %q, want %q", got, want)
	}
}

// wantQuestion checks the question kept of the item id of the user, empty for none, and that the item
// is analysed without an attempt.
func (e *resultsEnv) wantQuestion(t *testing.T, id, want string) {
	t.Helper()
	got := storetest.WebQuestion(t, e.path, e.userID, id)
	if (want == "") != (got == nil) || got != nil && *got != want {
		t.Errorf("question %v, want %q", got, want)
	}
	if it := e.item(t, e.userID, id); it.Status != "analyzed" || it.Attempts != 0 {
		t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
	}
}

// Requirement « An answer files an item in three categories at most » of classification.
func TestAnswerFiling(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	// category adds the live root category name of userID.
	category := func(t *testing.T, e *resultsEnv, userID, name string) int64 {
		t.Helper()
		return storetest.AddCategory(t, e.path, userID, storetest.NewCategory{Name: name, Status: "active"})
	}

	t.Run("An item is filed in its main category and another", func(t *testing.T) {
		e := newResultsEnv(t)
		plantes, cuisine := e.categoryID(t, e.userID, "Plantes"), e.categoryID(t, e.userID, "Cuisine")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(plantes).also(cuisine)))
		e.wantFiling(t, ids[0], &plantes, cuisine)
		if it := e.item(t, e.userID, ids[0]); len(it.UserEdited) != 0 {
			t.Errorf("user_edited %v, want none", it.UserEdited)
		}
	})

	t.Run("A third other category is ignored", func(t *testing.T) {
		e := newResultsEnv(t)
		plantes := e.categoryID(t, e.userID, "Plantes")
		first, second, third := category(t, e, e.userID, "Balcon"), category(t, e, e.userID, "Photo"), category(t, e, e.userID, "Vélo")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(plantes).also(third, second, first)))
		e.wantFiling(t, ids[0], &plantes, third, second)
	})

	t.Run("Another category that does not suit is ignored", func(t *testing.T) {
		e := newResultsEnv(t)
		java, dev := e.categoryID(t, e.userID, "Java & Spring"), e.categoryID(t, e.userID, "Dev")
		below := e.under(t, e.userID, java, storetest.NewCategory{Name: "Spring Boot", Status: "active"})
		deleted := e.categoryID(t, e.userID, "Plantes")
		if ok, err := e.st.DeleteCategory(ctx, e.userID, deleted); err != nil || !ok {
			t.Fatalf("DeleteCategory = %t, %v", ok, err)
		}
		others := []int64{987654, e.categoryID(t, e.user(t, "other"), "Cuisine"), deleted, java, dev, below}
		b, ids := e.submitted(t, len(others)+1)
		lines := make([]analysis.Result, 0, len(ids))
		for i, id := range others {
			lines = append(lines, valid(t, ids[i], tipInput(java).also(id)))
		}
		// Over the ids of the database: no category either.
		lines = append(lines, valid(t, ids[len(others)], tipInput(java).with("secondary_category_ids", []json.Number{"99999999999999999999"})))
		report := e.apply(t, b, lines...)
		for i, id := range ids {
			e.wantFiling(t, id, &java)
			if report.Items[i].LeftOutCategories != 1 {
				t.Errorf("line %d: %d categories left out, want 1", i, report.Items[i].LeftOutCategories)
			}
		}
	})

	t.Run("A merged other category gives its target", func(t *testing.T) {
		e := newResultsEnv(t)
		category(t, e, e.userID, "Balcon")
		cuisine := e.categoryID(t, e.userID, "Cuisine")
		b, ids := e.submitted(t, 1)
		balcon, plantes := e.merge(t, "Balcon", "Plantes")
		e.apply(t, b, valid(t, ids[0], tipInput(cuisine).also(balcon)))
		e.wantFiling(t, ids[0], &cuisine, plantes)
	})

	t.Run("Two ids that end at the same category count once", func(t *testing.T) {
		e := newResultsEnv(t)
		category(t, e, e.userID, "Balcon")
		cuisine, games := e.categoryID(t, e.userID, "Cuisine"), e.categoryID(t, e.userID, "Jeux vidéo")
		b, ids := e.submitted(t, 1)
		balcon, plantes := e.merge(t, "Balcon", "Plantes")
		e.apply(t, b, valid(t, ids[0], tipInput(cuisine).also(balcon, plantes, games)))
		e.wantFiling(t, ids[0], &cuisine, plantes, games)
	})

	t.Run("Another category that ends at the main one is ignored", func(t *testing.T) {
		e := newResultsEnv(t)
		category(t, e, e.userID, "Balcon")
		cuisine := e.categoryID(t, e.userID, "Cuisine")
		b, ids := e.submitted(t, 2)
		balcon, plantes := e.merge(t, "Balcon", "Plantes")
		before, err := e.st.Categories(ctx, e.userID)
		if err != nil {
			t.Fatal(err)
		}
		proposal := map[string]any{"proposed": map[string]any{
			"name": "cuisine", "parent_id": nil, "description": "Des plats.", "reason": "Raison fictive.",
		}}
		e.apply(t, b, valid(t, ids[0], tipInput(plantes).also(balcon)),
			valid(t, ids[1], tipInput(cuisine).with("category", proposal).also(cuisine)))
		e.wantFiling(t, ids[0], &plantes)
		e.wantFiling(t, ids[1], &cuisine)
		if after, err := e.st.Categories(ctx, e.userID); err != nil || len(after) != len(before) {
			t.Errorf("%d categories, %v; want the %d of before", len(after), err, len(before))
		}
	})

	t.Run("A proposed main category goes with an existing one", func(t *testing.T) {
		e := newResultsEnv(t)
		cuisine := e.categoryID(t, e.userID, "Cuisine")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(cuisine).with("category", map[string]any{"proposed": map[string]any{
			"name": "Photo", "parent_id": nil, "description": "Prendre des photos.", "reason": "Raison fictive.",
		}}).also(cuisine)))
		photo := e.categoryNamed(t, e.userID, "Photo")
		if len(photo) != 1 || photo[0].Status != "proposed" {
			t.Fatalf("Photo = %+v, want one proposed", photo)
		}
		e.wantFiling(t, ids[0], &photo[0].ID, cuisine)
	})

	t.Run("A reanalysis replaces the categories the AI gave", func(t *testing.T) {
		e := newResultsEnv(t)
		cuisine, plantes := e.categoryID(t, e.userID, "Cuisine"), e.categoryID(t, e.userID, "Plantes")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(cuisine).also(plantes)))
		e.wantFiling(t, ids[0], &cuisine, plantes)
		e.requeue(t, ids[0])
		again := e.sent(t, e.userID, e.newBatch(), ids[0])
		e.apply(t, again, valid(t, ids[0], tipInput(cuisine)))
		e.wantFiling(t, ids[0], &cuisine)
	})

	t.Run("A new filing changes the item once", func(t *testing.T) {
		e := newResultsEnv(t)
		cuisine, plantes, games := e.categoryID(t, e.userID, "Cuisine"), e.categoryID(t, e.userID, "Plantes"), e.categoryID(t, e.userID, "Jeux vidéo")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(cuisine).also(plantes).about("Rome")))
		e.requeue(t, ids[0])
		again := e.sent(t, e.userID, e.newBatch(), ids[0])
		synced, err := e.st.SyncState(ctx) // the bound of a full sync done now
		if err != nil {
			t.Fatalf("SyncState: %v", err)
		}
		before := e.item(t, e.userID, ids[0]).ChangeSeq
		e.apply(t, again, valid(t, ids[0], tipInput(games).also(cuisine).about("Ostie")))
		changes, err := e.st.ReadSync(ctx, e.userID, store.SyncWindow{From: synced.Sequence, Limit: 100})
		if err != nil || len(changes.Items) != 1 || changes.Items[0].ID != ids[0] {
			t.Fatalf("the sync gives %d items, %v; want the item once", len(changes.Items), err)
		}
		e.wantFiling(t, ids[0], &games, cuisine)
		if after := e.item(t, e.userID, ids[0]).ChangeSeq; after != before+1 {
			t.Errorf("change_seq from %d to %d, want one more", before, after)
		}
	})

	t.Run("An item sent back to À trier stays there", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.analysed(t)
		e.chooseCategory(t, id, nil)
		e.requeue(t, id)
		b := e.sent(t, e.userID, e.newBatch(), id)
		report := e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Plantes")).
			also(e.categoryID(t, e.userID, "Cuisine")).with("fiche", otherTipFiche)))
		e.wantFiling(t, id, nil)
		if it := e.item(t, e.userID, id); string(it.FicheJSON) != string(otherTipFiche) || report.Items[0].LeftOutCategories != 0 {
			t.Errorf("fiche %s, %d left out; want the new one, and none counted", it.FicheJSON, report.Items[0].LeftOutCategories)
		}
	})
}

// Requirement « Every answer gives the other categories, the subjects and the question » of
// item-analysis.
func TestAnswerMembers(t *testing.T) {
	t.Parallel()

	t.Run("The tool asks for the three members", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		id := e.link(t, userID, "https://example.com/public", nil, full)
		e.run(t, e.passConfig(t))
		var parsed body
		if err := json.Unmarshal(e.onlyBatch(t), &parsed); err != nil {
			t.Fatal(err)
		}
		raw := []byte(parsed.of(t, id).Params.parsed.Tools[0].InputSchema)
		var schema struct {
			Required   []string                  `json:"required"`
			Properties map[string]map[string]any `json:"properties"`
		}
		if err := json.Unmarshal(raw, &schema); err != nil {
			t.Fatal(err)
		}
		if last := schema.Required[len(schema.Required)-1]; last != "web_question" || lastMember(t, raw, "properties") != "web_question" {
			t.Errorf("the last member required is %s, want web_question, last of the properties too", last)
		}
		for name, kind := range map[string]string{"secondary_category_ids": "array", "subjects": "array", "web_question": "string"} {
			member := schema.Properties[name]
			if !slices.Contains(schema.Required, name) || member["type"] != kind {
				t.Errorf("%s = %v, want required, of type %s", name, member, kind)
			}
			for _, bound := range []string{"maxItems", "minItems", "maxLength", "minLength", "uniqueItems"} {
				if text, _ := json.Marshal(member); strings.Contains(string(text), `"`+bound+`"`) {
					t.Errorf("%s carries %s: %s", name, bound, text)
				}
			}
		}
	})

	t.Run("An answer without subjects is rejected", func(t *testing.T) {
		e := newResultsEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		b, ids := e.submitted(t, 4)
		e.apply(t, b, valid(t, ids[0], tipInput(dev).without("subjects")), valid(t, ids[1], tipInput(dev).without("secondary_category_ids")),
			valid(t, ids[2], tipInput(dev).without("web_question")), valid(t, ids[3], tipInput(dev).with("subjects", "Blender")))
		for _, id := range ids {
			e.wantRejected(t, id, 1)
		}
	})

	// unsuitable is a valid response with an unknown id, five subjects and a question of 400 characters.
	unsuitable := func(t *testing.T, e *resultsEnv) input {
		t.Helper()
		return tipInput(e.categoryID(t, e.userID, "Dev")).also(987654).about("zanzibar", "deux", "trois", "quatre", "cinq").
			asking("zanzibar " + strings.Repeat("é", 391))
	}

	t.Run("An unsuitable value is left out without an attempt", func(t *testing.T) {
		e := newResultsEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], unsuitable(t, e)))
		e.wantFiling(t, ids[0], &dev)
		e.wantSubjects(t, ids[0], "zanzibar", "deux", "trois")
		e.wantQuestion(t, ids[0], "")
	})

	t.Run("The log counts and says nothing", func(t *testing.T) {
		e := newSecondPassEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], unsuitable(t, e.resultsEnv)))
		if err := e.newPass(t, e.cfg).Follow(context.Background()); err != nil {
			t.Fatalf("Follow: %v", err)
		}
		e.answer(valid(t, "", unsuitable(t, e.resultsEnv)))
		e.mustAnalyze(t, e.id)
		counted := map[string]bool{}
		for _, line := range e.logLines(t) {
			if line["left_out_categories"] == float64(1) {
				counted[fmt.Sprint(line["msg"])] = true
			}
		}
		if !counted["analysis follow-up"] || !counted["immediate analysis"] {
			t.Errorf("lines that count 1 category left out: %v, want that of the batch and that of the call", counted)
		}
		if strings.Contains(e.logs.String(), "zanzibar") || strings.Contains(e.logs.String(), "987654") {
			t.Errorf("a log line holds a subject, the question or an id:\n%s", e.logs.String())
		}
	})

	t.Run("A batch sent before the update goes back to the queue", func(t *testing.T) {
		e := newResultsEnv(t)
		ids := e.items(t, e.userID, 2)
		former := e.newBatch()
		former.EnvelopeVersion = 1
		b := e.sent(t, e.userID, former, ids...)
		dev := e.categoryID(t, e.userID, "Dev")
		old := tipInput(dev).without("subjects").without("secondary_category_ids").without("web_question")
		e.apply(t, b, valid(t, ids[0], old), valid(t, ids[1], old))
		for _, id := range ids {
			if it := e.item(t, e.userID, id); it.Status != "extracted" || it.Attempts != 0 || it.BatchID != nil {
				t.Errorf("item %s, %d attempts, batch %v; want extracted, 0, none", it.Status, it.Attempts, it.BatchID)
			}
		}
		e.run(t, e.cfg)
		if got := e.sentIDs(); !slices.Equal(got, ids) {
			t.Errorf("the next night sends %v, want %v", got, ids)
		}
	})
}

// lastMember is the name of the last member of the object raw[object].
func lastMember(t *testing.T, raw []byte, object string) string {
	t.Helper()
	var outer map[string]json.RawMessage
	if err := json.Unmarshal(raw, &outer); err != nil {
		t.Fatal(err)
	}
	dec := json.NewDecoder(strings.NewReader(string(outer[object])))
	if _, err := dec.Token(); err != nil {
		t.Fatal(err)
	}
	name := ""
	for dec.More() {
		key, err := dec.Token()
		if err != nil {
			t.Fatal(err)
		}
		name, _ = key.(string)
		var value json.RawMessage
		if err := dec.Decode(&value); err != nil {
			t.Fatal(err)
		}
	}
	return name
}

// Requirement « An analysis keeps one to three subjects of the item » of item-analysis. That they are
// served nowhere is tested in internal/httpapi.
func TestAnswerSubjects(t *testing.T) {
	t.Parallel()
	for _, tt := range []struct {
		name       string
		give, want []string
	}{
		{"The subjects are kept in their order", []string{"Blender", "rendu 3D"}, []string{"Blender", "rendu 3D"}},
		{"The same subject written twice counts once", []string{"Évier", "evier", "joint", "silicone", "cuisine"}, []string{"Évier", "joint", "silicone"}},
		{"A valid answer without a subject is kept", nil, nil},
		{
			"an empty subject and one over 80 characters are left out",
			[]string{" ", strings.Repeat("é", 81), "  Rome\n", strings.Repeat("é", 80), ""},
			[]string{"Rome", strings.Repeat("é", 80)},
		},
	} {
		t.Run(tt.name, func(t *testing.T) {
			e := newResultsEnv(t)
			b, ids := e.submitted(t, 1)
			e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).about(tt.give...)))
			e.wantSubjects(t, ids[0], tt.want...)
			if it := e.item(t, e.userID, ids[0]); it.Status != "analyzed" || it.Attempts != 0 {
				t.Errorf("item %s, %d attempts; want analyzed, 0", it.Status, it.Attempts)
			}
		})
	}

	t.Run("A reanalysis replaces the subjects", func(t *testing.T) {
		e := newResultsEnv(t)
		dev := e.categoryID(t, e.userID, "Dev")
		b, ids := e.submitted(t, 2)
		e.apply(t, b, valid(t, ids[0], tipInput(dev).about("Rome")), valid(t, ids[1], tipInput(dev).about("Rome")))
		e.requeue(t, ids[0])
		again := e.sent(t, e.userID, e.newBatch(), ids[0])
		e.apply(t, again, valid(t, ids[0], tipInput(dev).about("Ostie")))
		e.wantSubjects(t, ids[0], "Ostie")
		e.wantSubjects(t, ids[1], "Rome") // those of another item stay
	})
}

// Requirement « An analysis keeps the question to search, for a link only » of item-analysis.
func TestAnswerQuestion(t *testing.T) {
	t.Parallel()

	// answered gives the item id the question in a batch of its own.
	answered := func(t *testing.T, e *resultsEnv, id, question string) {
		t.Helper()
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.apply(t, b, valid(t, id, tipInput(e.categoryID(t, e.userID, "Dev")).asking(question)))
	}
	// linkWith captures a link with the capture note and the content text.
	linkWith := func(t *testing.T, e *resultsEnv, note, text string) string {
		t.Helper()
		return e.link(t, e.userID, "https://example.com/"+fmt.Sprint(len(e.batches(t, e.userID))), &note, source(text))
	}

	t.Run("The question of a link is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.items(t, e.userID, 1)[0]
		answered(t, e, id, " Quelles sont les limites de Blender 4.2 ? ")
		e.wantQuestion(t, id, "Quelles sont les limites de Blender 4.2 ?")
	})

	t.Run("An empty question clears the former one", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.items(t, e.userID, 1)[0]
		answered(t, e, id, "Quelles sont les limites de Blender ?")
		e.wantQuestion(t, id, "Quelles sont les limites de Blender ?")
		e.requeue(t, id)
		answered(t, e, id, "")
		e.wantQuestion(t, id, "")
	})

	t.Run("a question too long or that holds an address is dropped", func(t *testing.T) {
		e := newResultsEnv(t)
		for question, kept := range map[string]bool{
			strings.Repeat("é", 200): true, strings.Repeat("é", 201): false,
			"Que dit https://example.com/a ?": false, "Que dit www.example.com ?": false, "Que dit example.com/a ?": false,
			"Que répond contact@example.com ?": false, "Que change Node.js 24 ?": true,
		} {
			id := e.items(t, e.userID, 1)[0]
			answered(t, e, id, question)
			want := ""
			if kept {
				want = question
			}
			e.wantQuestion(t, id, want)
		}
	})

	t.Run("A note and an image have no question", func(t *testing.T) {
		e := newResultsEnv(t)
		note := e.note(t, e.userID, "Une idée")
		image, _ := e.image(t, e.userID, imagetest.JPEG(64, 48), "image/jpeg", nil)
		for _, id := range []string{note, image} {
			answered(t, e, id, "Quelles sont les limites de Blender ?")
			e.wantQuestion(t, id, "")
		}
	})

	t.Run("A question that repeats the capture note is dropped", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, tt := range []struct{ question, want string }{
			{"Quel modèle plairait à Camille ?", ""},
			{"Quel modèle coûte moins de 250 € ?", ""},
			{"Quel modèle est le plus silencieux ?", "Quel modèle est le plus silencieux ?"},
		} {
			id := linkWith(t, e, "cadeau pour Camille, 250 €", "Trois aspirateurs comparés.")
			answered(t, e, id, tt.question)
			e.wantQuestion(t, id, tt.want)
		}
	})

	t.Run("A word of the note in its other number is dropped", func(t *testing.T) {
		e := newResultsEnv(t)
		id := linkWith(t, e, "offrir des tulipes", "Trois fleurs à planter en automne.")
		answered(t, e, id, "Quelle tulipe planter ?")
		e.wantQuestion(t, id, "")
	})

	t.Run("A word of the note that the content has is allowed", func(t *testing.T) {
		e := newResultsEnv(t)
		id := linkWith(t, e, "le Halumi de samedi", "Faire griller le halumi à la poêle.")
		answered(t, e, id, "Où trouver du Halumi ?")
		e.wantQuestion(t, id, "Où trouver du Halumi ?")
	})

	t.Run("A word of the note that only the title has is dropped", func(t *testing.T) {
		e := newResultsEnv(t)
		id := linkWith(t, e, "pour Camille", "Trois aspirateurs comparés.")
		dev := e.categoryID(t, e.userID, "Dev")
		b := e.sent(t, e.userID, e.newBatch(), id)
		e.apply(t, b, valid(t, id, tipInput(dev).with("title", "Un aspirateur pour Camille")))
		e.requeue(t, id)
		answered(t, e, id, "Quel aspirateur plairait à camille ?")
		e.wantQuestion(t, id, "")
	})

	t.Run("a word of the note that the name of the site has is allowed", func(t *testing.T) {
		e := newResultsEnv(t)
		note := "vu sur Marmitonne"
		ex := source("Un gratin.")
		ex.SiteName = ptr("Marmitonne")
		id := e.link(t, e.userID, "https://example.com/gratin", &note, ex)
		answered(t, e, id, "Quelle cuisson conseille Marmitonne ?")
		e.wantQuestion(t, id, "Quelle cuisson conseille Marmitonne ?")
	})

	t.Run("A reel is read with its voice and its screen", func(t *testing.T) {
		e := newResultsEnv(t)
		heard := linkWith(t, e, "le Halumi", "Une recette rapide.")
		storetest.GiveVoice(t, e.st, e.userID, heard, passStart, store.VoiceRead, "Faites griller le halumi.", 0)
		read := e.link(t, e.userID, "https://example.com/reel", ptr("le Halumi"), source("Une recette rapide."))
		seen(t, e.st, e.userID, read, store.ScreenRead, "HALUMI 200 g", "Une poêle.")
		for _, id := range []string{heard, read} {
			answered(t, e, id, "Où trouver du Halumi ?")
			e.wantQuestion(t, id, "Où trouver du Halumi ?")
		}
		// What the screen shows is told by the AI: no source.
		shown := e.link(t, e.userID, "https://example.com/reel/2", ptr("le Halumi"), source("Une recette rapide."))
		seen(t, e.st, e.userID, shown, store.ScreenRead, "200 g", "Un halumi dans une poêle.")
		answered(t, e, shown, "Où trouver du Halumi ?")
		e.wantQuestion(t, shown, "")
	})
}

// Requirement « The second pass changes neither the filing, the subjects nor the question » of
// item-analysis. That the corrected type goes with it is tested in corrections_test.go.
func TestSecondPassKeepsTheAnswer(t *testing.T) {
	t.Parallel()

	t.Run("A second answer changes only the fiche", func(t *testing.T) {
		e := newSecondPassEnv(t)
		cuisine, plantes := e.categoryID(t, e.userID, "Cuisine"), e.categoryID(t, e.userID, "Plantes")
		e.ai.ScriptMessages(
			analysistest.Answered(valid(t, "", tipInput(cuisine).also(plantes).about("Rome").asking("Quelles files comparer ?").
				with("fiche", tipOf(throughputsFirst)))),
			analysistest.Answered(valid(t, "", tipInput(plantes).about("Ostie").asking("Une autre question ?").
				with("fiche", tipOf(throughputsSecond)))))
		e.wantFiche(t, e.mustAnalyze(t, e.id), tipOf(throughputsSecond), 2)
		e.wantFiling(t, e.id, &cuisine, plantes)
		e.wantSubjects(t, e.id, "Rome")
		e.wantQuestion(t, e.id, "Quelles files comparer ?")
	})
}
