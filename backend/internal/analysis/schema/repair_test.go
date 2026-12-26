package schema_test

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"reflect"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// tip wraps a member list in the fiche of an otherwise valid tip answer.
func tip(members string) string {
	return `{"type":{"key":"tip"},"category":{"id":5},"tags":["a-b","c-d"],"title":"T","fiche":{` + members +
		`},"language":"fr","freshness":"timeless","content_ok":true,"content_issue":null,` + envelopetest.Rest + `}`
}

const tipMembers = `"template":"tip","tip":"x","steps":[],"materials":[],"warnings":[]`

// nothing finds no member that repeats its fiche: the repairs of TestRepair are the others.
func nothing(string, json.RawMessage) func(json.RawMessage) bool {
	return func(json.RawMessage) bool { return false }
}

// repair is Repair for an answer whose fiche is no text, which it says otherwise.
func repair(v *schema.Validator, raw json.RawMessage, repeats schema.Repeats) (json.RawMessage, int, error) {
	got, err := v.Repair(raw, repeats)
	if err == nil && got.FicheAsText {
		err = errors.New("the fiche was read as a text")
	}
	return got.Answer, got.Removed, err
}

func TestRepair(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}

	t.Run("the answer of the first run, rejected for one null member, is valid without it", func(t *testing.T) {
		raw, err := os.ReadFile("testdata/first-run-answer.json")
		if err != nil {
			t.Fatal(err)
		}
		if err := v.Validate(decode(t, raw)); !errors.Is(err, schema.ErrInvalid) {
			t.Fatalf("Validate of the raw answer = %v, want ErrInvalid", err)
		}
		got, removed, err := repair(v, raw, nothing)
		if err != nil || removed != 1 {
			t.Fatalf("Repair = %d removed, %v; want 1", removed, err)
		}
		if err := v.Validate(decode(t, got)); err != nil {
			t.Errorf("Validate of the repaired answer = %v", err)
		}
		want := decode(t, raw).(map[string]any)
		delete(want["fiche"].(map[string]any)["details"].([]any)[0].(map[string]any), "_")
		if !reflect.DeepEqual(decode(t, got), want) {
			t.Error("the repair changed something else than the unknown member")
		}
	})

	for _, tc := range []struct {
		name, raw, want string
		removed         int
	}{
		{
			name: "nothing to remove leaves the bytes alone",
			raw:  tip(" " + tipMembers + " "), want: tip(" " + tipMembers + " "),
		},
		{
			name: "each empty value, spaces inside included",
			raw:  tip(`"a":null,` + tipMembers + `,"b":"","c":[ ],"d":{ }`), want: tip(tipMembers), removed: 4,
		},
		{
			name: "a member with a value stays, a nested empty one included",
			raw:  tip(tipMembers + `,"a":"x","b":0,"c":false,"d":[null],"e":{"f":null},"g":" "`),
			want: tip(tipMembers + `,"a":"x","b":0,"c":false,"d":[null],"e":{"f":null},"g":" "`),
		},
		{
			name: "the members keep their order and their bytes",
			raw:  tip(`"warnings":[],"_":null,"tip":"é <b> é","steps":["1.50"],"materials":[],"template":"tip"`),
			want: tip(`"warnings":[],"tip":"é <b> é","steps":["1.50"],"materials":[],"template":"tip"`), removed: 1,
		},
		{
			name: "a member of the fiche of another template is unknown",
			raw:  tip(tipMembers + `,"versions":[],"summary":""`), want: tip(tipMembers), removed: 2,
		},
		{
			name: "an array entry is never removed",
			raw:  tip(`"template":"tip","tip":"x","steps":["",null],"materials":[{}],"warnings":[]`),
			want: tip(`"template":"tip","tip":"x","steps":["",null],"materials":[{}],"warnings":[]`),
		},
		{
			name: "a member named with another case is unknown",
			raw:  tip(tipMembers + `,"Template":""`), want: tip(tipMembers), removed: 1,
		},
		{
			name: "a fiche without a known template is left alone",
			raw:  tip(`"template":"book","_":null`), want: tip(`"template":"book","_":null`),
		},
		{
			name: "a fiche that is not an object is left alone",
			raw:  `{"fiche":[{"_":null}]}`, want: `{"fiche":[{"_":null}]}`,
		},
		{
			name: "the empty form of the category or of the type goes beside the one that is filled",
			raw:  `{"category":{"id":5,"proposed":null,"_":null},"type":{"key":null,"proposed":{"key":"event","x":""}}}`,
			want: `{"category":{"id":5},"type":{"proposed":{"key":"event"}}}`, removed: 4,
		},
		{
			name: "whatever its empty value, and the filled one keeps its bytes",
			raw:  `{"type":{"proposed":{ },"key": "tip"},"category":{"proposed":[],"id":5}}`,
			want: `{"type":{"key":"tip"},"category":{"id":5}}`, removed: 2,
		},
		{
			name: "two filled forms, or none, are left to the validation",
			raw:  `{"type":{"key":"tip","proposed":{"key":"tip"}},"category":{"id":null,"proposed":null}}`,
			want: `{"type":{"key":"tip","proposed":{"key":"tip"}},"category":{"id":null,"proposed":null}}`,
		},
		{
			name: "a form alone stays, empty or not",
			raw:  `{"type":{"proposed":null},"category":{"id":0}}`, want: `{"type":{"proposed":null},"category":{"id":0}}`,
		},
		{
			name: "an unknown member with a value beside the filled form leaves the object to the validation",
			raw:  `{"type":{"key":"tip","existing":"x","proposed":null}}`, want: `{"type":{"key":"tip","existing":"x","proposed":null}}`,
		},
		{
			name: "an unknown member with a value vouches for no form",
			raw:  `{"type":{"existing":{"key":"tip"},"proposed":null}}`, want: `{"type":{"existing":{"key":"tip"},"proposed":null}}`,
		},
		{
			name: "at any depth, through arrays and references",
			raw: `{"_":"","fiche":{"template":"tech_article","details":[{"heading":"h","body":"b","x":{},` +
				`"code":[{"language":"go","code":"c","y":null}]}],"links":[{"label":"l","url":"u","z":[]}]}}`,
			want: `{"fiche":{"template":"tech_article","details":[{"heading":"h","body":"b",` +
				`"code":[{"language":"go","code":"c"}]}],"links":[{"label":"l","url":"u"}]}}`, removed: 4,
		},
		{
			name: "an object that only holds unknown empty members becomes empty",
			raw:  `{"category":{"_":null}}`, want: `{"category":{}}`, removed: 1,
		},
		{
			name: "an empty string becomes null where the schema allows null, whatever its depth",
			raw: `{"content_issue": "","fiche":{"template":"tech_article","details":[{"heading":"h","body":"b",` +
				`"code":[{"caption":"","language":"","code":""}]}]}}`,
			want: `{"content_issue":null,"fiche":{"template":"tech_article","details":[{"heading":"h","body":"b",` +
				`"code":[{"caption":null,"language":"","code":""}]}]}}`,
		},
		{
			name: "an empty string stays where the schema allows none, or a number or an object",
			raw:  `{"title":"","category":{"proposed":{"parent_id":""}},"fiche":{"template":"recipe","prep_minutes":"","servings":" "}}`,
			want: `{"title":"","category":{"proposed":{"parent_id":""}},"fiche":{"template":"recipe","prep_minutes":"","servings":" "}}`,
		},
		{
			name: "an empty list of free sections goes, the empty lists of the template stay",
			raw:  tip(tipMembers + `,"extra_sections":[ ]`), want: tip(tipMembers),
		},
		{
			name: "free sections that are null, an empty string or an empty object go too, whatever their place",
			raw:  `{"a":{"extra_sections":null},"fiche":{"extra_sections":null,"template":"note","idea":"x","key_points":[]}}`,
			want: `{"a":{"extra_sections":null},"fiche":{"template":"note","idea":"x","key_points":[]}}`,
		},
		{name: "free sections that are an empty string", raw: tip(tipMembers + `,"extra_sections":""`), want: tip(tipMembers)},
		{name: "free sections that are an empty object", raw: tip(tipMembers + `,"extra_sections":{}`), want: tip(tipMembers)},
		{
			name: "only an unknown empty member is counted beside the free sections",
			raw:  tip(tipMembers + `,"_":null,"extra_sections":[]`), want: tip(tipMembers), removed: 1,
		},
		{
			name: "free sections that hold something stay, an empty code in them too",
			raw:  tip(tipMembers + `,"extra_sections":[{"heading":"h","body":"b","code":[]}]`),
			want: tip(tipMembers + `,"extra_sections":[{"heading":"h","body":"b","code":[]}]`),
		},
		{
			name: "an empty entry of the free sections is left to the validation",
			raw:  tip(tipMembers + `,"extra_sections":[{}]`), want: tip(tipMembers + `,"extra_sections":[{}]`),
		},
		{
			name: "an unknown empty member and an empty caption in a free section are repaired",
			raw:  tip(tipMembers + `,"extra_sections":[{"heading":"h","body":"b","x":"","code":[{"language":"go","code":"c","caption":""}]}]`),
			want: tip(tipMembers + `,"extra_sections":[{"heading":"h","body":"b","code":[{"language":"go","code":"c","caption":null}]}]`), removed: 1,
		},
		{
			name: "the free sections of a fiche that has none are unknown",
			raw:  `{"fiche":{"template":"generic","summary":"s","extra_sections":[]}}`, want: `{"fiche":{"template":"generic","summary":"s"}}`, removed: 1,
		},
		{
			name: "an optional member stays below the root of the fiche",
			raw:  `{"fiche":{"template":"tutorial","steps":[{"title":"t","body":"b","code":[]}]}}`,
			want: `{"fiche":{"template":"tutorial","steps":[{"title":"t","body":"b","code":[]}]}}`,
		},
		{
			name: "the template of the fiche tells which strings may be null",
			raw:  `{"fiche":{"url":"","name":"","template":"resource","city":""}}`, removed: 1,
			want: `{"fiche":{"url":null,"name":"","template":"resource"}}`,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, removed, err := repair(v, json.RawMessage(tc.raw), nothing)
			if err != nil {
				t.Fatalf("Repair: %v", err)
			}
			if string(got) != tc.want || removed != tc.removed {
				t.Errorf("Repair = %d removed\n%s\nwant %d\n%s", removed, got, tc.removed, tc.want)
			}
		})
	}

	t.Run("a deep unknown value is not walked", func(t *testing.T) {
		raw := tip(tipMembers + `,"_":` + strings.Repeat("[", 5000) + strings.Repeat("]", 5000))
		if _, removed, err := repair(v, json.RawMessage(raw), nothing); err != nil || removed != 0 {
			t.Errorf("Repair = %d removed, %v", removed, err)
		}
	})
}

// TestRepairRepeated replays, on fictional fiches, the members that the model borrowed from another type
// in the gate run of prompt v7 (free-sections design D11), with the comparison of production.
func TestRepairRepeated(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}
	answer := func(key, title, fiche string) string {
		return `{"type":{"key":"` + key + `"},"category":{"id":5},"tags":["a-b","c-d"],"title":"` + title + `","fiche":` + fiche +
			`,"language":"fr","freshness":"timeless","content_ok":true,"content_issue":null,` + envelopetest.Rest + `}`
	}
	const (
		recipe = `"servings":"6 personnes","prep_minutes":25,"cook_minutes":null,"ingredients":[{"name":"courge","quantity":"1,2 kg"}],` +
			`"steps":["Couper."],"tips":[]}`
		resource = `{"template":"resource","name":"Vannelle","what_it_is":"Une librairie.","use_cases":["Limiter."],"when_to_use":null,` +
			`"url":null,"pricing":null,"alternatives":[],"extra_sections":[{"heading":"Refus","body":"HTTP 429, ` + "`outil.max-keys`" + ` à 10000."}]`
		article = `{"template":"tech_article","tldr":"Java 25 règle le blocage.","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[],"links":[]`
	)
	for _, tc := range []struct {
		name, key, title string
		fiche, want      string // want is the fiche as written but for the member; empty: left, and not valid
		removed          int
	}{
		{
			name: "summary in a recipe, its figures in other members", key: "recipe", title: "Gratin", removed: 1,
			fiche: `{"template":"recipe","summary":"Un gratin de courge pour 6 personnes : couper 1,2 kg de courge.",` + recipe,
			want:  `{"template":"recipe",` + recipe,
		},
		{
			name: "key_points in a resource, its facts in a free section", key: "resource", title: "Vannelle", removed: 1,
			fiche: resource + `,"key_points":["Refus avec HTTP 429.","Limiter outil.max-keys à 10000."]}`, want: resource + `}`,
		},
		{
			name: "language in a technical article, the same as in the envelope", key: "tech_article", title: "Java", removed: 1,
			fiche: article + `,"language":"fr"}`, want: article + `}`,
		},
		{
			name: "a fact held by the title only", key: "tech_article", title: "Java 21 en production", removed: 1,
			fiche: article + `,"summary":"Java 21 en production : le blocage."}`, want: article + `}`,
		},
		{
			name: "a number and a list of objects", key: "recipe", title: "Gratin", removed: 2,
			fiche: `{"template":"recipe","minutes":25,"versions":[{"name":"Gratin","version":"6"}],` + recipe, want: `{"template":"recipe",` + recipe,
		},
		{
			name: "beside an empty one and empty free sections", key: "recipe", title: "Gratin", removed: 2,
			fiche: `{"template":"recipe","summary":"Pour 6 personnes.","_":null,` + strings.TrimSuffix(recipe, "}") + `,"extra_sections":[]}`,
			want:  `{"template":"recipe",` + recipe,
		},
		{name: "another language than that of the envelope", key: "tech_article", title: "Java", fiche: article + `,"language":"de"}`},
		{name: "content_ok false, the envelope says true", key: "tech_article", title: "Java", fiche: article + `,"content_ok":false}`},
		{name: "free sections without any figure in a technical article", key: "tech_article", title: "Java", fiche: article + `,"extra_sections":[{"heading":"Licence","body":"Libre."}]}`},
		{name: "a misspelt member without any figure", key: "recipe", title: "Gratin", fiche: `{"template":"recipe","tip":["Servir aussitôt."],` + recipe},
		{name: "a figure found nowhere else", key: "recipe", title: "Gratin", fiche: `{"template":"recipe","remark":"Cuire 40 minutes.",` + recipe},
		{name: "a code-like word found nowhere else", key: "resource", title: "Vannelle", fiche: resource + `,"remarks":["Régler outil.metrics."]}`},
		{
			name: "a figure that only another borrowed member holds", key: "recipe", title: "Gratin",
			fiche: `{"template":"recipe","remark":"Cuire 40 minutes.","remarks":["40 minutes au four."],` + recipe,
		},
		{
			name: "a member inside a section", key: "resource", title: "Vannelle",
			fiche: strings.Replace(resource, `"heading":"Refus"`, `"heading":"Refus","summary":"HTTP 429."`, 1) + `}`,
		},
		{
			name: "an address found nowhere else", key: "recipe", title: "Gratin",
			fiche: `{"template":"recipe","links":[{"label":"Source","url":"https://example.com/gratin"}],` + recipe,
		},
		{
			name: "a code block found nowhere else", key: "recipe", title: "Gratin",
			fiche: `{"template":"recipe","code":[{"language":"sql","code":"SELECT id FROM jobs"}],` + recipe,
		},
		{name: "a fiche without a known template", key: "tip", title: "Java", fiche: `{"template":"book","summary":"Un livre."}`},
	} {
		t.Run(tc.name, func(t *testing.T) {
			want, valid := tc.want, tc.want != ""
			if !valid {
				want = tc.fiche
			}
			got, removed, err := repair(v, json.RawMessage(answer(tc.key, tc.title, tc.fiche)), factcheck.Repeats)
			if err != nil || string(got) != answer(tc.key, tc.title, want) || removed != tc.removed {
				t.Fatalf("Repair = %d removed, %v\n%s\nwant %d\n%s", removed, err, got, tc.removed, answer(tc.key, tc.title, want))
			}
			if err := v.Validate(decode(t, got)); (err == nil) != valid {
				t.Errorf("Validate = %v, want valid: %t", err, valid)
			}
		})
	}

	// A member beside the fiche, as category_dummy in the gate runs (free-sections design D14).
	clean := answer("resource", "Vannelle 0.9.2", resource+`}`)
	for _, tc := range []struct {
		name, member string // beside the fiche
		inFiche      string // beside the members of the fiche
		removed      int    // 0: left, and not valid
	}{
		{"a word", `"category_dummy":"ignore"`, "", 1},
		{"a word, beside an empty member of the fiche", `"category_fix_placeholder":"none"`, `,"key_points":[]`, 2},
		{"a summary that says it is none", `"summary":"Ignored"`, "", 1},
		{"a summary whose figures the fiche and the title hold", `"summary":"Vannelle 0.9.2 : refus HTTP 429."`, "", 1},
		{"one beside the fiche, one in it", `"summary":"HTTP 429."`, `,"key_points":["HTTP 429."]`, 2},
		{"a new figure", `"remark":"HTTP 503."`, "", 0},
		{"a new code-like word", `"note":"outil.metrics"`, "", 0},
		{"a new address", `"source":"https://example.net/a"`, "", 0},
		{"new code", `"code":"ls -la"`, "", 0},
		{"a figure that only another unknown member holds", `"remark":"HTTP 503."`, `,"remarks":["HTTP 503."]`, 0},
		{"a member of the fiche in the wrong place, without any figure", `"when_to_use":"Pour une seule instance."`, "", 0},
	} {
		t.Run("beside the fiche: "+tc.name, func(t *testing.T) {
			raw := strings.Replace(strings.Replace(clean, `,"language":"fr"`, `,`+tc.member+`,"language":"fr"`, 1), resource, resource+tc.inFiche, 1)
			got, removed, err := repair(v, json.RawMessage(raw), factcheck.Repeats)
			if err != nil || removed != tc.removed {
				t.Fatalf("Repair = %d removed, %v; want %d\n%s", removed, err, tc.removed, got)
			}
			if valid := v.Validate(decode(t, got)) == nil; valid != (tc.removed > 0) || valid && string(got) != clean {
				t.Errorf("valid: %t\n%s\nwant\n%s", valid, got, clean)
			}
		})
	}

	// One more than the 20 that are judged: nobody writes as many by mistake, and each one costs.
	t.Run("too many unknown members are not judged", func(t *testing.T) {
		many := func(n int) string {
			var b strings.Builder
			for i := range n {
				fmt.Fprintf(&b, `,"dummy_%c":"ignore"`, 'a'+i)
			}
			return b.String()
		}
		for _, tc := range []struct {
			beside, in int
			removed    int
		}{{10, 10, 20}, {20, 0, 20}, {0, 20, 20}, {10, 11, 0}, {21, 0, 0}, {0, 21, 0}} {
			raw := strings.Replace(strings.Replace(clean, `,"language":"fr"`, many(tc.beside)+`,"language":"fr"`, 1), resource, resource+many(tc.in), 1)
			got, removed, err := repair(v, json.RawMessage(raw), factcheck.Repeats)
			if err != nil || removed != tc.removed || (v.Validate(decode(t, got)) == nil) != (tc.removed > 0) {
				t.Errorf("%d beside, %d in the fiche: %d removed, %v; want %d", tc.beside, tc.in, removed, err, tc.removed)
			}
		}
		text, err := json.Marshal(resource + `}` + many(21) + `}`)
		if err != nil {
			t.Fatal(err)
		}
		if got, err := v.Repair(json.RawMessage(answer("resource", "Vannelle", string(text))), factcheck.Repeats); err != nil || got.FicheAsText {
			t.Errorf("after a fiche as text: read %t, %v; want it left", got.FicheAsText, err)
		}
	})

	t.Run("the fiche is read once, whatever the number of unknown members", func(t *testing.T) {
		reads := 0
		counting := func(title string, rest json.RawMessage) func(json.RawMessage) bool {
			reads++
			return factcheck.Repeats(title, rest)
		}
		raw := strings.Replace(clean, resource, resource+`,"dummy_a":"ignore","dummy_b":"ignore","dummy_c":"none"`, 1)
		if _, removed, err := repair(v, json.RawMessage(raw), counting); err != nil || removed != 3 || reads != 1 {
			t.Errorf("%d removed, %v, read %d times; want 3, once", removed, err, reads)
		}
		reads = 0
		if _, _, err := repair(v, json.RawMessage(clean), counting); err != nil || reads != 0 {
			t.Errorf("a clean answer: %v, read %d times; want none", err, reads)
		}
	})

	t.Run("beside a fiche without a known template, everything stays", func(t *testing.T) {
		raw := answer("tip", "T", `{"template":"book"},"category_dummy":"ignore"`)
		if got, removed, err := repair(v, json.RawMessage(raw), factcheck.Repeats); err != nil || removed != 0 || string(got) != raw {
			t.Errorf("Repair = %d removed, %v\n%s", removed, err, got)
		}
	})
}

// TestRepairFicheText replays, on a fictional fiche, the fiches that the model wrote as a text in the gate
// runs of prompt v7 (free-sections design D11).
func TestRepairFicheText(t *testing.T) {
	v, err := schema.Compile()
	if err != nil {
		t.Fatalf("Compile: %v", err)
	}
	const fiche = `{"template":"resource","name":"Vannelle","what_it_is":"Une « librairie » \\ Java.","use_cases":["Limiter."],` +
		`"when_to_use":null,"url":"https://git.example.com/vannelle","pricing":null,"alternatives":[],` +
		`"extra_sections":[{"heading":"Configuration","body":"HTTP 429.","code":[{"language":"text","code":"a.b=\"1\"\nc.d=2"}]}]}`
	answer := func(fiche string) string {
		return `{"type":{"key":"resource"},"category":{"id":5},"tags":["a-b","c-d"],"title":"Vannelle 0.9.2","language":"en",` +
			`"freshness":"dated","content_ok":true,"fiche":` + fiche + `,"content_issue":"",` + envelopetest.Rest + `}`
	}
	want := strings.Replace(answer(fiche), `"content_issue":""`, `"content_issue":null`, 1)
	for _, tc := range []struct {
		name, text string
		removed    int // -1: left as a text
	}{
		{"the object alone", fiche, 0},
		{"the object between spaces", " \n" + fiche + " \n", 0},
		{"one more brace", fiche + `}`, 0},
		{"empty members of another type after it", fiche + `, "practical_info": [], "best_time": "", "maps_query": ""}`, 3},
		{"the envelope again after it", fiche + `, "content_ok": true, "content_issue": "", "freshness": "dated", "language": "en", "tags_note": ""}`, 5},
		{"a list of the envelope, its spaces aside", fiche + `, "tags": [ "a-b", "c-d" ]}`, 1},
		{"a member that repeats the fiche", fiche + `, "key_points": ["HTTP 429.", "Vannelle 0.9.2."]}`, 1},
		{"the first member of the envelope again", fiche + `, "type": {"key": "resource"}}`, 1},

		{"another value of the envelope", fiche + `, "content_ok": false}`, -1},
		{"another first member of the envelope", fiche + `, "type": {"key": "tip"}}`, -1},
		{"a sentence without any figure", fiche + `, "remarks": ["Ne jamais partager la limite."]}`, -1},
		{"another language", fiche + `, "language": "fr"}`, -1},
		{"a new figure", fiche + `, "remarks": ["HTTP 503."]}`, -1},
		{"a new address", fiche + `, "links": [{"label": "a", "url": "https://example.net/b"}]}`, -1},
		{"one good member, one bad", fiche + `, "best_time": "", "cook_minutes": 45}`, -1},
		{"the whole answer again", fiche + `, "fiche": {"template": "tip"}}`, -1},
		{"a member twice after it", fiche + `, "best_time": "", "best_time": ""}`, -1},
		{"a member of the fiche again after it", fiche + `, "pricing": ""}`, -1},
		{"a member twice in it", strings.Replace(fiche, `"pricing":null`, `"pricing":null,"pricing":null`, 1), -1},
		{"a member twice deep in it", strings.Replace(fiche, `"body":"HTTP 429."`, `"body":"a","body":"HTTP 429."`, 1), -1},
		{"a cut object", fiche[:len(fiche)-40], -1},
		{"an object broken inside a section", `{"template":"resource","extra_sections":[{"heading":"a","body":"b","code":[],"}"]}]}`, -1},
		{"a rest without its end", fiche + `, "best_time": ""`, -1},
		{"a rest with something after it", fiche + `, "best_time": ""} Voilà.`, -1},
		{"a comma alone", fiche + `,}`, -1},
		{"a sentence after it", fiche + ` Voilà la fiche.`, -1},
		{"two objects", fiche + fiche, -1},
		{"a sentence", "Voilà la fiche : " + fiche, -1},
		{"a list", "[" + fiche + "]", -1},
		{"a text in a text", func() string { raw, _ := json.Marshal(fiche); return string(raw) }(), -1},
		{"nothing", "", -1},
	} {
		t.Run(tc.name, func(t *testing.T) {
			text, err := json.Marshal(tc.text)
			if err != nil {
				t.Fatal(err)
			}
			raw := answer(string(text))
			got, err := v.Repair(json.RawMessage(raw), factcheck.Repeats)
			if err != nil {
				t.Fatalf("Repair: %v", err)
			}
			valid := v.Validate(decode(t, got.Answer)) == nil
			if tc.removed < 0 {
				if got.FicheAsText || valid || got.Removed != 0 {
					t.Errorf("read as a text: %t, %d removed, valid: %t; want it left and refused\n%s", got.FicheAsText, got.Removed, valid, got.Answer)
				}
				return
			}
			if !got.FicheAsText || got.Removed != tc.removed || !valid || string(got.Answer) != want {
				t.Errorf("read as a text: %t, %d removed, valid: %t\n%s\nwant %d removed\n%s", got.FicheAsText, got.Removed, valid, got.Answer, tc.removed, want)
			}
		})
	}

	// The text holds the end of the envelope, which the answer lacks (free-sections design D14).
	t.Run("members of the envelope after the fiche", func(t *testing.T) {
		const head = `{"type":{"key":"resource"},"category":{"id":5},"secondary_category_ids":[],` + envelopetest.Note + `,"tags":["a-b","c-d"],"subjects":[]`
		for _, tc := range []struct {
			name, before, rest string
			want               string // empty: left as a text
			removed            int
		}{
			{
				"take their place", `,"title":"V"`, `, "language": "en", "freshness": "dated", "content_ok": true, "content_issue": "", "web_question": ""}`,
				`,"title":"V","fiche":` + fiche + `,"language":"en","freshness":"dated","content_ok":true,"content_issue":null,"web_question":null}`, 0,
			},
			{
				"some take their place, some are there already", `,"title":"V","language":"en"`,
				`, "language": "en", "best_time": "", "freshness": "dated", "content_ok": false, "content_issue": "Page coupée.", "web_question": "Quel prix ?"}`,
				`,"title":"V","language":"en","fiche":` + fiche + `,"freshness":"dated","content_ok":false,"content_issue":"Page coupée.","web_question":"Quel prix ?"}`, 2,
			},
			{
				"the title among them holds the figure of another", ``,
				`, "summary": "Vannelle 0.9.2.", "title": "Vannelle 0.9.2", "language": "en", "freshness": "dated", "content_ok": true, "content_issue": null, "web_question": null}`,
				`,"fiche":` + fiche + `,"title":"Vannelle 0.9.2","language":"en","freshness":"dated","content_ok":true,"content_issue":null,"web_question":null}`, 1,
			},
			{"one contradicts", `,"title":"V","language":"fr"`, `, "language": "en", "freshness": "dated", "content_ok": true, "content_issue": "", "web_question": ""}`, "", 0},
			{
				"a member of the fiche in the wrong place", `,"title":"V"`,
				`, "tips": ["Une idée."], "extra_sections_": [], "pricing_note": "", "language": "en", "freshness": "dated", "content_ok": true, "content_issue": "", "web_question": "", "fiche": "x"}`, "", 0,
			},
		} {
			text, err := json.Marshal(fiche + tc.rest)
			if err != nil {
				t.Fatal(err)
			}
			raw := head + tc.before + `,"fiche":` + string(text) + `}`
			got, err := v.Repair(json.RawMessage(raw), factcheck.Repeats)
			if err != nil {
				t.Fatalf("%s: %v", tc.name, err)
			}
			valid := v.Validate(decode(t, got.Answer)) == nil
			switch {
			case tc.want == "" && (got.FicheAsText || valid):
				t.Errorf("%s: read as a text\n%s", tc.name, got.Answer)
			case tc.want != "" && (!got.FicheAsText || !valid || got.Removed != tc.removed || string(got.Answer) != head+tc.want):
				t.Errorf("%s: as text %t, valid %t, %d removed\n%s\nwant %d\n%s", tc.name, got.FicheAsText, valid, got.Removed, got.Answer, tc.removed, head+tc.want)
			}
		}
	})

	t.Run("a member of the fiche that its object lacks, after it, is not lost", func(t *testing.T) {
		short := strings.Replace(fiche, fiche[strings.Index(fiche, `,"extra_sections"`):], `}`, 1)
		text, err := json.Marshal(short + `, "extra_sections": [{"heading": "Limites", "body": "Une seule instance."}]}`)
		if err != nil {
			t.Fatal(err)
		}
		if got, err := v.Repair(json.RawMessage(answer(string(text))), factcheck.Repeats); err != nil || got.FicheAsText {
			t.Errorf("Repair = as text %t, %v; want the text left\n%s", got.FicheAsText, err, got.Answer)
		}
	})

	// A member of the fiche written a second time outside it goes when it has the same value (design D15).
	t.Run("a second copy of a member of the fiche", func(t *testing.T) {
		const sections = `"extra_sections":[{"heading":"Configuration","body":"HTTP 429.","code":[{"language":"text","code":"a.b=\"1\"\nc.d=2"}]}]`
		if !strings.HasSuffix(fiche, sections+`}`) {
			t.Fatal("the fixture changed")
		}
		borrowing := strings.TrimSuffix(fiche, "}") + `,"key_changes":["Deux mots."]}`
		moved := strings.TrimSuffix(fiche, "]}") + `,{"heading":"Ce qui change","body":"Deux mots."}]}`
		for _, tc := range []struct {
			name, fiche, copied string
			want                string // the fiche kept; empty: refused
			removed             int
		}{
			{"the same text", fiche, `"name":"Vannelle"`, fiche, 1},
			{"the same text, written with an escape", fiche, `"name":"Vann\u0065lle"`, fiche, 1},
			{"the same list, spaced", fiche, `"use_cases" : [ "Limiter." ]`, fiche, 1},
			{"the same sections, their members in another order", fiche, strings.Replace(sections, `"heading":"Configuration","body":"HTTP 429."`, `"body":"HTTP 429.","heading":"Configuration"`, 1), fiche, 1},
			{"two copies of two members", fiche, `"name":"Vannelle","use_cases":["Limiter."]`, fiche, 2},
			{"the same member borrowed from another type", borrowing, `"key_changes":["Deux mots."]`, moved, 1},

			{"another text", fiche, `"name":"Vannelle 2"`, "", 0},
			{"another case", fiche, `"name":"vannelle"`, "", 0},
			{"a space more", fiche, `"name":"Vannelle "`, "", 0},
			{"a part of the list", fiche, `"use_cases":["Limiter.","Compter."]`, "", 0},
			{"a value where the fiche has none", fiche, `"pricing":"Gratuit pour tous."`, "", 0},
			{"a member that the fiche lacks", strings.Replace(fiche, `,`+sections, ``, 1), sections, "", 0},
			{"one copy, one other value", fiche, `"name":"Vannelle","use_cases":["Compter."]`, "", 0},
		} {
			text, err := json.Marshal(tc.fiche + `, "best_time": "", ` + tc.copied + `}`)
			if err != nil {
				t.Fatal(err)
			}
			for place, raw := range map[string]string{
				"after it as a text": answer(string(text)),
				"beside it":          strings.Replace(answer(tc.fiche), `,"content_issue":""`, `,"best_time":"",`+tc.copied+`,"content_issue":""`, 1),
			} {
				got, err := v.Repair(json.RawMessage(raw), factcheck.Repeats)
				if err != nil {
					t.Fatalf("%s, %s: %v", tc.name, place, err)
				}
				valid := v.Validate(decode(t, got.Answer)) == nil
				if tc.want == "" {
					if valid {
						t.Errorf("%s, %s: accepted as\n%s", tc.name, place, got.Answer)
					}
					continue
				}
				want := strings.Replace(answer(tc.want), `"content_issue":""`, `"content_issue":null`, 1)
				if !valid || string(got.Answer) != want || got.Removed != tc.removed+1 {
					t.Errorf("%s, %s: valid %t, %d removed\n%s\nwant %d\n%s", tc.name, place, valid, got.Removed, got.Answer, tc.removed+1, want)
				}
			}
		}
	})

	t.Run("a fiche read as a text is repaired as another", func(t *testing.T) {
		text, _ := json.Marshal(strings.Replace(fiche, `"pricing":null`, `"pricing":"","_":null,"summary":"HTTP 429."`, 1))
		got, err := v.Repair(json.RawMessage(answer(string(text))), factcheck.Repeats)
		if err != nil || !got.FicheAsText || got.Removed != 2 || string(got.Answer) != want {
			t.Errorf("Repair = %t, %d removed, %v\n%s\nwant\n%s", got.FicheAsText, got.Removed, err, got.Answer, want)
		}
	})
}
