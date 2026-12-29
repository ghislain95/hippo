package export

import (
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

// AI text is every string of a fiche, and the title, which the AI may have written (design
// D6). The fiche schemas allow **bold** and inline code only, but cannot enforce it: AI text is
// escaped so that it renders as text, whatever a hostile page made the AI write.

// aiLines returns the lines of the AI text s, each escaped (design D6): at its start, leading
// white space removed, then a first # > - + = escaped, as is a fence (3 or more backticks or
// tildes) and the punctuation of an ordered list marker; elsewhere, code spans kept byte for
// byte, and outside them \ < [ ] | $ ` %% == ~~ escaped, a # that would start a tag escaped,
// ** kept only when the ** of the text pair up, any other * escaped, and _ escaped unless it
// sits between two letters or digits.
func aiLines(s string) []string { return escapeLines(s, true) }

// aiLinesAfter is aiLines for a text that follows other text on its first line (the value of a
// "**Label** : value" entry): no block can start there, so its first line keeps its start.
func aiLinesAfter(s string) []string { return escapeLines(s, false) }

// The marks of what the user wrote in a fiche (RG-145, RG-164).
const (
	changedMark   = " (modifié par toi)"
	addedMark     = " (ajouté par toi)"
	annotatedMark = " — Noté par toi : "
)

// escapeLines escapes apart what the user wrote beside a text of Hippo, an annotation or a paragraph added: a **
// or a backtick that they left alone takes neither the bold nor the code of Hippo away.
func escapeLines(s string, firstAtStart bool) []string {
	if strings.Contains(s, addedMark) {
		if first, rest, ok := strings.Cut(strings.ReplaceAll(s, "\r\n", "\n"), "\n\n"); ok {
			return slices.Concat(escapeLines(first, firstAtStart), []string{""}, escapeLines(rest, true))
		}
	}
	if text, annotation, ok := strings.Cut(s, annotatedMark); ok {
		lines, more := escapeText(text, firstAtStart), escapeText(annotation, false)
		lines[len(lines)-1] += annotatedMark + more[0]
		return append(lines, more[1:]...)
	}
	return escapeText(s, firstAtStart)
}

func escapeText(s string, firstAtStart bool) []string {
	raw := splitLines(s)
	lines := make([]aiLineParts, len(raw))
	pairs := 0
	for i, line := range raw {
		lines[i] = scanAILine(line, i > 0 || firstAtStart)
		pairs += lines[i].doubleStars
	}
	keepBold := pairs%2 == 0
	out := make([]string, len(lines))
	for i, line := range lines {
		out[i] = line.render(keepBold, false)
	}
	return out
}

// aiLine returns the AI text s on one escaped line: its line breaks become spaces.
func aiLine(s string) string { return aiSingle(s, false) }

// aiInline is aiLine for a text that follows other text on its line: its start is no line
// start.
func aiInline(s string) string {
	if text, annotation, ok := strings.Cut(s, annotatedMark); ok {
		return aiInline(text) + annotatedMark + aiInline(annotation)
	}
	line := scanAILine(strings.TrimSpace(lineBreaks.Replace(s)), false)
	return line.render(line.doubleStars%2 == 0, false)
}

// tableCell is aiInline for a cell of a table. A | ends a cell in a code span too: where s holds both, no
// code span is kept, nor bold, so that every | is escaped.
func tableCell(s string) string {
	line := scanAILine(strings.TrimSpace(lineBreaks.Replace(s)), false)
	if strings.Contains(s, "|") && slices.Contains(line.code, true) {
		clear(line.code)
		return line.render(false, false)
	}
	return line.render(line.doubleStars%2 == 0, false)
}

// aiHeading is aiLine for the text of a heading: a trailing run of # is escaped too, so that it
// is not read as the heading's closing sequence.
func aiHeading(s string) string { return aiSingle(s, true) }

var lineBreaks = strings.NewReplacer("\r\n", " ", "\r", " ", "\n", " ")

func aiSingle(s string, heading bool) string {
	if text, annotation, ok := strings.Cut(s, annotatedMark); ok && !heading {
		return aiSingle(text, false) + annotatedMark + aiInline(annotation)
	}
	line := scanAILine(strings.TrimSpace(lineBreaks.Replace(s)), true)
	return line.render(line.doubleStars%2 == 0, heading)
}

func splitLines(s string) []string {
	s = strings.ReplaceAll(s, "\r\n", "\n")
	return strings.Split(strings.ReplaceAll(s, "\r", "\n"), "\n")
}

// aiLineParts is one line of AI text, scanned: its escaped start, and the rest with the mask of
// its code spans.
type aiLineParts struct {
	prefix      string // the line start, escaped
	prev        rune   // the last character of the line start, 0 without one
	runes       []rune
	code        []bool
	doubleStars int // runs of exactly two * outside code spans
}

// scanAILine scans one line of AI text; atStart tells whether it starts a line of the file,
// where a block could open.
func scanAILine(line string, atStart bool) aiLineParts {
	rs := []rune(strings.TrimLeftFunc(line, unicode.IsSpace))
	var p aiLineParts
	start := 0
	if atStart && len(rs) > 0 {
		first := rs[0]
		n := runLength(rs, 0, nil)
		digits := 0
		for digits < len(rs) && rs[digits] >= '0' && rs[digits] <= '9' {
			digits++
		}
		switch {
		case (first == '`' || first == '~') && n >= 3:
			p.prefix, p.prev, start = strings.Repeat(`\`+string(first), n), first, n
		case strings.ContainsRune("#>-+=", first) && (first != '=' || len(rs) == 1 || rs[1] != '='):
			// A == is escaped whole below, its first = included.
			p.prefix, p.prev, start = `\`+string(first), first, 1
		case digits > 0 && digits < len(rs) && (rs[digits] == '.' || rs[digits] == ')'):
			p.prefix, p.prev, start = string(rs[:digits])+`\`+string(rs[digits]), rs[digits], digits+1
		}
	}
	p.runes = rs[start:]
	p.code = codeSpans(p.runes)
	for i := 0; i < len(p.runes); {
		if p.runes[i] != '*' || p.code[i] {
			i++
			continue
		}
		n := runLength(p.runes, i, p.code)
		if n == 2 {
			p.doubleStars++
		}
		i += n
	}
	return p
}

// runLength is the length of the run of the character rs[i] from i, outside code when code is
// set.
func runLength(rs []rune, i int, code []bool) int {
	n := 0
	for i+n < len(rs) && rs[i+n] == rs[i] && (code == nil || !code[i+n]) {
		n++
	}
	return n
}

// codeSpans marks the code spans of rs: a run of backticks closed by the next run of the same
// length (CommonMark). An unmatched run is left unmarked, to be escaped.
func codeSpans(rs []rune) []bool {
	code := make([]bool, len(rs))
	for i := 0; i < len(rs); {
		if rs[i] != '`' {
			i++
			continue
		}
		n := runLength(rs, i, nil)
		closing := -1
		for j := i + n; j < len(rs); {
			if rs[j] != '`' {
				j++
				continue
			}
			m := runLength(rs, j, nil)
			if m == n {
				closing = j
				break
			}
			j += m
		}
		if closing < 0 {
			i += n
			continue
		}
		for k := i; k < closing+n; k++ {
			code[k] = true
		}
		i = closing + n
	}
	return code
}

func (p aiLineParts) render(keepBold, heading bool) string {
	rs, code := p.runes, p.code
	closing := len(rs) // start of a trailing run of # in a heading
	if heading {
		end := len(rs) - 1
		for end >= 0 && unicode.IsSpace(rs[end]) {
			end--
		}
		for end >= 0 && rs[end] == '#' && !code[end] {
			closing = end
			end--
		}
	}
	var b strings.Builder
	b.WriteString(p.prefix)
	for i := 0; i < len(rs); i++ {
		r := rs[i]
		if code[i] {
			b.WriteRune(r)
			continue
		}
		prev, next := p.prev, rune(0)
		if i > 0 {
			prev = rs[i-1]
		}
		if i+1 < len(rs) && !code[i+1] {
			next = rs[i+1]
		}
		switch r {
		case '\\', '[', ']', '|', '$', '`':
			b.WriteString(`\` + string(r))
		case '<':
			b.WriteString("&lt;")
		case '%', '=', '~':
			if next == r {
				b.WriteString(`\` + string(r) + `\` + string(r))
				i++
			} else {
				b.WriteRune(r)
			}
		case '#':
			// A # that starts a word would start an Obsidian tag; a closing run would end the
			// heading.
			if i >= closing || ((prev == 0 || unicode.IsSpace(prev)) && next != 0 && !unicode.IsSpace(next)) {
				b.WriteString(`\#`)
			} else {
				b.WriteRune(r)
			}
		case '*':
			n := runLength(rs, i, code)
			if n == 2 && keepBold {
				b.WriteString("**")
			} else {
				b.WriteString(strings.Repeat(`\*`, n))
			}
			i += n - 1
		case '_':
			if isWordRune(prev) && isWordRune(next) {
				b.WriteRune(r)
			} else {
				b.WriteString(`\_`)
			}
		default:
			b.WriteRune(r)
		}
	}
	return b.String()
}

func isWordRune(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }

// paragraph returns the AI text s as a paragraph of escaped lines, "" when it is blank.
func paragraph(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	return strings.Join(aiLines(s), "\n")
}

// userText returns a text the user wrote (capture note, text of a note, annotations) as written
// (RG-78, design D6), CRLF turned into LF and its trailing line feeds dropped, with the closing
// fence of a code fence it leaves open: a fence is 3 or more backticks or tildes after up to 3
// spaces, closed by a run of the same character at least as long.
func userText(s string) string {
	s = strings.TrimRight(strings.ReplaceAll(s, "\r\n", "\n"), "\n")
	open := ""
	for _, line := range strings.Split(s, "\n") {
		rest := strings.TrimLeft(line, " ")
		if len(line)-len(rest) > 3 || rest == "" || (rest[0] != '`' && rest[0] != '~') {
			continue
		}
		n := len(rest) - len(strings.TrimLeft(rest, rest[:1]))
		if n < 3 {
			continue
		}
		switch {
		case open == "":
			// The info string of a backtick fence holds no backtick (CommonMark).
			if rest[0] != '`' || !strings.Contains(rest[n:], "`") {
				open = rest[:n]
			}
		case rest[0] == open[0] && n >= len(open) && strings.TrimSpace(rest[n:]) == "":
			open = ""
		}
	}
	if open != "" {
		s += "\n" + open
	}
	return s
}

// entry is one entry of a list: its escaped lines.
type entry []string

// aiEntry is the list entry of the AI text s, nil when it is blank.
func aiEntry(s string) entry {
	s = strings.TrimSpace(s)
	if s == "" {
		return nil
	}
	return aiLines(s)
}

func aiEntries(texts []string) []entry {
	entries := make([]entry, 0, len(texts))
	for _, text := range texts {
		entries = append(entries, aiEntry(text))
	}
	return entries
}

// list writes entries, the nil ones left out, each after its marker, its continuation lines
// indented by the width of the marker, so that they stay in their entry; "" without entries.
func list(entries []entry, marker func(n int) string) string {
	var lines []string
	n := 0
	for _, e := range entries {
		if len(e) == 0 {
			continue
		}
		n++
		mark := marker(n)
		indent := strings.Repeat(" ", len(mark))
		lines = append(lines, mark+e[0])
		for _, line := range e[1:] {
			if line == "" {
				lines = append(lines, "")
				continue
			}
			lines = append(lines, indent+line)
		}
	}
	return strings.Join(lines, "\n")
}

func bullet(int) string { return "- " }

func number(n int) string { return strconv.Itoa(n) + ". " }

func bulletList(texts []string) string { return list(aiEntries(texts), bullet) }

func numberedList(texts []string) string { return list(aiEntries(texts), number) }

// checklist writes entries as task list items. Their continuation lines are indented by the
// width of the list marker "- " only: "[ ] " belongs to the entry's text.
func checklist(entries []entry) string {
	for i, e := range entries {
		if len(e) > 0 {
			e = append(entry{"[ ] " + e[0]}, e[1:]...)
			entries[i] = e
		}
	}
	return list(entries, bullet)
}

// link writes a link of a fiche (design D5): a Markdown link for an http or https URL only, its
// label escaped and its URL percent-encoded where Markdown would end it; any other URL is text.
func link(label, target string) string {
	target = strings.TrimSpace(target)
	if strings.TrimSpace(label) == "" {
		label = target
	}
	lower := strings.ToLower(target)
	if !strings.HasPrefix(lower, "http://") && !strings.HasPrefix(lower, "https://") {
		if strings.TrimSpace(label) == target {
			return aiLine(target)
		}
		return aiLine(label) + " : " + aiInline(target)
	}
	return "[" + aiLine(label) + "](" + linkDestination(target) + ")"
}

// linkDestination percent-encodes what would end or break a link destination: white space and
// control characters, < > ( ) and \.
func linkDestination(target string) string {
	var b strings.Builder
	for i := 0; i < len(target); i++ {
		c := target[i]
		if c <= ' ' || c == 0x7f || strings.IndexByte(`<>()\`, c) >= 0 {
			b.WriteString("%" + strings.ToUpper(strconv.FormatUint(uint64(c)|0x100, 16)[1:]))
			continue
		}
		b.WriteByte(c)
	}
	return b.String()
}

// mapsLink opens the place's search text in Plans (design D5).
func mapsLink(query string) string {
	return "[Ouvrir dans Plans](https://maps.apple.com/?q=" + url.QueryEscape(query) + ")"
}

// codeBlock writes a code block of a fiche (design D5): the code unchanged, a line feed added
// if it has none, in a fence longer than any run of backticks it holds, three at least, its
// language reduced to letters, digits and _ + # . -; then its caption, when it has one, as an
// italic paragraph under it.
func codeBlock(language, code string, caption *string) []string {
	longest := 0
	for i := 0; i < len(code); {
		if code[i] != '`' {
			i++
			continue
		}
		n := len(code[i:]) - len(strings.TrimLeft(code[i:], "`"))
		longest = max(longest, n)
		i += n
	}
	fence := strings.Repeat("`", max(3, longest+1))
	if !strings.HasSuffix(code, "\n") {
		code += "\n"
	}
	parts := []string{fence + reduceLanguage(language) + "\n" + code + fence}
	if caption != nil && strings.TrimSpace(*caption) != "" {
		parts = append(parts, "*"+aiLine(*caption)+"*")
	}
	return parts
}

func reduceLanguage(language string) string {
	return strings.Map(func(r rune) rune {
		if r < 0x80 && (r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || strings.ContainsRune("_+#.-", r)) {
			return r
		}
		return -1
	}, language)
}

// joinParts writes parts separated by one blank line, the empty ones left out, ending with a
// line feed; "" without parts.
func joinParts(parts []string) string {
	kept := make([]string, 0, len(parts))
	for _, part := range parts {
		if part != "" {
			kept = append(kept, part)
		}
	}
	if len(kept) == 0 {
		return ""
	}
	return strings.Join(kept, "\n\n") + "\n"
}
