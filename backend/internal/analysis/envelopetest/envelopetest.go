// Package envelopetest completes the classify_item answers that the tests write with the members
// every answer must give and most tests say nothing of (envelope version 2, analysis-prompt-13): no
// other category, no subject, no question to search. A test of one of them writes its own value.
//
// It imports nothing of the backend, so that the internal tests of internal/analysis/schema can use
// it too.
package envelopetest

import "maps"

// Rest is these members as JSON text, for an answer written as a string: a comma goes before and
// the closing brace after.
const Rest = `"secondary_category_ids":[],"subjects":[],"web_question":null`

// Filled returns answer with these members, but for those it already has. answer does not change.
func Filled[M ~map[string]any](answer M) M {
	out := M{"secondary_category_ids": []any{}, "subjects": []any{}, "web_question": nil}
	maps.Copy(out, answer)
	return out
}
