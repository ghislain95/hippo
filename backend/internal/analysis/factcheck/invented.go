package factcheck

import (
	"cmp"
	"maps"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Invented returns how many facts of text none of sources holds, each counted once (RG-119;
// news-writing design D8). The text is read as French, its sources as French or English: the
// « 3 trillion » of an English source are « 3 000 milliards » or « 3 billions » in the text, never
// « 3 trillions ». Without source, every fact is invented.
//
// The facts are those of Check, read by scan, with three differences:
//   - a number with a scale (« 2,5 milliards », $2.5bn, 12 M€) is compared by its full value only.
//     A lone m, B or T may also be a unit or a name (« 300 m », Orane 7B): both readings count;
//   - a number in letters is a fact from three up, and under three with a scale or a percentage;
//   - a dotted name is held by its first part, Booking.com by Booking, and holds its parts.
//
// No facts: an ordinal in letters (« troisième »), « 1er », a Roman numeral, the digits inside a name
// (G20, S3), « Covid-19 ». An ordinal in digits is one, which « third » holds: « 3e ».
//
// Blind spots: those of the package, a sign, a unit or a currency changed, a wrong ordinal in
// letters, and « neuf » when no plural follows it. A figure that text counted, rounded or converted
// itself counts as invented, even when it is right.
func Invented(text string, sources ...string) int {
	known := keys{}
	for _, source := range sources {
		_, held := scanScaled(source, false)
		maps.Copy(known, held)
	}
	facts, _ := scanScaled(text, true)
	invented := keys{}
	for _, f := range facts {
		if !known.holds(f) && !known.hasAll(f.pieces) {
			invented.add(f.any[0])
		}
	}
	return len(invented)
}

// quantity is a number of a text that scan reads another way, or not as a fact.
type quantity struct {
	fact
	counts bool
	// power is the scale that follows the number, as a power of 1,000: 2 for a million.
	power int
	// taken tells that scan must not read it.
	taken bool
}

// dottedHour is an hour of the British press, 3.30pm.
var dottedHour = regexp.MustCompile(`(?i)\b(\d{1,2})\.(\d{2}\s?[ap]\.?m)\b`)

// midnight is the first hour of the day in a source, 12:30 am.
var midnight = regexp.MustCompile(`(?i)^12(?::\d{2})?\s?a\.?m\b`)

// euroCents is a price whose cents follow its sign at once, 11€70: « 9 € 12 modules » are two numbers.
var euroCents = regexp.MustCompile(`(\d)\p{Zs}?€(\d{2})\b`)

// covid is the only name with a number that its sources often cut short.
var covid = regexp.MustCompile(`(?i)\bcovid[- ]19\b`)

// scanScaled is scan, with the scales and the numbers in letters of Invented. draft tells that text
// is the French text to check, not a source: a source may hold more readings of a number than it
// has, a draft may not.
func scanScaled(text string, draft bool) ([]fact, keys) {
	text, found, others := quantities(text, draft)

	var facts []fact
	var rest strings.Builder
	end := 0
	for _, q := range found {
		if !q.taken || q.start < end {
			continue
		}
		rest.WriteString(text[end:q.start])
		rest.WriteByte(';') // it joins nothing
		end = q.end
		if q.counts {
			facts = append(facts, q.fact)
		}
		for _, key := range slices.Concat(q.any, q.all) {
			others.add(key)
		}
	}
	rest.WriteString(text[end:])
	plain, held := scan(rest.String())
	maps.Copy(held, others)
	for i, f := range plain {
		name := f.any[0]
		if isDigit(name[0]) || strings.Contains(name, "=") {
			continue
		}
		parts := strings.Split(name, ".")
		for _, part := range parts { // secrets.API_KEY holds API_KEY
			held.add(part)
		}
		if len(parts) == 2 {
			plain[i].any = append(f.any, parts[0])
		}
	}
	return append(facts, plain...), held
}

// quantities returns the numbers of text, in digits and in letters, in the order of read, which is text as
// they are read, and the keys of its other words.
func quantities(text string, draft bool) (read string, found []quantity, others keys) {
	text = dottedHour.ReplaceAllString(text, "$1:$2")
	text = covid.ReplaceAllString(text, "covid")
	if joined := euroCents.ReplaceAllString(text, "$1,$2 €"); draft {
		text = joined
	} else if joined != text {
		text += "\n" + joined // « 5 €10 » may be two prices
	}
	links := linkSpans(text)
	// The numbers of a link or of a code-like word stay to scan.
	code := slices.Clone(links)
	for _, f := range append(codeWords(text, links, keys{}), shortOptions(text, links, keys{})...) {
		code = append(code, []int{f.start, f.end})
	}
	slices.SortStableFunc(code, func(a, b []int) int { return cmp.Compare(a[0], b[0]) })

	found = inDigits(text, links, code, draft)
	words, others := inLetters(text, code, draft)
	found = append(found, words...)
	slices.SortStableFunc(found, func(a, b quantity) int { return cmp.Compare(a.start, b.start) })
	shareScales(text, found)
	return text, found, others
}

// inDigits returns the numbers of text written in digits.
func inDigits(text string, links, code spans, draft bool) []quantity {
	numbers := numbers(text, links)
	found := make([]quantity, 0, len(numbers))
	for i, n := range numbers {
		q := quantity{fact: n.fact, counts: n.counts}
		// The numbers of « 20,50,75 » go together: without one, scan would join the two others.
		q.taken = i > 0 && inList(text, numbers[i-1], n) || i+1 < len(numbers) && inList(text, n, numbers[i+1])
		if !n.counts || code.at(n.start) != nil {
			found = append(found, q)
			continue
		}
		if draft {
			q.any = frenchDecimals(text, n)
			if short := trimVersion(n.any[0]); short != n.any[0] {
				q.any = append(slices.Clone(q.any), short)
			}
		} else if whole, _, ok := strings.Cut(n.any[0], "."); ok && strings.HasSuffix(text[:n.start], ":") {
			q.any = append(slices.Clone(n.any), trimZeros(whole)) // the seconds of 29:47.31
		} else if midnight.MatchString(text[n.start:min(len(text), n.end+8)]) {
			q.any = append(slices.Clone(n.any), "0")
		} else if short := trimVersion(n.any[0]); short != n.any[0] {
			q.any = append(slices.Clone(n.any), short) // PostgreSQL 19 for 19.0
		}
		if draft && q.all != nil {
			// « 2 500 » is one number in the text to check: the 2 and the 500 of a source do not hold it.
			q.all, q.taken = nil, true
		}
		q.readDecade(text)
		if i > 0 {
			q.readSeason(text, numbers[i-1])
		}
		q.readAfter(text, draft)
		q.taken = q.taken || len(q.any) != len(n.any)
		found = append(found, q)
	}
	return found
}

// trimVersion returns reading without its last zeros: 19.0 is 19, 4.2.0 is 4.2.
func trimVersion(reading string) string {
	for strings.HasSuffix(reading, ".0") {
		reading = strings.TrimSuffix(reading, ".0")
	}
	return reading
}

// inList tells whether a comma alone stands between two numbers.
func inList(text string, a, b number) bool { return text[a.end:b.start] == "," }

// frenchDecimals returns the readings of a number of a French text: its comma separates decimals,
// whose last zeros do not count, as 3,5 % for 3.50%. A version has no comma.
func frenchDecimals(text string, n number) []string {
	raw := text[n.start:n.end]
	if !strings.Contains(raw, ",") {
		if isPercent(text[n.end:]) && !strings.Contains(raw, ".") {
			return append(slices.Clone(n.any), n.any[0]+".0")
		}
		return n.any
	}
	all := slices.Clone(n.any)
	for _, reading := range n.any {
		if whole, decimals, ok := strings.Cut(reading, "."); ok && !strings.Contains(decimals, ".") {
			short := strings.TrimRight(decimals, "0")
			if short == "" {
				all = append(all, whole, whole+".0")
				continue
			}
			all = append(all, whole+"."+short, whole+"."+short+"0")
		}
	}
	return all
}

func isPercent(rest string) bool { return strings.HasPrefix(skipSpace(rest), "%") }

// readDecade adds its century to « les années 90 » and to « the 90s ».
func (q *quantity) readDecade(text string) {
	raw := text[q.start:q.end]
	if len(raw) != 2 || raw[1] != '0' {
		return
	}
	if strings.HasSuffix(text[:q.start], "années ") || strings.HasPrefix(text[q.end:], "s") {
		q.any = append(slices.Clone(q.any), "19"+raw, "20"+raw)
	}
}

// readSeason adds its century to the second year of 2026/27.
func (q *quantity) readSeason(text string, previous number) {
	first, second := integer(text, previous), integer(text, number{fact: q.fact})
	if first < 1900 || first > 2098 || q.end-q.start != 2 || second != (first+1)%100 {
		return
	}
	separator := text[previous.end:q.start]
	if separator != "-" && separator != "/" && separator != "–" ||
		strings.HasPrefix(text[q.end:], separator) { // a date: 2011-12-15
		return
	}
	q.any = append(slices.Clone(q.any), strconv.Itoa(first+1))
}

// readAfter reads what follows a number and changes its value: a half, a scale, a percentage, a
// number of decades or of dozens.
func (q *quantity) readAfter(text string, draft bool) {
	if end, ok := follows(text, q.end, "and", "a", "half"); ok {
		q.addHalf(end)
	}
	if power, both, end := scaleAfter(text, q.start, q.end, draft); power > 0 {
		if draft || !both {
			q.any = scaledComma(text, q.fact, end, draft)
		}
		q.power, q.end, q.taken, q.counts = power, end, true, true
		for _, half := range [][]string{{"et", "demi"}, {"and", "a", "half"}} {
			if end, ok := follows(text, q.end, half...); ok {
				q.addHalf(end)
			}
		}
		bare := q.any
		q.any = raised(bare, power)
		if both {
			q.any = append(slices.Clone(bare), q.any...)
		}
		if last := len(q.all) - 1; last >= 0 {
			q.all = append(slices.Clone(q.all[:last]), raised(q.all[last:], power)...)
		}
		return
	}
	for _, per := range []string{"pour", "per"} {
		for _, hundred := range []string{"cent", "mille"} {
			if end, ok := follows(text, q.end, per, hundred); ok {
				q.end, q.taken, q.counts = end, true, true
				return
			}
		}
	}
	start, end := nextWord(text, q.end)
	if start == end || start == q.end {
		return
	}
	unit := strings.ToLower(text[start:end])
	if years := units[unit]; years > 0 {
		for _, reading := range slices.Clone(q.any) {
			if v, err := strconv.Atoi(reading); err == nil && v < 1000 {
				q.any = append(slices.Clone(q.any), strconv.Itoa(v*years))
				q.taken = true
			}
		}
		return
	}
	for _, half := range []string{"demi", "demie"} { // « trois ans et demi »
		if _, ok := follows(text, end, "et", half); ok {
			bare := q.any
			q.addHalf(q.end)
			if !draft {
				q.any = append(q.any, bare...)
			}
		}
	}
}

// scaledComma returns the readings of a number that a scale follows, up to text[:end], without the
// wrong one when its comma may separate thousands: « €1,245 million » is over a billion, but
// « 1,245 million d'euros » is not. Only a symbol in a source, « 1,245 M€ », leaves both.
func scaledComma(text string, f fact, end int, draft bool) []string {
	whole, decimals, ok := strings.Cut(text[f.start:f.end], ",")
	if !ok || len(decimals) != 3 || len(f.any) < 2 || strings.Contains(f.any[0], ".") {
		return f.any
	}
	if draft {
		return []string{whole + "." + decimals}
	}
	from, to := nextWord(text, end)
	next, scale := text[from:to], skipSpace(text[f.end:end])
	switch {
	case scale == "M":
		return f.any
	case next == "de", next == "d", strings.HasSuffix(scale, "s"), strings.HasPrefix(scale, "milliard"), scale == "Md":
		return f.any[1:] // French, where the comma separates decimals
	}
	return f.any[:1]
}

// addHalf adds a half to the number, which ends now at end.
func (q *quantity) addHalf(end int) {
	var halves []string
	for _, reading := range q.any {
		if !strings.Contains(reading, ".") {
			halves = append(halves, reading+".5")
		}
	}
	if halves != nil {
		q.any, q.end, q.taken = halves, end, true
	}
}

// units are the units of time that a translation turns into years.
var units = map[string]int{
	"decade": 10, "decades": 10, "décennie": 10, "décennies": 10,
	"century": 100, "centuries": 100, "siècle": 100, "siècles": 100,
}

// raised returns readings times 1,000 to the power.
func raised(readings []string, power int) []string {
	all := make([]string, len(readings))
	for i, reading := range readings {
		for range power {
			reading = thousandfold(reading)
		}
		all[i] = reading
	}
	return all
}

// scaleAfter returns the scale that follows the number text[start:i], 0 when there is none, and its
// end. both tells that the number may as well have none: « 300 m ».
func scaleAfter(text string, start, i int, draft bool) (power int, both bool, end int) {
	from, end := nextWord(text, i)
	if from == end {
		return 0, false, i
	}
	raw := text[from:end]
	name := strings.ToLower(raw)
	if name == "de" { // « une trentaine de millions »
		from, next := nextWord(text, end)
		switch strings.ToLower(text[from:next]) {
		case "milliers", "millions", "milliards":
			return scaleAfter(text, start, end, draft)
		}
		return 0, false, i
	}
	_, afterSpace := nextWord(text, end)
	following := strings.ToLower(text[end:afterSpace])
	french := draft || strings.HasSuffix(name, "s") || following == " de" || strings.HasPrefix(following, " d") && len(following) == 2
	switch name {
	case "thousand", "mille", "millier", "milliers":
		return 1, false, end
	case "million", "millions":
		return 2, false, end
	case "milliard", "milliards":
		return 3, false, end
	case "billion", "billions":
		if french {
			return 4, false, end
		}
		return 3, false, end
	case "trillion", "trillions":
		if french {
			return 6, false, end
		}
		return 4, false, end
	}

	// An abbreviation.
	if end < len(text) && isDigit(text[end]) {
		return 0, false, i // 1m80
	}
	glued := from == i
	price := isPrice(text, start, end)
	switch {
	case name == "bn", (name == "md" || name == "mds" || name == "mrd" || name == "mrds") && raw != "MD":
		return 3, false, end
	case name == "tn", name == "trn":
		return 4, false, end
	case name == "mln", name == "mio", (name == "mn" || name == "m") && price:
		return 2, false, end
	case raw == "M" && (glued || !strings.HasPrefix(text[end:], ".")): // not « en 2026 M. Dorval »
		return 2, false, end
	case raw == "m", raw == "mn": // metres, minutes
		return 2, true, end
	case name == "b" && (price || raw == "B" && glued):
		return 3, !price, end
	case name == "t" && (price || raw == "T" && glued):
		return 4, !price, end
	}
	return 0, false, i
}

// currencies are the words of a currency, before a number or after its scale, with its sign.
var currencies = map[string]string{
	"usd": "$", "eur": "€", "gbp": "£", "chf": "chf", "euro": "€", "euros": "€", "dollar": "$", "dollars": "$",
	"pound": "£", "pounds": "£", "livres": "£",
}

const currencySigns = "$€£¥₹"

// isPrice tells whether a currency stands before text[start:] or after text[:end].
func isPrice(text string, start, end int) bool { return len(currenciesOf(text, start, end)) > 0 }

// currenciesOf returns the signs of the currencies that stand before text[start:] and after text[:end]: the
// 15 of « 12 € 15 $ » has two.
func currenciesOf(text string, start, end int) []string {
	var signs []string
	before := strings.TrimRight(text[max(0, start-8):start], " \u00a0\u202f")
	if r, _ := utf8.DecodeLastRuneInString(before); strings.ContainsRune(currencySigns, r) && r != utf8.RuneError {
		signs = append(signs, string(r))
	}
	if i := len(before) - 3; i >= 0 && currencies[strings.ToLower(before[i:])] != "" {
		signs = append(signs, currencies[strings.ToLower(before[i:])])
	}
	if r, _ := utf8.DecodeRuneInString(skipSpace(text[end:])); strings.ContainsRune(currencySigns, r) && r != utf8.RuneError {
		signs = append(signs, string(r))
	}
	from, to := nextWord(text, end)
	if sign := currencies[strings.ToLower(text[from:to])]; sign != "" {
		signs = append(signs, sign)
	}
	return signs
}

// sharing is what stands between the two numbers of a range.
var sharing = regexp.MustCompile(`^\s?(?:to|and|or|à|et|ou|-|–|—)\s?[$£€]?$`)

// shareScales gives to the first number of a range the scale of the second: « 2 to 3 billion ».
func shareScales(text string, found []quantity) {
	for i := 1; i < len(found); i++ {
		low, high := &found[i-1], found[i]
		if high.power == 0 || low.power > 0 || low.end > high.start || high.start-low.end > 12 ||
			!sharing.MatchString(text[low.end:high.start]) {
			continue
		}
		low.any = append(slices.Clone(low.any), raised(low.any, high.power)...)
		low.taken = true
	}
}

// otherWords hold a number without being one: no fact of a text, but a translation may write the
// number.
var otherWords = func() map[string][]string {
	words := map[string][]string{}
	for _, line := range strings.Split("0 nil midnight minuit|24 midnight minuit|12 noon midi|1 a an|"+
		"2 both twice pair couple double doubled doubling|3 triple tripled tripling treble trebled trio threefold|"+
		"4 quadruple quadrupled fourfold|0.5 half demi demie|0.25 quarter quart|10 decade décennie|100 century siècle|"+
		"14 fortnight|15 fortnight|1 premier première|2 seconde|3 tiers", "|") {
		fields := strings.Fields(line)
		for _, word := range fields[1:] {
			words[word] = append(words[word], fields[0])
		}
	}
	return words
}()

// inLetters returns the numbers that text writes in letters, and the keys of its other words.
func inLetters(text string, code spans, draft bool) ([]quantity, keys) {
	var found []quantity
	others := keys{}
	for i := 0; i < len(text); {
		r, size := utf8.DecodeRuneInString(text[i:])
		if !unicode.IsLetter(r) {
			i += size
			continue
		}
		end := lettersEnd(text, i)
		previous, _ := utf8.DecodeLastRuneInString(text[:i])
		if end-i > maxNumberWord || previous == '_' || unicode.IsDigit(previous) || code.at(i) != nil {
			i = end
			continue
		}
		if q, ok := readHalf(text, i, end, draft); ok {
			found = append(found, q)
			i = q.end
			continue
		}
		v, stop, derived := readCardinal(text, i)
		if stop == i {
			name := strings.ToLower(text[i:end])
			for _, key := range otherWords[name] {
				others.add(key)
			}
			if q := (quantity{fact: fact{start: i, end: end, any: []string{"1"}}}); name == "a" {
				if q.readAfter(text, draft); q.power > 0 { // « a billion »
					found = append(found, q)
					end = q.end
				}
			}
			i = end
			continue
		}
		digits := strconv.Itoa(v)
		if derived {
			others.add(digits)
			if v >= 20 && v < 100 && v%10 == 0 { // the nineties
				others.add("19" + digits)
			}
			i = stop
			continue
		}
		q := quantity{fact: fact{start: i, end: stop, any: []string{digits}}, counts: v > 2, taken: v > 2}
		if draft && v > 2 && !isFigure(text, i, stop) {
			q.counts = false
		}
		q.readAfter(text, draft)
		if q.power == 0 && v > 0 && v%1000 == 0 {
			q.power = 1 // « cinq à six mille »
		}
		found = append(found, q)
		i = max(stop, q.end)
	}
	return found, others
}

// isFigure tells whether the number in letters text[start:end] of a French text is one: not « un
// bus neuf », « un four », « 12 sept. » nor the town of Trente.
func isFigure(text string, start, end int) bool {
	before := strings.TrimRight(text[max(0, start-4):start], " \u00a0\u202f")
	previous, _ := utf8.DecodeLastRuneInString(before)
	first, _ := utf8.DecodeRuneInString(text[start:])
	if unicode.IsUpper(first) && len(before) > 0 && (unicode.IsLetter(previous) || previous == ',') {
		return false
	}
	from, to := nextWord(text, end)
	next := strings.ToLower(text[from:to])
	switch strings.ToLower(text[start:end]) {
	case "four", "cents":
		return false
	case fortyStem + "aine": // also the isolation of the sick
		return next == "de" || next == "d"
	case "sept":
		return !unicode.IsDigit(previous)
	case "neuf":
		for _, whole := range []string{"dix", "cent"} {
			if _, ok := follows(text, end, "sur", whole); ok {
				return true
			}
		}
		return (strings.HasSuffix(next, "s") || strings.HasSuffix(next, "x")) && !notPlural[next] || next == "pour" || units[next] > 0 ||
			strings.HasPrefix(next, "million") || strings.HasPrefix(next, "milliard")
	}
	return true
}

// notPlural are the words in s that may follow « neuf », new.
var notPlural = map[string]bool{
	"dans": true, "sans": true, "sous": true, "mais": true, "plus": true, "puis": true, "depuis": true, "après": true,
	"très": true, "pas": true, "vers": true, "dès": true, "alors": true, "lors": true, "moins": true, "hors": true, "près": true,
}

// readHalf reads the halves that make a number: « half a million », « demi-douzaine », half an hour.
func readHalf(text string, start, end int, draft bool) (quantity, bool) {
	value := "0.5"
	switch strings.ToLower(text[start:end]) {
	case "half", "demi":
	case "quarter": // « a quarter of a million »
		after, ok := follows(text, end, "of")
		if !ok {
			return quantity{}, false
		}
		value, end = "0.25", after
	default:
		return quantity{}, false
	}
	for _, article := range []string{"a", "an"} {
		if after, ok := follows(text, end, article); ok {
			end = after
		}
	}
	q := quantity{fact: fact{start: start, end: end, any: []string{value}}}
	if power, _, after := scaleAfter(text, start, end, draft); power > 0 {
		q.any, q.power, q.end, q.counts, q.taken = raised(q.any, power), power, after, true, true
		return q, true
	}
	from, to := nextWord(text, end)
	switch unit := strings.ToLower(text[from:to]); {
	case value == "0.25" && unit == "century":
		q.any = []string{"25"}
	case value == "0.25" && unit == "hour":
		q.any = []string{"15"}
	case value == "0.25":
		return quantity{}, false
	case unit == "dozen", unit == "douzaine":
		q.any, q.counts = []string{"6"}, true
	case unit == "hour", unit == "heure":
		q.any = []string{"30"}
	case unit == "century", unit == "siècle":
		q.any = []string{"50"}
	default:
		return quantity{}, false
	}
	q.end, q.taken = to, true
	return q, true
}

// readCardinal reads the number in letters at text[i:], under a million, and returns its end, i when
// there is none. derived tells an ordinal or a plural (« twenty-first », « nineties »).
func readCardinal(text string, i int) (v, end int, derived bool) {
	v, end, derived = readHundreds(text, i)
	if derived {
		return v, end, true
	}
	next, after, isOrdinal := wordValue(text, i, end)
	if next != 1000 {
		return v, end, false
	}
	if end == i {
		v = 1
	}
	v, end = v*1000, after
	if isOrdinal {
		return v, end, true
	}
	if rest, restEnd, ordinal := readRest(text, end, readHundreds, 1000); restEnd > end {
		return v + rest, restEnd, ordinal
	}
	return v, end, false
}

// readHundreds reads a number under 10,000 without « mille »: « trois cent vingt », nineteen hundred.
func readHundreds(text string, i int) (v, end int, derived bool) {
	v, end, derived = readTens(text, i)
	if derived {
		return v, end, true
	}
	next, after, isOrdinal := wordValue(text, i, end)
	switch {
	case end > i && next == 12 && v < 100: // two dozen
		return v * 12, after, isOrdinal
	case next != 100:
		return v, end, false
	case end == i:
		v = 1
	}
	v, end = v*100, after
	if isOrdinal {
		return v, end, true
	}
	if rest, restEnd, ordinal := readRest(text, end, readTens, 100); restEnd > end {
		return v + rest, restEnd, ordinal
	}
	return v, end, false
}

// readRest reads with read what follows a hundred or a thousand, unless it is a number of hundreds or
// of thousands itself: « one hundred and two hundred ».
func readRest(text string, i int, read func(string, int) (int, int, bool), unit int) (v, end int, derived bool) {
	start, stop := nextWord(text, i)
	if after, ok := follows(text, i, "and"); ok {
		start, stop = nextWord(text, after)
	}
	if start == stop {
		return 0, i, false
	}
	v, end, derived = read(text, start)
	if next, _, _ := wordValue(text, start, end); end == start || next == unit {
		return 0, i, false
	}
	return v, end, derived
}

// readTens reads a number under 100: « quatre-vingt-dix-sept », twenty one.
func readTens(text string, i int) (v, end int, derived bool) {
	end = i
	joined := ""
	from, to := i, lettersEnd(text, i)
	for n := 0; n < 4 && from < to && to-from <= maxNumberWord; n++ {
		name := strings.ToLower(text[from:to])
		base, ordinal := name, false
		if _, ok := numberWords[name]; !ok && (n == 0 || name != "et") {
			if base, ordinal = baseOf(name); base == "" {
				break
			}
		}
		joined = strings.TrimPrefix(joined+"-"+base, "-")
		value, ok := numberOf(joined)
		if !ok || value >= 100 {
			break
		}
		if base != "et" {
			v, end, derived = value, to, ordinal
		}
		if ordinal {
			break
		}
		from, to = nextWord(text, to)
	}
	return v, end, derived
}

// wordValue returns the value, 0 when it has none, and the end of the word that follows the number
// text[i:end], or of the one at text[i:] when that number is empty.
func wordValue(text string, i, end int) (v, stop int, derived bool) {
	start, stop := i, lettersEnd(text, i)
	if end > i {
		start, stop = nextWord(text, end)
	}
	name := strings.ToLower(text[start:stop])
	if v, ok := numberWords[name]; ok {
		return v, stop, false
	}
	base, derived := baseOf(name)
	return numberWords[base], stop, derived
}

// baseOf returns the number in letters of which name is an ordinal or a plural, "" when there is
// none: « cinquième », twelfth, nineties.
func baseOf(name string) (base string, derived bool) {
	name = strings.TrimSuffix(name, "s")
	switch name {
	case "first":
		return "one", true
	case "second":
		return "two", true
	case "third":
		return "three", true
	}
	if ending, ok := strings.CutPrefix(name, fortyStem); ok && (ending == "e" || ending == "aine") {
		return "forty", false
	}
	stem := ""
	switch {
	case strings.HasSuffix(name, "ième"):
		stem = strings.TrimSuffix(name, "ième")
	case strings.HasSuffix(name, "th"):
		stem = strings.TrimSuffix(name, "th")
	case strings.HasSuffix(name, "tie"): // nineties
		stem = name
	default:
		return "", false
	}
	if fixed, ok := stems[stem]; ok {
		return fixed, true
	}
	for _, ending := range []string{"", "e"} { // « quatrième », « trentième »
		if _, ok := numberWords[stem+ending]; ok {
			return stem + ending, true
		}
	}
	if tens, ok := strings.CutSuffix(stem, "ie"); ok { // twentieth, twenties
		if _, ok := numberWords[tens+"y"]; ok {
			return tens + "y", true
		}
	}
	return "", false
}

// fortyStem starts the French words for 40 and about 40, which numberWords lacks: the linter of English
// spelling takes both for quarantine, and wrote it there.
const fortyStem = "quarant"

// stems are those that an ordinal changes.
var stems = map[string]string{fortyStem: "forty", "cinqu": "cinq", "neuv": "neuf", "fif": "five", "eigh": "eight", "nin": "nine", "twelf": "twelve"}

// follows tells whether words follow text[:i], one separator before each, and returns their end.
func follows(text string, i int, words ...string) (int, bool) {
	for _, word := range words {
		start, end := nextWord(text, i)
		if start == i || !strings.EqualFold(text[start:end], word) {
			return i, false
		}
		i = end
	}
	return i, true
}

// nextWord returns the range of the letters that follow text[:i], after one space or hyphen at most.
// It is empty when there is none, or more than a number in letters has.
func nextWord(text string, i int) (start, end int) {
	start = i
	for _, separator := range []string{" ", "\u00a0", "\u202f", "-", "\u2011"} {
		if strings.HasPrefix(text[i:], separator) {
			start += len(separator)
			break
		}
	}
	// One rune more than the longest word, so that the time does not follow a giant one.
	bound := min(len(text), start+maxNumberWord+utf8.UTFMax)
	if end = lettersEnd(text[:bound], start); end-start > maxNumberWord || end == start {
		return i, i
	}
	return start, end
}

// lettersEnd returns the end of the letters that start at text[i].
func lettersEnd(text string, i int) int {
	for i < len(text) {
		r, size := utf8.DecodeRuneInString(text[i:])
		if !unicode.IsLetter(r) {
			break
		}
		i += size
	}
	return i
}
