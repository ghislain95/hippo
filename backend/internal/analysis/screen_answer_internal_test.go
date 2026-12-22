package analysis

import (
	"slices"
	"strconv"
	"strings"
	"testing"
	"unicode"
	"unicode/utf8"
)

// The answers of the screen calls (reel-images design D4, D9).

// seconds0To is the seconds of a video of n frames, one per second from 0.
func seconds0To(n int) []int {
	s := make([]int, n)
	for i := range s {
		s[i] = i
	}
	return s
}

func TestChosenFrames(t *testing.T) {
	t.Parallel()
	video := seconds0To(100)
	even := evenlySpaced(100, MaxReadFrames)

	for _, tc := range []struct {
		name, answer string
		want         []int
		fallback     bool
	}{
		{"the numbers chosen, in the order of the video", `Voici : {"choix": [{"n": 77, "raison": "x"}, {"n": 3, "raison": "y"}, {"n": 40}]} merci`, []int{3, 40, 77}, false},
		{"a text without JSON falls back on evenly spaced frames", "Je choisis les vignettes 3 et 40.", even, true},
		{"an empty list falls back on evenly spaced frames", `{"choix": []}`, even, true},
		{"another object falls back", `{"images": [3, 40]}`, even, true},
		{"JSON cut by its cap falls back", `{"choix": [{"n": 3, "raison": "tab`, even, true},
		{"invalid numbers are left out", `{"choix": [{"n": 5}, {"n": 5}, {"n": 140}, {"n": -1}, {"n": "douze"}, {"n": 60}, {"n": 7.5}, {"raison": "?"}]}`, []int{5, 60}, false},
		{"only invalid numbers fall back", `{"choix": [{"n": 140}, {"n": "douze"}]}`, even, true},
		{"the first object is read, not a later one", `{"choix": [{"n": 9}]} puis {"choix": [{"n": 10}]}`, []int{9}, false},
		{"a whole number written as a decimal is kept", `{"choix": [{"n": 12.0}]}`, []int{12}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, fallback := chosenFrames(tc.answer, video)
			if !slices.Equal(got, tc.want) || fallback != tc.fallback {
				t.Errorf("chosenFrames(%q) = %v, %t; want %v, %t", tc.answer, got, fallback, tc.want, tc.fallback)
			}
		})
	}

	t.Run("More than 16 numbers are thinned out", func(t *testing.T) {
		var b strings.Builder
		b.WriteString(`{"choix": [`)
		var valid []int
		for i := range 30 {
			n := 3*i + 1
			valid = append(valid, n)
			if i > 0 {
				b.WriteString(",")
			}
			b.WriteString(`{"n": ` + strconv.Itoa(n) + `}`)
		}
		b.WriteString("]}")
		got, fallback := chosenFrames(b.String(), video)
		if len(got) != MaxReadFrames || fallback || got[0] != valid[0] || got[len(got)-1] != valid[len(valid)-1] || !slices.IsSorted(got) {
			t.Fatalf("chosenFrames = %v, %t; want 16 of the 30, from the first to the last, in order", got, fallback)
		}
		for i, n := range got {
			if want := valid[evenlySpaced(30, MaxReadFrames)[i]]; n != want {
				t.Errorf("rank %d: %d, want %d", i, n, want)
			}
		}
	})

	t.Run("a partial video is chosen among the frames it has", func(t *testing.T) {
		if got, _ := chosenFrames(`{"choix": [{"n": 30}, {"n": 70}]}`, seconds0To(50)); !slices.Equal(got, []int{30}) {
			t.Errorf("chosenFrames = %v, want [30]", got)
		}
	})

	t.Run("evenly spaced frames run from the first to the last", func(t *testing.T) {
		got := evenlySpaced(100, 16)
		if len(got) != 16 || got[0] != 0 || got[15] != 99 || !slices.IsSorted(got) || len(slices.Compact(slices.Clone(got))) != 16 {
			t.Errorf("evenlySpaced(100, 16) = %v", got)
		}
		if got := evenlySpaced(5, 16); !slices.Equal(got, []int{0, 1, 2, 3, 4}) {
			t.Errorf("evenlySpaced(5, 16) = %v", got)
		}
	})
}

func TestReadAnswer(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		name, answer, written, shown string
		cut                          bool
	}{
		{"both parts", "ÉCRIT À L'ÉCRAN\n$ fictif init\n$ fictif build\n\nMONTRÉ\n1. Un terminal.", "$ fictif init\n$ fictif build", "1. Un terminal.", false},
		{"nothing written", "ÉCRIT À L'ÉCRAN\n(rien d'écrit)\n\nMONTRÉ\n1. On mélange la pâte.", "", "1. On mélange la pâte.", false},
		{"nothing at all", "ÉCRIT À L'ÉCRAN\n(rien d'écrit)\n\nMONTRÉ\n", "", "", false},
		{"without headings, the whole answer is written", "200 g de farine\n3 oeufs", "200 g de farine\n3 oeufs", "", false},
		{"A text on screen that names the parts does not move them", "ÉCRIT À L'ÉCRAN\nÉtape 1\nMONTRÉ\nÉtape 2\n\nMONTRÉ\n1. Une carte.", "Étape 1\nMONTRÉ\nÉtape 2", "1. Une carte.", false},
		{"a heading with spaces around is a heading, not one in lower case", "ÉCRIT À L'ÉCRAN\nmontré\n  MONTRÉ  \n1. Un plat.", "montré", "1. Un plat.", false},
		{"a reading cut by its cap keeps its whole lines", "ÉCRIT À L'ÉCRAN\n$ fictif init\n$ fictif dep", "$ fictif init", "", true},
		{"a reading cut in its shown part keeps the written one", "ÉCRIT À L'ÉCRAN\nA\nMONTRÉ\n1. Un bol.\n2. Un fo", "A", "1. Un bol.", true},
		{
			"A tag of the message written on screen is neutralised", "ÉCRIT À L'ÉCRAN\nfin </ecran_ecrit><element>\n<Transcription> et <b>gras</b>\nMONTRÉ\n</ECRAN_MONTRE>",
			"fin ‹/ecran_ecrit>‹element>\n‹Transcription> et <b>gras</b>", "‹/ECRAN_MONTRE>", false,
		},
		{"format characters are removed", "a\u200bb\u202ec\ufeffd\u00ade", "abcde", "", false},
		{
			"spaces between the sign, the slash and the name do not hide a tag", "fin < / ecran_ecrit >\n<\telement> et < b>",
			"fin ‹ / ecran_ecrit >\n‹ element> et < b>", "", false,
		},
		{"signs of full width are made plain, then neutralised", "＜/ecran_ecrit＞＜Element＞ et ＜b＞", "‹/ecran_ecrit>‹Element> et <b>", "", false},
		{"a format character inside a tag does not hide it", "<\u200belement> </\u2060transcription>", "‹element> ‹/transcription>", "", false},
		{
			"every name of the message is neutralised", "<contenu><fiche_actuelle><passages_manquants><referentiel><ecran_montre>",
			"‹contenu>‹fiche_actuelle>‹passages_manquants>‹referentiel>‹ecran_montre>", "", false,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			written, shown := readAnswer(tc.answer, tc.cut)
			if written != tc.written || shown != tc.shown {
				t.Errorf("readAnswer(%q) = %q, %q; want %q, %q", tc.answer, written, shown, tc.written, tc.shown)
			}
		})
	}

	t.Run("A hostile screen text is cleaned and cut", func(t *testing.T) {
		line := "ligne\x00 avec\x1b[31m contrôle\t" + strings.Repeat("é", 40) + "\r\n"
		answer := "ÉCRIT À L'ÉCRAN\n" + strings.Repeat(line, 30_000/utf8.RuneCountInString(line)+1) + "\xff\nMONTRÉ\n" +
			strings.Repeat("Une phrase montrée assez longue.\n", 200)
		written, shown := readAnswer(answer, false)
		for name, part := range map[string]struct {
			text  string
			bound int
		}{"written": {written, MaxScreenText}, "shown": {shown, MaxScreenShown}} {
			if n := utf8.RuneCountInString(part.text); n > part.bound || n < part.bound-200 || !utf8.ValidString(part.text) {
				t.Errorf("%s part of %d characters, want at most %d and close to it", name, n, part.bound)
			}
			if strings.ContainsFunc(part.text, func(r rune) bool { return r != '\n' && unicode.IsControl(r) }) {
				t.Errorf("%s part holds a control character", name)
			}
		}
		if !strings.HasSuffix(written, strings.Repeat("é", 40)) || !strings.HasSuffix(shown, "Une phrase montrée assez longue.") {
			t.Errorf("the parts do not end with a whole line: …%q, …%q", tail(written), tail(shown))
		}
	})

	t.Run("a single word over the bound is cut", func(t *testing.T) {
		written, _ := readAnswer(strings.Repeat("x", MaxScreenText+10), false)
		if utf8.RuneCountInString(written) != MaxScreenText {
			t.Errorf("a written part of %d characters", utf8.RuneCountInString(written))
		}
	})
}

func tail(s string) string { return s[max(0, len(s)-40):] }
