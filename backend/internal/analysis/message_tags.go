package analysis

import (
	"bytes"
	"encoding/json"
	"regexp"
	"strings"
	"unicode"
	"unicode/utf8"
)

// This file keeps the texts that come from outside from writing a tag of the analysis message, and puts
// those tags back in the answer of the AI (capture-note design D5).

// messageTags are the names of the blocks of the analysis message (docs/prompt/system-prompt.md): no text
// but the capture note opens nor closes one.
var messageTags = []string{
	"element", "contenu", "transcription", "ecran_ecrit", "ecran_montre", "fiche_actuelle", "passages_manquants", "referentiel",
}

// What follows the name of a block in a tag whose sign has a space after it, down to its « > » in any
// writing: nothing in an opening tag, or an attribute on its line; in a closing one, what a space separates
// from the name on its line, since « < /contenu/dump.sql > » is a path of a command.
var (
	openingEnd = regexp.MustCompile(`^(?:[\s\p{Z}\p{Cf}]*/?[\s\p{Z}\p{Cf}]*|\p{Cf}*[\t\p{Z}][\t\p{Z}\p{Cf}]*[\p{L}\p{N}_:-]+[\t\p{Z}]*=[^=\n>＞﹥][^\n>＞﹥]*)[>＞﹥]`)
	closingEnd = regexp.MustCompile(`^(?:[\s\p{Z}\p{Cf}]*|\p{Cf}*[\t\p{Z}][^\n>＞﹥]*)[>＞﹥]`)
)

// maxTagEnd is how far the end of a tag is looked for, in characters: a page that repeats the start of a tag
// on one line would else have it read again to its end for each.
const maxTagEnd = 200

const (
	// tagSigns open a tag: a sign of full width, or a small one, looks like « < ».
	tagSigns = "<＜﹤"
	// sentSign stands for the sign of a tag of the message in a text that is sent.
	sentSign = "‹"
)

// neutralised is text whose every sign that opens a tag of the message (opensTag) becomes « ‹ »: it neither
// opens nor closes a block. The rest is kept.
func neutralised(text string) string { return replaceTagSigns(text, tagSigns, sentSign) }

// restored is the mirror of neutralised: the AI copies a tag as it was sent. The same rule on both ways
// gives a text back as its source writes it, a disguised sign aside: « i < elements.length » never changes,
// nor does « ‹ Contenu précédent », a quotation mark.
func restored(text string) string { return replaceTagSigns(text, sentSign, "<") }

// replaceTagSigns is text with to for each of the signs of from that opens a tag of the message.
func replaceTagSigns(text, from, to string) string {
	if !strings.ContainsAny(text, from) {
		return text
	}
	var b strings.Builder
	start := 0
	for i, r := range text {
		if end := i + utf8.RuneLen(r); strings.ContainsRune(from, r) && opensTag(text[end:]) {
			b.WriteString(text[start:i])
			b.WriteString(to)
			start = end
		}
	}
	b.WriteString(text[start:])
	return b.String()
}

// opensTag tells whether rest, what follows a sign, makes it that of a tag of the message: the name of a
// block, or a « / » before it, touches the sign; or spaces stand between, and the tag is closed (openingEnd,
// closingEnd), since « n < element && m » compares two values. Characters that are not seen count for nothing.
func opensTag(rest string) bool {
	rest, spaced := skipSpaces(rest)
	end := openingEnd
	if after, closes := strings.CutPrefix(rest, "/"); closes {
		rest, _ = skipSpaces(after)
		end = closingEnd
	}
	for _, name := range messageTags {
		if after, named := cutName(rest, name); named && (!spaced || end.MatchString(firstRunes(after, maxTagEnd))) {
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
		return unicode.IsSpace(r) || unicode.Is(unicode.Cf, r)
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
		case unicode.Is(unicode.Cf, r):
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
