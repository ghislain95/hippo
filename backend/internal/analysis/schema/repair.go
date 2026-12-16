package schema

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
)

// node is what the removal of the unknown members needs of a JSON Schema of the bundle: the
// members an object may have, the entries of an array, and where else to look.
type node struct {
	Ref        string           `json:"$ref"`
	Properties map[string]*node `json:"properties"`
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

// RemoveUnknownEmpty removes from raw, a classify_item answer, each object member that its
// schema does not name and whose value is exactly null, "", [] or {}, at any depth (RG-35,
// haiku-5-5 design D5), and returns the number of removed members. An array entry is never
// removed. The fiche is judged by the schema of its own template; elsewhere, a member named by
// any branch of an anyOf is known. Everything else is left to Validate, a value under an unknown
// member or a fiche without a known template included.
//
// raw is one valid JSON value without repeated member: the caller checks both first, so that a
// removal never hides a repeated member. The members that stay keep their order and their bytes.
func (v *Validator) RemoveUnknownEmpty(raw json.RawMessage) (json.RawMessage, int, error) {
	repaired, removed, err := v.tree.repair(raw, []*node{&v.tree.node}, true)
	if err != nil {
		return nil, 0, fmt.Errorf("remove the unknown empty members: %w", err)
	}
	return repaired, removed, nil
}

// repair repairs raw, a value that one of nodes describes; root tells the answer itself. The
// schema has no cycle, so the depth of the walk is the schema's, whatever raw holds.
func (t *tree) repair(raw json.RawMessage, nodes []*node, root bool) (json.RawMessage, int, error) {
	nodes = t.expand(nodes)
	switch raw = bytes.TrimSpace(raw); {
	case bytes.HasPrefix(raw, []byte("{")):
		return t.repairObject(raw, nodes, root)
	case bytes.HasPrefix(raw, []byte("[")):
		return t.repairArray(raw, nodes)
	}
	return raw, 0, nil
}

func (t *tree) repairObject(raw json.RawMessage, nodes []*node, root bool) (json.RawMessage, int, error) {
	isObject := false
	for _, n := range nodes {
		isObject = isObject || n.Properties != nil
	}
	if !isObject {
		return raw, 0, nil // not the form the schema wants: for Validate
	}
	members, err := readMembers(raw)
	if err != nil {
		return nil, 0, err
	}
	var out bytes.Buffer
	removed := 0
	for _, m := range members {
		var known []*node
		for _, n := range nodes {
			if p := n.Properties[m.key]; p != nil {
				known = append(known, p)
			}
		}
		if len(known) == 0 && isEmpty(m.value) {
			removed++
			continue
		}
		if root && m.key == "fiche" {
			if known, err = t.fiche(m.value); err != nil {
				return nil, 0, err
			}
		}
		value, n, err := t.repair(m.value, known, false)
		if err != nil {
			return nil, 0, err
		}
		removed += n
		key, err := json.Marshal(m.key)
		if err != nil {
			return nil, 0, err
		}
		separator := byte(',')
		if out.Len() == 0 {
			separator = '{'
		}
		out.WriteByte(separator)
		out.Write(key)
		out.WriteByte(':')
		out.Write(value)
	}
	if removed == 0 {
		return raw, 0, nil
	}
	if out.Len() == 0 {
		out.WriteByte('{')
	}
	out.WriteByte('}')
	return out.Bytes(), removed, nil
}

func (t *tree) repairArray(raw json.RawMessage, nodes []*node) (json.RawMessage, int, error) {
	var items []*node
	for _, n := range nodes {
		if n.Items != nil {
			items = append(items, n.Items)
		}
	}
	if len(items) == 0 {
		return raw, 0, nil
	}
	var entries []json.RawMessage
	if err := json.Unmarshal(raw, &entries); err != nil {
		return nil, 0, err
	}
	removed := 0
	for i, entry := range entries {
		repaired, n, err := t.repair(entry, items, false)
		if err != nil {
			return nil, 0, err
		}
		entries[i] = repaired
		removed += n
	}
	if removed == 0 {
		return raw, 0, nil
	}
	var out bytes.Buffer
	for i, entry := range entries {
		separator := byte(',')
		if i == 0 {
			separator = '['
		}
		out.WriteByte(separator)
		out.Write(entry)
	}
	out.WriteByte(']')
	return out.Bytes(), removed, nil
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
