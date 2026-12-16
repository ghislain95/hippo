package schema

import (
	"bytes"
	"encoding/json"
	"reflect"
	"slices"
	"strings"
)

// This file reads a fiche that the model wrote as a text instead of an object, and what it wrote after
// the object in that text (RG-35, free-sections design D11, D14).

// readFicheText returns the answer raw with the object that its fiche holds as a text in its place,
// the number of members left out after that object, and true; raw as it is and false when its fiche is
// no such text, which Validate then refuses.
//
// The text starts with one complete object. Only the rest of an object may follow, as when the model
// closed the fiche and went on: `, "best_time": "", "content_ok": true}`. Each of its members is empty,
// or has the name of a member of the envelope, or has another name and repeats the fiche or may become
// a free section (sectionsOf): it is then put in the fiche. One that the object has already must hold the
// same value, and goes. One that the envelope lacks takes its place there, last; one that it has must hold
// the same value. A member written twice in the object, or twice after it, refuses the text.
func (t *tree) readFicheText(raw json.RawMessage, repeats Repeats) (json.RawMessage, int, bool, error) {
	answer, at, err := ficheOf(raw)
	if err != nil || at < 0 || !bytes.HasPrefix(answer[at].value, []byte(`"`)) {
		return raw, 0, false, err
	}
	var text string
	if err := json.Unmarshal(answer[at].value, &text); err != nil {
		return nil, 0, false, err
	}
	object, extra, ok := splitText(text)
	if !ok {
		return raw, 0, false, nil
	}
	fiche, err := readMembers(object)
	if err != nil {
		return nil, 0, false, err
	}
	after, err := joinObject(extra)
	if err != nil {
		return nil, 0, false, err
	}
	if HasRepeatedMember(object) || HasRepeatedMember(after) {
		return raw, 0, false, nil
	}
	answer[at].value = object
	had := len(answer)
	var others []member
	for _, m := range extra {
		copied := hasMember(fiche, m)
		if copied && !sameMember(fiche, m) {
			return raw, 0, false, nil // a member written twice, with two values
		}
		has := hasMember(answer, m)
		switch {
		case !has && t.inEnvelope(m):
			answer = append(answer, m)
		case copied, isEmpty(m.value):
		case has:
			if !sameMember(answer, m) {
				return raw, 0, false, nil // content_ok false after true is a contradiction, not a repeat
			}
		default:
			others = append(others, m)
		}
	}
	if len(others) > maxUnknown {
		return raw, 0, false, nil
	}
	// The title may be one of the members that just took their place.
	nodes, err := t.fiche(object)
	if err != nil {
		return nil, 0, false, err
	}
	own, err := t.ownOf(nodes, fiche, titleOf(answer), repeats)
	if err != nil {
		return nil, 0, false, err
	}
	var useful []member
	for _, m := range others {
		repeated, err := own.repeatedBy(m)
		if err != nil {
			return nil, 0, false, err
		}
		if repeated {
			continue
		}
		// What may be a free section goes in the fiche, where settleUnknown moves it.
		if sections, err := sectionsOf(m); err != nil || len(sections) == 0 || len(property(nodes, m.key)) > 0 || len(property(nodes, extraSections)) == 0 {
			return raw, 0, false, err
		}
		useful = append(useful, m)
	}
	if answer[at].value, err = joinObject(slices.Concat(fiche, useful)); err != nil {
		return nil, 0, false, err
	}
	out, err := joinObject(answer)
	return out, len(extra) - len(useful) - (len(answer) - had), err == nil, err
}

// splitText returns the object that text starts with and the members of the rest of an object that
// follows it, false when text is anything else.
func splitText(text string) (json.RawMessage, []member, bool) {
	var fiche json.RawMessage
	dec := json.NewDecoder(strings.NewReader(text))
	if dec.Decode(&fiche) != nil || !bytes.HasPrefix(fiche, []byte("{")) {
		return nil, nil, false
	}
	after := strings.TrimSpace(text[dec.InputOffset():])
	if after == "" || after == "}" {
		return fiche, nil, true
	}
	after, ok := strings.CutPrefix(after, ",")
	if !ok {
		return nil, nil, false
	}
	rest := json.RawMessage("{" + after)
	if !json.Valid(rest) {
		return nil, nil, false
	}
	extra, err := readMembers(rest)
	return fiche, extra, err == nil && len(extra) > 0
}

// ficheOf returns the members of the answer raw and the index of its fiche, -1 without one or when raw
// is no object.
func ficheOf(raw json.RawMessage) ([]member, int, error) {
	if !bytes.HasPrefix(bytes.TrimSpace(raw), []byte("{")) {
		return nil, -1, nil
	}
	answer, err := readMembers(raw)
	if err != nil {
		return nil, -1, err
	}
	return answer, slices.IndexFunc(answer, func(m member) bool { return m.key == "fiche" }), nil
}

// titleOf is the title of answer, empty when it is not a string: for Validate.
func titleOf(answer []member) string {
	var title string
	for _, m := range answer {
		if m.key == "title" && json.Unmarshal(m.value, &title) != nil {
			return ""
		}
	}
	return title
}

// sameValue tells whether a and b are the same JSON value, however written.
func sameValue(a, b json.RawMessage) bool {
	read := func(raw json.RawMessage) (any, error) {
		dec := json.NewDecoder(bytes.NewReader(raw))
		dec.UseNumber()
		var v any
		err := dec.Decode(&v)
		return v, err
	}
	left, errLeft := read(a)
	right, errRight := read(b)
	return errLeft == nil && errRight == nil && reflect.DeepEqual(left, right)
}

// HasRepeatedMember tells whether an object of raw, at any depth, holds the same member twice.
// raw is one valid JSON value. Validate sees only the last one, while the stored fiche would keep both.
func HasRepeatedMember(raw json.RawMessage) bool {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	// One frame per open object or array: the keys seen, nil for an array; expectKey tells
	// whether the next token of an object is a key.
	type frame struct {
		keys      map[string]bool
		expectKey bool
	}
	var stack []*frame
	for {
		tok, err := dec.Token()
		if err != nil {
			return false // io.EOF: the value ended; any other error was refused before
		}
		var top *frame
		if len(stack) > 0 {
			top = stack[len(stack)-1]
		}
		if top != nil && top.keys != nil && top.expectKey {
			if key, ok := tok.(string); ok {
				if top.keys[key] {
					return true
				}
				top.keys[key] = true
				top.expectKey = false
				continue
			}
		}
		switch tok {
		case json.Delim('{'):
			stack = append(stack, &frame{keys: map[string]bool{}, expectKey: true})
			continue
		case json.Delim('['):
			stack = append(stack, &frame{})
			continue
		case json.Delim('}'), json.Delim(']'):
			stack = stack[:len(stack)-1]
		}
		// A value ended: in an object, a key comes next.
		if len(stack) > 0 && stack[len(stack)-1].keys != nil {
			stack[len(stack)-1].expectKey = true
		}
	}
}
