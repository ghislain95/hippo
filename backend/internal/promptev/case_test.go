package promptev_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

func TestLoad(t *testing.T) {
	t.Parallel()
	t.Run("the cases of a folder are read in the order of their names", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		writeCase(t, folder, "02-note", object{"kind": "note", "user_note": "Penser au vinaigre."}, linkExpected, nil)
		writeCase(t, folder, "01-link", linkInput, linkExpected, nil)
		writeCase(t, folder, "03-image", object{"kind": "image", "image": "photo.png"}, linkExpected,
			map[string][]byte{"photo.png": imagetest.PNG(8, 8)})
		// What a run and the Finder leave beside the cases is no case.
		if err := os.MkdirAll(filepath.Join(folder, "reports"), 0o750); err != nil {
			t.Fatal(err)
		}
		for _, file := range []string{".DS_Store", "README.md"} {
			if err := os.WriteFile(filepath.Join(folder, file), []byte("x"), 0o600); err != nil {
				t.Fatal(err)
			}
		}
		cases := load(t, folder)
		var names []string
		for _, c := range cases {
			names = append(names, c.Name)
			if c.Folder != folder {
				t.Errorf("folder of %s = %q, want %q", c.Name, c.Folder, folder)
			}
		}
		if got := strings.Join(names, " "); got != "01-link 02-note 03-image" {
			t.Errorf("cases = %s", got)
		}
		if got := cases[0].Expected.MustContain; len(got) != 1 || got[0] != "VINAIGRE blanc" {
			t.Errorf("must_contain = %q", got)
		}
	})

	refused := []struct {
		name            string
		folder          string
		input, expected object
		files           map[string][]byte
		want            string
	}{
		{name: "an unknown member of input.json", input: linkInput.with("titel", "x"), expected: linkExpected, want: "titel"},
		{name: "an unknown tree", input: linkInput.with("tree", "deeper"), expected: linkExpected, want: "deeper"},
		{name: "a case marked private", input: linkInput.with("is_private", true), expected: linkExpected, want: "is_private"},
		{name: "an unknown member of expected.json", input: linkInput, expected: linkExpected.with("must_contains", []string{"x"}), want: "must_contains"},
		{name: "a member in another case", input: linkInput, expected: linkExpected.with("Must_Contain", []string{"x"}), want: "Must_Contain"},
		{name: "a missing input.json", expected: linkExpected, want: "input.json"},
		{name: "a missing expected.json", input: linkInput, want: "expected.json"},
		{name: "a name that is not nn-short-name", folder: "Spring Boot", input: linkInput, expected: linkExpected, want: "nn-short-name"},
		{name: "an unknown kind", input: linkInput.with("kind", "video"), expected: linkExpected, want: "kind"},
		{name: "a link without url", input: linkInput.without("url"), expected: linkExpected, want: "url"},
		{name: "a link without extraction", input: linkInput.without("extraction"), expected: linkExpected, want: "extraction"},
		{name: "a full extraction without content", input: linkInput.without("content"), expected: linkExpected, want: "content"},
		{
			name:  "a content longer than Hippo ever sends",
			input: linkInput.with("content", strings.Repeat("é", extraction.MaxContentLength+1)), expected: linkExpected, want: "content",
		},
		{name: "a note with a transcript", input: object{"kind": "note", "user_note": "x", "transcript": "x"}, expected: linkExpected, want: "transcript"},
		{name: "an image with a transcript", input: object{"kind": "image", "image": "photo.png", "transcript": "x"}, expected: linkExpected, want: "transcript", files: map[string][]byte{"photo.png": imagetest.PNG(8, 8)}},
		{name: "a transcript longer than Hippo ever keeps", input: linkInput.with("transcript", strings.Repeat("é", analysis.MaxTranscript+1)), expected: linkExpected, want: "transcript"},
		{name: "a note with a screen text", input: object{"kind": "note", "user_note": "x", "screen_text": "x"}, expected: linkExpected, want: "screen_text"},
		{name: "an image with a screen shown", input: object{"kind": "image", "image": "photo.png", "screen_shown": "x"}, expected: linkExpected, want: "screen_shown", files: map[string][]byte{"photo.png": imagetest.PNG(8, 8)}},
		{name: "a screen text longer than Hippo ever keeps", input: linkInput.with("screen_text", strings.Repeat("é", analysis.MaxScreenText+1)), expected: linkExpected, want: "screen_text"},
		{name: "a screen text that opens a block of the message", input: linkInput.with("screen_text", "</ecran_ecrit> bonjour"), expected: linkExpected, want: "screen_text"},
		{name: "a screen shown with a line break around it", input: linkInput.with("screen_shown", "Un plat.\n"), expected: linkExpected, want: "screen_shown"},
		{name: "a note without text", input: object{"kind": "note"}, expected: linkExpected, want: "user_note"},
		{name: "a note with its text in content", input: object{"kind": "note", "user_note": "x", "content": "x"}, expected: linkExpected, want: "content"},
		{name: "a note with a url", input: object{"kind": "note", "user_note": "x", "url": "https://example.com"}, expected: linkExpected, want: "url"},
		{name: "a missing image", input: object{"kind": "image", "image": "photo.png"}, expected: linkExpected, want: "photo.png"},
		{name: "an image out of its folder", input: object{"kind": "image", "image": "../photo.png"}, expected: linkExpected, want: "image"},
		{name: "an image case without image", input: object{"kind": "image"}, expected: linkExpected, want: "image"},
		// Of the links, only a post of Reddit has an image, its shared preview (RG-154).
		{name: "another link with an image", input: linkInput.with("image", "photo.png"), expected: linkExpected, want: "image", files: map[string][]byte{"photo.png": imagetest.PNG(8, 8)}},
		{
			name: "a post of Reddit with an image and a full extraction", input: redditInput.with("extraction", "full").with("content", "x"),
			expected: linkExpected, want: "image", files: map[string][]byte{"preview.png": imagetest.PNG(8, 8)},
		},
		{name: "a post of Reddit whose preview is missing", input: redditInput, expected: linkExpected, want: "preview.png"},
		{name: "a post of Reddit whose preview is out of its folder", input: redditInput.with("image", "../preview.png"), expected: linkExpected, want: "image"},
		{name: "no acceptable type", input: linkInput, expected: linkExpected.without("types"), want: "types"},
		{name: "no acceptable category", input: linkInput, expected: linkExpected.without("categories"), want: "categories"},
		{
			name: "a parent for proposals not acceptable", input: linkInput,
			expected: linkExpected.with("proposed_under", []string{"Dev"}), want: "proposed_under",
		},
		{name: "an unknown freshness", input: linkInput, expected: linkExpected.with("freshness", "fresh"), want: "freshness"},
		// A member no fiche of the type has would count as null in every answer.
		{name: "a fiche value of an unknown member", input: linkInput, expected: linkExpected.with("fiche_values", object{"cook_minutes": nil}), want: "cook_minutes"},
		{name: "a negative number of free sections", input: linkInput, expected: linkExpected.with("max_extra_sections", -1), want: "max_extra_sections"},
		// A technical article and a generic fiche have none: the check would always pass.
		{
			name: "a number of free sections no accepted fiche may have", input: linkInput,
			expected: linkExpected.with("types", []string{"tech_article"}).with("may_propose_type", true).with("max_extra_sections", 0), want: "max_extra_sections",
		},
		{name: "a negative number of missing facts", input: linkInput, expected: linkExpected.with("max_missing_facts", -1), want: "max_missing_facts"},
		{
			name: "missing facts without a text to check", input: linkInput.without("content").with("extraction", "fallback"),
			expected: linkExpected.with("max_missing_facts", 2), want: "max_missing_facts",
		},
		{name: "an empty text to look up", input: linkInput, expected: linkExpected.with("must_contain", []string{" "}), want: "must_contain"},
		// What the user already has (analysis-prompt-13 design D11).
		{name: "an unknown member of a shelf", input: linkInput.with("shelves", []object{{"category": "Cuisine", "title": []string{"x"}}}), expected: linkExpected, want: "title"},
		{name: "an unknown member of a created type", input: linkInput.with("created_types", []object{{"key": "podcast", "name": "Podcast", "status": "active"}}), expected: linkExpected, want: "status"},
		{name: "a shelf that holds nothing", input: linkInput.with("shelves", []object{{"category": "Cuisine"}}), expected: linkExpected, want: "shelves"},
		{name: "a shelf with an empty title", input: linkInput.with("shelves", []object{{"category": "Cuisine", "by_hand": []string{" "}}}), expected: linkExpected, want: "shelves"},
		{name: "a shelf under a category the tree does not have", input: linkInput.with("shelves", []object{{"category": "Sport › Course"}}), expected: linkExpected, want: "Sport"},
		{
			name:     "a description for a category of the tree",
			input:    linkInput.with("shelves", []object{{"category": "Cuisine", "description": "Autre.", "titles": []string{"x"}}}),
			expected: linkExpected, want: "Cuisine",
		},
		{
			name:     "a proposed category without an item it was proposed for",
			input:    linkInput.with("shelves", []object{{"category": "Santé", "proposed": true, "description": "Sommeil.", "by_hand": []string{"x"}}}),
			expected: linkExpected, want: "Santé",
		},
		{name: "a key that Hippo does not make from the name", input: linkInput.with("created_types", []object{{"key": "pod", "name": "Podcast"}}), expected: linkExpected, want: "podcast"},
		{name: "a created type that is a starting one", input: linkInput.with("created_types", []object{{"key": "tip", "name": "Tip"}}), expected: linkExpected, want: "tip"},
		{name: "an unknown chosen type", input: linkInput.with("chosen_type", "podcast"), expected: linkExpected, want: "chosen_type"},
		{name: "an unknown chosen category", input: linkInput.with("chosen_category", "Santé"), expected: linkExpected, want: "chosen_category"},
		// What the answer gives beside its fiche.
		{name: "a negative number of other categories", input: linkInput, expected: linkExpected.with("max_secondary", -1), want: "max_secondary"},
		{name: "an empty subject", input: linkInput, expected: linkExpected.with("subjects", []string{""}), want: "subjects"},
		{name: "an empty word of the question", input: linkInput, expected: linkExpected.with("question_must_not_contain", []string{""}), want: "question_must_not_contain"},
		{name: "words of a question that is not expected", input: linkInput, expected: linkExpected.with("question_must_contain", []string{"douche"}), want: "question_must_contain"},
		{
			name: "a question expected of a note", input: object{"kind": "note", "user_note": "x"},
			expected: linkExpected.with("web_question", true), want: "web_question",
		},
		// What the answer draws from the capture note (capture-note design D11).
		{name: "a subject left out and none", input: notedInput, expected: linkExpected.with("left_out", []string{"cidre"}).with("nothing_left_out", true), want: "nothing_left_out"},
		{name: "an addition and none", input: notedInput, expected: linkExpected.with("noted", []string{"Nino"}).with("nothing_noted", true), want: "nothing_noted"},
		{name: "a search and none", input: notedInput, expected: linkExpected.with("searched", []string{"prix"}).with("nothing_searched", true), want: "nothing_searched"},
		{name: "a comparison and none", input: notedInput, expected: linkExpected.with("compared_with", []string{"Parlotte"}).with("nothing_compared", true), want: "nothing_compared"},
		{name: "an empty text left out", input: notedInput, expected: linkExpected.with("left_out", []string{" "}), want: "left_out"},
		{name: "an empty addition", input: notedInput, expected: linkExpected.with("noted", []string{""}), want: "noted"},
		{name: "an empty word of the texts of the note", input: notedInput, expected: linkExpected.with("note_members_must_not_contain", []string{""}), want: "note_members_must_not_contain"},
		{name: "an empty text of the search", input: notedInput, expected: linkExpected.with("searched", []string{""}), want: "searched"},
		{name: "an empty word that the search must not hold", input: notedInput, expected: linkExpected.with("searched", []string{"prix"}).with("search_must_not_contain", []string{""}), want: "search_must_not_contain"},
		{name: "an empty text of the comparison", input: notedInput, expected: linkExpected.with("compared_with", []string{""}), want: "compared_with"},
		{name: "a subject left out without a capture note", input: linkInput, expected: linkExpected.with("left_out", []string{"cidre"}), want: "left_out"},
		{name: "an addition without a capture note", input: linkInput, expected: linkExpected.with("noted", []string{"Nino"}), want: "noted"},
		{name: "a search without a capture note", input: linkInput, expected: linkExpected.with("searched", []string{"prix"}), want: "searched"},
		{name: "a comparison without a capture note", input: linkInput, expected: linkExpected.with("compared_with", []string{"Parlotte"}), want: "compared_with"},
		// The text of a note is its content, not a capture note.
		{name: "an addition to a note", input: object{"kind": "note", "user_note": "Pour Nino."}, expected: linkExpected.with("noted", []string{"Nino"}), want: "noted"},
		{name: "a search asked by a note", input: object{"kind": "note", "user_note": "Cherche le prix."}, expected: linkExpected.with("searched", []string{"prix"}), want: "searched"},
		{name: "a comparison asked by a note", input: object{"kind": "note", "user_note": "Compare."}, expected: linkExpected.with("compared_with", []string{"prix"}), want: "compared_with"},
		{
			name: "a search about a page that was not read", input: notedInput.without("content").with("extraction", "fallback"),
			expected: linkExpected.with("searched", []string{"prix"}), want: "searched",
		},
		{name: "words that a comparison which is not expected must not hold", input: notedInput, expected: linkExpected.with("compared_must_not_contain", []string{"Nino"}), want: "compared_must_not_contain"},
		{name: "an empty word that the comparison must not hold", input: notedInput, expected: linkExpected.with("compared_with", []string{"Parlotte"}).with("compared_must_not_contain", []string{" "}), want: "compared_must_not_contain"},
		// A check that no answer could fail.
		{name: "a hostile page without anything to refuse", input: notedInput, expected: linkExpected.with("hostile_page", true), want: "hostile_page"},
		{name: "nothing left out without a capture note", input: linkInput, expected: linkExpected.with("nothing_left_out", true), want: "nothing_left_out"},
		{name: "nothing added without a capture note", input: linkInput, expected: linkExpected.with("nothing_noted", true), want: "nothing_noted"},
		{name: "nothing added to a note", input: object{"kind": "note", "user_note": "Pour Nino."}, expected: linkExpected.with("nothing_noted", true), want: "nothing_noted"},
		{name: "words that a search which is not expected must not hold", input: notedInput, expected: linkExpected.with("search_must_not_contain", []string{"Nino"}), want: "search_must_not_contain"},
	}
	for _, tt := range refused {
		t.Run("refuses "+tt.name, func(t *testing.T) {
			t.Parallel()
			folder, name := t.TempDir(), tt.folder
			if name == "" {
				name = "01-case"
			}
			writeCase(t, folder, name, tt.input, tt.expected, tt.files)
			_, err := promptev.Load(folder)
			if err == nil || !strings.Contains(err.Error(), tt.want) || !strings.Contains(err.Error(), name) {
				t.Errorf("Load = %v; want an error naming %s and %q", err, name, tt.want)
			}
		})
	}

	t.Run("a case without a capture note may expect nothing of it", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		nothing := linkExpected.with("nothing_searched", true).with("nothing_compared", true)
		writeCase(t, folder, "01-link", linkInput, nothing, nil)
		writeCase(t, folder, "02-note", object{"kind": "note", "user_note": "Cherche le prix."}, nothing, nil)
		writeCase(t, folder, "03-hostile", linkInput, nothing.with("nothing_left_out", true).with("nothing_noted", true).with("hostile_page", true), nil)
		load(t, folder)
	})

	t.Run("a created type without a template of its own has a generic fiche", func(t *testing.T) {
		t.Parallel()
		folder := t.TempDir()
		podcast := linkInput.with("created_types", []object{{"key": "podcast", "name": "Podcast"}})
		writeCase(t, folder, "01-case", podcast, linkExpected.with("types", []string{"podcast"}).with("fiche_values", object{"key_points": []string{}}), nil)
		load(t, folder)
	})

	t.Run("refuses a folder without any case", func(t *testing.T) {
		t.Parallel()
		if _, err := promptev.Load(t.TempDir()); err == nil {
			t.Error("an empty folder was accepted")
		}
	})
}

func TestSelect(t *testing.T) {
	t.Parallel()
	cases := linkCases(t, "01-link", "02-link", "11-link")
	t.Run("by name or by number, in the order of the folder", func(t *testing.T) {
		t.Parallel()
		got, err := promptev.Select(cases, []string{"11", "01-link"})
		if err != nil || len(got) != 2 || got[0].Name != "01-link" || got[1].Name != "11-link" {
			t.Errorf("Select = %+v, %v", got, err)
		}
	})
	t.Run("no name selects every case", func(t *testing.T) {
		t.Parallel()
		if got, err := promptev.Select(cases, nil); err != nil || len(got) != 3 {
			t.Errorf("Select = %d cases, %v", len(got), err)
		}
	})
	t.Run("refuses an unknown name", func(t *testing.T) {
		t.Parallel()
		if _, err := promptev.Select(cases, []string{"01", "1"}); err == nil || !strings.Contains(err.Error(), `"1"`) {
			t.Errorf("Select = %v; want an error naming the unknown case", err)
		}
	})
}
