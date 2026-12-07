package export

import (
	"strings"
	"testing"
)

func TestEscapeAIText(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"a heading-like line stays text", "# Titre\n---", "\\# Titre\n\\---"},
		{"every line start is escaped", "> cité\n- liste\n+ plus\n= égal\n=== souligné", "\\> cité\n\\- liste\n\\+ plus\n\\= égal\n\\=\\== souligné"},
		{"leading white space is removed", "    code indenté\n\t- tab", "code indenté\n\\- tab"},
		{"an ordered list marker is escaped", "1. un\n12) douze\n2026 est une année", "1\\. un\n12\\) douze\n2026 est une année"},
		{"a fence of backticks is escaped", "```go", "\\`\\`\\`go"},
		{"a fence of tildes is escaped", "~~~~", "\\~\\~\\~\\~"},
		{"HTML is inert", "<script>x</script>", "&lt;script>x&lt;/script>"},
		{"wiki links are inert", "[[Page]]", "\\[\\[Page\\]\\]"},
		{"a tag is inert", "voir #astuce", "voir \\#astuce"},
		{"a sharp inside a word is kept", "C# et F#", "C# et F#"},
		{"a sharp before a space is kept", "le # seul", "le # seul"},
		{"math is inert", "de $5 à $10", "de \\$5 à \\$10"},
		{"comments are inert", "%%caché%%", "\\%\\%caché\\%\\%"},
		{"a single percent is kept", "50 %", "50 %"},
		{"highlights are inert", "==surligné==", "\\=\\=surligné\\=\\="},
		{"strikethrough is inert", "~~barré~~", "\\~\\~barré\\~\\~"},
		{"a single tilde is kept", "~ 5 min", "~ 5 min"},
		{"a table pipe is escaped", "a | b", "a \\| b"},
		{"a backslash is escaped", `C:\dossier`, `C:\\dossier`},
		{"bold is kept", "**important**", "**important**"},
		{"bold across lines of one text is kept", "**début\nfin**", "**début\nfin**"},
		{"an unpaired bold is escaped", "**a** et **b", "\\*\\*a\\*\\* et \\*\\*b"},
		{"a single star is escaped", "2 * 3 et *italique*", "2 \\* 3 et \\*italique\\*"},
		{"a run of three stars is escaped", "***", "\\*\\*\\*"},
		{"inline code is kept", "`go test -run X*`", "`go test -run X*`"},
		{"inline code keeps what it holds", "lancer `a | b` puis `[[x]]`", "lancer `a | b` puis `[[x]]`"},
		{"a double-backtick span is kept", "``a ` b``", "``a ` b``"},
		{"an unmatched backtick is escaped", "l'apostrophe ` seule", "l'apostrophe \\` seule"},
		{"a span is closed by a run of its own length only", "``a` b", "\\`\\`a\\` b"},
		{"an underscore between letters is kept", "snake_case et 1_000", "snake_case et 1_000"},
		{"an underscore at a word edge is escaped", "_souligné_ et __init__", "\\_souligné\\_ et \\_\\_init\\_\\_"},
		{"plain text is unchanged", "L'eau de cuisson, à 100 °C.", "L'eau de cuisson, à 100 °C."},
		{"CRLF ends a line", "un\r\ndeux", "un\ndeux"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := strings.Join(aiLines(tt.in), "\n"); got != tt.want {
				t.Errorf("aiLines(%q) =\n%q\nwant\n%q", tt.in, got, tt.want)
			}
		})
	}
}

func TestAISingleLine(t *testing.T) {
	if got := aiLine("un\ndeux\r\ntrois"); got != "un deux trois" {
		t.Errorf("aiLine = %q, want the line breaks as spaces", got)
	}
	tests := []struct{ in, want string }{
		{"Le C#", "Le C\\#"},
		{"Titre ##", "Titre \\#\\#"},
		{"Titre ## ", "Titre \\#\\#"},
		{"# Titre", "\\# Titre"},
		{"Titre `#`", "Titre `#`"},
	}
	for _, tt := range tests {
		if got := aiHeading(tt.in); got != tt.want {
			t.Errorf("aiHeading(%q) = %q, want %q", tt.in, got, tt.want)
		}
	}
}

func TestLists(t *testing.T) {
	t.Run("a multi-line list entry stays in its item", func(t *testing.T) {
		got := bulletList([]string{"Ne pas mélanger\n- autre", "Second"})
		want := "- Ne pas mélanger\n  \\- autre\n- Second"
		if got != want {
			t.Errorf("list =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("a numbered entry is indented by the width of its marker", func(t *testing.T) {
		entries := make([]string, 10)
		for i := range entries {
			entries[i] = "étape"
		}
		entries[9] = "dixième\nsuite"
		got := numberedList(entries)
		if !strings.HasPrefix(got, "1. étape\n2. étape") || !strings.HasSuffix(got, "10. dixième\n    suite") {
			t.Errorf("list =\n%s", got)
		}
	})
	t.Run("a blank line inside an entry stays blank", func(t *testing.T) {
		if got, want := bulletList([]string{"un\n\ndeux"}), "- un\n\n  deux"; got != want {
			t.Errorf("list = %q, want %q", got, want)
		}
	})
	t.Run("empty entries are left out", func(t *testing.T) {
		if got := bulletList([]string{" ", "\n"}); got != "" {
			t.Errorf("list = %q, want nothing", got)
		}
	})
}

func TestCodeBlock(t *testing.T) {
	t.Run("code holding a fence gets a longer fence and is kept byte for byte", func(t *testing.T) {
		code := "echo a\n```\nfin"
		got := strings.Join(codeBlock("bash", code, nil), "\n\n")
		if want := "````bash\n" + code + "\n````"; got != want {
			t.Errorf("block =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("a fence is three backticks at least", func(t *testing.T) {
		got := strings.Join(codeBlock("go", "a := `x`\n", nil), "\n\n")
		if want := "```go\na := `x`\n```"; got != want {
			t.Errorf("block =\n%s\nwant\n%s", got, want)
		}
	})
	t.Run("a language with spaces is reduced", func(t *testing.T) {
		got := codeBlock("shell `zsh`", "ls", nil)
		if !strings.HasPrefix(got[0], "```shellzsh\n") {
			t.Errorf("block = %q, want the language shellzsh", got[0])
		}
		if got := codeBlock("c# <x>", "x", nil); !strings.HasPrefix(got[0], "```c#x\n") {
			t.Errorf("block = %q, want the language c#x", got[0])
		}
	})
	t.Run("the caption is an italic paragraph under the fence", func(t *testing.T) {
		caption := "Lance [le] test"
		got := codeBlock("go", "go test", &caption)
		if len(got) != 2 || got[1] != "*Lance \\[le\\] test*" {
			t.Errorf("block = %q, want the caption under it, escaped", got)
		}
		empty := " "
		if got := codeBlock("go", "go test", &empty); len(got) != 1 {
			t.Errorf("block = %q, want no caption", got)
		}
	})
}

func TestLinks(t *testing.T) {
	tests := []struct {
		name, label, url, want string
	}{
		{"a link label cannot close the link", "JEP [draft]", "https://openjdk.org/jeps/1 (x)", "[JEP \\[draft\\]](https://openjdk.org/jeps/1%20%28x%29)"},
		{"angle brackets are encoded", "doc", "http://example.com/<a>", "[doc](http://example.com/%3Ca%3E)"},
		{"a scheme in capitals is a web link", "doc", "HTTPS://example.com", "[doc](HTTPS://example.com)"},
		{"another scheme is text", "clic", "javascript:alert(1)", "clic : javascript:alert(1)"},
		{"a relative URL is text", "doc", "/docs", "doc : /docs"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := link(tt.label, tt.url); got != tt.want {
				t.Errorf("link = %q, want %q", got, tt.want)
			}
		})
	}
	t.Run("a place opens in Plans", func(t *testing.T) {
		if got, want := mapsLink("Café (Lyon) & co"), "[Ouvrir dans Plans](https://maps.apple.com/?q=Caf%C3%A9+%28Lyon%29+%26+co)"; got != want {
			t.Errorf("maps link = %q, want %q", got, want)
		}
	})
}

func TestUserText(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"annotations in Markdown are kept", "- à tester\n# idée", "- à tester\n# idée"},
		{"CRLF becomes LF", "un\r\ndeux\r\n", "un\ndeux"},
		{"an open fence is closed", "voir :\n```go\nx := 1", "voir :\n```go\nx := 1\n```"},
		{"an open tilde fence is closed with its length", "~~~~\nx", "~~~~\nx\n~~~~"},
		{"a closed fence is left alone", "```\nx\n```\nfin", "```\nx\n```\nfin"},
		{"a shorter run does not close a fence", "````\n```\nx", "````\n```\nx\n````"},
		{"a fence indented by three spaces opens", "   ```\nx", "   ```\nx\n```"},
		{"four spaces are no fence", "    ```\nx", "    ```\nx"},
		{"backticks in the info string are no fence", "``` a`b\nx", "``` a`b\nx"},
		{"HTML is the user's", "<b>gras</b>", "<b>gras</b>"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := userText(tt.in); got != tt.want {
				t.Errorf("userText(%q) =\n%q\nwant\n%q", tt.in, got, tt.want)
			}
		})
	}
}
