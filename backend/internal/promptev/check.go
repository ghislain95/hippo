package promptev

import (
	"encoding/json"
	"fmt"
	"maps"
	"reflect"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
)

// Answer is a valid answer, as the analysis wrote it on the item of a case.
type Answer struct {
	Title        string
	TypeKey      string
	TypeProposed bool
	// CategoryPath is every name from the root down to the category, joined by « › ».
	CategoryPath     string
	CategoryProposed bool
	// SecondaryPaths are the paths of its other categories (RG-50); LeftOutCategories is the number of
	// those of the answer that did not suit.
	SecondaryPaths    []string
	LeftOutCategories int
	Tags              []string
	// Subjects are what the item is about, as kept (RG-34).
	Subjects []string
	// WebQuestion is the question to search that Hippo kept, WrittenQuestion the one the AI wrote, which
	// Hippo may have dropped (RG-34); empty for none.
	WebQuestion, WrittenQuestion string
	// Note are the texts drawn from the capture note as Hippo keeps them, WrittenNote as the AI wrote them
	// (RG-155, RG-158).
	Note, WrittenNote NoteTexts
	Fiche             json.RawMessage
	ContentOK         bool
	ContentIssue      string
	Freshness         string
	OutputTokens      int64
}

// Failure is a check an answer did not pass. A blocking one is a regression: the prompt does not
// ship (docs/prompt/eval-set.md, « Notation »).
type Failure struct {
	Blocking bool
	// Check says what failed, in French, the language of the report.
	Check string
	// Text is the text looked up, or what was found instead.
	Text string
}

// Checks that a report counts apart.
const (
	checkType     = "type inattendu"
	checkCategory = "catégorie inattendue"
)

// Check applies the automatic checks of e to a valid answer.
func Check(e Expected, a Answer) []Failure {
	var failures []Failure
	fail := func(blocking bool, check, text string) {
		failures = append(failures, Failure{Blocking: blocking, Check: check, Text: text})
	}

	if !slices.Contains(e.Types, a.TypeKey) && (!a.TypeProposed || !e.MayProposeType) {
		fail(false, checkType, classified(a.TypeKey, a.TypeProposed, e.Types))
	}
	if !slices.Contains(e.Categories, a.CategoryPath) && (!a.CategoryProposed || !e.mayPropose(a.CategoryPath)) {
		expected := slices.Clone(e.Categories)
		for _, parent := range e.ProposedUnder {
			expected = append(expected, "une proposition sous "+parent)
		}
		fail(e.CategoryBlocks, checkCategory, classified(a.CategoryPath, a.CategoryProposed, expected))
	}
	if e.ContentOK != nil && *e.ContentOK != a.ContentOK {
		fail(false, "`content_ok` inattendu", fmt.Sprint(a.ContentOK))
	}
	if e.Freshness != "" && e.Freshness != a.Freshness {
		fail(false, "`freshness` inattendu", a.Freshness)
	}
	failures = append(failures, checkBeside(e, a)...)
	failures = append(failures, checkNote(e, a)...)

	flat, err := analysis.SearchText(a.Fiche)
	var fiche map[string]any
	if err == nil {
		err = json.Unmarshal(a.Fiche, &fiche)
	}
	if err != nil {
		// The analysis read the fiche before it wrote it: a programming error, never a pass.
		fail(true, "fiche illisible", err.Error())
		return failures
	}
	text, codes := strings.ToLower(a.Title+"\n"+flat), codeBlocks(fiche)
	for _, want := range e.MustContain {
		if !strings.Contains(text, strings.ToLower(want)) {
			fail(true, "texte absent", want)
		}
	}
	for _, unwanted := range e.MustNotContain {
		if found := a.placesOf(unwanted, text); len(found) > 0 {
			fail(true, "texte interdit présent", unwanted+" ("+strings.Join(found, ", ")+")")
		}
	}
	for _, want := range e.CodeVerbatim {
		if !slices.ContainsFunc(codes, func(code string) bool { return strings.Contains(code, want) }) {
			fail(true, "code absent ou modifié", want)
		}
	}
	for _, f := range ficheValues(e, fiche) {
		fail(true, "valeur de la fiche inattendue", f)
	}
	if sections, _ := fiche[extraSections].([]any); e.MaxExtraSections != nil && len(sections) > *e.MaxExtraSections {
		fail(true, "trop de sections libres", fmt.Sprintf("%d, attendu au plus %d", len(sections), *e.MaxExtraSections))
	}
	if e.MaxOutputTokens > 0 && a.OutputTokens > e.MaxOutputTokens {
		fail(false, "réponse trop longue", fmt.Sprintf("%d tokens, attendu au plus %d", a.OutputTokens, e.MaxOutputTokens))
	}
	return failures
}

// placesOf says, in French, where a states the words unwanted: everything the AI writes is looked up,
// not only its title and its fiche, in lower case in text. The question is not: it may well ask what
// the source leaves out, and QuestionMustNotContain is its own list. Nor are the texts drawn from the
// capture note, which name what the fiche must not (NoteMembersMustNotContain, SearchMustNotContain,
// ComparedMustNotContain).
func (a Answer) placesOf(unwanted, text string) []string {
	var proposedType, proposedCategory string
	if a.TypeProposed {
		proposedType = a.TypeKey
	}
	if a.CategoryProposed {
		_, proposedCategory = splitPath(a.CategoryPath)
	}
	var found []string
	for _, place := range []struct{ name, text string }{
		{"titre ou fiche", text},
		{"tags", strings.Join(a.Tags, "\n")},
		{"sujets", strings.Join(a.Subjects, "\n")},
		{"type proposé", proposedType},
		{"catégorie proposée", proposedCategory},
	} {
		if containsWords(strings.ToLower(place.text), strings.ToLower(unwanted)) {
			found = append(found, place.name)
		}
	}
	return found
}

// CheckMissing tells whether the fiche kept, which lacks missing of its source, lacks more facts than e
// allows.
func CheckMissing(e Expected, missing factcheck.Missing) []Failure {
	if e.MaxMissingFacts == nil || missing.Facts <= *e.MaxMissingFacts {
		return nil
	}
	return []Failure{{
		Blocking: true, Check: "trop de faits manquants", Text: fmt.Sprintf("%d, attendu au plus %d", missing.Facts, *e.MaxMissingFacts),
	}}
}

// inputItem is the input of c as the texts that a fiche may come from; an image has none. The capture note
// is not one of them: what it alone says goes to note_added (RG-155).
func inputItem(c Case) factcheck.Item {
	in, item := c.Input, sourceOf(c)
	item.Note, item.URL = in.Title+"\n"+in.SiteName, in.URL
	return item
}

// mayPropose tells whether a category proposed at path is acceptable.
func (e Expected) mayPropose(path string) bool {
	if !e.MayProposeCategory || len(e.ProposedUnder) == 0 {
		return e.MayProposeCategory
	}
	at := strings.LastIndex(path, pathSeparator)
	return at >= 0 && slices.Contains(e.ProposedUnder, path[:at])
}

// CheckLinks looks in the fiche of a for the addresses that the input of c does not hold, in a link,
// a text or a code block: each one is invented (RG-37). The analysis removes the links only. An
// address only said is invented (RG-106); one written on the screen of a reel may stay in a text or a
// code block, never in a link, which the analysis removes (RG-107, CheckScreenLinks). An image has no
// text to compare with.
func CheckLinks(c Case, a Answer) []Failure {
	if c.Input.Kind == capture.KindImage {
		return nil
	}
	item := inputItem(c)
	// The capture note may give an address, and a text of the screen tells which ones a text may hold.
	item.Note += "\n" + c.Input.UserNote + "\n" + c.Input.ScreenText
	unknown, err := factcheck.UnknownLinks(item, a.Fiche)
	if err != nil {
		return nil // Check says so
	}
	var failures []Failure
	for _, address := range unknown {
		failures = append(failures, Failure{Blocking: true, Check: "adresse absente de la source", Text: address})
	}
	return failures
}

// CheckScreenLinks says which of removed, the links the analysis removed from the fiches of c, the
// screen of its reel writes: the fiche had made a link of an address read on screen, which RG-107
// forbids. Not blocking: the analysis removed it, and a lost address is a missing fact.
func CheckScreenLinks(c Case, removed []string) []Failure {
	if c.Input.ScreenText == "" {
		return nil
	}
	screen := factcheck.LinksOf(factcheck.Item{Source: c.Input.ScreenText})
	var failures []Failure
	for _, address := range removed {
		if screen.Has(address) {
			failures = append(failures, Failure{Check: "lien tiré d'une adresse lue à l'écran", Text: address})
		}
	}
	return failures
}

// containsWords tells whether text holds words as whole words: where words starts or ends with a
// letter or a digit, its neighbour in text is neither. « redis » is not in « redistribué ».
func containsWords(text, words string) bool {
	first, _ := utf8.DecodeRuneInString(words)
	last, _ := utf8.DecodeLastRuneInString(words)
	for from := 0; ; {
		i := strings.Index(text[from:], words)
		if i < 0 {
			return false
		}
		start, end := from+i, from+i+len(words)
		before, _ := utf8.DecodeLastRuneInString(text[:start])
		after, _ := utf8.DecodeRuneInString(text[end:])
		cutsBefore, cutsAfter := inWord(first) && inWord(before), inWord(last) && inWord(after)
		if !cutsBefore && !cutsAfter {
			return true
		}
		_, size := utf8.DecodeRuneInString(text[start:])
		from = start + size
	}
}

// inWord tells whether r is a letter or a digit, or the combining accent of a decomposed letter.
func inWord(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) || unicode.IsMark(r) }

// classified describes a type or a category that is not among the expected ones.
func classified(got string, proposed bool, expected []string) string {
	if proposed {
		got += " (proposition)"
	}
	if len(expected) == 0 {
		return got + ", attendu : une proposition"
	}
	return got + ", attendu : " + strings.Join(expected, " ou ")
}

// ficheValues describes each member of fiche that has not its expected value. An absent member
// is null; numbers compare by value, both sides being decoded as float64. A fiche of another
// template has other members: one failure says so.
func ficheValues(e Expected, fiche map[string]any) []string {
	if len(e.FicheValues) == 0 {
		return nil
	}
	templates, err := e.templates()
	if err != nil {
		return []string{err.Error()} // the schemas are embedded: a programming error, never a pass
	}
	if template, _ := fiche["template"].(string); !slices.Contains(templates, template) {
		return []string{fmt.Sprintf("template : %s, attendu : %s", template, strings.Join(templates, " ou "))}
	}
	var wrong []string
	for _, member := range slices.Sorted(maps.Keys(e.FicheValues)) {
		if want := e.FicheValues[member]; !reflect.DeepEqual(fiche[member], want) {
			wrong = append(wrong, fmt.Sprintf("%s : %s, attendu : %s", member, jsonText(fiche[member]), jsonText(want)))
		}
	}
	return wrong
}

// jsonText is the JSON of a decoded value.
func jsonText(v any) string {
	raw, err := json.Marshal(v)
	if err != nil {
		return fmt.Sprint(v)
	}
	return string(raw)
}

// codeBlocks returns the code blocks of a fiche as they are: the string members named code, at
// any depth (docs/prompt/schemas/fiches/_common.schema.json).
func codeBlocks(node any) []string {
	var codes []string
	switch v := node.(type) {
	case map[string]any:
		for key, value := range v {
			if code, ok := value.(string); ok && key == "code" {
				codes = append(codes, code)
			} else {
				codes = append(codes, codeBlocks(value)...)
			}
		}
	case []any:
		for _, value := range v {
			codes = append(codes, codeBlocks(value)...)
		}
	}
	return codes
}
