package analysis

import (
	"regexp"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file tells the language of a line found on the web by its usual small words (web-supplement design
// D8, point 1). A line that has none may be in any language.

var (
	frenchWords = strings.Fields("le la les un une des du de est sont et en au aux dans pour par avec sur sous qui que il elle ils elles " +
		"ce cette ces son sa ses leur leurs ne pas ou mais sans chez entre vers selon")
	// elisions are what stands before the apostrophe of a French word. In English, a small word may.
	elisions = strings.Fields("c d j l m n s t qu jusqu lorsqu")
	// foreignWords are those of English, then of German, Spanish, Italian and Dutch, that are neither a
	// French word (« an », « as », « on ») nor a part of a name (« van der », « del »).
	foreignWords = strings.Fields("the is are of and to for by with from in it its this that these was were be been has have had you your our they their not will at which when " +
		"und ist nicht für wird oder eine auf los para una por está más pero che gli è het een niet voor")
)

var (
	// smallWord is a word, whole: neither the « in » of plug-in nor the « it » of dorvik.it is one.
	smallWord = regexp.MustCompile(`[\p{L}\d]+(?:[.'’\-][\p{L}\d]+)*`)
	// quotation is what a sentence quotes, a title for instance.
	quotation = regexp.MustCompile(`«[^»]*»|“[^”]*”|"[^"]*"`)
	// sentenceEnd stands between two sentences.
	sentenceEnd = regexp.MustCompile(`[.!?…](?:[\s\p{Zs}]*[»”")])*[\s\p{Zs}]+`)
)

// isFrench tells whether text holds more small words of French than of another language.
func isFrench(text string) bool {
	french, foreign := smallWords(unquoted(text))
	return french > foreign
}

// isForeign tells whether a sentence of text holds more small words of another language than of French.
func isForeign(text string) bool {
	return slices.ContainsFunc(sentenceEnd.Split(unquoted(text), -1), func(sentence string) bool {
		french, foreign := smallWords(sentence)
		return foreign > french
	})
}

// unquoted is text without its quotations, or as it is when it says nothing beside them.
func unquoted(text string) string {
	if rest := quotation.ReplaceAllString(text, " "); saysSomething(rest) {
		return rest
	}
	return text
}

// smallWords counts the small words of text. A word with an accent of French counts for one, and a foreign
// one does not when a capital makes it a part of a name, such as The or IT, unless it starts text.
func smallWords(text string) (french, foreign int) {
	for i, written := range smallWord.FindAllString(naming.NFC(text), -1) {
		word := strings.ToLower(written)
		if at := strings.IndexAny(word, "'’"); at > 0 {
			_, size := utf8.DecodeRuneInString(word[at:])
			if slices.Contains(elisions, word[:at]) {
				french++
				word = word[at+size:]
			} else {
				word = word[:at]
			}
		}
		first, size := utf8.DecodeRuneInString(written)
		named := unicode.IsUpper(first) && (i > 0 || strings.ContainsFunc(written[size:], unicode.IsUpper))
		switch {
		case slices.Contains(foreignWords, word):
			if !named {
				foreign++
			}
		case slices.Contains(frenchWords, word), !named && strings.ContainsAny(word, "àâçèéêëîïôùûœ"):
			french++
		}
	}
	return french, foreign
}
