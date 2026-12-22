package naming_test

import (
	"regexp"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
)

func TestTag(t *testing.T) {
	long := strings.Repeat("abcdefghi-", 4) + "jklmn" // 45 runes
	tests := []struct {
		name, in, want string
	}{
		{"spaces and capitals become a dash and lower case", "Spring Boot", "spring-boot"},
		{"a plain tag is kept", "java", "java"},
		{"accents are removed", "Électronique", "electronique"},
		{"underscores become dashes", "machine_learning", "machine-learning"},
		{"capital accented letters are folded", "ÉCOLE", "ecole"},
		{"a run of separators gives one dash and edges are trimmed", "--a__b  c--", "a-b-c"},
		{"a tag is cut to 40 runes without a trailing dash", long, "abcdefghi-abcdefghi-abcdefghi-abcdefghi"},
		{"a tag cut mid-word keeps 40 runes", strings.Repeat("a", 45), strings.Repeat("a", 40)},
		{"other characters are kept for the schema to refuse", "c++", "c++"},
		{"a ligature without decomposition is kept", "œuvre", "œuvre"},
		{"a digraph letter is lower-cased", "Ǆ", "ǆ"},
		{"tabs and newlines are separators", "a\tb\nc", "a-b-c"},
		{"a tag of separators only is empty", " _- ", ""},
		{"an empty tag stays empty", "", ""},
		{"digits are kept", "Go 1.22", "go-1.22"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			got := naming.Tag(tt.in)
			if got != tt.want {
				t.Errorf("Tag(%q) = %q, want %q", tt.in, got, tt.want)
			}
			if n := utf8.RuneCountInString(got); n > naming.MaxTagLength {
				t.Errorf("Tag(%q) has %d runes, want at most %d", tt.in, n, naming.MaxTagLength)
			}
		})
	}
}

func TestTypeKey(t *testing.T) {
	keyPattern := regexp.MustCompile(`^[a-z][a-z0-9_]{1,30}$`) // ContentTypeKey of api/openapi.yaml
	for _, tt := range []struct{ name, in, want string }{
		{"a plain name is lower-cased", "Podcast", "podcast"},
		{"accents go and a space becomes an underscore", "Idée de cadeau", "idee_de_cadeau"},
		{"a run of other characters gives one underscore", "Jeu  &  société", "jeu_societe"},
		{"edges are trimmed", " «Film» ! ", "film"},
		{"a letter without decomposition is no letter of a key", "Cœur", "c_ur"},
		{"digits inside are kept", "Plan B 2", "plan_b_2"},
		{"a digit first gets type_", "3D", "type_3d"},
		{"a digit after a trimmed edge gets type_", "(3) D", "type_3_d"},
		{"one character gets type_", "C", "type_c"},
		{"a name of another script gives type", "本", "type"},
		{"an empty name gives type", "", "type"},
		{"two characters are enough", "BD", "bd"},
		{"a key is cut to 31 characters", strings.Repeat("a", 40), strings.Repeat("a", 31)},
		{"a cut leaves no underscore at the edge", strings.Repeat("a", 30) + " bcd", strings.Repeat("a", 30)},
		{"type_ counts in the 31 characters", strings.Repeat("7", 40), "type_" + strings.Repeat("7", 26)},
	} {
		t.Run(tt.name, func(t *testing.T) {
			got := naming.TypeKey(tt.in)
			if got != tt.want {
				t.Errorf("TypeKey(%q) = %q, want %q", tt.in, got, tt.want)
			}
			if !keyPattern.MatchString(got) {
				t.Errorf("TypeKey(%q) = %q, not a content type key", tt.in, got)
			}
		})
	}
}

func TestIsTag(t *testing.T) {
	for _, tt := range []struct {
		in   string
		want bool
	}{
		{"go", true},
		{"spring-boot", true},
		{"go-1-22", true},
		{strings.Repeat("a", 40), true},
		{"", false},
		{"c++", false},
		{"cœur", false},
		{"go-", false},
		{"-go", false},
		{"a--b", false},
		{"Go", false},
		{"go 1", false},
		{"go_lang", false},
		{"go.1", false},
	} {
		if got := naming.IsTag(tt.in); got != tt.want {
			t.Errorf("IsTag(%q) = %v, want %v", tt.in, got, tt.want)
		}
	}
}

func TestCategoryKey(t *testing.T) {
	tests := []struct {
		name, in, want string
	}{
		{"edges are trimmed and accents removed", "  ménage ", "menage"},
		{"capital accents are folded", "Ménage", "menage"},
		{"inner spaces are collapsed", "Java  &  Spring", "java & spring"},
		{"different words stay different", "Java et Spring", "java et spring"},
		{"capitals are lower-cased", "KUBERNETES", "kubernetes"},
		{"tabs and newlines collapse into one space", "Infra\t&\n DevOps", "infra & devops"},
		{"punctuation is kept", "CI/CD", "ci/cd"},
		{"underscores and dashes are kept", "Auto-hébergement_x", "auto-hebergement_x"},
		{"a ligature without decomposition is kept", "Œuvre", "œuvre"},
		{"a name of spaces only is empty", "   ", ""},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := naming.CategoryKey(tt.in); got != tt.want {
				t.Errorf("CategoryKey(%q) = %q, want %q", tt.in, got, tt.want)
			}
		})
	}
}

func TestNFC(t *testing.T) {
	nfd := "Cafe\u0301"
	if got := naming.NFC(nfd); got != "Café" {
		t.Errorf("NFC(%q) = %q, want %q", nfd, got, "Café")
	}
	if got := naming.NFC("Café"); got != "Café" {
		t.Errorf("NFC of an NFC name changed it: %q", got)
	}
}

func TestFileKey(t *testing.T) {
	tests := []struct {
		name string
		a, b string
		same bool
	}{
		{"the NFC and NFD forms of Café share a key", "Café", "Cafe\u0301", true},
		{"Go and GO share a key", "Go", "GO", true},
		{"accents are not removed", "Cafe", "Café", false},
		{"a Cyrillic letter is another letter", "Java", "Jav\u0430", false},
		{"the capital and small sharp s fold through upper case", "ß", "ẞ", true},
		{"the final sigma folds with the sigma", "ΣΑΣ", "σας", true},
		{"spaces count", "Go", "G o", false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			ka, kb := naming.FileKey(tt.a), naming.FileKey(tt.b)
			if (ka == kb) != tt.same {
				t.Errorf("FileKey(%q) = %q, FileKey(%q) = %q, same %v, want %v", tt.a, ka, tt.b, kb, ka == kb, tt.same)
			}
		})
	}
}
