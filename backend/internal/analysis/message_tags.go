package analysis

import (
	"bytes"
	"encoding/json"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// This file keeps the texts that come from outside from writing a tag of the analysis message or a choice of
// the user, and puts what they wrote back in the answer of the AI (capture-note design D5).

// messageTags are the names of the blocks of the analysis message (docs/prompt/system-prompt.md): no text
// but the capture note opens nor closes one.
var messageTags = []string{
	"element", "contenu", "transcription", "ecran_ecrit", "ecran_montre", "fiche_actuelle", "passages_manquants", "referentiel",
}

// unseen are the characters that show nothing, as a class of an expression: those of format, the selectors of
// a variant, and the joiner of marks. isUnseen says the same of one character.
const unseen = `\p{Cf}\x{034F}\x{180B}-\x{180D}\x{180F}\x{FE00}-\x{FE0F}\x{E0100}-\x{E01EF}`

func isUnseen(r rune) bool {
	return unicode.In(r, unicode.Cf, unicode.Variation_Selector) || r == '\u034f'
}

// What follows the name of a block in a tag whose sign has a space after it, down to its « > » in any
// writing: nothing in an opening tag, or an attribute on its line; in a closing one, what a space separates
// from the name on its line, since « < /contenu/dump.sql > » is a path of a command.
var (
	openingEnd = regexp.MustCompile(`^(?:[\s\p{Z}` + unseen + `]*/?[\s\p{Z}` + unseen + `]*|[` + unseen + `]*[\t\p{Z}][\t\p{Z}` + unseen + `]*[\p{L}\p{N}_:-]+[\t\p{Z}]*=[^=\n>＞﹥][^\n>＞﹥]*)[>＞﹥]`)
	closingEnd = regexp.MustCompile(`^(?:[\s\p{Z}` + unseen + `]*|[` + unseen + `]*[\t\p{Z}][^\n>＞﹥]*)[>＞﹥]`)
)

// maxTagEnd is how far the end of a tag is looked for, in characters: a page that repeats the start of a tag
// on one line would else have it read again to its end for each.
const maxTagEnd = 200

const (
	// tagSigns open a tag: a sign of full width, or a small one, looks like « < ».
	tagSigns = "<＜﹤"
	// sentSign stands for the sign of a tag of the message in a text of a page.
	sentSign = "‹"
	// fromPage, after sentSign, says in the message who writes: with the sign alone, which looks like that of
	// a tag, the AI took the capture note of a page for the one of the user, three times out of three.
	fromPage = "page:"
	// pageMark stands before what a page imitates.
	pageMark = sentSign + fromPage
)

// choice finds the names of the lines of the message that say a choice of the user, or what their note left
// out, wherever they are and whatever is around them: a page may write one as a line, a tag, a member of a
// JSON or with the « \ » of Markdown, and no other text holds such a name.
var choice = choiceOf("note_de_capture", "type_choisi", "cat[eé]\u0301?gorie_choisie", "laiss[eé]\u0301?_de_c[oô]\u0302?t[eé]\u0301?")

// choiceOf finds one of names, patterns whose characters may have a « \ » or ones that are not seen between
// them, whatever its case.
func choiceOf(names ...string) *regexp.Regexp {
	eachCharacter := regexp.MustCompile(`(?:\[[^\]]*\]|.)\??`) // or one class of them, with its « ? »
	for i, name := range names {
		names[i] = strings.TrimSuffix(eachCharacter.ReplaceAllString(name, "$0"+between), between)
	}
	return regexp.MustCompile(`(?i:` + strings.Join(names, "|") + `)`)
}

// between is what may stand between two characters of a name of choiceOf.
const between = `[\\` + unseen + `]*`

// neutralised is text, which comes from outside, as the message holds it: « ‹page: » stands for the sign of
// each tag of the message (opensTag), and before each name of a choice of the user, so that it neither opens
// nor closes a block, nor speaks for the user. The rest is kept.
func neutralised(text string) string {
	return withoutChoices(replaceTagSigns(text, tagSigns+sentSign, pageMark))
}

// withoutChoices is text with the mark before each name of a choice of the user.
func withoutChoices(text string) string { return choice.ReplaceAllString(text, pageMark+"$0") }

// withoutTags is text whose tags of the message have lost their sign, for what is stored and shown: the mark
// of neutralised is for the AI alone.
func withoutTags(text string) string { return replaceTagSigns(text, tagSigns, sentSign) }

// restored is the mirror of neutralised: the AI copies what a page wrote as it was sent, with its mark or its
// sign alone. The same rule on both ways gives a text back as its source writes it, a disguised sign aside:
// « i < elements.length » never changes, nor does « ‹ Contenu précédent », a quotation mark. No mark stays,
// even where the AI writes it by itself: it means nothing out of the message.
func restored(text string) string {
	return strings.ReplaceAll(replaceTagSigns(text, sentSign, "<"), pageMark, "")
}

// replaceTagSigns is text with to for each of the signs of from that opens a tag of the message, for its mark
// too when it has one.
func replaceTagSigns(text, from, to string) string {
	if !strings.ContainsAny(text, from) {
		return text
	}
	var b strings.Builder
	start := 0
	for i, r := range text {
		if !strings.ContainsRune(from, r) {
			continue
		}
		rest, marked := text[i+utf8.RuneLen(r):], false
		if string(r) == sentSign {
			rest, marked = strings.CutPrefix(rest, fromPage)
		}
		if opensTag(rest, marked) {
			b.WriteString(text[start:i])
			b.WriteString(to)
			start = len(text) - len(rest)
		}
	}
	b.WriteString(text[start:])
	return b.String()
}

// opensTag tells whether rest, what follows a sign, makes it that of a tag of the message: the name of a
// block, or a « / » before it, touches the sign; or spaces stand between, and the tag is closed (openingEnd,
// closingEnd), since « n < element && m » compares two values; after the mark, the name is enough. Characters
// that are not seen count for nothing.
func opensTag(rest string, marked bool) bool {
	rest, spaced := skipSpaces(rest)
	end := openingEnd
	if after, closes := strings.CutPrefix(rest, "/"); closes {
		rest, _ = skipSpaces(after)
		end = closingEnd
	}
	for _, name := range messageTags {
		if after, named := cutName(rest, name); named && (marked || !spaced || end.MatchString(firstRunes(after, maxTagEnd))) {
			return true
		}
	}
	return false
}

// firstRunes is the first count characters of text, all of it when it has fewer.
func firstRunes(text string, count int) string {
	for i := range text {
		if count == 0 {
			return text[:i]
		}
		count--
	}
	return text
}

// skipSpaces is text without the spaces and the characters that are not seen at its start, and whether
// spaces were among them.
func skipSpaces(text string) (rest string, spaced bool) {
	rest = strings.TrimLeftFunc(text, func(r rune) bool {
		spaced = spaced || unicode.IsSpace(r)
		return unicode.IsSpace(r) || isUnseen(r)
	})
	return rest, spaced
}

// cutName is what follows name, in ASCII, at the start of text, whatever its case and the characters that
// are not seen in it.
func cutName(text, name string) (after string, found bool) {
	for i, r := range text {
		switch {
		case name == "":
			return text[i:], true
		case isUnseen(r):
			continue
		case !strings.EqualFold(string(r), name[:1]):
			return "", false
		}
		name = name[1:]
	}
	return "", name == ""
}

// RestoredAnswer is restoredAnswer, for the eval set: it reads an answer as the analysis does.
func RestoredAnswer(answer json.RawMessage) json.RawMessage { return restoredAnswer(answer) }

// restoredAnswer is answer, the input of a tool call, with every text of it restored, its other bytes
// and the order of its members kept. What is no JSON is returned as it is, for the checks to refuse.
func restoredAnswer(answer json.RawMessage) json.RawMessage {
	if !bytes.Contains(answer, []byte(sentSign)) && !bytes.Contains(answer, []byte(`\u2039`)) || !json.Valid(answer) {
		return answer
	}
	var b bytes.Buffer
	for i := 0; i < len(answer); {
		if answer[i] != '"' {
			b.WriteByte(answer[i])
			i++
			continue
		}
		end := i + 1
		for answer[end] != '"' { // valid JSON: every string is closed
			if answer[end] == '\\' {
				end++
			}
			end++
		}
		b.Write(restoredString(answer[i : end+1]))
		i = end + 1
	}
	return b.Bytes()
}

// restoredString is literal, a JSON string, with its text restored.
func restoredString(literal []byte) []byte {
	var text string
	if json.Unmarshal(literal, &text) != nil {
		return literal
	}
	kept := restored(text)
	if kept == text {
		return literal
	}
	encoded, err := marshal(kept)
	if err != nil {
		return literal
	}
	return encoded
}
