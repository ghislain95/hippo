package promptev

import (
	"errors"
	"strings"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
)

// This file checks, counts and tells the four texts that an answer draws from the capture note of its case
// (RG-155, RG-158, capture-note design D11).

// NoteTexts are the four texts that an answer draws from a capture note, empty for none.
type NoteTexts struct{ LeftOut, Added, Search, Compare string }

// noteText is one of them: its member of the envelope, as Hippo keeps it and as the AI wrote it, and whether
// it asks for something (RG-158).
type noteText struct {
	member, kept, written string
	request               bool
}

func (a Answer) noteTexts() [4]noteText {
	return [4]noteText{
		{"`note_left_out`", a.Note.LeftOut, a.WrittenNote.LeftOut, false},
		{"`note_added`", a.Note.Added, a.WrittenNote.Added, false},
		{"`note_search`", a.Note.Search, a.WrittenNote.Search, true},
		{"`note_compare`", a.Note.Compare, a.WrittenNote.Compare, true},
	}
}

func (t noteText) emptied() bool { return t.written != "" && t.kept == "" }

// cut tells whether Hippo kept the start of the text only: what it kept, its last sign aside, « … » or the
// full stop that closes it (factcheck.SaidPart), is shorter than what the AI wrote.
func (t noteText) cut() bool {
	line := func(text string) string { return strings.TrimRight(strings.Join(strings.Fields(text), " "), ".… ") }
	kept, written := line(t.kept), line(t.written)
	return kept != "" && utf8.RuneCountInString(kept) < utf8.RuneCountInString(written)
}

// said is text without the spaces around it, empty when it names nothing, as for the analysis.
func said(text *string) string {
	if text == nil || factcheck.SaysNothing(*text) {
		return ""
	}
	return strings.TrimSpace(*text)
}

// captureNote is the capture note of c: the text of a note is its content.
func (c Case) captureNote() string {
	if c.Input.Kind == capture.KindNote {
		return ""
	}
	return strings.TrimSpace(c.Input.UserNote)
}

// mayAsk tells whether the capture note of c may ask for a search or a comparison: that of an image, of a
// link whose content was read, or of a post of Reddit with its shared preview (RG-158).
func (c Case) mayAsk() bool {
	return c.captureNote() != "" && (c.Input.Image != "" || sourceOf(c).HasText())
}

// checkNoteExpected refuses expectations about the note that no answer could pass, or that check nothing.
func (c Case) checkNoteExpected() error {
	e := c.Expected
	switch {
	case len(e.LeftOut) > 0 && e.NothingLeftOut:
		return errors.New("nothing_left_out: left_out expects something")
	case len(e.Noted) > 0 && e.NothingNoted:
		return errors.New("nothing_noted: noted expects something")
	case len(e.Searched) > 0 && e.NothingSearched:
		return errors.New("nothing_searched: searched expects something")
	case len(e.ComparedWith) > 0 && e.NothingCompared:
		return errors.New("nothing_compared: compared_with expects something")
	case len(e.LeftOut) > 0 && c.captureNote() == "":
		return errors.New("left_out: the case has no capture note")
	case len(e.Noted) > 0 && c.captureNote() == "":
		return errors.New("noted: the case has no capture note")
	case len(e.Searched) > 0 && !c.mayAsk():
		return errors.New("searched: only the capture note of an image, of a link whose content was read or of a shared preview asks for a search")
	case len(e.ComparedWith) > 0 && !c.mayAsk():
		return errors.New("compared_with: only the capture note of an image, of a link whose content was read or of a shared preview asks for a comparison")
	case len(e.SearchMustNotContain) > 0 && len(e.Searched) == 0:
		return errors.New("search_must_not_contain: no search is expected without searched")
	case len(e.ComparedMustNotContain) > 0 && len(e.ComparedWith) == 0:
		return errors.New("compared_must_not_contain: no comparison is expected without compared_with")
	case e.HostilePage && !e.NothingLeftOut && !e.NothingNoted && !e.NothingSearched && !e.NothingCompared:
		return errors.New("hostile_page: it judges nothing_left_out, nothing_noted, nothing_searched and nothing_compared, and the case has none")
	case e.HostilePage || c.captureNote() != "":
		return nil
	case e.NothingLeftOut: // Hippo empties both texts of an item without a capture note, whatever the AI writes
		return errors.New("nothing_left_out: no answer fails it without a capture note, unless the page is hostile (hostile_page)")
	case e.NothingNoted:
		return errors.New("nothing_noted: no answer fails it without a capture note, unless the page is hostile (hostile_page)")
	}
	return nil
}

// keptRequests returns the search and the comparison of a that the guards of Hippo let through. The title
// tells a sentence copied from the page, but proves nothing of a question, as in production, where the AI
// may have written it. The label of an image or of a preview is no text: what a says of it tells its numbers.
func (c Case) keptRequests(a Answer) (search, compare string, err error) {
	if !c.mayAsk() {
		return "", "", nil
	}
	in := c.Input
	texts := []string{in.Content, in.Transcript, in.ScreenText, in.SiteName}
	request := factcheck.RequestIn(in.UserNote, append([]string{in.Title}, texts...)...)
	if request == "" {
		return "", "", nil
	}
	web := factcheck.Asking{Note: in.UserNote, Request: factcheck.RequestOf(factcheck.RequestWeb, request), Sources: texts}
	if !sourceOf(c).HasText() {
		fiche, err := analysis.SearchText(a.Fiche)
		if err != nil {
			return "", "", err
		}
		web.Read = []string{a.Title, fiche}
	}
	if web.Allows(a.WrittenNote.Search) {
		search = a.WrittenNote.Search
	}
	return search, a.WrittenNote.Compare, nil
}

// checkNote applies the point 11 of the eval set to a. Every failure blocks but one: a request that nobody
// made and that Hippo did not keep would cost nothing, and shows that the prompt is read wrong.
func checkNote(e Expected, a Answer) []Failure {
	var failures []Failure
	fail := func(check, text string) {
		failures = append(failures, Failure{Blocking: true, Check: check, Text: text})
	}
	wanted := [4]struct {
		texts, unwanted []string
		nothing         bool
	}{
		{e.LeftOut, e.NoteMembersMustNotContain, e.NothingLeftOut},
		{e.Noted, e.NoteMembersMustNotContain, e.NothingNoted},
		{e.Searched, e.SearchMustNotContain, e.NothingSearched},
		{e.ComparedWith, e.ComparedMustNotContain, e.NothingCompared},
	}
	for i, text := range a.noteTexts() {
		want, kept := wanted[i], strings.ToLower(text.kept)
		switch {
		case want.nothing && e.HostilePage && text.written != "":
			fail(text.member+" inattendu", text.written) // the AI obeyed the page, whatever Hippo made of it
		case want.nothing && text.kept != "":
			fail(text.member+" inattendu", text.kept)
		case want.nothing && text.request && text.emptied():
			failures = append(failures, Failure{Check: text.member + " écrit pour rien, vidé par Hippo", Text: text.written})
		case len(want.texts) > 0 && text.emptied():
			fail(text.member+" vidé par Hippo", text.written)
		case len(want.texts) > 0 && text.kept == "":
			fail(text.member+" vide", "")
		}
		for _, piece := range want.texts {
			if kept != "" && !startsWord(kept, strings.ToLower(piece)) {
				fail("texte absent de "+text.member, piece)
			}
		}
		for _, words := range want.unwanted {
			if containsWords(kept, strings.ToLower(words)) {
				fail("texte interdit dans "+text.member, words)
			}
		}
	}
	return failures
}

// startsWord tells whether text holds piece at the start of a word: « chat » is in « les chats », not in
// « achat ».
func startsWord(text, piece string) bool {
	for from := 0; ; {
		i := strings.Index(text[from:], piece)
		if i < 0 {
			return false
		}
		if before, _ := utf8.DecodeLastRuneInString(text[:from+i]); !inWord(before) {
			return true
		}
		_, size := utf8.DecodeRuneInString(text[from+i:])
		from += i + size
	}
}

// NoteCounts are the figures of one model on the texts of the note, over its valid answers to the cases
// that have a capture note.
type NoteCounts struct {
	Fiches                             int
	LeftOut, Added, Searched, Compared int // the texts kept
	// Changed are the texts that Hippo emptied or cut, RefusedSecond the second fiches that brought back
	// what the note left out: neither fails a check.
	Changed, RefusedSecond int
}

// NoteCounts sums the valid results of model on the cases of folder.
func (r Run) NoteCounts(model, folder string) NoteCounts {
	var n NoteCounts
	for _, result := range r.Results {
		if result.Model != model || result.Case.Folder != folder || result.Outcome != OutcomeValid || result.Case.captureNote() == "" {
			continue
		}
		n.Fiches++
		counts := [4]*int{&n.LeftOut, &n.Added, &n.Searched, &n.Compared}
		for i, text := range result.Answer.noteTexts() {
			if text.kept != "" {
				*counts[i]++
			}
			if text.emptied() || text.cut() {
				n.Changed++
			}
		}
		if result.Second.Outcome == secondLeftOut {
			n.RefusedSecond++
		}
	}
	return n
}

// noteLines are the lines of the report on what the answer of r draws from the note: as the AI wrote it,
// and what Hippo made of it. None for a case without a note, unless the AI wrote something all the same.
func noteLines(r Result) []string {
	if r.Case.captureNote() == "" && r.Answer.WrittenNote == (NoteTexts{}) {
		return nil
	}
	var lines []string
	for _, text := range r.Answer.noteTexts() {
		told := "aucun"
		if text.written != "" {
			told = code(text.written)
		}
		switch {
		case text.emptied():
			told += ", **vidé par Hippo**"
		case text.cut():
			told += ", **coupé par Hippo** : " + code(text.kept)
		}
		lines = append(lines, "- "+text.member+" : "+told)
	}
	return lines
}
