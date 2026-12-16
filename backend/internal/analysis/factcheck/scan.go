package factcheck

import (
	"cmp"
	"regexp"
	"slices"
	"strings"
)

// maxFact is the length in bytes over which a token is no fact: a key, an encoded blob.
const maxFact = 80

// fact is one number or code-like word of a text, at text[start:end], with the keys it is compared
// by.
type fact struct {
	start, end int
	// any are the readings of the fact: a text that holds one of them holds the fact. The first
	// one names the fact.
	any []string
	// all is one more reading, held when every key is: the numbers of « 20 100 », which may also
	// be one grouped number.
	all []string
	// pieces are the key and the parts of the value of KEY=value. They do not hold the fact, since
	// each may come from elsewhere, but a text that has them all did not see it invented.
	pieces []string
}

// keys are the normalised numbers and words that a text holds. A number starts with a digit, a
// word never does.
type keys map[string]struct{}

func (k keys) add(key string)      { k[key] = struct{}{} }
func (k keys) has(key string) bool { _, ok := k[key]; return ok }

func (k keys) hasAll(all []string) bool {
	for _, key := range all {
		if !k.has(key) {
			return false
		}
	}
	return len(all) > 0
}

// holds tells whether the text of k holds f.
func (k keys) holds(f fact) bool { return slices.ContainsFunc(f.any, k.has) || k.hasAll(f.all) }

// scan returns the facts of text, in its order, and every key it holds. A text holds more than its
// facts: the digits of a name, the numbers of a list, the words of a link. Its time is linear in
// the length of text, up to the sort of the facts.
func scan(text string) ([]fact, keys) {
	var facts []fact
	held := keys{}
	links := linkSpans(text)
	for _, n := range numbers(text, links) {
		for _, key := range n.any {
			held.add(key)
		}
		for _, key := range n.all {
			held.add(key)
		}
		if n.counts {
			facts = append(facts, n.fact)
		}
	}
	facts = append(facts, codeWords(text, links, held)...)
	facts = append(facts, shortOptions(text, links, held)...)
	holdNumberWords(text, held)
	slices.SortStableFunc(facts, func(a, b fact) int { return cmp.Compare(a.start, b.start) })
	return facts, held
}

var (
	linkPattern = regexp.MustCompile("(?i)(?:[a-z]+://|\\bwww\\.)[^\\s<>\"'`()\\[\\]{}|\\\\]*")
	namePattern = regexp.MustCompile(`-{0,2}[A-Za-z_$][\w$-]*(?:\.[A-Za-z_$][\w$-]*)*`)
	// shortPattern is a word after one dash: an option such as -Xmx512m or -XX:+UseZGC, or the
	// first word of a list item.
	shortPattern = regexp.MustCompile("-[A-Za-z][^\\s\\x{a0}\\x{202f}\"'`<>()\\[\\]{},;|&=]*")
)

// spans are sorted ranges of a text, read once from start to end.
type spans [][]int

func linkSpans(text string) spans { return linkPattern.FindAllStringIndex(text, -1) }

// at returns the span that holds the offset i, nil when there is none. i never goes back.
func (s *spans) at(i int) []int {
	for len(*s) > 0 && (*s)[0][1] <= i {
		*s = (*s)[1:]
	}
	if len(*s) > 0 && (*s)[0][0] <= i {
		return (*s)[0]
	}
	return nil
}

// codeWords adds every ASCII word of text to held, and returns those that are code-like.
func codeWords(text string, links spans, held keys) []fact {
	var facts []fact
	for _, at := range namePattern.FindAllStringIndex(text, -1) {
		start, end := at[0], at[1]
		if end-start > maxFact {
			continue
		}
		token := text[start:end]
		name := strings.ToLower(strings.Trim(token, "-"))
		dashes := len(token) - len(strings.TrimLeft(token, "-"))
		option := dashes == 2 && (start == 0 || text[start-1] != '-')
		value, valueEnd := assigned(text, end)
		if property := strings.TrimPrefix(name, "d"); dashes == 1 && token[1] == 'D' && property != "" &&
			(value != "" || strings.Contains(property, ".")) {
			held.add(name)
			name = property // -Dname=value sets the Java property name
		}

		held.add(name)
		f := fact{start: start, end: end, any: []string{name}}
		if option {
			f.any[0] = "--" + name
			held.add(f.any[0])
		}
		if near := nearValue(text, end, option); near != "" {
			held.add(name + "=" + near)
		}
		switch {
		case links.at(start) != nil:
			continue
		case value != "" && len(name) > 1:
			f.pieces = append([]string{f.any[0]}, pieces(value)...)
			f.any = []string{name + "=" + value}
			f.end = valueEnd
		case option, isSnake(name):
		case isDotted(name) && !strings.HasPrefix(text[end:], "@") && (start == 0 || text[start-1] != '@'):
		default:
			continue
		}
		facts = append(facts, f)
	}
	return facts
}

// shortOptions returns the options of one dash of text, and adds them to held.
func shortOptions(text string, links spans, held keys) []fact {
	var facts []fact
	for _, at := range shortPattern.FindAllStringIndex(text, -1) {
		start := at[0]
		if start > 0 && strings.IndexByte(" \t\r\n\"'`([", text[start-1]) < 0 && !strings.HasSuffix(text[:start], "\u00a0") ||
			at[1]-start > maxFact {
			continue
		}
		option := strings.TrimRight(text[start:at[1]], ".:!?")
		if !isShortOption(option[1:]) {
			continue
		}
		key := strings.ToLower(option)
		held.add(key)
		held.add(key[1:])
		// -Dname=value is KEY=value: codeWords has it.
		if links.at(start) == nil && !strings.HasPrefix(text[at[1]:], "=") {
			// The word is as telling without its dash, which a fiche may leave out.
			facts = append(facts, fact{start: start, end: start + len(option), any: []string{key, key[1:]}})
		}
	}
	return facts
}

// isShortOption tells whether word, found after one dash, is an option and not a word of the text
// (« -il », « -Rendez-vous », « -API »): it holds a digit, a colon, or a capital inside a word.
// -Xlint and the other -X options of Java look like a word with a capital.
func isShortOption(word string) bool {
	if strings.ContainsAny(word, "0123456789:") || strings.HasPrefix(word, "X") && len(word) > 1 {
		return true
	}
	for i := 1; i < len(word); i++ {
		if 'A' <= word[i] && word[i] <= 'Z' && 'a' <= word[i-1] && word[i-1] <= 'z' {
			return true
		}
	}
	return false
}

// valueStops end the value of KEY=value.
const valueStops = " \t\r\n\u00a0\u202f\"'`<>()[]{},;|&"

// readValue returns the value that starts at text[i:], after an opening quote, in lower case, and
// its end; "" when there is none or it is longer than a fact.
func readValue(text string, i int) (string, int) {
	if i < len(text) && strings.IndexByte("\"'`", text[i]) >= 0 {
		i++
	}
	rest := text[i:min(len(text), i+maxFact+1)]
	n := strings.IndexAny(rest, valueStops)
	if n < 0 {
		n = len(rest)
	}
	if n > maxFact {
		return "", i
	}
	value := strings.TrimRight(rest[:n], ".:!?")
	return strings.ToLower(value), i + len(value)
}

// assigned returns the value of KEY=value whose key ends at text[i], and its end.
func assigned(text string, i int) (string, int) {
	if i+1 >= len(text) || text[i] != '=' || strings.IndexByte("=>~", text[i+1]) >= 0 {
		return "", i
	}
	return readValue(text, i+1)
}

// nearValue returns the value a text gives to the key that ends at text[i], written another way
// than KEY=value: « KEY = value », "KEY": "value", and « --KEY value » for an option.
func nearValue(text string, i int, option bool) string {
	skip := func(chars string, most int) (skipped int) {
		for i < len(text) && skipped < most && strings.IndexByte(chars, text[i]) >= 0 {
			i++
			skipped++
		}
		return skipped
	}
	skip("\"'`", 1)
	spaces := skip(" ", 3)
	if skip("=:", 1) == 0 && (!option || spaces == 0) {
		return ""
	}
	skip(" ", 3)
	value, _ := readValue(text, i)
	return value
}

// pieces are the words and numbers of a value.
func pieces(value string) []string {
	var all []string
	for _, word := range namePattern.FindAllString(value, -1) {
		if word = strings.Trim(word, "-"); word != "" {
			all = append(all, word)
		}
	}
	for _, n := range numbers(value, nil) {
		if n.counts {
			all = append(all, n.any[0])
		}
	}
	return all
}

// isSnake tells whether name has an underscore between two letters or digits.
func isSnake(name string) bool {
	for i := 1; i < len(name)-1; i++ {
		if name[i] == '_' && isAlnum(name[i-1]) && isAlnum(name[i+1]) {
			return true
		}
	}
	return false
}

// isDotted tells whether name is a dotted name, not an abbreviation (e.g) nor initials (J.Dupont).
func isDotted(name string) bool {
	parts := strings.Split(name, ".")
	long := 0
	for _, part := range parts {
		if len(part) > 1 {
			long++
		}
	}
	return len(parts) == 2 && long == 2 || len(parts) > 2 && long > 0
}

func isDigit(b byte) bool { return '0' <= b && b <= '9' }

func isAlnum(b byte) bool { return isDigit(b) || 'a' <= b|0x20 && b|0x20 <= 'z' }
