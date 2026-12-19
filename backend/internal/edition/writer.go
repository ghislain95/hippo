package edition

import (
	"context"
	"errors"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Store is what an edition reads and writes. None of its methods gives an item (RG-12).
type Store interface {
	UserIDs(ctx context.Context) ([]string, error)
	EditionFacts(ctx context.Context, userID, date string, now time.Time) (store.EditionFacts, error)
	EditionCandidates(ctx context.Context, userID string, window store.EditionWindow) ([]store.EditionCandidate, error)
	Topics(ctx context.Context, userID string) ([]store.Topic, error)
	ToldStories(ctx context.Context, userID, from, to string) ([]store.ToldStory, error)
	// ActiveFollows are read when a try starts: a follow made later counts from the next edition.
	ActiveFollows(ctx context.Context, userID string) ([]store.ActiveFollow, error)
	// WeighingDismissals are read when a try starts, with the follows: a dismissal or a putting back
	// that reaches the server later counts from the next edition (RG-133).
	WeighingDismissals(ctx context.Context, userID, from, to string) ([]store.WeighingDismissal, error)
	SaveEdition(ctx context.Context, userID string, edition store.Edition) (store.SavedEdition, error)
}

// Writer asks the AI for the two passes of a section: the sorting, then the writing. It sends
// nothing but what the requests hold, and answers only what passed its checks. The edition knows
// nothing else of the AI (news-writing design D1).
//
// Its errors are ErrSilent and ErrNoText, or wrap them; any other one is logged and counts as
// ErrSilent. None holds any content. Once ctx is done, nothing leaves.
type Writer interface {
	Sort(ctx context.Context, userID string, req SortRequest) (Sorting, error)
	Write(ctx context.Context, userID string, req WriteRequest) ([]Text, error)
}

var (
	// ErrSilent: no usable answer came from the AI, another try may ask for everything again.
	ErrSilent = errors.New("no usable answer from the AI")
	// ErrNoText: the AI may not answer this request again that day (cap, budget, sends used), or
	// cannot (two unusable answers); or it is silent, and another try could not ask for everything
	// again: what the AI gave to this one would be lost.
	ErrNoText = errors.New("the AI may not or cannot answer this")
)

// Sites tells what the sites of the articles let an AI read (RG-121). A value serves one try.
type Sites interface {
	// Allowed tells whether the site of the page lets an AI read it.
	Allowed(ctx context.Context, pageURL string) bool
	// Text is the beginning of the text of the page, false when it cannot be read or sent.
	Text(ctx context.Context, pageURL string) (string, bool)
	// Counts are the sites asked so far, and those whose rules could not be read.
	Counts() (hosts, unreadable int)
}

// Article is what may be sent of an article: its publisher lets an AI read it.
type Article struct {
	ID          int // its number in the request, from 1: an answer names it by it
	Media       string
	Title       string
	Summary     string // whole, "" without any
	PublishedAt time.Time
	// New: collected since the previous edition. The others are there to be joined to a new one.
	New bool
	// Text is the beginning of its page, "" without any: in the writing of the tech watch only.
	Text string
}

// SortRequest asks which articles of a section tell the same event, and what each is worth.
type SortRequest struct {
	Date    string // Paris date of the edition, YYYY-MM-DD: the day the sends are counted in
	Section string // store.SectionGeneral or store.SectionTech
	// Topics are the followed topics: for the tech watch only.
	Topics []Topic
	// Told are the events told by the editions of the two days before; for the tech watch, then those
	// just chosen for the general news, by a title alone.
	Told []store.ToldStory
	// Groups are the articles gathered by their titles, one at least in each: the groups told by the
	// most media first, then the latest. What does not fit in a request is left out from the end,
	// by whole groups.
	Groups [][]Article
	// Keep are the places in Groups, the first to keep first, when their own order is not the one in
	// which they are kept: what does not fit is then left out from the end of it.
	Keep []int
	// Followed are the last steps of the follows the answer may name, numbered from 1 in this
	// request; none when the user follows nothing (RG-129).
	Followed []Followed
	// Dismissed are the events dismissed in the 7 days before, not followed, numbered from 1 apart
	// from Followed, the latest edition first: the same in both sortings of an edition; none when
	// there is none (RG-133, dismiss-learns design D2).
	Dismissed []Dismissed
}

// Followed is the last step of a followed event as a request gives it (news-follow design D6): the
// text the AI wrote of it, or, without any sentence, the titles of its articles that the AI may read
// that morning. Never an identifier of the database or of the app, nor a title of a link-only
// article (RG-12, RG-112, RG-121).
type Followed struct {
	ID        int      // its number in a sorting, from 1; 0 in a writing
	Title     string   // the one written, "" without any
	Sentences []string // as written, facts and disagreements
	Titles    []string // only without any sentence
}

// Sorting is the answer to a SortRequest. Its articles are numbers of the request. A number the
// request does not hold is ignored, as are the second mention of an article and an unknown topic;
// an unknown importance counts as store.ImportanceInfo.
type Sorting struct {
	// Events are the events named, the most relevant first in the tech watch.
	Events []SortedEvent
	// SetAside are the articles that add nothing to what was told, or that only forecast a price.
	SetAside []int
	// LeftOut are the articles that did not fit in the request: the AI did not see them.
	LeftOut []int
}

// SortedEvent is the articles that tell one event.
type SortedEvent struct {
	Articles   []int
	Importance string // general news only: store.ImportanceInfo to store.ImportanceMajor
	Topic      string // tech watch only: the Key of a topic of the request
	// Follows is the number of the follow of the request whose next step it is, 0 for none. A number
	// the request does not hold is ignored.
	Follows int
	// Like is the dismissed event of the request it continues or resembles, ID 0 for none. A number
	// the request does not hold, or another way than LikeContinues and LikeClose, is ignored.
	Like DismissedLike
}

// WriteRequest asks for the text of the events chosen for a section.
type WriteRequest struct {
	Date    string // as in SortRequest
	Section string
	// Told are the events told the two days before, as in the sorting of the general news: an event
	// that comes back is told for what it adds to them.
	Told   []store.ToldStory
	Events []WriteEvent // one at least, in the order of the edition
}

// WriteEvent is an event to tell.
type WriteEvent struct {
	ID    int   // its number in the request, from 1
	Topic Topic // tech watch only
	// Articles are its sources, 6 at most, the first published first. Their numbers are unique in
	// the whole request.
	Articles []Article
	// Previous is, on a next step only, the last step of its follow as the sorting was given it.
	// Never a source (RG-119, RG-129).
	Previous *Followed
}

// The longest title and sentence of an event, in Unicode code points: what the database holds.
const (
	MaxTitle    = 120
	MaxSentence = 300
)

// IsTitle tells whether text can be the title of an event: one line, not blank, without any hidden
// character, MaxTitle at most.
func IsTitle(text string) bool { return isLine(text, MaxTitle) }

// IsSentence tells whether text can be a sentence of an event: as a title, MaxSentence at most.
func IsSentence(text string) bool { return isLine(text, MaxSentence) }

func isLine(text string, longest int) bool {
	return utf8.ValidString(text) && strings.TrimSpace(text) != "" && utf8.RuneCountInString(text) <= longest &&
		!strings.ContainsFunc(text, isHidden)
}

// isHidden tells whether r ends a line, or is one a reader cannot see: a control, a mark that turns
// the direction of the text (U+202A to U+202E, U+2066 to U+2069) or joins nothing visible. The
// spaces, the no-break ones of French typography included, are none.
func isHidden(r rune) bool {
	const brailleBlank = '\u2800'
	return r == brailleBlank || unicode.In(r, unicode.Cc, unicode.Cf, unicode.Zl, unicode.Zp,
		unicode.Variation_Selector, unicode.Other_Default_Ignorable_Code_Point)
}

// Text is what the AI wrote of an event, once checked: what did not pass is not there.
type Text struct {
	Event     int    // number in the request
	Title     string // IsTitle, or "" when it was removed
	Sentences []Sentence
}

// Sentence is a sentence of a Text.
type Sentence struct {
	Text string // IsSentence
	// Sources are the numbers of the articles it comes from. One that its event does not hold is
	// ignored, and a sentence without any other is left out.
	Sources []int
	// Disagreement: it tells what the media do not say alike, in a next step only (RG-129). The
	// Writer drops the mark on any other event.
	Disagreement bool
}
