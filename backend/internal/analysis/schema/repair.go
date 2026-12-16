package schema

import (
	"bytes"
	"encoding/json"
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

// Repair returns raw, a classify_item answer, as Validate and the store want it, and the number of
// members it removed (RG-35):
//
//   - each object member that its schema does not name and whose value is exactly null, "", [] or {}
//     is removed, at any depth (haiku-5-5 design D5). An array entry is never removed;
//   - a member of the fiche itself that its schema names but does not require, its free sections, is
//     removed when its value is one of these (free-sections design D3): the wire schema requires it,
//     and a stored fiche has none rather than an empty one. It is not counted: the model was asked for
//     it. Below, an optional member stays, such as the empty code of a section;
//   - an empty string becomes null where the schema allows a string or null: the wire schema has no
//     null there (Wire, design D13).
//
// The fiche is judged by the schema of its own template; elsewhere, a member named by any branch of
// an anyOf is known. Everything else is left to Validate, a value under an unknown member or a fiche
// without a known template included.
//
// raw is one valid JSON value without repeated member: the caller checks both first, so that a
// removal never hides a repeated member. The members that stay keep their order and their bytes.
func (v *Validator) Repair(raw json.RawMessage) (json.RawMessage, int, error) {
	repaired, done, err := v.tree.repair(raw, []*node{&v.tree.node}, inAnswer)
	if err != nil {
		return nil, 0, fmt.Errorf("repair the answer: %w", err)
	}
	return repaired, done.removed, nil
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
	kept := members[:0]
	var done repairs
	for _, m := range members {
		known := property(nodes, m.key)
		if len(known) == 0 && isEmpty(m.value) {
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
