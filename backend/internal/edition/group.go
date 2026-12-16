package edition

import (
	"cmp"
	"context"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// How titles are compared and groups are kept (design D4, D5), measured on real articles: a
// wrong group would make a false event of two media, which costs more than a group missed.
const (
	// minLetters and minDigits are the length from which a word or a number counts.
	minLetters = 4
	minDigits  = 3
	// stemLetters is where a word is cut, so that its ending does not matter.
	stemLetters = 6
	// matchingPlaces is the number of places two titles about the same event share.
	matchingPlaces = 3
	// minMedia is the number of media that make an event of the general news (RG-115).
	minMedia = 2
	// maxStories is the number of groups of a section (RG-115, RG-116).
	maxStories = 10
)

// group is the articles that tell the same event, the first published first.
type group struct {
	articles []store.EditionCandidate
	titles   []title // of articles
}

// compose makes the events of an edition without the AI, the general news then the tech watch, each
// section in its order. The order of candidates does not matter. The error is the one of ctx when
// it is done.
func compose(ctx context.Context, candidates []store.EditionCandidate) ([]store.EditionStory, error) {
	general, tech, err := groupBoth(ctx, candidates)
	if err != nil {
		return nil, err
	}
	return storiesOf(withoutAI(general, store.SectionGeneral), withoutAI(tech, store.SectionTech)), nil
}

// groupBoth groups the articles of each section, an article that two sources announce counting once.
func groupBoth(ctx context.Context, candidates []store.EditionCandidate) (general, tech []*group, err error) {
	articles := distinctPages(candidates)
	if general, err = groupSection(ctx, articles, store.SectionGeneral); err != nil {
		return nil, nil, err
	}
	if tech, err = groupSection(ctx, articles, store.SectionTech); err != nil {
		return nil, nil, err
	}
	return general, tech, nil
}

// groupSection groups those of articles, sorted by byPage, that belong to section: a group never
// crosses the sections. The groups are in the order of the edition.
func groupSection(ctx context.Context, articles []store.EditionCandidate, section string) ([]*group, error) {
	var groups []*group
	for _, a := range articles {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		if a.Section == section {
			groups = join(groups, a)
		}
	}
	slices.SortFunc(groups, byImportance)
	return groups, nil
}

// distinctPages returns the articles sorted by byPage, the first one alone of those that announce
// the same page: an aggregator and the site it points to are one article. The store marks a page
// as link-only whichever source gives it (RG-112).
func distinctPages(candidates []store.EditionCandidate) (pages []store.EditionCandidate) {
	given := map[string]bool{}
	for _, a := range slices.SortedFunc(slices.Values(candidates), byPage) {
		if !given[a.NormalizedURL] {
			given[a.NormalizedURL] = true
			pages = append(pages, a)
		}
	}
	return pages
}

// byPage orders the articles by section, then by publication, always the same way. The general
// news come first whatever the dates: a page announced in both sections belongs to them, since
// they count the media.
func byPage(a, b store.EditionCandidate) int {
	return cmp.Or(cmp.Compare(a.Section, b.Section), a.PublishedAt.Compare(b.PublishedAt), cmp.Compare(a.ID, b.ID))
}

// byImportance orders the groups of a section: the most media, then the latest article, then the
// lowest article identifier.
func byImportance(a, b *group) int {
	return cmp.Or(
		cmp.Compare(b.media(), a.media()),
		b.latest().Compare(a.latest()),
		cmp.Compare(a.lowestID(), b.lowestID()),
	)
}

// join adds a to the group whose titles it matches in the highest share, the first one on a
// tie, if it matches half of them at least; otherwise a starts a group. One matching title is
// not enough: articles would chain from one event to the next.
func join(groups []*group, a store.EditionCandidate) []*group {
	read := readTitle(a.Title)
	var best *group
	bestMatches := 0
	for _, g := range groups {
		matches := 0
		for _, t := range g.titles {
			if places(read, t) >= matchingPlaces {
				matches++
			}
		}
		if 2*matches < len(g.titles) {
			continue
		}
		// matches/len(g.titles) > bestMatches/len(best.titles), without rounding.
		if best == nil || matches*len(best.titles) > bestMatches*len(g.titles) {
			best, bestMatches = g, matches
		}
	}
	if best == nil {
		best = &group{}
		groups = append(groups, best)
	}
	best.articles = append(best.articles, a)
	best.titles = append(best.titles, read)
	return groups
}

// media is the number of publishers that tell the event: two sources of one count for one.
func (g *group) media() int {
	names := map[string]bool{}
	for _, a := range g.articles {
		names[a.Media] = true
	}
	return len(names)
}

// hasNews tells whether an article of the group was collected since the previous edition.
func (g *group) hasNews() bool {
	return slices.ContainsFunc(g.articles, func(a store.EditionCandidate) bool { return a.New })
}

// latest is the date of the last article published.
func (g *group) latest() time.Time { return g.articles[len(g.articles)-1].PublishedAt }

func (g *group) lowestID() int64 {
	return slices.MinFunc(g.articles, func(a, b store.EditionCandidate) int { return cmp.Compare(a.ID, b.ID) }).ID
}

func (g *group) story(section string) store.EditionStory {
	story := store.EditionStory{Section: section}
	for _, a := range g.articles {
		story.Articles = append(story.Articles, a.EditionArticle)
	}
	return story
}

// title is what is compared of a title: its words that count, cut to stemLetters.
type title struct {
	words []string // sorted, each once
	// neighbours are the pairs of different words that follow each other, the lowest first. A
	// word left out between two words parts them.
	neighbours map[[2]string]bool
}

// ligatures are the letters naming.CategoryKey keeps, written as two.
var ligatures = strings.NewReplacer("œ", "oe", "æ", "ae")

// thousands is a number written in groups of three digits, as in French or in English; after
// naming.CategoryKey every kind of space is a plain one.
var thousands = regexp.MustCompile(`\b[0-9]{1,3}(?:[ .,][0-9]{3})+\b`)

// words returns the words of a title in order, without case nor accents. A number written in
// groups of digits is one word.
func words(s string) []string {
	s = thousands.ReplaceAllStringFunc(ligatures.Replace(naming.CategoryKey(s)), func(n string) string {
		return strings.NewReplacer(" ", "", ".", "", ",", "").Replace(n)
	})
	return strings.FieldsFunc(s, func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r)
	})
}

var (
	number = regexp.MustCompile(`^[0-9]+$`)
	year   = regexp.MustCompile(`^(19|20)[0-9]{2}$`)
)

// counts tells whether word may tell an event.
func counts(word string) bool {
	if number.MatchString(word) {
		return len(word) >= minDigits && !year.MatchString(word)
	}
	return utf8.RuneCountInString(word) >= minLetters && !commonWords[singular(word)]
}

func readTitle(s string) title {
	t := title{neighbours: map[[2]string]bool{}}
	previous := "" // none, or left out
	for _, word := range words(s) {
		if !counts(word) {
			previous = ""
			continue
		}
		// A number has no ending: cut, 1,000,000 would be 100,000.
		if runes := []rune(word); len(runes) > stemLetters && !number.MatchString(word) {
			word = string(runes[:stemLetters])
		}
		t.words = append(t.words, word)
		if previous != "" && previous != word {
			t.neighbours[[2]string{min(previous, word), max(previous, word)}] = true
		}
		previous = word
	}
	slices.Sort(t.words)
	t.words = slices.Compact(t.words)
	return t
}

// places is the number of separate places a and b share: their common words, those that follow
// each other in both counting for one. « Prénom Nom » is one place, not two.
func places(a, b title) int {
	shared := sharedWords(a.words, b.words)
	if len(shared) < 2 {
		return len(shared)
	}
	place := map[string]int{} // of each shared word
	for i, word := range shared {
		place[word] = i
	}
	count := len(shared)
	for pair := range a.neighbours {
		from, to := place[pair[0]], place[pair[1]]
		if !b.neighbours[pair] || from == to {
			continue
		}
		for word, at := range place {
			if at == from {
				place[word] = to
			}
		}
		count--
	}
	return count
}

// sharedWords returns the words of both a and b, two sorted lists.
func sharedWords(a, b []string) []string {
	var shared []string
	for len(a) > 0 && len(b) > 0 {
		switch cmp.Compare(a[0], b[0]) {
		case -1:
			a = a[1:]
		case 1:
			b = b[1:]
		default:
			shared = append(shared, a[0])
			a, b = a[1:], b[1:]
		}
	}
	return shared
}
