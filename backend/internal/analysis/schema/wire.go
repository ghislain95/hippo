package schema

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strings"
)

// Wire returns the bundled schema as the model reads it, the input_schema of the tool (haiku-5-5
// design D13). The API would accept the bundle: the wire schema is sent because it was measured.
// With it, and the thinking, no answer was rejected in 8 plays of an article that 5 plays of 8 broke
// with the bundle, its members in this order (2026-12-16). It guarantees nothing: the same article had
// an answer rejected in the gate run that followed. TestWireGolden pins what was measured. It was first written for the strict mode
// of the API, which refuses it as too large a grammar: some of its choices come from there, and
// changing one asks for a new measure. It is wider than the bundle, which validates every answer:
//
//   - a string or null is a string, empty for null. Repair makes the way back;
//   - a length, a number of entries over 1, a bound and the uniqueness of the entries are said in
//     the description, in French as the rest of it, and so is a pattern that is loosened or left out;
//   - a $ref with other keywords beside it is replaced by its target, with both descriptions;
//   - the members of an object follow its required list, then the bundle, which has them sorted by
//     name: the type comes before the fiche, and the template first in it;
//   - a member that a fiche may lack, its free sections, is required, after the others: the model
//     broke answers around an optional member, never around a list it always writes, often empty
//     (free-sections design D3). Repair removes it when it is empty;
//   - a list that another object leaves optional and would write last, the code of a section or of a
//     step, is required, before the last required member (lastOptionalList);
//   - an anyOf whose every branch is an object says so beside them;
//   - "$schema" and "x-schema-version" go.
//
// A keyword that Wire does not know is an error at the start-up and in the tests, so that no change
// of the source schemas is lost on the way to the model.
func Wire(bundled []byte) (json.RawMessage, error) {
	var root keywords
	if err := decodeKeywords(bundled, &root); err != nil {
		return nil, fmt.Errorf("wire schema: %w", err)
	}
	for name, def := range root.Defs {
		if strings.HasPrefix(name, ficheDefPrefix) {
			def.requireAll()
		}
	}
	w := wirer{source: root.Defs, defs: map[string]*keywords{}}
	root.Defs = nil
	out, err := w.convert(&root)
	if err != nil {
		return nil, fmt.Errorf("wire schema: %w", err)
	}
	out.Defs = w.defs
	raw, err := encode(out)
	if err != nil {
		return nil, fmt.Errorf("wire schema: %w", err)
	}
	return raw, nil
}

// keywords is a JSON Schema: every keyword the bundle may hold, in the order they are written.
type keywords struct {
	Ref                  string               `json:"$ref,omitempty"`
	Title                string               `json:"title,omitempty"`
	Description          string               `json:"description,omitempty"`
	Type                 types                `json:"type,omitempty"`
	Const                json.RawMessage      `json:"const,omitempty"`
	Enum                 json.RawMessage      `json:"enum,omitempty"`
	Pattern              string               `json:"pattern,omitempty"`
	Properties           properties           `json:"properties,omitempty"`
	Required             []string             `json:"required,omitempty"`
	AdditionalProperties *bool                `json:"additionalProperties,omitempty"`
	Items                *keywords            `json:"items,omitempty"`
	AnyOf                []*keywords          `json:"anyOf,omitempty"`
	MinItems             *int                 `json:"minItems,omitempty"`
	Defs                 map[string]*keywords `json:"$defs,omitempty"`

	// Never on the wire.
	Schema      string       `json:"$schema,omitempty"`
	Version     int          `json:"x-schema-version,omitempty"`
	MinLength   *int         `json:"minLength,omitempty"`
	MaxLength   *int         `json:"maxLength,omitempty"`
	MaxItems    *int         `json:"maxItems,omitempty"`
	UniqueItems bool         `json:"uniqueItems,omitempty"`
	Minimum     *json.Number `json:"minimum,omitempty"`
	Maximum     *json.Number `json:"maximum,omitempty"`
}

// requireAll makes each member of k required, those it leaves optional after the others.
func (k *keywords) requireAll() {
	for _, named := range k.Properties {
		if !slices.Contains(k.Required, named.name) {
			k.Required = append(k.Required, named.name)
		}
	}
}

// decodeKeywords reads the schema raw into k and refuses a keyword it has no field for.
func decodeKeywords(raw []byte, k *keywords) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	return dec.Decode(k)
}

// namedSchema is one member of properties, with its schema.
type namedSchema struct {
	name   string
	schema *keywords
}

// properties are the members an object may have, in their order.
type properties []namedSchema

// UnmarshalJSON implements json.Unmarshaler.
func (p *properties) UnmarshalJSON(raw []byte) error {
	members, err := readMembers(raw)
	if err != nil {
		return err
	}
	for _, m := range members {
		var k keywords
		if err := decodeKeywords(m.value, &k); err != nil {
			return fmt.Errorf("%s: %w", m.key, err)
		}
		*p = append(*p, namedSchema{name: m.key, schema: &k})
	}
	return nil
}

// MarshalJSON implements json.Marshaler.
func (p properties) MarshalJSON() ([]byte, error) {
	members := make([]member, len(p))
	for i, named := range p {
		raw, err := encode(named.schema)
		if err != nil {
			return nil, err
		}
		members[i] = member{key: named.name, value: raw}
	}
	return joinObject(members)
}

// MarshalJSON implements json.Marshaler: one type is written alone.
func (t types) MarshalJSON() ([]byte, error) {
	if len(t) == 1 {
		return json.Marshal(t[0])
	}
	return json.Marshal([]string(t))
}

// encode writes v without escaping <, > and &.
func encode(v any) (json.RawMessage, error) {
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(buf.Bytes(), []byte("\n")), nil
}

// wirer converts the schemas of a bundle.
type wirer struct {
	source map[string]*keywords
	// defs are the converted definitions, only those a schema on the wire refers to; nil while one
	// is being converted.
	defs map[string]*keywords
}

// countedRepetition is a repetition between two bounds, loosened on the wire and said in words;
// unsupportedPattern is what Wire refuses: lookarounds, word boundaries and back references.
var (
	countedRepetition  = regexp.MustCompile(`\{(\d+),\d*\}`)
	unsupportedPattern = regexp.MustCompile(`\(\?|\\[bB1-9]`)
)

// convert returns the wire schema of k, which it leaves as it is.
func (w *wirer) convert(k *keywords) (*keywords, error) {
	if k.Ref != "" {
		return w.reference(k)
	}
	out := *k
	out.Schema, out.Version = "", 0
	if len(k.AnyOf) > 0 && (len(k.Type) > 0 || len(k.Properties) > 0) {
		return nil, errors.New("an anyOf beside a type")
	}
	if slices.Contains(k.Type, "object") && (k.AdditionalProperties == nil || *k.AdditionalProperties) {
		return nil, errors.New("an object open to other members")
	}
	if unsupportedPattern.MatchString(k.Pattern) {
		return nil, fmt.Errorf("pattern %s", k.Pattern)
	}
	var said []string
	if slices.Contains(k.Type, "string") && slices.Contains(k.Type, "null") {
		if len(k.Type) > 2 || len(k.Enum) > 0 || len(k.Const) > 0 {
			return nil, errors.New("a string or null with another type or with fixed values")
		}
		out.Type, out.Pattern = types{"string"}, ""
		out.Description = emptyForNull(k.Description)
	} else {
		out.Pattern = countedRepetition.ReplaceAllStringFunc(k.Pattern, func(repetition string) string {
			if strings.HasPrefix(repetition, "{0,") {
				return "*"
			}
			return "+"
		})
	}
	if out.Pattern != k.Pattern {
		said = append(said, "Forme : "+k.Pattern+".")
	}
	said = append(said, w.limits(k, &out)...)
	out.Description = sentences(append([]string{out.Description}, said...)...)

	var err error
	if out.Properties, err = w.members(k); err != nil {
		return nil, err
	}
	if i := lastOptionalList(k, out.Properties); i > 0 {
		// Before the last required member, and required: see lastOptionalList.
		list := out.Properties[i]
		at := len(k.Required) - 1
		out.Properties = slices.Insert(slices.Delete(out.Properties, i, i+1), at, list)
		out.Required = slices.Insert(slices.Clone(k.Required), at, list.name)
	}
	if k.Items != nil {
		if out.Items, err = w.convert(k.Items); err != nil {
			return nil, fmt.Errorf("items: %w", err)
		}
	}
	out.AnyOf = nil
	for _, branch := range k.AnyOf {
		converted, err := w.convert(branch)
		if err != nil {
			return nil, fmt.Errorf("anyOf: %w", err)
		}
		out.AnyOf = append(out.AnyOf, converted)
	}
	if len(k.AnyOf) > 0 && !slices.ContainsFunc(k.AnyOf, w.mayBeOther) {
		// Said beside the branches: without it, the model wrote the whole fiche as a string more often
		// (free-sections design D11).
		out.Type = types{"object"}
	}
	return &out, nil
}

// lastOptionalList returns the index in members, the members of the object k as they are written, of
// the list that k leaves optional and writes last, 0 when there is none. Closing an object on such a
// list, when empty, is where the model derailed: `"code": []` was followed by a member that does not
// exist, or by a broken end. Written always, and before a text, it no longer does (free-sections
// design D13, measured). A fiche leaves nothing optional here: requireAll went first.
func lastOptionalList(k *keywords, members properties) int {
	last := len(members) - 1
	if last < 1 || len(k.Required) != last || slices.Contains(k.Required, members[last].name) {
		return 0
	}
	if list := members[last].schema; list.Items == nil {
		return 0
	}
	return last
}

// mayBeOther tells whether the branch k of an anyOf may be something else than an object.
func (w *wirer) mayBeOther(k *keywords) bool {
	if name, ok := strings.CutPrefix(k.Ref, "#/$defs/"); ok && w.source[name] != nil {
		k = w.source[name]
	}
	return !slices.Equal(k.Type, types{"object"})
}

// limits removes from out the limits of k that the wire schema has no keyword for, and returns them in words.
func (w *wirer) limits(k, out *keywords) []string {
	var said []string
	say := func(format string, args ...any) { said = append(said, fmt.Sprintf(format, args...)) }
	out.MinLength, out.MaxLength, out.MaxItems, out.UniqueItems, out.Minimum, out.Maximum = nil, nil, nil, false, nil, nil
	switch {
	case k.MinLength == nil || *k.MinLength == 0:
	case *k.MinLength == 1:
		say("Jamais vide.")
	default:
		say("Au moins %d caractères.", *k.MinLength)
	}
	if k.MaxLength != nil {
		say("%d caractères au plus.", *k.MaxLength)
	}
	if k.MinItems != nil && *k.MinItems > 1 {
		one := 1
		out.MinItems = &one
		say("Au moins %d entrées.", *k.MinItems)
	}
	if k.MaxItems != nil {
		say("%d entrées au plus.", *k.MaxItems)
	}
	if k.UniqueItems {
		say("Sans doublon.")
	}
	if k.Minimum != nil {
		say("Minimum : %s.", *k.Minimum)
	}
	if k.Maximum != nil {
		say("Maximum : %s.", *k.Maximum)
	}
	return said
}

// members returns the wire schemas of the members of k: the required ones in the order of the
// required list, then the others.
func (w *wirer) members(k *keywords) (properties, error) {
	rank := func(name string) int {
		if i := slices.Index(k.Required, name); i >= 0 {
			return i
		}
		return len(k.Required)
	}
	ordered := slices.Clone(k.Properties)
	slices.SortStableFunc(ordered, func(a, b namedSchema) int { return rank(a.name) - rank(b.name) })
	for i, named := range ordered {
		converted, err := w.convert(named.schema)
		if err != nil {
			return nil, fmt.Errorf("%s: %w", named.name, err)
		}
		ordered[i].schema = converted
	}
	return ordered, nil
}

// reference returns k, a $ref, as it is when it is alone, its definition converted; otherwise its
// target with the keywords beside it.
func (w *wirer) reference(k *keywords) (*keywords, error) {
	name, ok := strings.CutPrefix(k.Ref, "#/$defs/")
	target := w.source[name]
	if !ok || target == nil {
		return nil, fmt.Errorf("no definition %s", k.Ref)
	}
	beside := *k
	beside.Ref, beside.Description, beside.MinItems = "", "", nil
	if raw, err := encode(beside); err != nil || string(raw) != "{}" {
		return nil, fmt.Errorf("%s: a $ref beside other keywords than description and minItems", k.Ref)
	}
	if k.Description != "" || k.MinItems != nil {
		merged := *target
		merged.Description = sentences(k.Description, target.Description)
		if k.MinItems != nil {
			merged.MinItems = k.MinItems
		}
		return w.convert(&merged)
	}
	converted, known := w.defs[name]
	switch {
	case known && converted == nil:
		return nil, fmt.Errorf("%s: a recursive definition", k.Ref)
	case known:
		return &keywords{Ref: k.Ref}, nil
	}
	w.defs[name] = nil
	converted, err := w.convert(target)
	if err != nil {
		return nil, fmt.Errorf("%s: %w", name, err)
	}
	w.defs[name] = converted
	return &keywords{Ref: k.Ref}, nil
}

// nullWord is the word null in a description, after what may start a sentence.
var nullWord = regexp.MustCompile(`(^|[.!?] )?\bnull\b`)

// emptyForNull returns the description of a string or null for a string that is empty instead.
func emptyForNull(description string) string {
	if !nullWord.MatchString(description) {
		return sentences(description, "Chaîne vide si l'information manque.")
	}
	return nullWord.ReplaceAllStringFunc(description, func(found string) string {
		if before := strings.TrimSuffix(found, "null"); before != "" || strings.HasPrefix(description, "null") {
			return before + "Chaîne vide"
		}
		return "chaîne vide"
	})
}

// sentences joins the parts of a description that are not empty.
func sentences(parts ...string) string {
	return strings.Join(slices.DeleteFunc(parts, func(s string) bool { return s == "" }), " ")
}
