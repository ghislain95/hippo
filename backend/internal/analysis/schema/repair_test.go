package schema_test

import (
	"encoding/json"
	"errors"
	"os"
	"reflect"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// tip wraps a member list in the fiche of an otherwise valid tip answer.
func tip(members string) string {
	return `{"type":{"key":"tip"},"category":{"id":5},"tags":["a-b","c-d"],"title":"T","fiche":{` + members +
		`},"language":"fr","freshness":"timeless","content_ok":true,"content_issue":null}`
}

const tipMembers = `"template":"tip","tip":"x","steps":[],"materials":[],"warnings":[]`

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
		got, removed, err := v.Repair(raw)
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
			name: "a member of another branch of the category or of the type is known",
			raw:  `{"category":{"id":5,"proposed":null,"_":null},"type":{"key":null,"proposed":{"key":"event","x":""}}}`,
			want: `{"category":{"id":5,"proposed":null},"type":{"key":null,"proposed":{"key":"event"}}}`, removed: 2,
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
			got, removed, err := v.Repair(json.RawMessage(tc.raw))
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
		if _, removed, err := v.Repair(json.RawMessage(raw)); err != nil || removed != 0 {
			t.Errorf("Repair = %d removed, %v", removed, err)
		}
	})
}
