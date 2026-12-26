package factcheck

import (
	"slices"
	"strings"
)

// StillAsks tells whether note, the capture note that takes the place of former, still asks what passage,
// the passages of a request of kind that RequestIn found in former, asks: each of them, word for word (RG-158,
// capture-note design D17). The page of the item is not read again: a sentence left as it was asks as it
// did, and in another one the names of passage are known.
func StillAsks(kind, passage, former, note string) bool {
	left := map[string]bool{}
	for sentence := range noteSentences(note) {
		left[sentence] = true
	}
	var unchanged []string
	for sentence := range noteSentences(former) {
		if left[sentence] {
			unchanged = append(unchanged, sentence)
		}
	}
	// One word a source, so that no sentence of the note passes for one that the page holds.
	asked := passagesOf(kind, RequestIn(note)) + passagesOf(kind, RequestIn(note, strings.Fields(wordRun(passage))...))
	for each := range strings.SplitSeq(passage, "\n") {
		run := wordRun(each)
		if !strings.Contains(asked, "\n"+run+"\n") && !slices.ContainsFunc(unchanged, func(s string) bool { return strings.Contains(s, run) }) {
			return false
		}
	}
	return passage != ""
}

// passagesOf are the words of each passage of request that asks for kind, one a line between two others.
// Those of a comparison may be any of them (RequestOf).
func passagesOf(kind, request string) string {
	if kind != RequestCompare {
		request = RequestOf(kind, request)
	}
	runs := "\n"
	for passage := range strings.SplitSeq(request, "\n") {
		runs += wordRun(passage) + "\n"
	}
	return runs
}

// noteSentences are the words of each sentence of note.
func noteSentences(note string) func(yield func(string) bool) {
	return func(yield func(string) bool) {
		note := visible(note)
		hidden := withoutAddressWords(note)
		for start, end := 0, 0; start < len(note); start = end {
			end = noteSentenceEnd(hidden, start)
			if !yield(wordRun(note[start:end])) {
				return
			}
		}
	}
}
