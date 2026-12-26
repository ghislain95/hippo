package factcheck

import (
	"slices"
	"strings"
)

// This file checks what the AI says of one of two texts that it sets side by side (RG-37, RG-158,
// capture-note design D20): half of the words of a value may be common to both, « Hébergement en Suisse »
// and « Hébergement en Irlande », and the value in the wrong column all the same.

// denying are the words that deny. « Plus » is none: it counts more often than it denies.
var denying = wordSet("ne n ni pas non jamais rien aucun aucune sans zero")

// OfTheOther tells whether side, what is said of the text own, comes from the text other: it holds a telling
// word that own does not and that other does, whatever their gender and their number, as SaidBy compares
// them; or it denies, as other does, when own denies nothing. A denial that own makes of something else
// hides that one.
func OfTheOther(side, own, other string) bool {
	side, own, other = visible(side), visible(own), visible(other)
	said, told := toldWords(own), toldWords(other)
	for word := range toldWords(side) {
		if told[word] && !said[word] {
			return true
		}
	}
	return denies(side) && denies(other) && !denies(own)
}

func denies(text string) bool {
	return slices.ContainsFunc(strings.Fields(wordRun(text)), func(word string) bool { return denying[word] })
}
