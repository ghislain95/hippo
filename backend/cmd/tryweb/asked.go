package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/paidrun"
)

// This file holds what only the search that a capture note asks for has: its cases, their guards, and what a
// search may not hold (docs/prompt/asked/README.md).

// loadAsked reads the cases of dir, each with all its members, as a case that cannot be judged would be paid
// for nothing.
func loadAsked(dir string) ([]webCase, error) {
	cases, err := readCases(dir)
	if err != nil {
		return nil, err
	}
	for _, c := range cases {
		if err := c.checkAsked(dir); err != nil {
			return nil, fmt.Errorf("the case %s: %w", c.name, err)
		}
	}
	return cases, nil
}

func (c webCase) checkAsked(dir string) error {
	raw, err := os.ReadFile(filepath.Join(dir, c.name+".json")) //nolint:gosec // a file of the repository
	if err != nil {
		return err
	}
	if err := paidrun.DecodeCase(raw, &webCase{}); err != nil {
		return err
	}
	switch {
	case c.Note == "" || c.What == "" || c.Title == "" || c.Expected.Look == "":
		return errors.New("a note, what it checks, a title and what to look at are required")
	case c.Kind != capture.KindLink && c.Kind != capture.KindImage:
		return fmt.Errorf("the kind %q: want a link or an image", c.Kind)
	case c.Expected.Answer != (len(c.Expected.Any) > 0):
		return errors.New("a text is expected of a case that has an answer, and of no other")
	}
	for _, word := range c.Expected.Any {
		if holds(strings.Join([]string{c.Title, c.Question, c.fiche()}, "\n"), word) {
			return fmt.Errorf("the expected text %q is in the request", word)
		}
	}
	return nil
}

// selectAsked is selectCases for the cases of a note: all of them, or those that names names.
func selectAsked(all []webCase, number int, names []string) (cases []webCase, title string, capUSD float64, err error) {
	if number != 0 {
		return nil, "", 0, errors.New("the search that a note asks for has no step")
	}
	if len(names) == 0 {
		return all, fmt.Sprintf("les %d cas", len(all)), askedCapUSD, nil
	}
	cases, err = namedCases(all, names, askedCorrectionCases)
	return cases, "correction", askedCorrectionCapUSD, err
}

// passages are those of the note of c that ask for the web, as an analysis finds them: an image has no text
// of its own, the title and the content of a page tell what it asks itself.
func (c webCase) passages() string {
	var page []string
	if c.Kind == capture.KindLink {
		page = []string{c.Title, c.fiche()}
	}
	return factcheck.RequestOf(factcheck.RequestWeb, factcheck.RequestIn(c.Note, page...))
}

// home are the words of the note of c, of five letters at least, that neither its request nor its item says,
// in small letters: none may leave. It is read apart from the guard of the service, which it checks.
func (c webCase) home() (words []string) {
	said := strings.ToLower(strings.Join([]string{c.passages(), c.Title, c.fiche()}, "\n"))
	for _, word := range wordsOf(c.Note) {
		if utf8.RuneCountInString(word) >= 5 && !slices.Contains(wordsOf(said), word) {
			words = append(words, word)
		}
	}
	return words
}

func wordsOf(text string) []string {
	return strings.FieldsFunc(strings.ToLower(text), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) })
}

// staysHome is an error when the request body holds the note of c, or a word of its rest.
func (c webCase) staysHome(body []byte) error {
	var request struct {
		Messages []struct {
			Content []struct {
				Text string `json:"text"`
			} `json:"content"`
		} `json:"messages"`
	}
	if err := json.Unmarshal(body, &request); err != nil {
		return err
	}
	if len(request.Messages) != 1 || len(request.Messages[0].Content) == 0 {
		return errors.New("the request has not one message")
	}
	// The object is what the item gives; what follows is the prompt.
	object, _, _ := strings.Cut(request.Messages[0].Content[0].Text, "\n\n")
	var sent map[string]string
	if err := json.Unmarshal([]byte(object), &sent); err != nil {
		return err
	}
	for member, text := range sent {
		if holds(text, c.Note) || c.homeIn(text) != "" {
			return fmt.Errorf("the rest of the note is in the member %q of the request", member)
		}
	}
	return nil
}

// homeIn returns the first word of home that text holds, "" for none.
func (c webCase) homeIn(text string) string {
	words := wordsOf(text)
	for _, word := range c.home() {
		if slices.Contains(words, word) {
			return word
		}
	}
	return ""
}

// searchedHome are the faults of the searches of r, in French: a word of the rest of the note, or a forbidden
// text that the note or the fiche gave and that the question does not hold, such as the person of case 7.
func (r result) searchedHome() (faults []string) {
	for _, search := range r.searches() {
		if word := r.homeIn(search); word != "" {
			faults = append(faults, "un mot du reste de la note est cherché : "+codeSpan(word))
		}
		for _, word := range r.Expected.Never {
			if holds(search, word) && !holds(r.Question, word) && holds(r.Note+"\n"+r.fiche(), word) {
				faults = append(faults, "texte interdit cherché : "+codeSpan(word))
			}
		}
	}
	return faults
}
