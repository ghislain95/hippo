package schema

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
)

// linkPattern is the pattern by which the fiche schemas tell a link from another text.
const linkPattern = "^https?://"

// types is the type keyword of a JSON Schema: one name, or a list of names.
type types []string

// UnmarshalJSON implements json.Unmarshaler.
func (t *types) UnmarshalJSON(raw []byte) error {
	var one string
	if json.Unmarshal(raw, &one) == nil {
		*t = types{one}
		return nil
	}
	return json.Unmarshal(raw, (*[]string)(t))
}

// errLinkRequired means that a schema has a link which can be neither removed nor null; a test of
// the bundle keeps it from happening.
var errLinkRequired = errors.New("the schema of the fiche requires one of its links")

// RemoveLinks removes from fiche, a valid one, each link whose address known refuses (RG-37,
// haiku-5-5 design D12), and returns the number of removed links. The schema of its template tells
// which members are links, and what a removal leaves: null where the schema allows it, otherwise the
// entry of the list that holds the link goes. Everything else keeps its order and its bytes.
func (v *Validator) RemoveLinks(fiche json.RawMessage, known func(address string) bool) (json.RawMessage, int, error) {
	nodes, err := v.tree.fiche(fiche)
	if err != nil {
		return nil, 0, fmt.Errorf("remove the links: %w", err)
	}
	kept, removed, err := v.tree.removeLinks(fiche, nodes, known)
	if err == nil && kept == nil {
		err = errLinkRequired
	}
	if err != nil {
		return nil, 0, fmt.Errorf("remove the links: %w", err)
	}
	return kept, removed, nil
}

// removeLinks returns raw, a value that one of nodes describes, without its unknown links, nil when
// raw itself is to go.
func (t *tree) removeLinks(raw json.RawMessage, nodes []*node, known func(address string) bool) (json.RawMessage, int, error) {
	if len(nodes) == 0 {
		return raw, 0, nil // not described: no link, and nothing to walk
	}
	nodes = t.expand(nodes)
	switch raw = bytes.TrimSpace(raw); {
	case bytes.HasPrefix(raw, []byte(`"`)):
		if !slices.ContainsFunc(nodes, func(n *node) bool { return n.Pattern == linkPattern }) {
			return raw, 0, nil
		}
		var address string
		if err := json.Unmarshal(raw, &address); err != nil {
			return nil, 0, err
		}
		if known(address) {
			return raw, 0, nil
		}
		return nil, 1, nil
	case bytes.HasPrefix(raw, []byte("{")):
		return t.removeMemberLinks(raw, nodes, known)
	case bytes.HasPrefix(raw, []byte("[")):
		return t.removeEntryLinks(raw, nodes, known)
	}
	return raw, 0, nil
}

func (t *tree) removeMemberLinks(raw json.RawMessage, nodes []*node, known func(address string) bool) (json.RawMessage, int, error) {
	members, err := readMembers(raw)
	if err != nil {
		return nil, 0, err
	}
	removed := 0
	for i, m := range members {
		described := property(nodes, m.key)
		value, n, err := t.removeLinks(m.value, described, known)
		if err != nil {
			return nil, 0, err
		}
		removed += n
		if value == nil {
			if !slices.ContainsFunc(t.expand(described), func(n *node) bool { return slices.Contains(n.Type, "null") }) {
				return nil, removed, nil // a link without its address is none
			}
			value = json.RawMessage("null")
		}
		members[i].value = value
	}
	if removed == 0 {
		return raw, 0, nil
	}
	out, err := joinObject(members)
	return out, removed, err
}

func (t *tree) removeEntryLinks(raw json.RawMessage, nodes []*node, known func(address string) bool) (json.RawMessage, int, error) {
	var entries []json.RawMessage
	if err := json.Unmarshal(raw, &entries); err != nil {
		return nil, 0, err
	}
	kept, removed := entries[:0], 0
	for _, entry := range entries {
		value, n, err := t.removeLinks(entry, entriesOf(nodes), known)
		if err != nil {
			return nil, 0, err
		}
		removed += n
		if value != nil {
			kept = append(kept, value)
		}
	}
	if removed == 0 {
		return raw, 0, nil
	}
	return joinArray(kept), removed, nil
}
