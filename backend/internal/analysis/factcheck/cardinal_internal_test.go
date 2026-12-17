package factcheck

import (
	"strconv"
	"testing"
)

// The numbers a voice says in letters (reel-voice design D9): a text holds the whole number, besides
// the numbers of its words, and never one that joins two quantities.
func TestHoldNumberWords(t *testing.T) {
	t.Parallel()
	for _, c := range []struct {
		text        string
		holds, none []int
	}{
		{"cent quatre-vingts degrés", []int{180, 100, 80}, nil},
		{"cent quatre vingts degrés", []int{180}, nil},
		{"Deux cent vingt grammes", []int{220, 200, 20}, nil},
		{"mille cinq cents", []int{1500}, nil},
		{"trois mille deux cent cinquante", []int{3250}, nil},
		{"cent soixante-dix", []int{170}, nil},
		{"deux cents", []int{200}, nil},
		{"vingt-cinq mille", []int{25_000}, nil},
		{"one hundred and eighty degrees", []int{180}, nil},
		{"two hundred twenty", []int{220}, nil},
		{"fifteen hundred", []int{1500}, nil},
		{"three thousand two hundred fifty", []int{3250}, nil},
		{"cent grammes et vingt minutes", []int{100, 20}, []int{120}},
		{"cent grammes, vingt minutes", []int{100, 20}, []int{120}},
		{"one hundred grams and twenty minutes", []int{100, 20}, []int{120}},
		{"le cent quatre-vingtième", []int{100}, []int{180}}, // an ordinal is no quantity
		{"cinq-six jours", []int{5, 6}, []int{11}},
		{"une demi-heure", []int{1}, []int{30}},
	} {
		held := keys{}
		holdNumberWords(c.text, held)
		for _, n := range c.holds {
			if !held.has(strconv.Itoa(n)) {
				t.Errorf("%q does not hold %d", c.text, n)
			}
		}
		for _, n := range c.none {
			if held.has(strconv.Itoa(n)) {
				t.Errorf("%q holds %d", c.text, n)
			}
		}
	}
}
