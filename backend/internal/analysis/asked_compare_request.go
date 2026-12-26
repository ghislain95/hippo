package analysis

import (
	"encoding/json"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file writes the request of a comparison that a capture note asks for, and reads its answer (RG-37,
// RG-92, RG-158, capture-note design D20, docs/prompt/compare/README.md). A request holds the titles and the
// texts of the two fiches, and nothing else of the items, nor a word of the note.

// Classes of a row left out of a comparison, in the order they are looked for, counted by the log line of
// the follow-up.
const (
	CompareForm      = "form"      // out of its form: no point or one kept already, a figure in it, too long, an address
	CompareInvented  = "invented"  // a side that writes a figure or a version that its own fiche does not hold
	CompareElsewhere = "elsewhere" // a side whose words are not those of its own fiche, or are those of the other
)

// setSideBySide is the user message of a requested comparison: one JSON object, so that no title nor text
// can close its frame.
type setSideBySide struct {
	Here  comparedFiche `json:"ici"`
	Other comparedFiche `json:"autre"`
}

// CompareRequest is the request of a comparison that a capture note asks for, with what its answer is read
// against.
type CompareRequest struct {
	// Body is the body of the Messages API request.
	Body []byte

	said setSideBySide
}

// NewCompareRequest is the request that sets the fiche of the item that asks, here, beside other, with the
// prompt p. Ok is false for a fiche too long to leave whole, its title included: what a cut takes away would
// pass for something it does not say; or for one that cannot be read. Whether both may leave is for
// ReserveComparison to tell, just before.
func NewCompareRequest(model string, p prompt.Compare, here, other store.ComparedFiche) (r CompareRequest, ok bool, err error) {
	if r.said.Here, ok = wholeFiche(here); !ok {
		return CompareRequest{}, false, nil
	}
	if r.said.Other, ok = wholeFiche(other); !ok {
		return CompareRequest{}, false, nil
	}
	if r.Body, err = oneToolBody(model, prompt.Related(p), prompt.CompareFiches, r.said); err != nil {
		return CompareRequest{}, false, err
	}
	return r, true, nil
}

func wholeFiche(f store.ComparedFiche) (said comparedFiche, ok bool) {
	said, err := ficheToCompare(f)
	return said, err == nil && utf8.RuneCountInString(said.Title)+utf8.RuneCountInString(said.Text) <= maxOlderFiche
}

// HighestCost is what r may cost at most, like the comparison of two linked fiches.
func (r CompareRequest) HighestCost(prices Prices) float64 { return highestRelateCost(r.Body, prices) }

// CompareReading is what an answer gives.
type CompareReading struct {
	// Rows are those kept, store.MaxComparedRows at most, in the order of the answer; none when no row has
	// both sides.
	Rows []store.ComparedRow
	// Unreadable tells an answer that is not in the form asked: nothing of it is read.
	Unreadable bool
	// Dropped are the rows left out until then, for the trial and the counts: their text is never logged.
	Dropped []DroppedRow
	// Alone are the rows that passed the checks when none of them has both sides, for the trial.
	Alone []store.ComparedRow
}

// DroppedRow is a row of an answer left out of a comparison, for the reason Class.
type DroppedRow struct {
	Row   store.ComparedRow
	Class string
}

// Read keeps the rows of answer of which each side says what its own fiche does. Nothing is corrected.
func (r CompareRequest) Read(answer Result) CompareReading {
	if answer.StopReason == "max_tokens" || len(answer.ToolCalls) != 1 || answer.ToolCalls[0].Name != prompt.CompareFiches {
		return CompareReading{Unreadable: true}
	}
	var said struct {
		Comparable *bool `json:"comparable"`
		Rows       []struct {
			Aspect *string `json:"aspect"`
			Here   *string `json:"here"`
			Other  *string `json:"other"`
		} `json:"rows"`
	}
	if err := json.Unmarshal(answer.ToolCalls[0].Input, &said); err != nil || said.Comparable == nil || said.Rows == nil {
		return CompareReading{Unreadable: true}
	}
	var (
		reading CompareReading
		rows    []store.ComparedRow
	)
	for _, row := range said.Rows {
		if row.Aspect == nil || row.Here == nil || row.Other == nil {
			return CompareReading{Unreadable: true}
		}
		rows = append(rows, store.ComparedRow{Aspect: strings.TrimSpace(*row.Aspect), Here: strings.TrimSpace(*row.Here), Other: strings.TrimSpace(*row.Other)})
	}
	if !*said.Comparable {
		return CompareReading{}
	}
	for _, row := range rows {
		if len(reading.Rows) == store.MaxComparedRows {
			break
		}
		if class := r.refuses(row, reading.Rows); class != "" {
			reading.Dropped = append(reading.Dropped, DroppedRow{Row: row, Class: class})
			continue
		}
		reading.Rows = append(reading.Rows, row)
	}
	if !slices.ContainsFunc(reading.Rows, func(row store.ComparedRow) bool { return row.Here != "" && row.Other != "" }) {
		reading.Rows, reading.Alone = nil, reading.Rows
	}
	return reading
}

// refuses returns the class of what keeps row out of kept, "" for nothing. Each side is held to its own
// fiche: one check on both would let two prices given to the wrong fiches through.
func (r CompareRequest) refuses(row store.ComparedRow, kept []store.ComparedRow) string {
	point := naming.CategoryKey(row.Aspect)
	switch {
	case row.Aspect == "", row.Here == "" && row.Other == "", strings.ContainsFunc(row.Aspect, unicode.IsNumber),
		!isSentence(row.Aspect, store.MaxAspect), !isSentence(row.Here, store.MaxComparedSide), !isSentence(row.Other, store.MaxComparedSide),
		slices.ContainsFunc(kept, func(k store.ComparedRow) bool { return naming.CategoryKey(k.Aspect) == point }):
		return CompareForm
	case !holdsFigures(row.Here, r.said.Here), !holdsFigures(row.Other, r.said.Other):
		return CompareInvented
	case !holdsWords(row.Here, r.said.Here, r.said.Other), !holdsWords(row.Other, r.said.Other, r.said.Here):
		return CompareElsewhere
	}
	return ""
}

// holdsFigures tells whether each figure, version and option of a command of side is in its fiche.
func holdsFigures(side string, f comparedFiche) bool { return sentenceHolds(side, f.Title, f.Text) }

// holdsWords tells whether side is empty, or says what its fiche own does: half of its telling words, as an
// addition of a capture note is held to the note, and nothing that the fiche other alone says.
func holdsWords(side string, own, other comparedFiche) bool {
	said, told := own.Title+"\n"+own.Text, other.Title+"\n"+other.Text
	return side == "" || factcheck.SaidBy(side, said, "") && !factcheck.OfTheOther(side, said, told)
}
