package analysis

import (
	"bytes"
	"encoding/json"
	"math"
	"slices"
	"strings"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file reads the answers of the two calls that read the screen of a reel (RG-107, reel-images
// design D4, D9): the frames the model chose, then what it read, split, cleaned, bounded and with
// the tags of the analysis message neutralised. A screen text is the answer of a model that was shown
// a hostile picture: it is data, never trusted to keep the shape of a message.

// MaxScreenText and MaxScreenShown bound the written and the shown parts, in characters.
const (
	MaxScreenText  = store.MaxScreenText
	MaxScreenShown = store.MaxScreenShown
)

// Headings of the answer of the reading (docs/prompt/screen/read-prompt.md).
const (
	writtenHeading = "ÉCRIT À L'ÉCRAN"
	shownHeading   = "MONTRÉ"
	nothingWritten = "(rien d'écrit)"
)

// messageTags are the names of the blocks of the analysis message (docs/prompt/system-prompt.md): a
// screen text never opens nor closes one.
var messageTags = []string{
	"element", "contenu", "transcription", "ecran_ecrit", "ecran_montre", "fiche_actuelle", "passages_manquants", "referentiel",
}

// chosenFrames returns the frames to read, as indexes of seconds, the seconds of the frames of a
// video in its order, from the answer of the choice: the first JSON object of its text, read as
// {"choix": [{"n": <second>, …}]}. Numbers that are no frame of the video, or repeated, are left
// out; beyond MaxReadFrames, that many evenly spaced among them are kept. fallback is true when the
// answer gives no valid number: the frames are then evenly spaced over the video.
func chosenFrames(answer string, seconds []int) (chosen []int, fallback bool) {
	even := evenlySpaced(len(seconds), MaxReadFrames)
	start := strings.IndexByte(answer, '{')
	if start < 0 {
		return even, true
	}
	var choice struct {
		Choix []struct {
			N json.RawMessage `json:"n"`
		} `json:"choix"`
	}
	if json.NewDecoder(strings.NewReader(answer[start:])).Decode(&choice) != nil {
		return even, true
	}
	index := make(map[int]int, len(seconds))
	for i, s := range seconds {
		index[s] = i
	}
	seen := map[int]bool{}
	for _, c := range choice.Choix {
		var n float64
		if json.Unmarshal(c.N, &n) != nil || n != math.Trunc(n) || math.Abs(n) > 1e6 {
			continue
		}
		i, ok := index[int(n)]
		if !ok || seen[i] {
			continue
		}
		seen[i] = true
		chosen = append(chosen, i)
	}
	if len(chosen) == 0 {
		return even, true
	}
	slices.Sort(chosen)
	if len(chosen) > MaxReadFrames {
		thinned := make([]int, 0, MaxReadFrames)
		for _, i := range evenlySpaced(len(chosen), MaxReadFrames) {
			thinned = append(thinned, chosen[i])
		}
		chosen = thinned
	}
	return chosen, false
}

// evenlySpaced returns k indexes of n, evenly spaced from the first to the last, all of them when n
// is k or less.
func evenlySpaced(n, k int) []int {
	if n <= k {
		all := make([]int, n)
		for i := range all {
			all[i] = i
		}
		return all
	}
	picked := make([]int, k)
	for i := range picked {
		picked[i] = i * (n - 1) / (k - 1)
	}
	return picked
}

// readAnswer splits the answer of the reading at its last line that is exactly « MONTRÉ », spaces
// around it aside: before it, after a first line « ÉCRIT À L'ÉCRAN », what is written; after it, what
// is shown. « (rien d'écrit) » alone is nothing written; without the heading, the whole answer is
// written. cut tells that the answer stopped at its cap: its last line, unfinished, is dropped. Each
// part is then cleaned, its tags neutralised, and cut at a whole line to its bound.
func readAnswer(answer string, cut bool) (written, shown string) {
	lines := strings.Split(strings.ReplaceAll(answer, "\r\n", "\n"), "\n")
	if cut {
		lines = lines[:len(lines)-1]
	}
	split := -1
	for i, line := range lines {
		if strings.TrimSpace(line) == shownHeading {
			split = i
		}
	}
	before := lines
	if split >= 0 {
		before, shown = lines[:split], strings.Join(lines[split+1:], "\n")
	}
	for i, line := range before {
		if strings.TrimSpace(line) == "" {
			continue
		}
		if strings.TrimSpace(line) == writtenHeading {
			before = before[i+1:]
		}
		break
	}
	written = strings.Join(before, "\n")
	if strings.TrimSpace(written) == nothingWritten {
		written = ""
	}
	return screenPart(written, MaxScreenText), screenPart(shown, MaxScreenShown)
}

// KeptScreen returns the written and the shown parts of a reading as Hippo keeps them: cleaned, their
// tags neutralised, bounded (design D9). A case of the eval set gives them as kept already
// (internal/promptev): one that KeptScreen would change is no screen text Hippo could send.
func KeptScreen(written, shown string) (keptWritten, keptShown string) {
	return screenPart(written, MaxScreenText), screenPart(shown, MaxScreenShown)
}

// screenPart is text as it is kept (RG-24): valid, without control nor format characters but line
// breaks, the signs « < » and « > » of full width or small made plain, its tags neutralised, trimmed,
// and cut at the last whole line within bound characters, else after a word, else at the bound. A
// character that is not seen, or a sign that looks like another, never hides a tag.
func screenPart(text string, bound int) string {
	text = strings.Map(func(r rune) rune {
		switch {
		case r == '\n':
			return r
		case r == '\t':
			return ' '
		case r == '＜' || r == '﹤':
			return '<'
		case r == '＞' || r == '﹥':
			return '>'
		case unicode.IsControl(r), unicode.Is(unicode.Cf, r):
			return -1
		}
		return r
	}, strings.ToValidUTF8(text, ""))
	text = strings.TrimSpace(neutralised(text))
	if utf8.RuneCountInString(text) <= bound {
		return text
	}
	runes := []rune(text)
	if runes[bound] == '\n' { // the bound falls at the end of a line
		return strings.TrimSpace(string(runes[:bound]))
	}
	kept := string(runes[:bound])
	if end := strings.LastIndexByte(kept, '\n'); end > 0 {
		return strings.TrimSpace(kept[:end])
	}
	if end := strings.LastIndexFunc(kept, unicode.IsSpace); end > 0 && !unicode.IsSpace(runes[bound]) {
		return strings.TrimSpace(kept[:end])
	}
	return strings.TrimSpace(kept)
}

// neutralised is text whose every « < » or « </ » followed by the name of a block of the analysis
// message, case ignored, spaces between them allowed, becomes « ‹ »: a screen text never opens nor closes a block (design D9). The
// rest is kept.
func neutralised(text string) string {
	if !strings.Contains(text, "<") {
		return text
	}
	var b bytes.Buffer
	for i := 0; i < len(text); i++ {
		if text[i] == '<' && opensTag(text[i+1:]) {
			b.WriteString("‹")
			continue
		}
		b.WriteByte(text[i])
	}
	return b.String()
}

// opensTag tells whether rest, what follows a « < », names a block of the message, after a « / » or
// not, with spaces or not around it.
func opensTag(rest string) bool {
	rest = strings.TrimLeftFunc(rest, unicode.IsSpace)
	rest = strings.TrimLeftFunc(strings.TrimPrefix(rest, "/"), unicode.IsSpace)
	for _, name := range messageTags {
		if len(rest) >= len(name) && strings.EqualFold(rest[:len(name)], name) {
			return true
		}
	}
	return false
}
