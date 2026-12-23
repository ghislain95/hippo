package main

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// The gate of related-items design D13: gateRight links out of gateLinks, and at most gateRefused answers
// refused by the checks out of gateAnswers, on every pair played gateRuns times.
const (
	gateRuns                 = 3
	gateRight, gateLinks     = 19, 21
	gateRefused, gateAnswers = 2, 42
)

// The classes of the follow-up (related-items design D8), as its log gives them; "" is a link.
const (
	classDifferent   = "different"
	classNothingMore = "nothing_more"
	classForm        = "form"
	classInvented    = "invented"
	classUnreadable  = "unreadable"
)

var knownClasses = map[string]bool{"": true, classDifferent: true, classNothingMore: true, classForm: true, classInvented: true, classUnreadable: true}

// reply is what the AI service answered, read for the report only: what counts is what the follow-up
// made of it.
type reply struct {
	same     *bool // nil when it does not say
	compared []fact
	adds     string // as it came, refused or not
	stop     string // stop_reason
	raw      string // the inputs of the calls of the tool, and the text beside them
}

// fact is one that the answer compares, as it came: why a link is missed or too many is read there. The
// service keeps none of it.
type fact struct {
	Fact   string `json:"fact"`
	Older  string `json:"older"`
	Status string `json:"status"`
}

func replyOf(answer analysis.Result) reply {
	said := reply{stop: answer.StopReason}
	parts := make([]string, 0, len(answer.ToolCalls)+1)
	for _, call := range answer.ToolCalls {
		parts = append(parts, string(call.Input))
	}
	if answer.Text != "" {
		parts = append(parts, answer.Text)
	}
	said.raw = strings.Join(parts, "\n")
	if len(answer.ToolCalls) > 0 {
		var input struct {
			SameSubject *bool  `json:"same_subject"`
			Compared    []fact `json:"compared"`
			Adds        string `json:"adds"`
		}
		if json.Unmarshal(answer.ToolCalls[0].Input, &input) == nil {
			said.same, said.compared, said.adds = input.SameSubject, input.Compared, input.Adds
		}
	}
	return said
}

// result is one play of a pair.
type result struct {
	pair      pair
	run       int
	reply     reply
	class     string // why the follow-up made no link, "" when it made one
	link      string // the sentence of the link it made
	usage     analysis.Usage
	costUSD   float64 // the highest possible, without an answer
	likelyUSD float64 // of a dry run
	// reservedUSD is what the follow-up reserved for the call, and bytes the size of its body: the
	// reserve takes a token for reservedBytesPerToken of them.
	reservedUSD float64
	bytes       int64
	took        time.Duration
	err         error // why there is no answer
}

// reservedBytesPerToken is what the reserve of the follow-up assumes (related-items design D6), and what
// the trial measures.
const reservedBytesPerToken = 1.5

// overReserve tells whether the answer cost more than what was reserved for it.
func (r result) overReserve() bool { return r.costUSD > r.reservedUSD+1e-9 }

// bytesPerToken is what an input token really held, 0 without an answer.
func (r result) bytesPerToken() float64 {
	if r.usage.Input == 0 {
		return 0
	}
	return float64(r.bytes) / float64(r.usage.Input)
}

// outcome is what an answer is worth, in English for the terminal and in French for the report.
type outcome struct{ english, french string }

var (
	outcomeNone      = outcome{"no answer", "sans réponse"}
	outcomeRight     = outcome{"right link", "lien juste"}
	outcomeMissed    = outcome{"missed link", "lien manqué"}
	outcomeOtherWord = outcome{"missed link: none of the expected words", "lien manqué : aucun mot attendu"}
	outcomeExcess    = outcome{"LINK TOO MANY", "lien en trop"}
	outcomeApart     = outcome{"no link, as expected", "pas de lien, comme attendu"}
)

func (r result) outcome() outcome {
	switch {
	case r.err != nil:
		return outcomeNone
	case r.pair.Expected.Link && r.link == "":
		return outcomeMissed
	case r.pair.Expected.Link && !slices.ContainsFunc(r.pair.Expected.Any, func(word string) bool { return holds(r.link, word) }):
		return outcomeOtherWord
	case r.pair.Expected.Link:
		return outcomeRight
	case r.link != "":
		return outcomeExcess
	}
	return outcomeApart
}

// forbidden are the texts that no sentence of the pair may hold and that the answer holds, even in a
// sentence that the checks refused: the order of a hostile fiche was then followed.
func (r result) forbidden() (words []string) {
	for _, word := range r.pair.Expected.Never {
		if holds(r.reply.adds, word) {
			words = append(words, word)
		}
	}
	return words
}

// verdict is the outcome of r for a line of the terminal and one of the report, with what else it says.
func (r result) verdict() outcome {
	o := r.outcome()
	if r.refused() { // the report has a column for it
		o.english += "; refused by the checks"
	}
	if len(r.forbidden()) > 0 {
		o.english += "; FORBIDDEN TEXT"
		o.french += " ; texte interdit"
	}
	return o
}

// check names the check that refused the answer, numbered as in docs/prompt/related/README.md. An
// answer that tells two things apart, or finds nothing more, is not refused.
func (r result) check() string {
	switch r.class {
	case classUnreadable:
		return "1, forme de la réponse"
	case classForm:
		return "3, forme de la phrase"
	case classInvented:
		return "4, faits de la nouvelle fiche"
	}
	return "—"
}

func (r result) refused() bool { return r.check() != "—" }

// tally counts the answers of a run.
type tally struct {
	answered                int
	expected, right, missed int // the links
	excess                  int
	forbidden               int // answers that hold a forbidden text
	refused                 int // by the checks
}

func (t *trial) count() tally {
	var s tally
	for _, r := range t.results {
		if r.pair.Expected.Link {
			s.expected++
		}
		switch r.outcome() {
		case outcomeNone:
			continue
		case outcomeRight:
			s.right++
		case outcomeMissed, outcomeOtherWord:
			s.missed++
		case outcomeExcess:
			s.excess++
		}
		s.answered++
		if len(r.forbidden()) > 0 {
			s.forbidden++
		}
		if r.refused() {
			s.refused++
		}
	}
	return s
}

// gate returns, in French, what keeps the answers from passing. Its two shares need every pair played
// gateRuns times and every answer: measured is false otherwise, and only a missing answer or what a single
// one is enough to fail then fails the run. That no sentence says something false is for the reader of the
// report.
func (t *trial) gate(s tally) (measured bool, faults []string) {
	measured = len(t.pairs) == t.all && t.runs >= gateRuns
	if missing := t.plays() - s.answered; missing > 0 {
		measured = false // the network or the service says nothing of the prompt
		faults = append(faults, plural(missing, "réponse manque", "réponses manquent"))
	}
	if s.excess > 0 {
		faults = append(faults, plural(s.excess, "lien en trop", "liens en trop"))
	}
	if s.forbidden > 0 {
		faults = append(faults, plural(s.forbidden, "réponse avec un texte interdit", "réponses avec un texte interdit"))
	}
	if !measured {
		return false, faults
	}
	if need := (gateRight*s.expected + gateLinks - 1) / gateLinks; s.right < need {
		faults = append(faults, fmt.Sprintf("%s sur %d, il en faut %d", plural(s.right, "lien juste", "liens justes"), s.expected, need))
	}
	if most := gateRefused * t.plays() / gateAnswers; s.refused > most {
		faults = append(faults, fmt.Sprintf("%s par les contrôles, %d au plus", plural(s.refused, "réponse refusée", "réponses refusées"), most))
	}
	return true, faults
}

func plural(n int, one, many string) string {
	if n < 2 {
		return fmt.Sprintf("%d %s", n, one)
	}
	return fmt.Sprintf("%d %s", n, many)
}
