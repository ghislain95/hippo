package schema_test

import (
	"bytes"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
)

// wire is the wire schema of the embedded bundle.
func wire(t *testing.T) []byte {
	t.Helper()
	raw, err := schema.Wire(schema.ClassifyItem)
	if err != nil {
		t.Fatalf("Wire: %v", err)
	}
	return raw
}

// object is decode for a JSON object.
func object(t *testing.T, raw []byte) map[string]any {
	t.Helper()
	o, ok := decode(t, raw).(map[string]any)
	if !ok {
		t.Fatal("not an object")
	}
	return o
}

// subschemas calls visit with the schema s of root and every schema below it, with the path of
// members that leads there. With follow, a $ref is replaced by its target each time it is used;
// otherwise each definition is visited once, where it is written.
func subschemas(t *testing.T, root, s map[string]any, path string, follow bool, visit func(path string, s map[string]any)) {
	t.Helper()
	if ref, ok := s["$ref"].(string); ok && follow {
		target, ok := at(root, "$defs", strings.TrimPrefix(ref, "#/$defs/")).(map[string]any)
		if !ok {
			t.Fatalf("%s: no definition %s", path, ref)
		}
		merged := map[string]any{}
		for _, from := range []map[string]any{target, s} {
			for key, value := range from {
				if key != "$ref" {
					merged[key] = value
				}
			}
		}
		s = merged
	}
	visit(path, s)
	below := func(node any, path string) {
		if sub, ok := node.(map[string]any); ok {
			subschemas(t, root, sub, path, follow, visit)
		}
	}
	for _, key := range []string{"properties", "$defs"} {
		if key == "$defs" && follow {
			continue
		}
		named, _ := s[key].(map[string]any)
		for name, sub := range named {
			below(sub, path+"/"+name)
		}
	}
	below(s["items"], path+"[]")
	branches, _ := s["anyOf"].([]any)
	for i, sub := range branches {
		// The rank tells the branches apart: both schemas have them in the same order.
		below(sub, fmt.Sprintf("%s|%d", path, i))
	}
}

// at returns the value under keys in o.
func at(o map[string]any, keys ...string) any {
	var v any = o
	for _, key := range keys {
		m, _ := v.(map[string]any)
		v = m[key]
	}
	return v
}

var update = flag.Bool("update", false, "rewrite testdata/wire.golden.json")

// TestWireGolden pins the wire schema, so that no change of it goes unseen. The model reads every byte
// of it, names, order and descriptions, as it reads the prompt: a change, be it from Wire or from a
// schema of docs/prompt/schemas, needs a run of the eval set before it ships (/eval-prompt, paid,
// agreed with Ghislain). Refresh the file with the change, and merge it only with the report of the run:
//
//	go test ./internal/analysis/schema -run TestWireGolden -update
//
// The one before gave 300 valid fiches of 300 plays on 2026-12-17, with prompt 11
// (2026-12-17-prompt-v11.md and -v11-2.md to -v11-4.md in testdata/eval/reports, at the root of the
// backend). This one names the screen of a reel in content_ok, for prompt 12: its run is the one of
// task 7.8 of reel-images.
func TestWireGolden(t *testing.T) {
	const file = "testdata/wire.golden.json"
	var got bytes.Buffer
	if err := json.Indent(&got, wire(t), "", "  "); err != nil {
		t.Fatal(err)
	}
	got.WriteByte('\n')
	if *update {
		if err := os.WriteFile(file, got.Bytes(), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got.Bytes(), want) {
		t.Errorf("the wire schema is no longer that of %s: it needs a run of the eval set, see the comment of this test", file)
	}
}

// TestWireKeywords checks that what leaves the schema for the descriptions has left it, and that
// every definition is of use.
func TestWireKeywords(t *testing.T) {
	root := object(t, wire(t))
	subschemas(t, root, root, "", false, func(path string, s map[string]any) {
		for _, gone := range []string{"$schema", "x-schema-version", "minLength", "maxLength", "maxItems", "uniqueItems", "minimum", "maximum"} {
			if s[gone] != nil {
				t.Errorf("%s: keyword %s", path, gone)
			}
		}
		if s["$ref"] != nil && len(s) != 1 {
			t.Errorf("%s: a $ref beside other keywords", path)
		}
	})
	for name := range root["$defs"].(map[string]any) {
		if !bytes.Contains(wire(t), []byte(`"#/$defs/`+name+`"`)) {
			t.Errorf("$defs.%s is never used", name)
		}
	}
}

// TestWireLosesNothing compares the wire schema with its source, member by member, the definitions
// in place: the same members, of the same types but for a string or null, required alike but for the
// members that a fiche may lack, required on the wire (TestWireExtraSections).
func TestWireLosesNothing(t *testing.T) {
	shapes := func(raw []byte) (map[string]string, map[string]string) {
		root, found, descriptions := object(t, raw), map[string]string{}, map[string]string{}
		subschemas(t, root, root, "", true, func(path string, s map[string]any) {
			required, _ := s["required"].([]any)
			names := []string{}
			for _, name := range required {
				names = append(names, name.(string))
			}
			typ := s["type"]
			if fmt.Sprint(typ) == "[string null]" {
				typ = "string"
			}
			found[path] = fmt.Sprintf("type %v, const %v, enum %v, required %q", typ, s["const"], s["enum"], names)
			descriptions[path], _ = s["description"].(string)
		})
		return found, descriptions
	}
	source, sourceDescriptions := shapes(schema.ClassifyItem)
	for path, shape := range source {
		if source[path+"/extra_sections"] != "" {
			source[path] = strings.TrimSuffix(shape, "]") + ` "extra_sections"]`
		}
		if strings.HasSuffix(path, "common_section") || strings.HasSuffix(path, "fiche_tutorial/steps/items") || source[path+"/code"] != "" && strings.Contains(shape, `"body"]`) {
			source[path] = strings.Replace(shape, `"body"]`, `"code" "body"]`, 1)
		}
		if path == "/category" || path == "/fiche" || path == "/type" { // an anyOf of objects, said on the wire
			source[path] = strings.Replace(shape, "type <nil>", "type object", 1)
		}
	}
	got, descriptions := shapes(wire(t))
	if len(source) < 100 {
		t.Fatalf("%d schemas in the source: the walk is broken", len(source))
	}
	for path, want := range source {
		if got[path] != want {
			t.Errorf("%s: %s\nwant %s", path, got[path], want)
		}
		if sourceDescriptions[path] != "" && descriptions[path] == "" {
			t.Errorf("%s lost its description", path)
		}
	}
	for path := range got {
		if _, ok := source[path]; !ok {
			t.Errorf("%s is not in the source", path)
		}
	}
}

func TestWireDescriptions(t *testing.T) {
	root := object(t, wire(t))
	described := map[string]map[string]any{}
	nullable := 0
	subschemas(t, root, root, "", true, func(path string, s map[string]any) { described[path] = s })
	source := object(t, schema.ClassifyItem)
	subschemas(t, source, source, "", true, func(path string, s map[string]any) {
		if fmt.Sprint(s["type"]) != "[string null]" {
			return
		}
		nullable++
		description, _ := described[path]["description"].(string)
		if described[path]["type"] != "string" || !strings.Contains(strings.ToLower(description), "chaîne vide") || strings.Contains(description, "null") {
			t.Errorf("%s: type %v, description %q; want a string that may be empty", path, described[path]["type"], description)
		}
	})
	if nullable < 18 {
		t.Errorf("%d strings or null, want 18 at least", nullable)
	}
	for path, want := range map[string]string{
		"/title":         "Titre clair et informatif, en français sauf nom propre ou titre officiel. Pas de titre racoleur. Jamais vide. 160 caractères au plus.",
		"/content_issue": "Si content_ok est false : ce qui manque, en une phrase. Sinon chaîne vide. 300 caractères au plus.",
		"/tags[]":        "40 caractères au plus.",
		"/tags": "2 à 5 tags, en français sauf terme technique ou nom propre. Réutiliser en priorité les tags existants, sauf un mot du quotidien resté en anglais. Nouveau tag : minuscules, mots séparés par des tirets, sans accent, « oe » pour « œ ». " +
			"Au moins 2 entrées. 5 entrées au plus. Sans doublon.",
		"/fiche|4/city":         "Ville. Chaîne vide si inconnue.",
		"/fiche|3/cook_minutes": "Temps de cuisson en minutes. null si la source ne le donne pas : ne pas estimer. Minimum : 0.",
		"/fiche|5/url":          "Lien principal de la ressource s'il figure dans la source. Chaîne vide si l'information manque. Forme : ^https?://.",
		"/fiche|2/tip": "L'astuce en une phrase claire. Texte en français. Mise en forme autorisée : **gras** et `code` en ligne uniquement. " +
			"Pas de titres, pas de listes, pas de liens Markdown. Jamais vide.",
		"/type|1/proposed/key": "Clé en anglais, snake_case (ex. « event », « book »). Forme : ^[a-z][a-z0-9_]{1,30}$.",
	} {
		if got := described[path]["description"]; got != want {
			t.Errorf("%s: description\n%v\nwant\n%s", path, got, want)
		}
	}
	if got := described["/type|1/proposed/key"]["pattern"]; got != "^[a-z][a-z0-9_]+$" {
		t.Errorf("pattern of a proposed key = %v, want its counted repetition loosened", got)
	}
}

// TestWireOrder: the model follows the order of the schema, and the search text that of the answer
// (ADR-0007).
func TestWireOrder(t *testing.T) {
	raw := string(wire(t))
	for _, members := range [][]string{
		{
			"type", "category", "secondary_category_ids", "note_left_out", "note_added", "note_search", "note_compare", "tags", "subjects",
			"title", "fiche", "language", "freshness", "content_ok", "content_issue", "web_question",
		},
		{"template", "tldr", "key_changes", "details", "versions", "pitfalls", "links"},
		{"heading", "code", "body"},
		{"template", "goal", "prerequisites", "steps", "expected_result", "troubleshooting", "extra_sections"},
		{"template", "tip", "steps", "materials", "warnings", "extra_sections"},
		{"template", "servings", "prep_minutes", "cook_minutes", "ingredients", "steps", "tips", "extra_sections"},
		{"template", "name", "place_kind", "city", "address", "what_to_do", "practical_info", "best_time", "website", "maps_query", "extra_sections"},
		{"template", "name", "what_it_is", "use_cases", "when_to_use", "url", "pricing", "alternatives", "extra_sections"},
		{"template", "idea", "key_points", "leads", "extra_sections"},
		{"template", "summary", "sections", "key_points"},
		{"language", "code", "caption"},
	} {
		// The members of one object follow each other: find the object that starts with the first.
		found := false
		for _, at := range regexp.MustCompile(`"properties":\{"`+members[0]+`":`).FindAllStringIndex(raw, -1) {
			var properties json.RawMessage
			if err := json.NewDecoder(strings.NewReader(raw[at[0]+len(`"properties":`):])).Decode(&properties); err != nil {
				t.Fatal(err)
			}
			dec, names := json.NewDecoder(bytes.NewReader(properties)), []string{}
			_, _ = dec.Token()
			for dec.More() {
				name, _ := dec.Token()
				names = append(names, name.(string))
				var skipped json.RawMessage
				if err := dec.Decode(&skipped); err != nil {
					t.Fatal(err)
				}
			}
			found = found || slices.Equal(names, members)
		}
		if !found {
			t.Errorf("no object has its members in the order %q", members)
		}
	}
}

// TestWireExtraSections: the model always writes the free sections, last, where a fiche may lack them
// (free-sections design D3).
func TestWireExtraSections(t *testing.T) {
	last := func(t *testing.T, raw []byte, def string) (required []any, named bool) {
		t.Helper()
		fiche, ok := at(object(t, raw), "$defs", def).(map[string]any)
		if !ok {
			t.Fatalf("no definition %s", def)
		}
		required, _ = fiche["required"].([]any)
		return required, at(fiche, "properties", "extra_sections") != nil
	}
	for _, template := range []string{"tutorial", "tip", "recipe", "place", "resource", "note"} {
		before, _ := last(t, schema.ClassifyItem, "fiche_"+template)
		got, named := last(t, wire(t), "fiche_"+template)
		if !named || slices.Contains(before, any("extra_sections")) || !slices.Equal(got, append(slices.Clone(before), "extra_sections")) {
			t.Errorf("%s: required %v on the wire, %v in the source; want extra_sections required last on the wire only", template, got, before)
		}
	}
	for _, template := range []string{"tech_article", "generic"} {
		if _, named := last(t, wire(t), "fiche_"+template); named {
			t.Errorf("%s has free sections", template)
		}
	}

	t.Run("each member that a fiche may lack, and no other object's", func(t *testing.T) {
		const object = `{"type":"object","additionalProperties":false,"required":["b"],"properties":{` +
			`"a":{"type":"string"},"b":{"type":"string"},"c":{"type":"string"}}}`
		got, err := schema.Wire([]byte(`{"anyOf":[{"$ref":"#/$defs/fiche_x"},{"$ref":"#/$defs/common_x"}],"$defs":{"fiche_x":` + object + `,"common_x":` + object + `}}`))
		if err != nil {
			t.Fatal(err)
		}
		wired := `{"type":"object","properties":{"b":{"type":"string"},"a":{"type":"string"},"c":{"type":"string"}},"required":[%s],"additionalProperties":false}`
		want := `{"type":"object","anyOf":[{"$ref":"#/$defs/fiche_x"},{"$ref":"#/$defs/common_x"}],"$defs":{"common_x":` + fmt.Sprintf(wired, `"b"`) +
			`,"fiche_x":` + fmt.Sprintf(wired, `"b","a","c"`) + `}}`
		if string(got) != want {
			t.Errorf("Wire =\n%s\nwant\n%s", got, want)
		}
	})
}

// nullMember matches a member whose value is null.
var nullMember = regexp.MustCompile(`"(\w+)":\s*null`)

// TestWireRoundTrip writes every committed example as the model would under the wire schema, then
// reads it back.
func TestWireRoundTrip(t *testing.T) {
	doc, err := jsonschema.UnmarshalJSON(bytes.NewReader(wire(t)))
	if err != nil {
		t.Fatal(err)
	}
	compiler := jsonschema.NewCompiler()
	if err := compiler.AddResource("wire.json", doc); err != nil {
		t.Fatal(err)
	}
	compiled, err := compiler.Compile("wire.json")
	if err != nil {
		t.Fatal(err)
	}
	v, err := schema.Compile()
	if err != nil {
		t.Fatal(err)
	}
	files, err := filepath.Glob(filepath.Join(examples, "*.json"))
	if err != nil || len(files) < 8 {
		t.Fatalf("examples = %v, %v", files, err)
	}
	emptied, sectioned := 0, 0
	for _, file := range files {
		raw, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		written := nullMember.ReplaceAllFunc(raw, func(member []byte) []byte {
			if name := string(nullMember.FindSubmatch(member)[1]); slices.Contains([]string{"prep_minutes", "cook_minutes", "parent_id", "website"}, name) {
				return member
			}
			emptied++
			return bytes.Replace(member, []byte("null"), []byte(`""`), 1)
		})
		// Under the wire schema, the model writes the list of free sections even when it is empty.
		template := strings.TrimSuffix(filepath.Base(file), ".json")
		if !slices.Contains([]string{"tech_article", "generic"}, template) && !bytes.Contains(raw, []byte(`"extra_sections"`)) {
			sectioned++
			start := []byte(`"template": "` + template + `",`)
			if !bytes.Contains(written, start) {
				t.Fatalf("%s does not start its fiche with its template", filepath.Base(file))
			}
			written = bytes.Replace(written, start, append(slices.Clone(start), `"extra_sections": [],`...), 1)
		}
		// And the code of a section or of a step, even when there is none. Repair leaves that list.
		if err := compiled.Validate(withCode(decode(t, written))); err != nil {
			t.Errorf("%s does not fit the wire schema: %v", filepath.Base(file), err)
		}
		for name, answer := range map[string][]byte{"as written": written, "as committed": raw} {
			got, removed, err := repair(v, answer, nothing)
			if err != nil || removed != 0 {
				t.Fatalf("%s %s: %d removed, %v", filepath.Base(file), name, removed, err)
			}
			if !bytes.Equal(compact(t, got), compact(t, raw)) {
				t.Errorf("%s %s came back as\n%s", filepath.Base(file), name, got)
			}
			if err := v.Validate(decode(t, got)); err != nil {
				t.Errorf("%s %s: %v", filepath.Base(file), name, err)
			}
		}
	}
	if emptied == 0 || sectioned == 0 {
		t.Errorf("%d unknown strings, %d empty lists of free sections: the round trip proves nothing", emptied, sectioned)
	}
}

// withCode gives an empty list of code to each section and step of v that has none.
func withCode(v any) any {
	switch v := v.(type) {
	case map[string]any:
		for _, member := range v {
			withCode(member)
		}
		_, titled := v["title"]
		_, headed := v["heading"]
		if _, has := v["code"]; !has && v["body"] != nil && (titled || headed) {
			v["code"] = []any{}
		}
	case []any:
		for _, member := range v {
			withCode(member)
		}
	}
	return v
}

func compact(t *testing.T, raw []byte) []byte {
	t.Helper()
	var buf bytes.Buffer
	if err := json.Compact(&buf, raw); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// TestWireRefuses: what the wire schema cannot say stops the start-up and this test, rather than be
// lost without a word.
func TestWireRefuses(t *testing.T) {
	for name, in := range map[string]string{
		"not JSON":                         `{`,
		"not an object":                    `[]`,
		"an unknown keyword":               `{"type":"string","format":"uri"}`,
		"an unknown keyword of a member":   `{"type":"object","additionalProperties":false,"properties":{"a":{"oneOf":[]}}}`,
		"an object open to other members":  `{"type":"object","properties":{"a":{"type":"string"}}}`,
		"a definition that does not exist": `{"$ref":"#/$defs/a"}`,
		"another file":                     `{"$ref":"other.json"}`,
		"a recursive definition":           `{"$ref":"#/$defs/a","$defs":{"a":{"type":"array","items":{"$ref":"#/$defs/a"}}}}`,
		"a lookahead":                      `{"type":"string","pattern":"^(?=a)"}`,
		"a word boundary":                  `{"type":"string","pattern":"\\bword"}`,
		"a nullable string with an enum":   `{"type":["string","null"],"enum":["a",null]}`,
		"an anyOf beside a type":           `{"type":"string","anyOf":[{"type":"string"}]}`,
	} {
		if got, err := schema.Wire([]byte(in)); err == nil {
			t.Errorf("%s: accepted as %s", name, got)
		}
	}
}

// An anyOf whose every branch is an object says so; a link or null does not (free-sections design D12).
func TestWireSaysObjects(t *testing.T) {
	const object = `{"type":"object","properties":{"a":{"type":"string"}},"required":["a"],"additionalProperties":false}`
	for _, tt := range []struct{ name, branches, want string }{
		{"objects", object + `,{"$ref":"#/$defs/x"}`, "object"},
		{"an object or null", object + `,{"type":"null"}`, ""},
		{"an object or a string", `{"$ref":"#/$defs/x"},{"type":"string"}`, ""},
	} {
		t.Run(tt.name, func(t *testing.T) {
			raw, err := schema.Wire([]byte(`{"anyOf":[` + tt.branches + `],"$defs":{"x":` + object + `}}`))
			if err != nil {
				t.Fatal(err)
			}
			var got struct {
				Type string `json:"type"`
			}
			if err := json.Unmarshal(raw, &got); err != nil || got.Type != tt.want {
				t.Errorf("type = %q (%v), want %q", got.Type, err, tt.want)
			}
		})
	}
}

// An object does not end on a list it may leave empty (free-sections design D13).
func TestWireEndsNoObjectOnAnOptionalList(t *testing.T) {
	const list = `"z":{"type":"array","items":{"type":"string"}}`
	for _, tt := range []struct{ name, source, want string }{
		{
			"an optional list is required, before the last member",
			`"a":{"type":"string"},"b":{"type":"string"},` + list + `},"required":["a","b"]`, `["a","z","b"]`,
		},
		{"a required list stays last", `"a":{"type":"string"},` + list + `},"required":["a","z"]`, `["a","z"]`},
		{"an optional text stays optional", `"a":{"type":"string"},"b":{"type":"string"}},"required":["a"]`, `["a"]`},
	} {
		t.Run(tt.name, func(t *testing.T) {
			raw, err := schema.Wire([]byte(`{"type":"object","properties":{` + tt.source + `,"additionalProperties":false}`))
			if err != nil {
				t.Fatal(err)
			}
			var got struct {
				Required   json.RawMessage `json:"required"`
				Properties json.RawMessage `json:"properties"`
			}
			if err := json.Unmarshal(raw, &got); err != nil || string(got.Required) != tt.want {
				t.Errorf("required = %s (%v), want %s", got.Required, err, tt.want)
			}
			z, b := strings.Index(string(got.Properties), `"z"`), strings.Index(string(got.Properties), `"b"`)
			if b >= 0 && z > b {
				t.Errorf("the list is written last: %s", got.Properties)
			}
		})
	}
}

// TestEveryTextOfAnIngredientIsAskedForInFrench: these texts do not use the common definition that says
// it, and stayed in English for a page in English (RG-40, change french-fiches).
func TestEveryTextOfAnIngredientIsAskedForInFrench(t *testing.T) {
	t.Parallel()
	recipe := object(t, wire(t))
	members := []string{"$defs", "fiche_recipe", "properties"}
	ingredient := append(slices.Clone(members), "ingredients", "items", "properties")
	for _, path := range [][]string{
		append(slices.Clone(members), "servings"),
		append(slices.Clone(ingredient), "name"),
		append(slices.Clone(ingredient), "quantity"),
		append(slices.Clone(ingredient), "group"),
		append(slices.Clone(ingredient), "note"),
	} {
		text, _ := at(recipe, append(path, "description")...).(string)
		if !strings.Contains(text, "en français") {
			t.Errorf("%s does not ask for French: %q", path[len(path)-1], text)
		}
	}
}

// TestTagsAndSubjectsAreAskedForInFrench: a content in English gives tags and subjects in French, technical
// terms and proper names aside (RG-40, change french-fiches).
func TestTagsAndSubjectsAreAskedForInFrench(t *testing.T) {
	t.Parallel()
	envelope := object(t, wire(t))
	for _, member := range []string{"tags", "subjects"} {
		text, _ := at(envelope, "properties", member, "description").(string)
		if !strings.Contains(text, "en français sauf terme technique") {
			t.Errorf("%s does not ask for French: %q", member, text)
		}
	}
}
