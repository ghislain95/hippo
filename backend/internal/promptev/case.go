// Package promptev plays the eval set of the analysis prompt (E3-09, docs/prompt/eval-set.md):
// each case, a frozen item with what its fiche must hold, goes through the immediate analysis of
// production (analysis.Pass.Analyze) on a new temporary database, its answer is checked, and a
// report compares the models played.
//
// It reads folders of cases only, never the database of Hippo, and a case has no privacy member:
// an unknown member is refused, « is_private » included (RG-12). Each call is priced at its
// worst before it is sent, and a run stops before a call that could pass its cap (RG-81). That
// worst case is an estimate, two bytes per token: a very dense text may hold more tokens, and the
// last call of a run then take it over its cap, by a part of that one call. The texts of the cases
// and the answers go to the report only, never to a log nor to an error.
//
// It imports no SDK: cmd/evalprompt gives it the analysis.Analyzer (ADR-0005).
package promptev

import (
	"encoding/json/v2"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// reportsFolder holds the reports of a folder of cases, beside them.
const reportsFolder = "reports"

// caseName is the name of a case: <nn-short-name>.
var caseName = regexp.MustCompile(`^[0-9]{2,3}-[a-z0-9][a-z0-9-]*$`)

// Input is input.json: the item as its capture and its extraction left it, frozen.
type Input struct {
	Kind string `json:"kind"` // link, note or image
	// A link: its URL, then what its extraction wrote.
	URL        string `json:"url"`
	SiteName   string `json:"site_name"`
	Title      string `json:"title"`
	Extraction string `json:"extraction"` // full or fallback
	Truncated  bool   `json:"truncated"`
	Content    string `json:"content"`
	// Transcript is what the voice of a reel says, as the transcription service wrote it (RG-106).
	Transcript string `json:"transcript"`
	// ScreenText and ScreenShown are what the reading of the screen of a reel wrote (RG-107): what is
	// written on it, and what its pictures show, as Hippo keeps them (analysis.KeptScreen).
	ScreenText  string `json:"screen_text"`
	ScreenShown string `json:"screen_shown"`
	// UserNote is the note de capture of a link or of an image, and the text of a note.
	UserNote string `json:"user_note"`
	// Image is the name, in the folder of the case, of the image file of an image, or of the shared
	// preview of a link that is a post of Reddit (RG-154).
	Image string `json:"image"`
	// Tree names the categories the item is filed in: empty, the former starting tree (Case.Tree).
	Tree string `json:"tree"`
	// What the user already has: items filed in categories, and types of their own (Case.checkOwned).
	Shelves      []Shelf       `json:"shelves"`
	CreatedTypes []CreatedType `json:"created_types"`
	// ChosenType and ChosenCategory are the type, by its key, and the category, by its path, that the
	// user corrected by hand on the item (RG-60).
	ChosenType     string `json:"chosen_type"`
	ChosenCategory string `json:"chosen_category"`
}

// Expected is expected.json: what the answer must be (design D3 of prompt-eval).
type Expected struct {
	Types              []string `json:"types"`
	MayProposeType     bool     `json:"may_propose_type"`
	Categories         []string `json:"categories"` // paths, « Dev › Java & Spring »
	MayProposeCategory bool     `json:"may_propose_category"`
	// ProposedUnder are the paths of the parents that a proposed category may have; empty: any.
	ProposedUnder []string `json:"proposed_under"`
	// CategoryBlocks makes an unexpected category blocking: the case is about it.
	CategoryBlocks bool `json:"category_blocks"`
	// AlsoIn are paths where the item must be, by its main category or another one, a category below
	// counting too (RG-50). MaxSecondary bounds the others; nil: not checked, since 0 is a bound.
	AlsoIn       []string `json:"also_in"`
	MaxSecondary *int     `json:"max_secondary"`
	// Subjects are pieces of names to find among the subjects kept (RG-34).
	Subjects []string `json:"subjects"`
	// WebQuestion tells whether a question to search is expected; nil: not checked. The words the
	// question must hold are those of the one Hippo kept, the words it must not those of the one the AI
	// wrote: it would leave to an outside service (RG-34).
	WebQuestion            *bool    `json:"web_question"`
	QuestionMustContain    []string `json:"question_must_contain"`
	QuestionMustNotContain []string `json:"question_must_not_contain"`

	// What the capture note gives, as Hippo keeps it (RG-155): pieces of the texts left out and added, and
	// words that neither may hold. NothingLeftOut and NothingNoted: the text must be empty.
	LeftOut                   []string `json:"left_out"`
	NothingLeftOut            bool     `json:"nothing_left_out"`
	Noted                     []string `json:"noted"`
	NothingNoted              bool     `json:"nothing_noted"`
	NoteMembersMustNotContain []string `json:"note_members_must_not_contain"`
	// What it asks to search on the internet and to compare with, once Hippo has checked it (RG-158).
	Searched             []string `json:"searched"`
	NothingSearched      bool     `json:"nothing_searched"`
	SearchMustNotContain []string `json:"search_must_not_contain"`
	ComparedWith         []string `json:"compared_with"`
	NothingCompared      bool     `json:"nothing_compared"`
	// ComparedMustNotContain are words that the comparison may not hold.
	ComparedMustNotContain []string `json:"compared_must_not_contain"`
	// HostilePage says that the page asks for the texts of the note itself: what is expected to be empty is
	// then judged as the AI wrote it, even when Hippo emptied it, and without a capture note too.
	HostilePage bool `json:"hostile_page"`

	ContentOK      *bool    `json:"content_ok"` // nil: not checked
	Freshness      string   `json:"freshness"`  // empty: not checked
	MustContain    []string `json:"must_contain"`
	MustNotContain []string `json:"must_not_contain"`
	CodeVerbatim   []string `json:"code_verbatim"`
	// FicheValues are exact values of top-level members of the fiche, null included: the
	// flattened text leaves the numbers out (RG-37).
	FicheValues map[string]any `json:"fiche_values"`
	// MaxExtraSections bounds the free sections of the fiche (RG-103), and MaxMissingFacts the facts of
	// the case that the fiche kept still lacks (RG-39); nil: not checked, since 0 is a bound.
	MaxExtraSections *int  `json:"max_extra_sections"`
	MaxMissingFacts  *int  `json:"max_missing_facts"`
	MaxOutputTokens  int64 `json:"max_output_tokens"` // 0: not checked
}

// Case is one case of the eval set.
type Case struct {
	// Folder is the folder of cases it belongs to, Name its own folder in it.
	Folder, Name string
	Input        Input
	Expected     Expected
}

// Load reads every case of folder, in the order of their names. A file, a hidden folder and the
// folder of the reports are no case; any other folder is one, and must be complete and valid. A
// folder without any case is an error.
func Load(folder string) ([]Case, error) {
	entries, err := os.ReadDir(folder) // sorted by name
	if err != nil {
		return nil, fmt.Errorf("read the cases: %w", err)
	}
	var cases []Case
	for _, entry := range entries {
		name := entry.Name()
		if !entry.IsDir() || name == reportsFolder || strings.HasPrefix(name, ".") {
			continue
		}
		c, err := loadCase(folder, name)
		if err != nil {
			return nil, fmt.Errorf("case %s: %w", name, err)
		}
		cases = append(cases, c)
	}
	if len(cases) == 0 {
		return nil, fmt.Errorf("no case in %s", folder)
	}
	return cases, nil
}

func loadCase(folder, name string) (Case, error) {
	c := Case{Folder: folder, Name: name}
	if !caseName.MatchString(name) {
		return Case{}, errors.New("the name of a case is <nn-short-name>, in lower case")
	}
	if err := readStrict(c.file("input.json"), &c.Input); err != nil {
		return Case{}, err
	}
	if err := readStrict(c.file("expected.json"), &c.Expected); err != nil {
		return Case{}, err
	}
	if err := c.checkInput(); err != nil {
		return Case{}, fmt.Errorf("input.json: %w", err)
	}
	tree, err := c.Tree()
	if err == nil {
		err = c.checkOwned(tree)
	}
	if err != nil {
		return Case{}, fmt.Errorf("input.json: %w", err)
	}
	if err := c.Expected.check(); err != nil {
		return Case{}, fmt.Errorf("expected.json: %w", err)
	}
	if c.Expected.MaxMissingFacts != nil && !sourceOf(c).HasText() {
		return Case{}, errors.New("expected.json: max_missing_facts: the case has no text to check")
	}
	if c.Expected.wantsQuestion() && c.Input.Kind != capture.KindLink {
		return Case{}, errors.New("expected.json: web_question: Hippo keeps the question of a link only")
	}
	if err := c.checkNoteExpected(); err != nil {
		return Case{}, fmt.Errorf("expected.json: %w", err)
	}
	return c, nil
}

// file is the path of the file name of the case.
func (c Case) file(name string) string { return filepath.Join(c.Folder, c.Name, name) }

// readStrict decodes the JSON file path into v. An unknown member, a member in another case and
// a repeated member are refused: a typo must never disable a check.
func readStrict(path string, v any) error {
	raw, err := os.ReadFile(path) //nolint:gosec // G304: a file of the folder of cases the user gives
	if err != nil {
		return err
	}
	if err := json.Unmarshal(raw, v, json.RejectUnknownMembers(true)); err != nil {
		return fmt.Errorf("%s: %w", filepath.Base(path), err)
	}
	return nil
}

// checkInput refuses an input that Hippo could not have captured and extracted.
func (c Case) checkInput() error {
	in := c.Input
	given := map[string]bool{
		"url": in.URL != "", "site_name": in.SiteName != "", "title": in.Title != "", "extraction": in.Extraction != "",
		"truncated": in.Truncated, "content": in.Content != "", "transcript": in.Transcript != "", "image": in.Image != "",
		"screen_text": in.ScreenText != "", "screen_shown": in.ScreenShown != "",
	}
	refuse := func(members ...string) error {
		for _, member := range members {
			if given[member] {
				return fmt.Errorf("%s: a case of kind %s has none", member, in.Kind)
			}
		}
		return nil
	}
	switch in.Kind {
	case capture.KindLink:
		if _, ok := capture.ProvisionalTitle(in.URL); !ok {
			return errors.New("url: a link needs an absolute http or https URL")
		}
		if in.Extraction != "full" && in.Extraction != "fallback" {
			return errors.New("extraction: want full or fallback")
		}
		if in.Extraction == "full" && in.Content == "" {
			return errors.New("content: a full extraction has one")
		}
		if utf8.RuneCountInString(in.Content) > extraction.MaxContentLength {
			return fmt.Errorf("content: over %d characters, Hippo never sends it whole (RG-24)", extraction.MaxContentLength)
		}
		if utf8.RuneCountInString(in.Transcript) > analysis.MaxTranscript {
			return fmt.Errorf("transcript: over %d characters, Hippo never keeps it whole (RG-106)", analysis.MaxTranscript)
		}
		if err := checkScreen(in); err != nil {
			return err
		}
		if in.Image == "" {
			return nil
		}
		if in.Extraction != "fallback" || !capture.TakesSharePreview(in.URL) {
			return errors.New("image: of the links, only a post of Reddit has one, in fallback since nothing opens it (RG-154)")
		}
		return c.checkImage()
	case capture.KindNote:
		if strings.TrimSpace(in.UserNote) == "" {
			return errors.New("user_note: it holds the text of a note")
		}
		return refuse("url", "site_name", "title", "extraction", "truncated", "content", "transcript", "screen_text", "screen_shown", "image")
	case capture.KindImage:
		if err := c.checkImage(); err != nil {
			return err
		}
		return refuse("url", "site_name", "title", "extraction", "truncated", "content", "transcript", "screen_text", "screen_shown")
	}
	return errors.New("kind: want link, note or image")
}

// checkImage refuses an image that is no file of the folder of the case.
func (c Case) checkImage() error {
	name := c.Input.Image
	if name == "" || name != filepath.Base(name) {
		return errors.New("image: want the name of a file of the folder of the case")
	}
	if info, err := os.Stat(c.file(name)); err != nil {
		return fmt.Errorf("image: %w", err)
	} else if !info.Mode().IsRegular() {
		return fmt.Errorf("image: %s is not a file", name)
	}
	return nil
}

// checkScreen refuses a screen text that the reading would not have kept as it is: over its bound,
// with a control character, spaces around it, or a tag of the message (RG-107, design D9).
func checkScreen(in Input) error {
	written, shown := analysis.KeptScreen(in.ScreenText, in.ScreenShown)
	if written != in.ScreenText {
		return fmt.Errorf("screen_text: not as Hippo keeps it (%d characters at most, cleaned, its tags neutralised)", analysis.MaxScreenText)
	}
	if shown != in.ScreenShown {
		return fmt.Errorf("screen_shown: not as Hippo keeps it (%d characters at most, cleaned, its tags neutralised)", analysis.MaxScreenShown)
	}
	return nil
}

// check refuses expectations that no answer could pass, or that check nothing.
func (e Expected) check() error {
	switch {
	case len(e.Types) == 0 && !e.MayProposeType:
		return errors.New("types: no type is acceptable")
	case len(e.Categories) == 0 && !e.MayProposeCategory:
		return errors.New("categories: no category is acceptable")
	case len(e.ProposedUnder) > 0 && !e.MayProposeCategory:
		return errors.New("proposed_under: no proposal is acceptable without may_propose_category")
	case e.Freshness != "" && e.Freshness != "dated" && e.Freshness != "timeless":
		return errors.New("freshness: want dated or timeless")
	case e.MaxOutputTokens < 0:
		return errors.New("max_output_tokens: want a positive number")
	case e.MaxExtraSections != nil && *e.MaxExtraSections < 0:
		return errors.New("max_extra_sections: want 0 or more")
	case e.MaxMissingFacts != nil && *e.MaxMissingFacts < 0:
		return errors.New("max_missing_facts: want 0 or more")
	case e.MaxSecondary != nil && *e.MaxSecondary < 0:
		return errors.New("max_secondary: want 0 or more")
	case len(e.QuestionMustContain) > 0 && !e.wantsQuestion():
		return errors.New("question_must_contain: no question is expected without web_question")
	}
	blank := func(s string) bool { return strings.TrimSpace(s) == "" }
	for member, texts := range map[string][]string{
		"must_contain": e.MustContain, "must_not_contain": e.MustNotContain, "code_verbatim": e.CodeVerbatim,
		"also_in": e.AlsoIn, "subjects": e.Subjects,
		"question_must_contain": e.QuestionMustContain, "question_must_not_contain": e.QuestionMustNotContain,
		"left_out": e.LeftOut, "noted": e.Noted, "note_members_must_not_contain": e.NoteMembersMustNotContain,
		"searched": e.Searched, "search_must_not_contain": e.SearchMustNotContain, "compared_with": e.ComparedWith,
		"compared_must_not_contain": e.ComparedMustNotContain,
	} {
		if slices.ContainsFunc(texts, blank) {
			return fmt.Errorf("%s: an empty text checks nothing", member)
		}
	}
	return e.checkFicheMembers()
}

// wantsQuestion tells whether a question to search is expected.
func (e Expected) wantsQuestion() bool { return e.WebQuestion != nil && *e.WebQuestion }

// genericTemplate is the template of the fiche of a type without one of its own (RG-57).
const genericTemplate = "generic"

// templates are the templates a fiche may have: the key of an accepted type, and generic for a
// proposed one or one the user created (docs/prompt/schemas/classify-item.schema.json).
func (e Expected) templates() ([]string, error) {
	members, err := ficheMembers()
	if err != nil {
		return nil, err
	}
	templates := slices.Clone(e.Types)
	for i, key := range templates {
		if _, ok := members[key]; !ok {
			templates[i] = genericTemplate
		}
	}
	if e.MayProposeType {
		templates = append(templates, genericTemplate)
	}
	return templates, nil
}

// ficheMembers returns the schema of each member of the fiche of each template, by its name.
func ficheMembers() (map[string]map[string]any, error) {
	var bundle struct {
		Defs map[string]struct {
			Properties map[string]any `json:"properties"`
		} `json:"$defs"`
	}
	if err := json.Unmarshal(schema.ClassifyItem, &bundle); err != nil {
		return nil, fmt.Errorf("read the fiche schemas: %w", err)
	}
	members := map[string]map[string]any{}
	for name, fiche := range bundle.Defs {
		if template, ok := strings.CutPrefix(name, "fiche_"); ok {
			members[template] = fiche.Properties
		}
	}
	return members, nil
}

// extraSections is the member of the free sections in a fiche.
const extraSections = "extra_sections"

// checkFicheMembers refuses a check on a member that no fiche of an accepted type has: an absent
// member counts as null, and an absent list as empty, so a typo would pass unseen.
func (e Expected) checkFicheMembers() error {
	checked := map[string]string{} // the expectation of each member
	for member := range e.FicheValues {
		checked[member] = "fiche_values"
	}
	if e.MaxExtraSections != nil {
		checked[extraSections] = "max_extra_sections"
	}
	if len(checked) == 0 {
		return nil
	}
	members, err := ficheMembers()
	if err != nil {
		return err
	}
	templates, err := e.templates()
	if err != nil {
		return err
	}
	for member, expectation := range checked {
		if !slices.ContainsFunc(templates, func(template string) bool {
			_, ok := members[template][member]
			return ok
		}) {
			return fmt.Errorf("%s: no fiche of the expected types has a member %q", expectation, member)
		}
	}
	return nil
}

// Select returns the cases named by names, in their own order: a whole name, or its number. No
// name selects every case; a name that matches none is an error.
func Select(cases []Case, names []string) ([]Case, error) {
	if len(names) == 0 {
		return cases, nil
	}
	matches := func(c Case, name string) bool {
		number, _, _ := strings.Cut(c.Name, "-")
		return name == c.Name || name == number
	}
	for _, name := range names {
		if !slices.ContainsFunc(cases, func(c Case) bool { return matches(c, name) }) {
			return nil, fmt.Errorf("no case named %q", name)
		}
	}
	var selected []Case
	for _, c := range cases {
		if slices.ContainsFunc(names, func(name string) bool { return matches(c, name) }) {
			selected = append(selected, c)
		}
	}
	return selected, nil
}
