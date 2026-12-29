package fiche_test

import (
	"bytes"
	"encoding/json"
	"maps"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/fiche"
)

// sharedCase is a case of testdata/passages.json, which the app plays too (features/offline): a fiche, the
// date of its analysis, what its user did to it, and what is shown of both.
type sharedCase struct {
	Name       string          `json:"name"`
	AnalyzedAt time.Time       `json:"analyzed_at"`
	Fiche      json.RawMessage `json:"fiche"`
	Passages   []fiche.Passage `json:"passages"`
	Expected   struct {
		Fiche json.RawMessage `json:"fiche"`
		// Places are the paths, in the fiche of Hippo, of the records that have a place there, by id.
		Places map[string]string `json:"places"`
		// Left are the ids of those that have none, but the removals, in the order they are shown.
		Left []string `json:"left"`
		// Annotations are the ids of those that have a place, in the order of the fiche.
		Annotations []string `json:"annotations"`
		SearchText  *string  `json:"search_text"`
	} `json:"expected"`
}

func compact(t *testing.T, raw json.RawMessage) string {
	t.Helper()
	if len(raw) == 0 {
		return "null"
	}
	var b bytes.Buffer
	if err := json.Compact(&b, raw); err != nil {
		t.Fatalf("%v: %s", err, raw)
	}
	return b.String()
}

func idsOf(passages []fiche.Passage) []string {
	ids := []string{}
	for _, p := range passages {
		ids = append(ids, p.ID)
	}
	return ids
}

// TestShow plays the shared cases. The members of the fiche shown are compared in their order, which the
// flat text follows.
func TestShow(t *testing.T) {
	t.Parallel()
	raw, err := os.ReadFile("testdata/passages.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []sharedCase
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) < 40 {
		t.Fatalf("%d shared cases", len(cases))
	}
	for _, tc := range cases {
		t.Run(tc.Name, func(t *testing.T) {
			var stored json.RawMessage
			if string(tc.Fiche) != "null" {
				stored = tc.Fiche
			}
			shown, err := fiche.Show(stored, tc.AnalyzedAt, tc.Passages)
			if err != nil {
				t.Fatal(err)
			}
			if got, want := compact(t, shown.Fiche), compact(t, tc.Expected.Fiche); got != want {
				t.Errorf("fiche shown\n%s\nwant\n%s", got, want)
			}
			if !maps.Equal(shown.Places, tc.Expected.Places) {
				t.Errorf("places %v, want %v", shown.Places, tc.Expected.Places)
			}
			if tc.Expected.Annotations == nil || tc.Expected.SearchText == nil {
				t.Fatal("the case says neither its annotations nor its text")
			}
			if left := idsOf(shown.Left); !slices.Equal(left, tc.Expected.Left) {
				t.Errorf("without a place %v, want %v", left, tc.Expected.Left)
			}
			if annotations := idsOf(shown.Annotations); !slices.Equal(annotations, tc.Expected.Annotations) {
				t.Errorf("annotations %v, want %v", annotations, tc.Expected.Annotations)
			}
			if got, err := shown.SearchText(); err != nil || got != *tc.Expected.SearchText {
				t.Errorf("SearchText = %q, %v; want %q", got, err, *tc.Expected.SearchText)
			}
		})
	}
}

// at is the analysis of the fiches below.
var at = time.Date(2026, 12, 28, 10, 0, 0, 0, time.UTC)

func did(id, change, path, hippo string, text *string) fiche.Passage {
	return fiche.Passage{ID: id, Change: change, AnalyzedAt: at, Path: path, HippoText: hippo, Text: text}
}

const bread = `{"template":"recipe","servings":"4","prep_minutes":10,"cook_minutes":null,` +
	`"ingredients":[{"name":"farine","quantity":"500 g","group":null,"note":"T65"},{"name":"sel","quantity":null}],` +
	`"steps":["Pétrir.","Cuire <une heure>."],"tips":["Attendre."]}`

func TestShownText(t *testing.T) {
	t.Parallel()
	flour, former := did("3", fiche.Changed, "ingredients/0", "farine", new("seigle")), did("5", fiche.Changed, "steps/0", "Pétrir.", new("Pétrir à la main."))
	flour.HippoQuantity, flour.Quantity = new("500 g"), new("450 g")
	former.AnalyzedAt = at.Add(-time.Hour)
	formerFlour := flour
	formerFlour.ID, formerFlour.AnalyzedAt = "6", former.AnalyzedAt
	shown, err := fiche.Show(json.RawMessage(bread), at, []fiche.Passage{
		did("4", fiche.Annotated, "tips/0", "Attendre.", new("Toute la nuit.")), did("1", fiche.Annotated, "ingredients/1", "sel", new("Non raffiné.")),
		flour, did("2", fiche.Removed, "steps/0", "Pétrir.", nil), former, formerFlour,
	})
	if err != nil {
		t.Fatal(err)
	}
	// The fiche shown, then the annotations in the order of the fiche, then what has no place: never the words
	// of Hippo that the user replaced or removed.
	want := []string{"4", "seigle", "450 g", "T65", "sel", "Cuire <une heure>.", "Attendre.", "Non raffiné.", "Toute la nuit.", "Pétrir à la main.", "450 g", "seigle"}
	if got, err := shown.SearchText(); err != nil || got != strings.Join(want, "\n") {
		t.Errorf("SearchText = %q, %v; want %q", got, err, want)
	}

	t.Run("without a fiche, the words of the user alone", func(t *testing.T) {
		shown, err := fiche.Show(nil, time.Time{}, []fiche.Passage{former})
		if err != nil {
			t.Fatal(err)
		}
		if got, err := shown.SearchText(); err != nil || got != "Pétrir à la main." {
			t.Errorf("SearchText = %q, %v", got, err)
		}
	})
}

// What nothing touched is given back byte for byte.
func TestShowKeepsWhatIsNotTouched(t *testing.T) {
	t.Parallel()
	odd := strings.Replace(bread, `"tips":["Attendre."]`, `"tips" : [ "Atten\u0064re." ]`, 1)
	shown, err := fiche.Show(json.RawMessage(odd), at, []fiche.Passage{did("1", fiche.Annotated, "tips/0", "Attendre.", new("Oui."))})
	if err != nil || string(shown.Fiche) != odd || shown.Places["1"] != "tips/0" {
		t.Errorf("Show = %s, %v, %v", shown.Fiche, shown.Places, err)
	}
	shown, err = fiche.Show(json.RawMessage(odd), at, []fiche.Passage{did("1", fiche.Changed, "steps/0", "Pétrir.", new("Mêler."))})
	if err != nil || !strings.Contains(string(shown.Fiche), `[ "Atten\u0064re." ]`) || !strings.Contains(string(shown.Fiche), "<une heure>") {
		t.Errorf("Show = %s, %v", shown.Fiche, err)
	}
	if _, err := fiche.Show(json.RawMessage(`{"template":`), at, nil); err == nil {
		t.Error("Show accepted a broken fiche")
	}
}

func TestShowMarked(t *testing.T) {
	t.Parallel()
	flour := did("3", fiche.Changed, "ingredients/0", "farine", new("seigle"))
	flour.HippoQuantity, flour.Quantity = new("500 g"), new("450 g")
	shown, err := fiche.ShowMarked(json.RawMessage(bread), at, []fiche.Passage{
		flour, did("2", fiche.Added, "steps/1", "Cuire <une heure>.", new("Laisser tiédir.")),
		did("4", fiche.Annotated, "steps/1", "Cuire <une heure>.", new("Four doux.")),
	}, fiche.Marks{Changed: " (modifié)", Added: " (ajouté)", Annotated: " — note : "})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		`{"name":"seigle (T65) (modifié)","quantity":"450 g","group":null,"note":null}`,
		`"steps":["Pétrir.","Cuire <une heure>. — note : Four doux.","Laisser tiédir. (ajouté)"]`,
	} {
		if !strings.Contains(string(shown.Fiche), want) {
			t.Errorf("fiche %s\nwant %s", shown.Fiche, want)
		}
	}
}

func TestPassage(t *testing.T) {
	t.Parallel()
	p := did("1", fiche.Changed, "ingredients/0", "farine", new("farine"))
	p.HippoQuantity, p.Quantity = new("500 g"), new("500 g")
	if !p.SaysHippo() {
		t.Error("the words of Hippo are not recognised")
	}
	q := p
	q.Quantity = nil
	if q.SaysHippo() || p.Same(q) || !q.Same(q) {
		t.Error("a quantity taken away passes for the one of Hippo")
	}
	q = p
	q.AnalyzedAt = at.In(time.FixedZone("Paris", 3600))
	if !p.Same(q) {
		t.Error("the same date in another zone is another record")
	}
	annotated := p
	annotated.Change = fiche.Annotated
	if annotated.SaysHippo() {
		t.Error("an annotation that says what Hippo says is still an annotation")
	}
}
