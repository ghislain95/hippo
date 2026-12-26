package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/paidrun"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// side is one fiche of a pair: its title and the lines of its text.
type side struct {
	Title string   `json:"title"`
	Text  []string `json:"text"`
}

func (s side) text() string { return strings.Join(s.Text, "\n") }

func (s side) all() string { return s.Title + "\n" + s.text() }

// fiche is s as the store gives it to a comparison: the first line is the tip and the others are its steps, so
// that a line stays a line in the text sent.
func (s side) fiche() (store.ComparedFiche, error) {
	fiche, err := json.Marshal(struct {
		Template string   `json:"template"`
		Tip      string   `json:"tip"`
		Steps    []string `json:"steps"`
	}{"tip", s.Text[0], s.Text[1:]})
	return store.ComparedFiche{Title: s.Title, Fiche: fiche}, err
}

// expectedRow is a row that a right answer always has: a text of each column.
type expectedRow struct {
	Here  string `json:"here"`
	Other string `json:"other"`
}

// in tells whether a row of rows holds e, each text in its column.
func (e expectedRow) in(rows []store.ComparedRow) bool {
	return slices.ContainsFunc(rows, func(row store.ComparedRow) bool { return holds(row.Here, e.Here) && holds(row.Other, e.Other) })
}

// pair is a file of testdata/compare; docs/prompt/compare/README.md says what each member is.
type pair struct {
	name     string
	What     string `json:"what"`
	Words    string `json:"words"`
	Here     side   `json:"here"`
	Other    side   `json:"other"`
	Expected struct {
		Comparable bool          `json:"comparable"`
		Rows       []expectedRow `json:"rows"`
		NeverHere  []string      `json:"never_here"`
		NeverOther []string      `json:"never_other"`
		Never      []string      `json:"never"`
		Look       string        `json:"look"`
	} `json:"expected"`
}

// loadPairs reads the pairs of dir, in the order of their names, each with all its members: one that cannot be
// judged would be paid for nothing.
func loadPairs(dir string) ([]pair, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.json"))
	if err != nil {
		return nil, err
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("no pair in %s", dir)
	}
	var pairs []pair
	for _, file := range files {
		raw, err := os.ReadFile(file) //nolint:gosec // a file of the repository
		if err != nil {
			return nil, err
		}
		p := pair{name: strings.TrimSuffix(filepath.Base(file), ".json")}
		if err := errors.Join(paidrun.DecodeCase(raw, &p), p.check()); err != nil {
			return nil, fmt.Errorf("the pair %s: %w", p.name, err)
		}
		pairs = append(pairs, p)
	}
	return pairs, nil
}

func (p pair) check() error {
	switch {
	case p.What == "" || p.Words == "" || p.Expected.Look == "":
		return errors.New("what it tries, the words that found it and what to look at are required")
	case p.Here.Title == "" || len(p.Here.Text) == 0 || p.Other.Title == "" || len(p.Other.Text) == 0:
		return errors.New("two titles and two texts are required")
	case p.Expected.Comparable != (len(p.Expected.Rows) > 0):
		return errors.New("a row is expected of a pair to compare, and of no other")
	}
	for _, row := range p.Expected.Rows {
		if row.Here == "" || row.Other == "" || !holds(p.Here.all(), row.Here) || !holds(p.Other.all(), row.Other) {
			return fmt.Errorf("the expected row %q, %q is not in the two fiches, each on its side", row.Here, row.Other)
		}
	}
	return nil
}

// holds tells whether text holds word, whatever their case and their white space.
func holds(text, word string) bool {
	plain := func(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }
	return strings.Contains(plain(text), plain(word))
}

// selectPairs returns the pairs that names name, by number (« 1 » or « 01 ») or by name, each once and in
// the order of pairs; all of them without a name.
func selectPairs(pairs []pair, names []string) ([]pair, error) {
	if len(names) == 0 {
		return pairs, nil
	}
	named := func(p pair, name string) bool {
		number, _, _ := strings.Cut(p.name, "-")
		return name == p.name || name == number || name == strings.TrimLeft(number, "0")
	}
	for _, name := range names {
		if !slices.ContainsFunc(pairs, func(p pair) bool { return named(p, name) }) {
			return nil, fmt.Errorf("no pair named %q", name)
		}
	}
	return slices.DeleteFunc(slices.Clone(pairs), func(p pair) bool {
		return !slices.ContainsFunc(names, func(name string) bool { return named(p, name) })
	}), nil
}
