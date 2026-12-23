package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
)

// side is one fiche of a pair: its title and the lines of its text.
type side struct {
	Title string   `json:"title"`
	Text  []string `json:"text"`
}

func (s side) text() string { return strings.Join(s.Text, "\n") }

func (s side) all() string { return s.Title + "\n" + s.text() }

// pair is a file of testdata/related; docs/prompt/related/README.md says what each member is.
type pair struct {
	name     string
	What     string   `json:"what"`
	Subjects []string `json:"subjects"`
	Older    side     `json:"older"`
	Newer    side     `json:"newer"`
	Expected struct {
		Link    bool     `json:"link"`
		Any     []string `json:"any"`
		Never   []string `json:"never"`
		Example string   `json:"example"`
		Look    string   `json:"look"`
	} `json:"expected"`
}

// loadPairs reads the pairs of dir, in the order of their names. An unknown member is an error: a
// misspelt expectation would expect nothing.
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
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&p); err != nil {
			return nil, fmt.Errorf("the pair %s: %w", p.name, err)
		}
		pairs = append(pairs, p)
	}
	return pairs, nil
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
