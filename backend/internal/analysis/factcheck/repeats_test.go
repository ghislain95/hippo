package factcheck_test

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"
	"testing"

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
		{`{"summary":"Puis c'est tout."}`, false}, // nothing but common words: judged as a whole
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

		// Placeholders: the whole value, and a name that says so.
		{`{"category_dummy":"ignore"}`, true},
		{`{"category_dummy":"none"}`, true},
		{`{"category_dummy":"x"}`, true},
		{`{"size":"x"}`, false},
		{`{"category_fix_placeholder":" None "}`, true},
		{`{"placeholder":"ignore"}`, true},
		{`{"category_dummy":["ignore"]}`, false},
		{`{"category_dummy":"ignore les limites"}`, false},
		{`{"category_dummy":"Vinaigre"}`, false},
		{`{"allergens":"none"}`, false},
		{`{"warnings":"None"}`, false},
		{`{"note":"ignore"}`, false},
		{`{"dummyload":"none"}`, false},
		{`{"summary":"Ignored"}`, true},
		{`{"summary":"placeholder"}`, true},
		{`{"summary":"none"}`, true},
		{`{"summary":"Ignored par la plupart des outils"}`, false},
		{`{"summary":"Vinaigre"}`, false},
		{`{"allergens_summary":"none"}`, false},
		{`{"status":"Ignored"}`, false},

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
		{`{"contact":"Aide@Example.ORG"}`, true},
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
	if !factcheck.Repeats("", json.RawMessage(`{"template":"tip","tip":"Contact : Aide@Example.ORG"}`))(json.RawMessage(`{"contact":"aide@example.org"}`)) {
		t.Error("the capitals of an address count")
	}
	if factcheck.Repeats("", json.RawMessage(`[]`))(json.RawMessage(`{"a":"ignore"}`)) {
		t.Error("a fiche that is not an object was read")
	}
}

// TestRepeatsOfTheGateRuns judges the members that the model borrowed in the gate runs of prompt v7, on
// the fictional cases of the eval set, each with the fiche it stood in. The share of new words that
// a sentence may have was chosen on them. Refused: « facile », « végétarien », « à l'avance », a date,
// and two for a negation that the fiche does not write alike, though they add nothing.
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

// TestRepeatsNegation: a negation turns a sentence over, whatever its other words.
func TestRepeatsNegation(t *testing.T) {
	t.Parallel()
	judge := func(tip, sentence string) bool {
		t.Helper()
		rest, err := json.Marshal(map[string]any{"template": "tip", "tip": tip, "warnings": []string{"Ce n'est pas long, jamais."}})
		if err != nil {
			t.Fatal(err)
		}
		borrowed, err := json.Marshal(map[string]any{"pitfalls": []string{sentence}})
		if err != nil {
			t.Fatal(err)
		}
		return factcheck.Repeats("Laver **sans** javel", rest)(borrowed)
	}
	const tip = "Verser la javel dans le tambour, use the filter, can do it, will have it and is not long."
	for _, sentence := range []string{
		"Ne pas verser la javel dans le tambour.", "Ne jamais verser la javel.", "Verser jamais la javel.", "Verser sans javel.",
		"Verser aucun javel.", "Verser aucune javel.", "Rien dans le tambour.", "Ni javel ni tambour.", "Javel : non.", "Verser guère la javel.",
		"Nul filter dans le tambour.", "Nulle javel dans le tambour.", "Ne verser la javel que dans le tambour.", "N'use the filter.",
		"No filter.", "Not the filter.", "Never use the filter.", "Nor the filter.", "None use the filter.", "Nothing in the filter.",
		"Nobody use the filter.", "Neither javel, filter.", "Use it without the filter.", "Cannot use the filter.",
		"Can't use the filter.", "Can’t use the filter.", "Can‘t use the filter.", "Canʼt use the filter.", "CAN'T USE THE FILTER.",
		"Won't use the filter.", "Don't use the filter.", "Don’t use the filter.", "Doesn't use the filter.", "Didn't use the filter.",
		"Isn't long.", "Aren't long.", "Wasn't long.", "Weren't long.", "Hasn't the filter.", "Haven't the filter.", "Hadn't the filter.",
		"Shouldn't use the filter.", "Wouldn't use the filter.", "Couldn't use the filter.", "Mustn't use the filter.", "Needn't use the filter.",
		"Cant use the filter.", "Wont use the filter.", "Doesnt use the filter.", "Isnt long.",
	} {
		if judge(tip, sentence) {
			t.Errorf("%q repeats a fiche that says the contrary", sentence)
		}
		for _, same := range []string{sentence, strings.ToUpper(sentence), "**" + strings.TrimSuffix(sentence, ".") + "**"} {
			if !judge(tip+" "+sentence, same) {
				t.Errorf("%q does not repeat the same sentence", same)
			}
		}
	}
	for _, sentence := range []string{"Laver sans javel.", "Ce n’est pas long, jamais !"} { // the title, another entry
		if !judge(tip, sentence) {
			t.Errorf("%q does not repeat the same sentence", sentence)
		}
	}
	for _, sentence := range []string{"Ce n'est pas long.", "Ce n'est pas long, jamais, dans le tambour."} { // a part, and more
		if judge(tip, sentence) {
			t.Errorf("%q passes for another sentence", sentence)
		}
	}
	// Each negation alone, among enough repeated words for a new one to pass.
	for _, word := range strings.Fields("ne n' pas jamais sans aucun aucune rien ni non guère nul nulle no not never nor none nothing nobody " +
		"neither without cannot can't won't don't doesn't didn't isn't aren't wasn't weren't hasn't haven't hadn't shouldn't wouldn't couldn't " +
		"mustn't needn't ain't cant wont doesnt didnt isnt arent wasnt werent hasnt havent hadnt shouldnt wouldnt couldnt mustnt neednt") {
		const words = "laver peler couper saler poivrer cuire mixer verser servir"
		if !judge(words, words+" congeler") {
			t.Fatal("a new word among nine is refused: the test proves nothing")
		}
		for _, written := range []string{word, strings.ToUpper(word), strings.ReplaceAll(word, "'", "\u2019")} {
			if judge(words+" can won don doesn didn isn aren wasn weren hasn haven hadn shouldn wouldn couldn mustn needn ain", words+" "+written+" saler") {
				t.Errorf("%q among repeated words repeats", written)
			}
		}
	}
	if judge("Ne pas dépasser 5 bars, puis 50 bars.", "Ne pas dépasser 50 bars.") {
		t.Error("the figure of a negative sentence does not count")
	}
}

// TestRepeatsRaw: what the words do not tell is looked for as it is written, as a whole word.
func TestRepeatsRaw(t *testing.T) {
	t.Parallel()
	const tip = "Choisir le format A4, ou HTTP2 et C++, aux US (USA) : ½ tasse, 1½ litre, 12 €, S30 et « B2 ». Puis `F#`."
	for value, want := range map[string]bool{
		"A4": true, "HTTP2": true, "C++": true, "US": true, "½": true, "€": true, "B2": true, "F#": true, "12": true, "A4.": true, " A4 ": true,
		"12 €": true, "S30 et B2": true,
		"S3": false, "HTTP": false, "HTTP3": false, "C#": false, "C": false, "C+": false, "F": false, "A": false, "a4": false, "us": false,
		"€€": false, "¾": false, "1/2": false, "-": false, "A4 B2": false, "fr": false,
		// The same, among words that the fiche has.
		"Choisir le format A4": true, "Choisir C++": true, "Choisir ½ tasse": true, "Choisir le format A5": false, "Choisir C#": false,
		"Choisir ¾ tasse": false, "Choisir le format US": true, "Choisir le format IT": false, "12 $ le litre": false,
	} {
		rest, err := json.Marshal(map[string]string{"template": "tip", "tip": tip})
		if err != nil {
			t.Fatal(err)
		}
		borrowed, err := json.Marshal(map[string]string{"size": value})
		if err != nil {
			t.Fatal(err)
		}
		if got := factcheck.Repeats("Un titre", rest)(borrowed); got != want {
			t.Errorf("Repeats(%q) = %t, want %t", value, got, want)
		}
	}
	if !factcheck.Repeats("Format A3", json.RawMessage(`{"template":"tip"}`))(json.RawMessage(`{"size":"A3"}`)) {
		t.Error("the title does not count")
	}
}

// TestRepeatsWords: the share of new words, sentence by sentence, and what makes two words one.
func TestRepeatsWords(t *testing.T) {
	t.Parallel()
	const tip = "Laver, peler, couper, saler, poivrer, cuire et servir la courge après la préparation des carottes."
	for sentence, want := range map[string]bool{
		"Laver, peler, couper, saler, poivrer, cuire, congeler.":            true,  // one new word in seven
		"Laver, peler, couper, saler, poivrer, congeler.":                   false, // one in six
		"Laver, peler, couper, saler, poivrer, congeler, mixer, cuire.":     false, // two in eight
		"Laver, peler, couper, saler, poivrer, cuire, servir. Congeler.":    false, // a sentence of its own
		"Laver, peler, couper, saler, poivrer, cuire, servir.\nCongeler":    false,
		"Laver, peler, couper, saler, poivrer, cuire, servir ! Congeler !":  false,
		"Laver, peler, couper, saler, poivrer, cuire, servir. Laver, peler": true,
		"Préparer": true,  // prepar: the first six letters, as préparation
		"Prépayer": false, // five
		"Courges":  true,
		"CAROTTES": true,
	} {
		rest, err := json.Marshal(map[string]string{"template": "tip", "tip": tip})
		if err != nil {
			t.Fatal(err)
		}
		borrowed := json.RawMessage(`{"summary":"` + sentence + `"}`)
		if got := factcheck.Repeats("Un titre", rest)(borrowed); got != want {
			t.Errorf("Repeats(%q) = %t, want %t", sentence, got, want)
		}
	}
}

// TestRepeatsTime: the fiche is read once, whatever the number of members judged against it. Both grow
// together here: reading it again for each member would be quadratic.
func TestRepeatsTime(t *testing.T) {
	t.Parallel()
	followsLength(t, 12_000, func(n int) {
		rest := fmt.Sprintf(`{"template":"note","idea":%q}`, strings.Repeat("Le lot 20 de jobs. ", n/19))
		repeats := factcheck.Repeats("", json.RawMessage(rest))
		for range n / 13 {
			if !repeats(json.RawMessage(`{"a":"Le lot 20."}`)) {
				t.Fatal("a repeated member is refused")
			}
		}
	})
}
