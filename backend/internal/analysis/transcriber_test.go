package analysis

import (
	"math"
	"strings"
	"testing"
	"unicode/utf8"
)

func TestCleanTranscript(t *testing.T) {
	word := strings.Repeat("é", 9) + " "
	for _, c := range []struct{ name, text, want string }{
		{"as it is", "Laisse reposer.\nPuis cuis.", "Laisse reposer.\nPuis cuis."},
		{"trimmed", " \n Bonjour \n", "Bonjour"},
		{"only spaces", " \n\t ", ""},
		{"control characters", "a\x00b\x1b[31mc\r\nd\te\u0085f\x7f", "ab[31mc\nd ef"},
		{"not valid", "caf\xff\xc3é", "café"},
		{"at the limit", strings.Repeat(word, 2000)[:len(strings.Repeat(word, 2000))-1], strings.TrimSpace(strings.Repeat(word, 2000))},
		{"cut after a word", strings.Repeat(word, 1999) + "onze lettres de plus", strings.Repeat(word, 1999) + "onze"},
		{"a word that ends at the limit", strings.Repeat(word, 1999) + "0123456789 suite", strings.Repeat(word, 1999) + "0123456789"},
		{"a single word", strings.Repeat("é", 30_000), strings.Repeat("é", 20_000)},
	} {
		t.Run(c.name, func(t *testing.T) {
			if got := cleanTranscript(c.text); got != c.want || utf8.RuneCountInString(got) > MaxTranscript {
				t.Errorf("%d characters %.40q…, want %d %.40q…", utf8.RuneCountInString(got), got, utf8.RuneCountInString(c.want), c.want)
			}
		})
	}
}

func TestTranscriptionCosts(t *testing.T) {
	for _, c := range []struct{ seconds, highest, real float64 }{
		{0.5, 0.00385, 0.00385 / 60}, {60, 0.00385, 0.00385}, {60.02, 0.0077, 0.00385 * 61 / 60}, {61, 0.0077, 0.00385 * 61 / 60}, {300, 0.01925, 0.01925},
	} {
		if got := highestTranscriptionCost(c.seconds); math.Abs(got-c.highest) > 1e-12 {
			t.Errorf("highest cost of %v s = %v, want %v", c.seconds, got, c.highest)
		}
		if got := transcriptionCost(c.seconds); math.Abs(got-c.real) > 1e-12 {
			t.Errorf("cost of %v s = %v, want %v", c.seconds, got, c.real)
		}
	}
}
