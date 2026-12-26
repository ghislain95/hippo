// Package envelopetest completes the classify_item answers that the tests write with the members
// every answer must give and most tests say nothing of (envelope version 3, capture-note): no other
// category, nothing drawn from the capture note, no subject, no question to search. A test of one of
// them writes its own value.
//
// It imports nothing of the backend, so that the internal tests of internal/analysis/schema can use
// it too.
package envelopetest

import (
	"encoding/json"
	"maps"
)

// Note is the members that a capture note fills, empty, as JSON text. A member that the envelope gains
// for the note is added here, and nowhere else in the answers that the tests build.
const Note = `"note_left_out":null,"note_added":null,"note_search":null,"note_compare":null`

// Rest is every member that Filled gives as JSON text, for an answer written as a string: a comma goes
// before and the closing brace after.
const Rest = `"secondary_category_ids":[],` + Note + `,"subjects":[],"web_question":null`

// Filled returns answer with these members, but for those it already has. answer does not change.
func Filled[M ~map[string]any](answer M) M {
	var out M
	if err := json.Unmarshal([]byte("{"+Rest+"}"), &out); err != nil {
		panic(err) // Rest is a constant of this file
	}
	maps.Copy(out, answer)
	return out
}
