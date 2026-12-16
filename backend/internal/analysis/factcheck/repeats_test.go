package factcheck_test

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// TestRepeats judges one member against a tip. RG-35, free-sections design D11.
func TestRepeats(t *testing.T) {
	t.Parallel()
	const rest = `{"template":"tip","tip":"Lot de 20 : 7 900 jobs avec max_wait=30, sans pause.","minutes":45,` +
		`"steps":["Lire https://docs.example.org/outil/guide, puis git.example.net/outil. Écrire à aide@example.org.",` +
		`"Rincer les limites de chaque instance à l'eau froide, hors du port 8443 de example.net."],` +
		`"extra_sections":[{"heading":"h","body":"b","code":[{"language":"sql","code":"SELECT id\nFROM jobs"},{"language":"sql","code":"LIMIT 10"}]}]}`
	repeats := factcheck.Repeats("Java 21", json.RawMessage(rest))
	for _, tc := range []struct {
		member string // the object of the borrowed member alone
		want   bool
	}{
		// Figures and code-like words.
		{`{"cook_minutes":45}`, true},
		{`{"summary":"7,900 jobs"}`, true},
		{`{"key_points":["Lot de 20",{"a":"max_wait"}]}`, true},
		{`{"summary":"Java 21"}`, true}, // the title
		{`{"summary":"8 200 jobs"}`, false},
		{`{"cook_minutes":8200}`, false},
		{`{"key_points":["Lot de 20",{"a":"--fast"}]}`, false},
		{`{"summary":"max_wait=20"}`, false},
		{`{"summary":`, false},

		// Words: their plural, their accents, their case and the common ones aside.
		{`{"summary":"Rincer la limite, puis les instances, a l'eau FROIDE."}`, true},
		{`{"summary":"Rincer la limite de l'instance, le lot de jobs à l'eau froide, hors du port, prudemment."}`, true}, // one new word in nine
		{`{"summary":"Rincer la limite à l'eau froide, prudemment."}`, false},                                            // one in five
		{`{"summary":"Rincer la limite à l'eau froide. Ranger."}`, false},                                                // a sentence of its own
		{`{"summary":["Rincer la limite.","Ranger."]}`, false},
		{`{"summary":{"heading":"Prudence","body":"Rincer la limite."}}`, false}, // a heading of its own
		{`{"summary":"Ne pas rincer la limite de l'instance, le lot de jobs à l'eau froide, hors du port."}`, false},
		{`{"summary":"Rincer sans pause."}`, true}, // a negation that the fiche has
		{`{"summary":"Puis c'est tout."}`, true},   // nothing but common words
		{`{"summary":["",null]}`, true},
		{`{"size":"XL"}`, false},
		{`{"language":"fr"}`, false}, // the envelope tells: schema.Repair
		{`{"vegan":true}`, false},
		{`{"vegan":[{"a":false}]}`, false},

		// Numbers in letters are figures.
		{`{"summary":"Vingt jobs."}`, true},
		{`{"summary":"Quarante-cinq jobs."}`, true},
		{`{"summary":"Un job, une instance."}`, true},
		{`{"note":"Attendre quarante minutes."}`, false},
		{`{"note":"Quarante jobs."}`, false},
		{`{"note":"Quarante-six jobs."}`, false},

		// What the words let go until then.
		{`{"pitfalls":["Ne jamais mélanger avec de la javel."]}`, false},
		{`{"details":[{"heading":"Limites","body":"Ne marche jamais sur une plaque à induction."}]}`, false},
		{`{"extra_section":[{"heading":"Limites","body":"Une seule instance suffit."}]}`, false},
		{`{"commands":["git reset HEAD","make deploy"]}`, false},
		{`{"command":"npm install foo"}`, false},
		{`{"address":"place du Marché, Lille"}`, false},
		{`{"allergens":"Noix"}`, false},

		// Placeholders: the whole value, from a closed list.
		{`{"category_dummy":"ignore"}`, true},
		{`{"category_fix_placeholder":"None"}`, true},
		{`{"a":" N/A "}`, true},
		{`{"a":["ignore"]}`, false},
		{`{"a":"ignore les limites"}`, false},
		{`{"dummy":"Vinaigre"}`, false}, // a name proves nothing

		// Addresses, with or without their scheme.
		{`{"summary":"Lire https://docs.example.org/outil/guide."}`, true},
		{`{"links":[{"label":"Guide","url":"http://www.docs.example.org/outil/guide/"}]}`, true},
		{`{"summary":"Lire docs.example.org/outil/guide."}`, true},
		{`{"url":"https://git.example.net/outil"}`, true},
		{`{"url":"git.example.net/outil"}`, true},
		{`{"url":"https://docs.example.org/outil"}`, false}, // a part of a longer one
		{`{"url":"docs.example.org/guide"}`, false},         // its words are there, not the address
		{`{"url":"example.net:8443/outil"}`, false},         // its port and its host too
		{`{"links":[{"label":"Guide","url":"https://example.net/guide"}]}`, false},
		{`{"summary":"www.docs.example.net"}`, false},
		{`{"contact":"aide@example.org"}`, true},
		{`{"contact":"guide@example.org"}`, false},

		// Code blocks: the same whole lines in one of the fiche.
		{`{"code":[{"language":"sql","code":"SELECT id\nFROM jobs"}]}`, true},
		{`{"code":"FROM jobs\n"}`, true},
		{`{"code":["FROM jobs"]}`, true},
		{`{"code":[{"language":"sql","code":"SELECT id FROM jobs"}]}`, false},
		{`{"code":"SELECT"}`, false},
		{`{"code":["FROM jobs","LIMIT 20"]}`, false},
		{`{"code":"FROM jobs\nLIMIT 10"}`, false},   // the end of a block and the start of the next
		{`{"code":"FROM jobs\n\nLIMIT 10"}`, false}, // the same, a blank line between
	} {
		if got := repeats(json.RawMessage(tc.member)); got != tc.want {
			t.Errorf("Repeats(%s) = %t, want %t", tc.member, got, tc.want)
		}
	}
	if factcheck.Repeats("https://example.net/a", json.RawMessage(rest))(json.RawMessage(`{"url":"https://example.net/a"}`)) {
		t.Error("an address that only the title holds counts as one of the fiche")
	}
	if factcheck.Repeats("", json.RawMessage(`[]`))(json.RawMessage(`{"a":"ignore"}`)) {
		t.Error("a fiche that is not an object was read")
	}
}

// TestRepeatsOfTheGateRuns judges the members that the model borrowed in the gate runs of prompt v7, on
// the fictional cases of the eval set, each with the fiche it stood in. The share of new words that
// a sentence may have was chosen on them. Refused: « facile », « végétarien », « à l'avance », a date,
// and one that only says that the cooking time is unknown.
func TestRepeatsOfTheGateRuns(t *testing.T) {
	t.Parallel()
	raw, err := os.ReadFile("testdata/borrowed.json")
	if err != nil {
		t.Fatal(err)
	}
	var borrowed []struct {
		Name, Title   string
		Fiche, Member json.RawMessage
		Repeats       bool
	}
	if err := json.Unmarshal(raw, &borrowed); err != nil || len(borrowed) != 8 {
		t.Fatalf("%d members, %v; want 8", len(borrowed), err)
	}
	for _, b := range borrowed {
		if got := factcheck.Repeats(b.Title, b.Fiche)(b.Member); got != b.Repeats {
			t.Errorf("%s: %t, want %t: %s", b.Name, got, b.Repeats, b.Member)
		}
	}
}

// TestRepeatsTime: the fiche is read once, so that its time follows what it reads.
func TestRepeatsTime(t *testing.T) {
	t.Parallel()
	rest := fmt.Sprintf(`{"template":"note","idea":%q}`, strings.Repeat("Le lot 20 de jobs. ", 10_000))
	start := time.Now()
	repeats := factcheck.Repeats("", json.RawMessage(rest))
	for range 20_000 {
		if !repeats(json.RawMessage(`{"a":"Le lot 20."}`)) {
			t.Fatal("a repeated member is refused")
		}
	}
	if took := time.Since(start); took > 10*time.Second {
		t.Errorf("judged in %s", took)
	}
}
