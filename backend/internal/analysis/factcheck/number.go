package factcheck

import (
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// number is one number of a text. counts tells whether it is a fact: the digits of a name or of a
// link, the rank of a list item, an emoji included, and the month of a date are held, but a fiche may leave them out.
type number struct {
	fact
	counts bool
}

// numbers returns the numbers of text, in its order.
func numbers(text string, links spans) []number {
	var found []number
	for i := 0; i < len(text); {
		if !isDigit(text[i]) {
			i++
			continue
		}
		first := len(found)
		n, ok := grouped(text, i)
		if ok {
			found = append(found, n)
			i = n.end
		} else {
			end := chainEnd(text, i)
			found = appendChain(found, text, i, end)
			i = end
		}
		for k := first; k < len(found); k++ {
			var previous *number
			if k > 0 {
				previous = &found[k-1]
			}
			found[k].counts = counts(text, found[k], previous, links.at(found[k].start))
		}
	}
	for i := range found {
		readThousands(text, &found[i])
		dropZeroDecimals(&found[i])
		readAfternoon(text, &found[i])
	}
	readDurations(text, found)
	dropLabels(text, found)
	return found
}

// digitsEnd returns the end of the digits that start at text[i].
func digitsEnd(text string, i int) int {
	for i < len(text) && isDigit(text[i]) {
		i++
	}
	return i
}

// chainEnd returns the end of the digits that start at text[i], joined by single dots and commas.
func chainEnd(text string, i int) int {
	for {
		i = digitsEnd(text, i)
		if i+1 >= len(text) || text[i] != '.' && text[i] != ',' || !isDigit(text[i+1]) {
			return i
		}
		i++
	}
}

// groupSeparators separate thousands besides the dot and the comma. Only the plain space is
// ambiguous: « 20 100 » may be two numbers.
var groupSeparators = []string{" ", "\u00a0", "\u202f", "\u2009", "'", "\u2019", "_"}

// maxGroups bounds the groups of thousands of one number, so that a row of numbers is read once.
const maxGroups = 4

// grouped reads a number at text[i:] whose thousands are separated by one of groupSeparators, with
// its decimals.
func grouped(text string, i int) (number, bool) {
	end := digitsEnd(text, i)
	if end-i > 3 || text[i] == '0' {
		return number{}, false
	}
	parts := []string{text[i:end]}
	separator := ""
	for _, s := range groupSeparators {
		if strings.HasPrefix(text[end:], s) {
			separator = s
			break
		}
	}
	for separator != "" && len(parts) <= maxGroups && strings.HasPrefix(text[end:], separator) {
		next := end + len(separator)
		nextEnd := min(next+4, len(text))
		if digitsEnd(text[:nextEnd], next) != next+3 {
			break
		}
		parts = append(parts, text[next:next+3])
		end = next + 3
	}
	if len(parts) == 1 {
		return number{}, false
	}
	whole := strings.Join(parts, "")
	if chain := chainEnd(text, end); chain > end {
		decimals := text[end+1 : chain]
		if strings.ContainsAny(decimals, ".,") || len(decimals) > maxFact {
			return number{}, false // « 1 234.5.6 », « 1 234,5,6 »: no grouped number
		}
		whole += "." + decimals
		parts[len(parts)-1] += "." + decimals
		end = chain
	}
	n := number{fact: fact{start: i, end: end, any: []string{whole}}}
	if separator == " " {
		for _, part := range parts {
			n.all = append(n.all, trimZeros(part))
		}
	}
	return n, true
}

// appendChain appends the numbers of the chain text[start:end] (digits joined by dots and commas).
func appendChain(found []number, text string, start, end int) []number {
	chain := text[start:end]
	if readings := readChain(chain); readings != nil {
		if len(chain) > maxFact {
			return found
		}
		return append(found, number{fact: fact{start: start, end: end, any: readings}})
	}
	// Commas that separate no number: a list without spaces.
	for start < end {
		next := end
		if i := strings.IndexByte(text[start:end], ','); i >= 0 {
			next = start + i
		}
		if next-start <= maxFact {
			found = append(found, number{fact: fact{start: start, end: next, any: readChain(text[start:next])}})
		}
		start = next + 1
	}
	return found
}

// readChain returns the readings of a chain of digits, dots and commas, nil when it is a list. The
// grouped reading comes first. A version keeps its digits: 1.10 is not 1.1.
func readChain(chain string) []string {
	dots, commas := strings.Count(chain, "."), strings.Count(chain, ",")
	switch {
	case dots+commas == 0:
		return []string{trimZeros(chain)}
	case dots > 0 && commas > 0:
		// One kind separates the thousands, the other, once and last, the decimals.
		last := strings.LastIndexAny(chain, ".,")
		whole, decimals, decimalMark := chain[:last], chain[last+1:], chain[last]
		thousands := byte(',')
		if decimalMark == ',' {
			thousands = '.'
		}
		if joined, ok := joinThousands(whole, thousands); ok {
			return []string{joined + "." + decimals}
		}
		return nil
	case commas > 0:
		joined, ok := joinThousands(chain, ',')
		switch {
		case ok && commas == 1:
			return []string{joined, strings.Replace(chain, ",", ".", 1)}
		case ok:
			return []string{joined}
		case commas == 1:
			return []string{strings.Replace(chain, ",", ".", 1)}
		}
		return nil
	}
	if joined, ok := joinThousands(chain, '.'); ok {
		return []string{joined, chain}
	}
	return []string{chain}
}

// joinThousands returns the digits of s when separator cuts them in thousands.
func joinThousands(s string, separator byte) (string, bool) {
	if s[0] == '0' {
		return "", false
	}
	parts := strings.Split(s, string(separator))
	for i, part := range parts {
		if i == 0 && len(part) > 3 || i > 0 && len(part) != 3 || strings.ContainsAny(part, ".,") {
			return "", false
		}
	}
	return strings.Join(parts, ""), true
}

// trimZeros removes the leading zeros of an integer: 08 is 8.
func trimZeros(digits string) string {
	if trimmed := strings.TrimLeft(digits, "0"); trimmed != "" && isDigit(trimmed[0]) {
		return trimmed
	}
	if strings.Trim(digits, "0") == "" {
		return "0"
	}
	return digits
}

// joiners are the letters that may stand between two numbers of one word: 1h30, 1920x1080, 1e6.
var joiners = map[string]bool{"h": true, "m": true, "mn": true, "min": true, "s": true, "x": true, "e": true}

// maxJoiner is the length of the longest joiner.
const maxJoiner = 3

// A numbered emoji is a digit, variationSelector, which may be left out, then keycap.
const (
	variationSelector = "\ufe0f"
	keycap            = "\u20e3"
)

// maxRank is the number of emojis of the longest rank.
const maxRank = 2

// isRank tells whether n is the rank of a list item written with emojis, 1️⃣ or 1️⃣2️⃣, before any word of
// its line. « 2️⃣0️⃣0️⃣ g » and « pour 4️⃣ personnes » are quantities.
func isRank(text string, n number) bool {
	rest, emoji := cutKeycap(text[n.end:])
	if n.end-n.start != 1 || !emoji {
		return false
	}
	emojis := 1
	for emojis <= maxRank && rest != "" && isDigit(rest[0]) {
		if rest, emoji = cutKeycap(rest[1:]); !emoji {
			break
		}
		emojis++
	}
	for before := text[:n.start]; before != "" && emojis <= maxRank; {
		r, size := utf8.DecodeLastRuneInString(before)
		if r == '\n' {
			break
		}
		digit := strings.TrimSuffix(strings.TrimSuffix(before, keycap), variationSelector)
		switch {
		case strings.HasSuffix(before, keycap) && digit != "" && isDigit(digit[len(digit)-1]):
			emojis++
			before = digit[:len(digit)-1]
		case unicode.IsLetter(r), unicode.IsDigit(r):
			return false
		default:
			before = before[:len(before)-size]
		}
	}
	return emojis <= maxRank
}

// cutKeycap returns text without the end of a numbered emoji, whose digit stands before it.
func cutKeycap(text string) (rest string, found bool) {
	return strings.CutPrefix(strings.TrimPrefix(text, variationSelector), keycap)
}

// counts tells whether n is a fact, from the letters around it: a unit may follow it (64Ko, 4xx)
// and a v come before it, but the digits of a name (S3, sha256) or of a hash are none.
func counts(text string, n number, previous *number, link []int) bool {
	if link != nil {
		return isPort(text, n.start, link)
	}
	raw := text[n.start:n.end]
	if len(raw) > 1 && strings.Trim(raw, "0") == "" {
		return false // the minutes of 12:00
	}
	if isRank(text, n) {
		return false
	}
	before := n.start
	for before > 0 && n.start-before <= maxJoiner {
		r, size := utf8.DecodeLastRuneInString(text[:before])
		if !isLetter(r) {
			break
		}
		before -= size
	}
	if letters := strings.ToLower(text[before:n.start]); letters != "" {
		afterDigit := before > 0 && isDigit(text[before-1])
		joined := afterDigit && joiners[letters] && previous != nil && previous.end == before && previous.counts
		if !joined && (afterDigit || letters != "v") {
			return false
		}
	}
	after := n.end
	for after < len(text) && after-n.end <= maxJoiner {
		r, size := utf8.DecodeRuneInString(text[after:])
		if !isLetter(r) {
			break
		}
		after += size
	}
	letters := strings.ToLower(text[n.end:after])
	if letters != "" && after < len(text) && isDigit(text[after]) && !joiners[letters] {
		return false
	}
	return raw != "1" || letters != "er" && letters != "re" && letters != "ère" && letters != "st"
}

// isLetter tells whether r is part of a word with the digits next to it: a letter of an alphabet,
// or an underscore. A language written without spaces does not hide its figures.
func isLetter(r rune) bool {
	return r == '_' || unicode.In(r, unicode.Latin, unicode.Greek, unicode.Cyrillic)
}

// isPort tells whether the number at text[i] is the port of the link.
func isPort(text string, i int, link []int) bool {
	_, rest, ok := strings.Cut(text[link[0]:i], "://")
	return ok && strings.HasSuffix(rest, ":") && !strings.ContainsAny(rest, "/?#")
}

// integer returns the value of n when it is written as 1 to 4 digits alone, -1 otherwise.
func integer(text string, n number) int {
	if n.end-n.start > 4 {
		return -1
	}
	v, err := strconv.Atoi(text[n.start:n.end])
	if err != nil {
		return -1
	}
	return v
}

// readThousands multiplies n by 1,000 when a k follows it: 10k, « 1,5 k », 5 k€. A unit that starts
// with k (ko, km, kW) is none.
func readThousands(text string, n *number) {
	rest := skipSpace(text[n.end:])
	if rest == "" || rest[0] != 'k' && rest[0] != 'K' {
		return
	}
	if r, _ := utf8.DecodeRuneInString(rest[1:]); isLetter(r) || unicode.IsDigit(r) {
		return
	}
	for i, reading := range n.any {
		n.any[i] = thousandfold(reading)
	}
	if last := len(n.all) - 1; last >= 0 {
		n.all[last] = thousandfold(n.all[last])
	}
}

// thousandfold returns 1,000 times number, as readChain writes it; a version stays as it is.
func thousandfold(number string) string {
	whole, decimals, _ := strings.Cut(number, ".")
	if strings.Contains(decimals, ".") {
		return number
	}
	for len(decimals) < 3 {
		decimals += "0"
	}
	whole = trimZeros(whole + decimals[:3])
	if rest := strings.TrimRight(decimals[3:], "0"); rest != "" {
		return whole + "." + rest
	}
	return whole
}

// dropZeroDecimals adds to a price written with its cents, 1,299.00, the number without them. A
// single zero, as in the version 1.0, is kept.
func dropZeroDecimals(n *number) {
	for _, reading := range n.any {
		if whole, ok := strings.CutSuffix(reading, ".00"); ok && !strings.Contains(whole, ".") {
			n.any = append(n.any, whole)
			return
		}
	}
}

// readAfternoon adds to the hour n of « 3 pm » or « 3:30 p.m. » the one of the 24-hour clock.
func readAfternoon(text string, n *number) {
	hour := integer(text, *n)
	if hour < 1 || hour > 11 {
		return
	}
	rest := text[n.end:]
	if len(rest) > 2 && rest[0] == ':' && digitsEnd(rest, 1) == 3 {
		rest = rest[3:]
	}
	rest = skipSpace(rest)
	for _, mark := range []string{"pm", "p.m"} {
		if len(rest) < len(mark) || !strings.EqualFold(rest[:len(mark)], mark) {
			continue
		}
		if r, _ := utf8.DecodeRuneInString(rest[len(mark):]); !isLetter(r) {
			n.any = append(n.any, strconv.Itoa(hour+12))
		}
		return
	}
}

// hourWords follow a number of hours, longest first.
var hourWords = []string{"heures", "heure", "hours", "hour", "hrs", "hr", "h"}

// readDurations adds to the numbers of a duration its total in minutes: a recipe fiche holds 90 for
// « 1 h 30 ».
func readDurations(text string, found []number) {
	for i := range found {
		hours := integer(text, found[i])
		if hours < 1 || hours > 99 {
			continue
		}
		rest := skipSpace(text[found[i].end:])
		unit := ""
		for _, word := range hourWords {
			if len(rest) >= len(word) && strings.EqualFold(rest[:len(word)], word) {
				unit = word
				break
			}
		}
		if unit == "" {
			continue
		}
		rest = rest[len(unit):]
		if r, _ := utf8.DecodeRuneInString(rest); isLetter(r) {
			continue
		}
		rest = skipSpace(rest)
		for _, and := range []string{"et ", "and "} {
			rest = strings.TrimPrefix(rest, and)
		}
		if next := i + 1; next < len(found) && found[next].start == len(text)-len(rest) {
			if minutes := integer(text, found[next]); minutes >= 0 && minutes < 60 {
				total := strconv.Itoa(hours*60 + minutes)
				found[i].any = append(found[i].any, total)
				found[next].any = append(found[next].any, total)
				continue
			}
		}
		found[i].any = append(found[i].any, strconv.Itoa(hours*60))
	}
}

// skipSpace returns s without its first space, if any.
func skipSpace(s string) string {
	for _, space := range []string{" ", "\u00a0", "\u202f"} {
		if rest, ok := strings.CutPrefix(s, space); ok {
			return rest
		}
	}
	return s
}

// dropLabels tells the numbers that only number something, and the months in digits, which a fiche
// may write in letters.
func dropLabels(text string, found []number) {
	item := 0 // the last item of a numbered list
	for i := range found {
		n := &found[i]
		v := integer(text, *n)
		if v < 0 {
			continue
		}
		if (v == 1 || v == item+1) && startsItem(text, n.start, n.end) {
			item = v
			n.counts = false
		}
		if followsStep(text[max(0, n.start-12):n.start]) {
			n.counts = false
		}
		if i+2 < len(found) {
			if month := monthOf(text, found[i:i+3]); month >= 0 {
				found[i+month].counts = false
			}
		}
	}
}

// followsStep tells whether lead, what comes before a number, ends with « Étape » or « Step ».
func followsStep(lead string) bool {
	lead = strings.TrimRight(strings.ToLower(lead), " \u00a0\u202f")
	for _, word := range []string{"étape", "step"} {
		if before, ok := strings.CutSuffix(lead, word); ok {
			r, _ := utf8.DecodeLastRuneInString(before)
			return !isLetter(r)
		}
	}
	return false
}

// startsItem tells whether text[start:end] is the number of a list item: « 1. » or « 1) » at the
// start of a line.
func startsItem(text string, start, end int) bool {
	if end >= len(text) || text[end] != '.' && text[end] != ')' {
		return false
	}
	if end+1 < len(text) && text[end+1] != ' ' && text[end+1] != '\n' {
		return false
	}
	for i := start - 1; i >= 0 && text[i] != '\n'; i-- {
		if start-i > 10 || strings.IndexByte(" \t#*>", text[i]) < 0 {
			return false
		}
	}
	return true
}

// monthOf returns the place of the month among three numbers that make a date (2026-12-15,
// 15/12/2026, 12/15/2026), -1 when they make none.
func monthOf(text string, n []number) int {
	between := func(a, b number) string { return text[a.end:b.start] }
	separator := between(n[0], n[1])
	if separator != "-" && separator != "/" || between(n[1], n[2]) != separator {
		return -1
	}
	first, second, third := integer(text, n[0]), integer(text, n[1]), integer(text, n[2])
	switch {
	case first > 999 && second >= 1 && second <= 12 && third >= 1 && third <= 31:
		return 1
	case third > 999 && second >= 1 && second <= 12 && first >= 1 && first <= 31:
		return 1
	case third > 999 && first >= 1 && first <= 12 && second >= 1 && second <= 31:
		return 0
	}
	return -1
}
