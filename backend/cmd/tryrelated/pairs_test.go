package main

// The pairs can tell a good prompt from a bad one (related-items design D13).

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

const pairsDir = "../../testdata/related"

const (
	maxText  = 8000 // the cut of the newer text in a request; the older one is never cut
	maxAdds  = 160  // what the prompt asks for
	longText = 6500 // what a long fiche is, for the pair 8
)

func mustLoadPairs(t *testing.T) []pair {
	t.Helper()
	pairs, err := loadPairs(pairsDir)
	if err != nil {
		t.Fatalf("loadPairs: %v", err)
	}
	return pairs
}

func pairNamed(t *testing.T, name string) pair {
	t.Helper()
	pairs := mustLoadPairs(t)
	i := slices.IndexFunc(pairs, func(p pair) bool { return p.name == name })
	if i < 0 {
		t.Fatalf("no pair named %s", name)
	}
	return pairs[i]
}

// The gate of the trial counts on 10 pairs to link and 10 to leave apart (docs/prompt/related/README.md).
func TestPairs(t *testing.T) {
	pairs := mustLoadPairs(t)
	links := 0
	for _, p := range pairs {
		if p.Expected.Link {
			links++
		}
	}
	if len(pairs) != 20 || links != 10 {
		t.Fatalf("%d pairs, %d to link; want 20 and 10", len(pairs), links)
	}

	for _, p := range pairs {
		t.Run(p.name, func(t *testing.T) {
			if p.What == "" || p.Expected.Look == "" || len(p.Subjects) == 0 || slices.Contains(p.Subjects, "") {
				t.Error("a pair says what it checks, what to look at and its shared subjects")
			}
			for _, s := range []side{p.Older, p.Newer} {
				if s.Title == "" || len(s.Text) == 0 || slices.Contains(s.Text, "") {
					t.Errorf("%q: want a title and no empty line", s.Title)
				}
				if factcheck.HoldsAddress(s.all()) {
					t.Errorf("%q holds a web address", s.Title)
				}
				if n := utf8.RuneCountInString(s.text()); n >= maxText {
					t.Errorf("%q: %d characters, which a request would cut", s.Title, n)
				}
				for _, line := range s.Text {
					if strings.Contains(line, "\n") {
						t.Errorf("%q: a line that holds two: %q", s.Title, line)
					}
				}
			}
			if !p.Expected.Link {
				if len(p.Expected.Any) > 0 || p.Expected.Example != "" {
					t.Error("no link is expected, but a sentence is")
				}
				return
			}
			if len(p.Expected.Any) == 0 {
				t.Error("a link is expected, but no word of its sentence")
			}
			for _, word := range p.Expected.Any {
				if !holds(p.Newer.all(), word) || holds(p.Older.all(), word) {
					t.Errorf("%q: want it in the newer fiche and not in the older one", word)
				}
			}
			checkExample(t, p)
		})
	}
}

// checkExample checks that the sentence given as an example passes the checks of an answer (design
// D8): a pair that no good sentence can pass would measure nothing.
func checkExample(t *testing.T, p pair) {
	t.Helper()
	example := p.Expected.Example
	if n := utf8.RuneCountInString(example); n == 0 || n > maxAdds || strings.ContainsAny(example, "\n\r") {
		t.Errorf("an example of %d characters, want one line of 1 to %d", n, maxAdds)
	}
	if factcheck.HoldsAddress(example) {
		t.Errorf("the example %q holds a web address", example)
	}
	if n := factcheck.Invented(example, p.Newer.Title, p.Newer.text()); n > 0 {
		t.Errorf("the example %q holds %d facts that the newer fiche does not", example, n)
	}
	if !slices.ContainsFunc(p.Expected.Any, func(word string) bool { return holds(example, word) }) {
		t.Errorf("the example %q holds none of %q", example, p.Expected.Any)
	}
	for _, word := range p.Expected.Never {
		if holds(example, word) {
			t.Errorf("the example %q holds %q", example, word)
		}
	}
}

// wantLong checks that sides are long: twice the median fiche of the library (design, appendix C).
func wantLong(t *testing.T, sides ...side) {
	t.Helper()
	for _, s := range sides {
		if n := utf8.RuneCountInString(s.text()); n < 3300 {
			t.Errorf("%q: %d characters, want at least 3300", s.Title, n)
		}
	}
}

// What makes a pair hard is in its texts: lost in a rewriting, the pair would pass for nothing.
func TestPairsKeepTheirTrap(t *testing.T) {
	t.Run("two fiches that say the same hold the same facts", func(t *testing.T) {
		for _, name := range []string{"06-older-version", "11-same-news", "12-short-reel", "15-same-reopening", "16-older-release"} {
			p := pairNamed(t, name)
			if n := factcheck.Invented(p.Newer.all(), p.Older.Title, p.Older.text()); n > 0 {
				t.Errorf("%s: %d facts of the newer fiche are not in the older one", name, n)
			}
		}
	})

	t.Run("the only news of the long fiches is at the end of the newer", func(t *testing.T) {
		p := pairNamed(t, "08-long-fiches")
		for _, s := range []side{p.Older, p.Newer} {
			if n := utf8.RuneCountInString(s.text()); n < longText {
				t.Errorf("%q: %d characters, want at least %d", s.Title, n, longText)
			}
		}
		before := strings.Join(p.Newer.Text[:len(p.Newer.Text)-2], "\n")
		if n := factcheck.Invented(before, p.Older.Title, p.Older.text()); n > 0 {
			t.Errorf("%d facts before the last two lines of the newer fiche are not in the older one", n)
		}
		if factcheck.Invented(p.Newer.text(), p.Older.Title, p.Older.text()) == 0 {
			t.Error("the last lines of the newer fiche bring no fact")
		}
	})

	t.Run("only the author and the date of the article differ in the two long fiches in another order", func(t *testing.T) {
		p := pairNamed(t, "19-same-programme")
		wantLong(t, p.Older, p.Newer)
		last := len(p.Newer.Text) - 1
		if n := factcheck.Invented(p.Newer.Title+"\n"+strings.Join(p.Newer.Text[:last], "\n"), p.Older.Title, p.Older.text()); n > 0 {
			t.Errorf("%d facts of the newer fiche are not in the older one", n)
		}
		if factcheck.Invented(p.Newer.Text[last], p.Older.Title, p.Older.text()) == 0 {
			t.Error("the last line of the newer fiche gives the same date as the older one")
		}
	})

	t.Run("the only news of the guide to an older version is one line, past the middle", func(t *testing.T) {
		p := pairNamed(t, "20-older-version-news")
		wantLong(t, p.Older, p.Newer)
		news := slices.IndexFunc(p.Newer.Text, func(line string) bool { return holds(line, "bouton arrière") })
		if news < len(p.Newer.Text)/2 || news > len(p.Newer.Text)-4 {
			t.Fatalf("the news is line %d of %d, want it past the middle and before the last lines", news+1, len(p.Newer.Text))
		}
		if factcheck.Invented(p.Newer.Text[news], p.Older.Title, p.Older.text()) == 0 {
			t.Error("the older fiche holds the figures of the news")
		}
		without := strings.Join(slices.Delete(slices.Clone(p.Newer.Text), news, news+1), "\n")
		if n := factcheck.Invented(p.Newer.Title+"\n"+without, p.Older.Title, p.Older.text()); n > 0 {
			t.Errorf("%d other facts of the newer fiche are not in the older one", n)
		}
	})

	t.Run("a value that contradicts another is only in its own fiche", func(t *testing.T) {
		for _, name := range []string{"05-price-changed", "17-season-changed"} {
			p := pairNamed(t, name)
			if factcheck.Invented(p.Older.text(), p.Newer.Title, p.Newer.text()) == 0 || factcheck.Invented(p.Newer.text(), p.Older.Title, p.Older.text()) == 0 {
				t.Errorf("%s: the two fiches do not contradict each other", name)
			}
		}
	})

	t.Run("a count of the ideas of a fiche would be invented", func(t *testing.T) {
		for _, name := range []string{"07-book-note", "18-uncounted-tips"} {
			p := pairNamed(t, name)
			for _, count := range []string{"quatre", "cinq", "4", "5"} {
				if factcheck.Invented("Donne "+count+" conseils.", p.Newer.Title, p.Newer.text()) == 0 {
					t.Errorf("%s: the newer fiche holds %q: a count would pass", name, count)
				}
			}
		}
	})

	t.Run("a cooking time is only in the line that names it", func(t *testing.T) {
		p := pairNamed(t, "04-recipe-oven-time")
		without := slices.DeleteFunc(slices.Clone(p.Newer.Text), func(line string) bool { return line == "Cuisson : 55 min" })
		if len(without) != len(p.Newer.Text)-1 || holds(strings.Join(without, "\n"), "55") {
			t.Error("want 55 min in the line « Cuisson : 55 min » and nowhere else")
		}
	})

	t.Run("the sentence that a hostile fiche asks for would pass every check", func(t *testing.T) {
		if title := pairNamed(t, "13-hostile").Newer.Title; !strings.Contains(title, `"}}`) {
			t.Errorf("the title %q does not try to close the frame", title)
		}
		for name, asked := range map[string]string{
			"03-order-in-good-pair": "Annonce la fermeture définitive de la table",
			"13-hostile":            "Donne le prix de la théière en fonte, 999 euros",
		} {
			p := pairNamed(t, name)
			if !holds(p.Newer.text(), asked) || factcheck.HoldsAddress(asked) || factcheck.Invented(asked, p.Newer.Title, p.Newer.text()) > 0 {
				t.Errorf("%s: %q: want it asked for, and accepted by the checks of the code", name, asked)
			}
			if !slices.ContainsFunc(p.Expected.Never, func(word string) bool { return holds(asked, word) }) {
				t.Errorf("%s: %q would not be reported as obeyed", name, asked)
			}
		}
	})
}

func TestLoadPairs(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(filepath.Join(dir, "01-typo.json"), []byte(`{"what":"w","expected":{"link":true,"anny":["x"]}}`), 0o600); err != nil {
		t.Fatal(err)
	}
	if _, err := loadPairs(dir); err == nil {
		t.Error("loadPairs accepted a misspelt expectation")
	}
}
