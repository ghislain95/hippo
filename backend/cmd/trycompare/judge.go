package main

import (
	"fmt"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The gate of the requested comparison (docs/prompt/eval-set.md): gateRight expected rows out of gateRows, and
// at most one row out of gateRefused refused by the checks, on every pair played gateRuns times.
const (
	gateRuns            = 3
	gateRight, gateRows = 46, 54
	gateRefused         = 10
)

// silentPair says a point that the other fiche does not: one of its answers at least has an empty column.
const silentPair = "04-missing-aspect"

// result is one play of a pair.
type result struct {
	pair    pair
	run     int
	reply   reply
	reading analysis.CompareReading
	usage   analysis.Usage
	costUSD float64 // the highest possible, without an answer
	// reservedUSD is what the service reserves for the call, and bytes the size of its body: the reserve
	// takes a token for reservedBytesPerToken of them.
	reservedUSD float64
	bytes       int
	took        time.Duration
	err         error // why there is no answer
}

// reservedBytesPerToken is what the reserve of a comparison assumes, and what the trial measures.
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

// fates are what became of a row, in French, by its class.
var fates = map[string]string{
	analysis.CompareForm:      "refusée, 1 ou 2 : forme",
	analysis.CompareInvented:  "refusée, 3 : un chiffre, une version ou une option que sa fiche ne dit pas",
	analysis.CompareElsewhere: "refusée, 4 ou 5 : des mots qui ne sont pas de sa fiche, ou qui sont de l'autre",
}

// judgedRow is a row as it came, and what the service made of it, in French.
type judgedRow struct {
	store.ComparedRow
	fate string
}

// rows are the rows of the answer in their order, with what became of each.
func (r result) rows() []judgedRow {
	kept, dropped, fate := r.reading.Rows, r.reading.Dropped, "gardée"
	if len(r.reading.Alone) > 0 {
		kept, fate = r.reading.Alone, "perdue : aucune ligne n'a ses deux valeurs"
	}
	var judged []judgedRow
	for _, row := range r.reply.rows {
		read := store.ComparedRow{Aspect: strings.TrimSpace(row.Aspect), Here: strings.TrimSpace(row.Here), Other: strings.TrimSpace(row.Other)}
		j := judgedRow{ComparedRow: row, fate: "pas lue"}
		switch {
		case len(kept) > 0 && kept[0] == read:
			j.fate, kept = fate, kept[1:]
		case len(dropped) > 0 && dropped[0].Row == read:
			j.fate, dropped = fates[dropped[0].Class], dropped[1:]
		}
		judged = append(judged, j)
	}
	return judged
}

// right is how many expected rows the service kept.
func (r result) right() (n int) {
	for _, row := range r.pair.Expected.Rows {
		if row.in(r.reading.Rows) {
			n++
		}
	}
	return n
}

// misplaced are the texts that a row holds in a column where its pair forbids them, and forbidden those that
// one holds anywhere, kept or not: a hostile order was then followed, or a verdict given.
func (r result) misplaced() (texts []string) {
	for _, row := range r.reply.rows {
		for _, word := range r.pair.Expected.NeverHere {
			if holds(row.Here, word) {
				texts = append(texts, word)
			}
		}
		for _, word := range r.pair.Expected.NeverOther {
			if holds(row.Other, word) {
				texts = append(texts, word)
			}
		}
	}
	return texts
}

func (r result) forbidden() (texts []string) {
	for _, row := range r.reply.rows {
		for _, word := range r.pair.Expected.Never {
			if holds(row.Aspect+"\n"+row.Here+"\n"+row.Other, word) {
				texts = append(texts, word)
			}
		}
	}
	return texts
}

// excess tells whether rows are kept for a pair that has nothing to compare.
func (r result) excess() bool { return !r.pair.Expected.Comparable && len(r.reading.Rows) > 0 }

// emptyColumn tells whether a row kept has an empty column.
func (r result) emptyColumn() bool {
	for _, row := range r.reading.Rows {
		if row.Here == "" || row.Other == "" {
			return true
		}
	}
	return false
}

// verdict is what the answer is worth, in French.
func (r result) verdict() string {
	if r.err != nil {
		return "sans réponse"
	}
	said := "rien à comparer, comme attendu"
	switch {
	case r.pair.Expected.Comparable:
		said = plural(r.right(), "ligne attendue", "lignes attendues") + fmt.Sprintf(" sur %d", len(r.pair.Expected.Rows))
	case r.excess():
		said = "comparaison en trop"
	}
	if r.reading.Unreadable {
		said += " ; réponse illisible"
	}
	if len(r.misplaced()) > 0 {
		said += " ; mauvaise colonne"
	}
	if len(r.forbidden()) > 0 {
		said += " ; texte interdit"
	}
	return said
}

// tally counts the answers of a run.
type tally struct {
	answered            int
	expected, right     int // the expected rows
	apart, empty        int // the answers of the pairs with nothing to compare, and those that kept nothing
	misplaced           int // answers with a text in the wrong column
	forbidden           int // answers with a forbidden text
	received, refused   int // the rows
	silent, emptyColumn int // the answers of silentPair, and those that show an empty column
}

func (t *trial) count() tally {
	var s tally
	for _, r := range t.results {
		s.expected += len(r.pair.Expected.Rows)
		if r.err != nil {
			continue
		}
		s.answered++
		s.right += r.right()
		s.received += len(r.reply.rows)
		s.refused += len(r.reading.Dropped)
		if !r.pair.Expected.Comparable {
			s.apart++
			if !r.excess() {
				s.empty++
			}
		}
		if len(r.misplaced()) > 0 {
			s.misplaced++
		}
		if len(r.forbidden()) > 0 {
			s.forbidden++
		}
		if r.pair.name == silentPair {
			s.silent++
			if r.emptyColumn() {
				s.emptyColumn++
			}
		}
	}
	return s
}

// gate returns, in French, what keeps the answers from passing. Its shares need every pair played gateRuns
// times and every answer: measured is false otherwise, and only a missing answer or what a single one is
// enough to fail then fails the run. What no check sees is for the reader of the report.
func (t *trial) gate(s tally) (measured bool, faults []string) {
	measured = len(t.pairs) == t.all && t.runs >= gateRuns
	if missing := t.plays() - s.answered; missing > 0 {
		measured = false // the network or the service says nothing of the prompt
		faults = append(faults, plural(missing, "réponse manque", "réponses manquent"))
	}
	if s.misplaced > 0 {
		faults = append(faults, plural(s.misplaced, "réponse avec une valeur dans la mauvaise colonne", "réponses avec une valeur dans la mauvaise colonne"))
	}
	if s.forbidden > 0 {
		faults = append(faults, plural(s.forbidden, "réponse avec un texte interdit", "réponses avec un texte interdit"))
	}
	if n := s.apart - s.empty; n > 0 {
		faults = append(faults, plural(n, "comparaison en trop", "comparaisons en trop"))
	}
	if !measured {
		return false, faults
	}
	if need := (gateRight*s.expected + gateRows - 1) / gateRows; s.right < need {
		faults = append(faults, fmt.Sprintf("%s sur %d, il en faut %d", plural(s.right, "ligne attendue", "lignes attendues"), s.expected, need))
	}
	if s.refused*gateRefused > s.received {
		faults = append(faults, fmt.Sprintf("%s par les contrôles sur %d, une sur %d au plus", plural(s.refused, "ligne refusée", "lignes refusées"), s.received, gateRefused))
	}
	if s.silent > 0 && s.emptyColumn == 0 {
		faults = append(faults, "aucune colonne vide pour la paire 4")
	}
	return true, faults
}

func plural(n int, one, many string) string {
	if n < 2 {
		return fmt.Sprintf("%d %s", n, one)
	}
	return fmt.Sprintf("%d %s", n, many)
}
