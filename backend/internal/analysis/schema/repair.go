package schema

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
)

// node is what the repairs of this package need of a JSON Schema of the bundle: the members an
// object may have, the entries of an array, where else to look, and what tells a link (links.go).
type node struct {
	Ref        string           `json:"$ref"`
	Type       types            `json:"type"`
	Pattern    string           `json:"pattern"`
	Properties map[string]*node `json:"properties"`
	Required   []string         `json:"required"`
	Items      *node            `json:"items"`
	AnyOf      []*node          `json:"anyOf"`
}

// tree is the bundle as nodes.
type tree struct {
	node
	Defs map[string]*node `json:"$defs"`
}

func readTree(bundled []byte) (*tree, error) {
	var t tree
	if err := json.Unmarshal(bundled, &t); err != nil {
		return nil, fmt.Errorf("read the members of the schema: %w", err)
	}
	return &t, nil
}

// Repeats reads once the fiche rest, title being that of the answer, and returns what tells whether it
// loses nothing without borrowed, the object of one member that stands beside its own. The caller gives
// factcheck.Repeats, so that this package knows schemas only.
type Repeats func(title string, rest json.RawMessage) (repeats func(borrowed json.RawMessage) bool)

// Repaired is an answer after Repair.
type Repaired struct {
	Answer json.RawMessage
	// Removed is the number of members removed, the empty optional ones of the fiche left out.
	Removed int
	// Moved is the number of members that became free sections.
	Moved int
	// FicheAsText tells that the fiche was written as a text.
	FicheAsText bool
}

// Repair returns raw, a classify_item answer, as Validate and the store want it (RG-35):
//
//   - a fiche written as a text becomes the object that this text starts with (readFicheText), all or
//     nothing; what follows the object and is left out counts as removed;
//   - each object member that its schema does not name and whose value is exactly null, "", [] or {}
//     is removed, at any depth (haiku-5-5 design D5). An array entry is never removed;
//   - so is the empty form of the type or of the category, beside the other one when that one is filled:
//     the model writes {"key": "tip", "proposed": null} (analysis-prompt-13 design D12);
//   - a member of the fiche itself that its schema names but does not require, its free sections, is
//     removed when its value is one of these (free-sections design D3): the wire schema requires it,
//     and a stored fiche has none rather than an empty one. It is not counted: the model was asked for
//     it. Below, an optional member stays, such as the empty code of a section;
//   - an empty string becomes null where the schema allows a string or null: the wire schema has no
//     null there (Wire, design D13);
//   - a member of the fiche itself, or beside it, that no schema names there is removed whatever its
//     value when it repeats the members that the schema of the fiche names: the model borrows a summary
//     or key points from another type, or adds a category_dummy (free-sections design D11, D14). Two such
//     members never vouch for each other, and over maxUnknown of them, none is judged;
//   - so is, beside the fiche or after its text, a second copy of one of its members, with the same value;
//   - the others become free sections, when the fiche may have some and all of them can (withSections,
//     design D15).
//
// The fiche is judged by the schema of its own template; elsewhere, a member named by any branch of
// an anyOf is known. Everything else is left to Validate, any other unknown member with a value, or a
// fiche without a known template, included.
//
// raw is one valid JSON value without repeated member: the caller checks both first, so that a
// removal never hides a repeated member. The members that stay keep their order and their bytes.
func (v *Validator) Repair(raw json.RawMessage, repeats Repeats) (Repaired, error) {
	answer, extra, asText, err := v.tree.readFicheText(raw, repeats)
	if err != nil {
		return Repaired{}, fmt.Errorf("repair the answer: %w", err)
	}
	answer, done, err := v.tree.repair(answer, []*node{&v.tree.node}, inAnswer)
	if err != nil {
		return Repaired{}, fmt.Errorf("repair the answer: %w", err)
	}
	answer, repeated, moved, err := v.tree.settleUnknown(answer, repeats)
	if err != nil {
		return Repaired{}, fmt.Errorf("repair the answer: %w", err)
	}
	return Repaired{Answer: answer, Removed: extra + done.removed + repeated, Moved: moved, FicheAsText: asText}, nil
}

// maxUnknown bounds the unknown members that are judged: the answers seen had one or two. An answer with
// more is left to Validate, which refuses it.
const maxUnknown = 20

// settleUnknown settles the members of the fiche of the answer raw, and those beside its fiche, that no
// schema names there: those that repeat the fiche are removed, the others become free sections, all of
// them or none. It returns the number of both. In the fiche, a member named as one of the envelope goes
// when it has the same value.
func (t *tree) settleUnknown(raw json.RawMessage, repeats Repeats) (out json.RawMessage, removed, moved int, err error) {
	answer, at, err := ficheOf(raw)
	if err != nil || at < 0 {
		return raw, 0, 0, err
	}
	nodes, err := t.fiche(answer[at].value)
	if err != nil || len(nodes) == 0 {
		return raw, 0, 0, err // without a known template, nothing tells an unknown member
	}
	fiche, err := readMembers(answer[at].value)
	if err != nil {
		return nil, 0, 0, err
	}
	inFiche := func(m member) bool { return len(property(nodes, m.key)) == 0 }
	beside := func(m member) bool { return !t.inEnvelope(m) }
	if unknown := len(filter(fiche, inFiche)) + len(filter(answer, beside)); unknown == 0 || unknown > maxUnknown {
		return raw, 0, 0, nil
	}
	own, err := t.ownOf(nodes, fiche, titleOf(answer), repeats)
	if err != nil {
		return nil, 0, 0, err
	}
	var failed error
	repeated := func(m member) bool {
		done, err := own.repeatedBy(m)
		failed = errors.Join(failed, err)
		return done
	}
	written := slices.Clone(fiche)
	removed = len(answer) + len(fiche)
	fiche = slices.DeleteFunc(fiche, func(m member) bool {
		if inFiche(m) && t.inEnvelope(m) {
			return sameMember(answer, m)
		}
		return inFiche(m) && repeated(m)
	})
	answer = slices.DeleteFunc(answer, func(m member) bool {
		if !beside(m) {
			return false
		}
		if own := property(nodes, m.key); len(own) > 0 { // a second copy loses nothing: repaired as the first was
			value, _, err := t.repair(m.value, own, below)
			failed = errors.Join(failed, err)
			return err == nil && sameMember(written, member{key: m.key, value: value})
		}
		return sameMember(written, m) || repeated(m)
	})
	removed -= len(answer) + len(fiche)
	if failed != nil {
		return nil, 0, 0, failed
	}

	left := append(filter(fiche, inFiche), filter(answer, beside)...)
	// A member of the type of the fiche in the wrong place is left: it has one of its own.
	misplaced := slices.ContainsFunc(left, func(m member) bool { return !inFiche(m) })
	if len(left) > 0 && !misplaced {
		with, ok, err := t.withSections(nodes, slices.DeleteFunc(slices.Clone(fiche), inFiche), left)
		if err != nil {
			return nil, 0, 0, err
		}
		if ok {
			fiche, answer, moved = with, slices.DeleteFunc(answer, beside), len(left)
		}
	}
	if removed+moved == 0 {
		return raw, 0, 0, nil
	}
	at = slices.IndexFunc(answer, func(m member) bool { return m.key == "fiche" })
	if answer[at].value, err = joinObject(fiche); err != nil {
		return nil, 0, 0, err
	}
	out, err = joinObject(answer)
	return out, removed, moved, err
}

// filter returns the members that is holds for.
func filter(members []member, is func(member) bool) []member {
	return slices.DeleteFunc(slices.Clone(members), func(m member) bool { return !is(m) })
}

// inEnvelope tells whether the schema of an answer names m beside the fiche.
func (t *tree) inEnvelope(m member) bool { return len(property([]*node{&t.node}, m.key)) > 0 }

// hasMember tells whether members has one named as m.
func hasMember(members []member, m member) bool {
	return slices.ContainsFunc(members, func(of member) bool { return of.key == m.key })
}

// sameMember tells whether members has m, with the same value.
func sameMember(members []member, m member) bool {
	return slices.ContainsFunc(members, func(of member) bool { return of.key == m.key && sameValue(of.value, m.value) })
}

// ownMembers are the members of a fiche that its schema names, against which the others are judged.
type ownMembers struct {
	nodes   []*node
	repeats func(borrowed json.RawMessage) bool
}

func (t *tree) ownOf(nodes []*node, fiche []member, title string, repeats Repeats) (ownMembers, error) {
	rest, err := joinObject(slices.DeleteFunc(slices.Clone(fiche), func(m member) bool { return len(property(nodes, m.key)) == 0 }))
	if err != nil {
		return ownMembers{}, err
	}
	return ownMembers{nodes: nodes, repeats: repeats(title, rest)}, nil
}

// repeatedBy tells whether m, a member that its place does not know, only repeats the fiche. One that
// the fiche knows is not: in the wrong place, it may hold what the fiche lacks, such as a free section.
func (o ownMembers) repeatedBy(m member) (bool, error) {
	if len(property(o.nodes, m.key)) > 0 {
		return false, nil
	}
	alone, err := joinObject([]member{m})
	return err == nil && o.repeats(alone), err
}

// repairs counts the unknown members removed, the optional members of the fiche left out because they
// were empty, and the empty strings made null.
type repairs struct{ removed, omitted, nulled int }

func (r *repairs) add(other repairs) {
	r.removed += other.removed
	r.omitted += other.omitted
	r.nulled += other.nulled
}

// place is where a value stands in an answer.
type place int

const (
	inAnswer place = iota // the answer itself
	inFiche               // its fiche itself
	below                 // anywhere else
)

// repair repairs raw, a value that one of nodes describes, at the place at. The schema has no
// cycle, so the depth of the walk is the schema's, whatever raw holds.
func (t *tree) repair(raw json.RawMessage, nodes []*node, at place) (json.RawMessage, repairs, error) {
	nodes = t.expand(nodes)
	switch raw = bytes.TrimSpace(raw); {
	case bytes.HasPrefix(raw, []byte("{")):
		return t.repairObject(raw, nodes, at)
	case bytes.HasPrefix(raw, []byte("[")):
		return t.repairArray(raw, nodes)
	case string(raw) == `""` && slices.ContainsFunc(nodes, (*node).nullableString):
		return json.RawMessage("null"), repairs{nulled: 1}, nil
	}
	return raw, repairs{}, nil
}

// nullableString tells whether n describes a string or null.
func (n *node) nullableString() bool {
	return slices.Contains(n.Type, "string") && slices.Contains(n.Type, "null")
}

func (t *tree) repairObject(raw json.RawMessage, nodes []*node, at place) (json.RawMessage, repairs, error) {
	isObject := false
	for _, n := range nodes {
		isObject = isObject || n.Properties != nil
	}
	if !isObject {
		return raw, repairs{}, nil // not the form the schema wants: for Validate
	}
	members, err := readMembers(raw)
	if err != nil {
		return nil, repairs{}, err
	}
	filled := filter(members, func(m member) bool { return !isEmpty(m.value) })
	kept := members[:0]
	var done repairs
	for _, m := range members {
		known := property(nodes, m.key)
		if isEmpty(m.value) && (len(known) == 0 || besideAnother(nodes, m, filled)) {
			done.removed++
			continue
		}
		if at == inFiche && isEmpty(m.value) && !slices.ContainsFunc(nodes, func(n *node) bool { return slices.Contains(n.Required, m.key) }) {
			done.omitted++
			continue
		}
		next := below
		if at == inAnswer && m.key == "fiche" {
			next = inFiche
			if known, err = t.fiche(m.value); err != nil {
				return nil, repairs{}, err
			}
		}
		value, inside, err := t.repair(m.value, known, next)
		if err != nil {
			return nil, repairs{}, err
		}
		done.add(inside)
		kept = append(kept, member{key: m.key, value: value})
	}
	if done == (repairs{}) {
		return raw, done, nil
	}
	out, err := joinObject(kept)
	return out, done, err
}

// besideAnother tells whether m belongs to one of the forms that nodes give to an object, while filled,
// its members that hold something, make another form without m: all that this one requires, and nothing
// it does not name.
func besideAnother(nodes []*node, m member, filled []member) bool {
	return slices.ContainsFunc(nodes, func(n *node) bool {
		if n.Properties == nil || n.Properties[m.key] != nil {
			return false
		}
		return !slices.ContainsFunc(n.Required, func(key string) bool { return !hasMember(filled, member{key: key}) }) &&
			!slices.ContainsFunc(filled, func(f member) bool { return n.Properties[f.key] == nil })
	})
}

func (t *tree) repairArray(raw json.RawMessage, nodes []*node) (json.RawMessage, repairs, error) {
	items := entriesOf(nodes)
	if len(items) == 0 {
		return raw, repairs{}, nil
	}
	var entries []json.RawMessage
	if err := json.Unmarshal(raw, &entries); err != nil {
		return nil, repairs{}, err
	}
	var done repairs
	for i, entry := range entries {
		repaired, inside, err := t.repair(entry, items, below)
		if err != nil {
			return nil, repairs{}, err
		}
		entries[i] = repaired
		done.add(inside)
	}
	if done == (repairs{}) {
		return raw, done, nil
	}
	return joinArray(entries), done, nil
}

// property returns the schemas that nodes give to the member key.
func property(nodes []*node, key string) []*node {
	var found []*node
	for _, n := range nodes {
		if p := n.Properties[key]; p != nil {
			found = append(found, p)
		}
	}
	return found
}

// entriesOf returns the schemas that nodes give to the entries of an array.
func entriesOf(nodes []*node) []*node {
	var found []*node
	for _, n := range nodes {
		if n.Items != nil {
			found = append(found, n.Items)
		}
	}
	return found
}

// expand returns nodes with the targets of their $ref and the branches of their anyOf.
func (t *tree) expand(nodes []*node) []*node {
	var all []*node
	for _, n := range nodes {
		all = append(all, n)
		all = append(all, t.expand(n.AnyOf)...)
		if target := t.Defs[strings.TrimPrefix(n.Ref, "#/$defs/")]; target != nil {
			all = append(all, t.expand([]*node{target})...)
		}
	}
	return all
}

// fiche returns the schema of the fiche raw, by its template; none when raw is not an object or
// names no known template.
func (t *tree) fiche(raw json.RawMessage) ([]*node, error) {
	if !bytes.HasPrefix(bytes.TrimSpace(raw), []byte("{")) {
		return nil, nil
	}
	members, err := readMembers(raw)
	if err != nil {
		return nil, err
	}
	for _, m := range members {
		var template string
		if m.key != "template" || json.Unmarshal(m.value, &template) != nil {
			continue
		}
		if def := t.Defs[ficheDefPrefix+template]; def != nil {
			return []*node{def}, nil
		}
	}
	return nil, nil
}

// member is one member of an object, its value as written.
type member struct {
	key   string
	value json.RawMessage
}

// readMembers returns the members of the object raw in their order.
func readMembers(raw json.RawMessage) ([]member, error) {
	dec := json.NewDecoder(bytes.NewReader(raw))
	if _, err := dec.Token(); err != nil { // the opening brace
		return nil, err
	}
	var members []member
	for dec.More() {
		tok, err := dec.Token()
		if err != nil {
			return nil, err
		}
		key, ok := tok.(string)
		if !ok {
			return nil, fmt.Errorf("a member name is a %T", tok)
		}
		var value json.RawMessage
		if err := dec.Decode(&value); err != nil {
			return nil, err
		}
		members = append(members, member{key: key, value: value})
	}
	return members, nil
}

// isEmpty tells whether raw is exactly null, "", [] or {}.
func isEmpty(raw json.RawMessage) bool {
	raw = bytes.TrimSpace(raw)
	switch {
	case string(raw) == "null", string(raw) == `""`:
		return true
	case len(raw) >= 2 && (raw[0] == '[' || raw[0] == '{'):
		return len(bytes.TrimSpace(raw[1:len(raw)-1])) == 0
	}
	return false
}

// joinObject writes the object of members, in their order.
func joinObject(members []member) (json.RawMessage, error) {
	out := []byte{'{'}
	for i, m := range members {
		if i > 0 {
			out = append(out, ',')
		}
		key, err := json.Marshal(m.key)
		if err != nil {
			return nil, err
		}
		out = append(append(append(out, key...), ':'), m.value...)
	}
	return append(out, '}'), nil
}

// joinArray writes the array of entries.
func joinArray(entries []json.RawMessage) json.RawMessage {
	out := []byte{'['}
	for i, entry := range entries {
		if i > 0 {
			out = append(out, ',')
		}
		out = append(out, entry...)
	}
	return append(out, ']')
}
