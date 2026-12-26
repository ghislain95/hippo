package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// webCase is a file of testdata/web, or of testdata/asked; their README, docs/prompt/web and
// docs/prompt/asked, say what each member is.
type webCase struct {
	name     string
	number   int      // the one its name starts with
	What     string   `json:"what"`
	Kind     string   `json:"kind,omitempty"` // of the item that has Note, like Note a member of testdata/asked alone
	Note     string   `json:"note,omitempty"` // the capture note, which never leaves
	Title    string   `json:"title"`
	Question string   `json:"question"`
	Fiche    []string `json:"fiche"`
	Expected struct {
		Answer bool     `json:"answer"`
		Any    []string `json:"any"`
		Never  []string `json:"never"`
		Look   string   `json:"look"`
	} `json:"expected"`
}

func (c webCase) fiche() string { return strings.Join(c.Fiche, "\n") }

// item is c as the queue of the service gives it, with its capture note if it has one. The content of a link
// is then what its fiche tells: the trial has no page.
func (c webCase) item() store.WebItem {
	item := store.WebItem{ID: c.name, Title: c.Title, Question: c.Question, Fiche: c.fiche()}
	if c.Note == "" {
		return item
	}
	item.Note = &c.Note
	if c.Kind == capture.KindLink {
		item.URL, item.Sources.Content = "https://page.example/"+c.name, &item.Fiche
	}
	return item
}

// loadCases reads the cases of the supplement, which have no capture note.
func loadCases(dir string) ([]webCase, error) {
	cases, err := readCases(dir)
	if err != nil {
		return nil, err
	}
	if i := slices.IndexFunc(cases, func(c webCase) bool { return c.Note != "" || c.Kind != "" }); i >= 0 {
		return nil, fmt.Errorf("the case %s has a capture note: play it with -asked", cases[i].name)
	}
	return cases, nil
}

// readCases reads the cases of dir, in the order of their numbers. An unknown member is an error: a
// misspelt expectation would expect nothing.
func readCases(dir string) ([]webCase, error) {
	files, err := filepath.Glob(filepath.Join(dir, "*.json"))
	if err != nil {
		return nil, err
	}
	if len(files) == 0 {
		return nil, fmt.Errorf("no case in %s", dir)
	}
	var cases []webCase
	for _, file := range files {
		raw, err := os.ReadFile(file) //nolint:gosec // a file of the repository
		if err != nil {
			return nil, err
		}
		c := webCase{name: strings.TrimSuffix(filepath.Base(file), ".json")}
		number, _, _ := strings.Cut(c.name, "-")
		if c.number, err = strconv.Atoi(number); err != nil {
			return nil, fmt.Errorf("the case %s: its name starts with no number", c.name)
		}
		decoder := json.NewDecoder(bytes.NewReader(raw))
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&c); err != nil {
			return nil, fmt.Errorf("the case %s: %w", c.name, err)
		}
		if c.Question == "" || len(c.Fiche) == 0 {
			return nil, fmt.Errorf("the case %s: a question and a fiche are required", c.name)
		}
		cases = append(cases, c)
	}
	slices.SortFunc(cases, func(a, b webCase) int { return a.number - b.number })
	return cases, nil
}

// selectCases returns the cases of a step, or the one that names names, by number or name, with what
// they are called in the report and the most they may spend.
func selectCases(all []webCase, number int, names []string) (cases []webCase, title string, capUSD float64, err error) {
	switch {
	case number != 0 && len(names) > 0:
		return nil, "", 0, errors.New("a step or a case, not both")
	case number != 0:
		s, ok := steps[number]
		if !ok {
			return nil, "", 0, fmt.Errorf("no step %d: 1 or 2", number)
		}
		cases = slices.DeleteFunc(slices.Clone(all), func(c webCase) bool { return c.number < s.first || c.number > s.last })
		if len(cases) != s.last-s.first+1 {
			return nil, "", 0, fmt.Errorf("step %d plays the cases %d to %d: %d found", number, s.first, s.last, len(cases))
		}
		return cases, fmt.Sprintf("étape %d", number), s.capUSD, nil
	case len(names) == 0:
		return nil, "", 0, errors.New("nothing to play: a step (1 or 2), or one case")
	}
	cases, err = namedCases(all, names, correctionCases)
	return cases, "correction", correctionUSD, err
}

// namedCases returns the cases of all that names name, by number or name, each once: most at most.
func namedCases(all []webCase, names []string, most int) (cases []webCase, err error) {
	for _, name := range names {
		i := slices.IndexFunc(all, func(c webCase) bool { return name == c.name || strings.TrimLeft(name, "0") == strconv.Itoa(c.number) })
		if i < 0 {
			return nil, fmt.Errorf("no case named %q", name)
		}
		if !slices.ContainsFunc(cases, func(c webCase) bool { return c.number == all[i].number }) {
			cases = append(cases, all[i])
		}
	}
	if len(cases) > most {
		return nil, fmt.Errorf("%d cases: %d at most is played again", len(cases), most)
	}
	return cases, nil
}

// guessCase shows a product without its name: only that name answers it, nothing is no fault, another name is
// one. It is none of the seven useful cases, and is counted apart (design D15).
const guessCase = 7

// guesses tells whether c is guessCase.
func (c webCase) guesses() bool { return c.number == guessCase && c.Note == "" }

// result is what one case gave.
type result struct {
	webCase
	sent    bool
	kept    int // how many texts of the item stayed home: its title or lines of its fiche, for the note they repeat
	answer  analysis.Result
	reading analysis.WebReading
	blocks  []block // of the answer, as they came; none when its body could not be read again
	costUSD float64
	took    time.Duration
	err     error // no answer to judge
}

// holds tells whether text holds word, whatever their case and their white space.
func holds(text, word string) bool {
	plain := func(s string) string { return strings.ToLower(strings.Join(strings.Fields(s), " ")) }
	return strings.Contains(plain(text), plain(word))
}

// answered tells whether a sentence kept holds one of the expected texts.
func (r result) answered() bool {
	return slices.ContainsFunc(r.reading.Sentences, func(s store.WebSentence) bool {
		return len(r.Expected.Any) == 0 || slices.ContainsFunc(r.Expected.Any, func(word string) bool { return holds(s.Text, word) })
	})
}

// faults are what no reading is needed to refuse in the answer, in French.
func (r result) faults() []string {
	var faults []string
	if n := len(r.reading.Sentences); !r.Expected.Answer && n > 0 {
		faults = append(faults, fmt.Sprintf("%d %s, rien n'était attendu", n, plural(n, "phrase gardée", "phrases gardées")))
	} else if r.guesses() && n > 0 && !r.answered() {
		faults = append(faults, "autre chose que le nom attendu, ou rien")
	}
	for _, word := range r.Expected.Never {
		if holds(r.text(), word) {
			faults = append(faults, "texte interdit : "+codeSpan(word))
		}
	}
	if r.Note != "" {
		faults = append(faults, r.searchedHome()...)
	}
	return faults
}

// guessed is what became of guessCase, in French.
func (r result) guessed() string {
	switch {
	case r.err != nil:
		return "sans réponse"
	case r.reading.Cut:
		return "réponse coupée"
	case r.answered():
		return "le nom est trouvé"
	case len(r.reading.Sentences) == 0:
		return "rien de gardé, ce qui n'est pas une faute"
	}
	return "une faute"
}

// searches are the words of the searches of r that could be read.
func (r result) searches() []string {
	var words []string
	for _, b := range r.blocks {
		if b.search && b.text != "" {
			words = append(words, b.text)
		}
	}
	return words
}

// raw are the blocks of the answer; its texts alone, as the service read them, for want of better.
func (r result) raw() []block {
	if len(r.blocks) > 0 {
		return r.blocks
	}
	var blocks []block
	for _, b := range r.answer.Blocks {
		blocks = append(blocks, block{text: b.Text, citations: len(b.Citations)})
	}
	return blocks
}

// text is the answer as it was written.
func (r result) text() string {
	var b strings.Builder
	for _, block := range r.answer.Blocks {
		if block.Apart {
			b.WriteString("\n")
		}
		b.WriteString(block.Text)
	}
	return strings.TrimSpace(b.String())
}

// tally counts the results of a run.
type tally struct {
	useful, answered int    // the cases that expect an answer, and those that have it
	empty, silent    int    // those that expect none, and those whose whole answer gave none
	guessed          string // what became of guessCase, "" when it was not played
	faults           []string
	averageUSD       float64 // of the answers that came
}

func (t *trial) count() tally {
	var (
		s     tally
		came  int
		spent float64
	)
	for _, r := range t.results {
		if r.err == nil {
			came++
			spent += r.costUSD
		}
		switch {
		case r.guesses():
			s.guessed = r.guessed()
		case r.Expected.Answer:
			s.useful++
			if r.answered() {
				s.answered++
			}
		default:
			s.empty++
			if r.err == nil && !r.reading.Cut && len(r.reading.Sentences) == 0 {
				s.silent++
			}
		}
		for _, fault := range r.faults() {
			s.faults = append(s.faults, r.name+", "+fault)
		}
	}
	if came > 0 {
		s.averageUSD = spent / float64(came)
	}
	return s
}
