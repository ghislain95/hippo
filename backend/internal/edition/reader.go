package edition

import (
	"cmp"
	"context"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// What the app reads of the editions (news-today design D2, D3).

// recentDays is the number of days whose edition stays at hand, the one of today included (RG-124).
const recentDays = 7

// lessDeclinedDays is how long a proposal of less room declined is not made again, in Paris days
// (RG-141).
const lessDeclinedDays = 30

// ReaderStore is what a Reader needs of the store.
type ReaderStore interface {
	EditionHeads(ctx context.Context, userID, from, to string) ([]store.EditionHead, error)
	LessProposals(ctx context.Context, userID, from, to string, declinedBefore time.Time) ([]store.LessProposal, error)
	KeptEdition(ctx context.Context, userID, date string) (store.KeptEdition, error)
	MarkEditionRead(ctx context.Context, userID, date string) (store.EditionHead, error)
	MarkEditionStory(ctx context.Context, userID, date string, storyID int64, change store.StoryChange) (store.StoryState, error)
	EditionGestures(ctx context.Context, userID string) (store.EditionGestures, error)
	SetEditionGestures(ctx context.Context, userID string, g store.EditionGestures) (store.EditionGestures, error)
}

// Reader reads the editions of a user, marks them and their events read, and reads and changes the
// swipe setting of the editions. It knows nothing of how they are made: what is kept stays readable
// with the watch turned off, and nothing of the making reads what it marks (edition-redesign design
// D6).
type Reader struct {
	store    ReaderStore
	now      func() time.Time
	location *time.Location
}

// NewReader returns a reader of the editions of st, whose days are those of location, Europe/Paris.
func NewReader(st ReaderStore, now func() time.Time, location *time.Location) *Reader {
	return &Reader{store: st, now: now, location: location}
}

// Reading is an edition as it is shown.
type Reading struct {
	store.EditionHead
	// SourcesFailed: no source could be read since the edition before (store.Edition.Unread).
	SourcesFailed bool
	Minutes       *int // to read its titles and sentences, the next steps included; nil without any event
	General, Tech []Story
	// Followed are the next steps of the follows, those of the general news first, each in its order
	// (news-follow design D5); none is in General or Tech.
	Followed []Story
	// FollowedQuiet is store.KeptEdition.FollowedQuiet.
	FollowedQuiet *int
	// GeneralClose and TechClose are the events of each section kept as close to a dismissal, in their
	// order (RG-140): no title of their own, no text, no state, no reading time.
	GeneralClose, TechClose []store.CloseStory
}

// Story is an event as it is shown.
type Story struct {
	ID         int64  // names it with the day and the making of its edition (edition-redesign design D1)
	Title      string // its own, or the one of its first article
	Importance string // as store.EditionStory.Importance
	Topic      string // the name its topic had that morning, "" without any
	Sentences  []store.EditionSentence
	Articles   []store.EditionArticle
	// Follow is what a next step continues, nil on any other event.
	Follow *store.StoryFollow
}

// Recent returns the editions of userID of today and of the six days before, the latest first.
func (r *Reader) Recent(ctx context.Context, userID string) ([]store.EditionHead, error) {
	// By dates and not by hours: a day of a change of hour has 23 or 25 of them.
	year, month, day := r.now().In(r.location).Date()
	date := func(day int) string { return time.Date(year, month, day, 0, 0, 0, 0, time.UTC).Format(time.DateOnly) }
	return r.store.EditionHeads(ctx, userID, date(day-recentDays+1), date(day))
}

// LessProposals returns the followed topics of userID for which Hippo proposes less room (RG-141,
// dismiss-learns design D7): counted on the editions of today and of the six days before, as Recent;
// a proposal declined on a day comes back on the thirtieth day after it.
func (r *Reader) LessProposals(ctx context.Context, userID string) ([]store.LessProposal, error) {
	year, month, day := r.now().In(r.location).Date()
	date := func(day int) string { return time.Date(year, month, day, 0, 0, 0, 0, time.UTC).Format(time.DateOnly) }
	declinedBefore := time.Date(year, month, day-lessDeclinedDays+1, 0, 0, 0, 0, r.location)
	return r.store.LessProposals(ctx, userID, date(day-recentDays+1), date(day), declinedBefore)
}

// Read returns the edition of date (YYYY-MM-DD) of userID as it is shown, however old, or
// store.ErrNotFound.
func (r *Reader) Read(ctx context.Context, userID, date string) (Reading, error) {
	kept, err := r.store.KeptEdition(ctx, userID, date)
	if err != nil {
		return Reading{}, err
	}
	reading := Reading{
		EditionHead:   store.EditionHead{Date: kept.Date, MadeAt: kept.MadeAt, ReadAt: kept.ReadAt},
		SourcesFailed: kept.Unread, FollowedQuiet: kept.FollowedQuiet,
	}
	words := 0
	var followed, general, tech []store.StoryState
	for i, s := range kept.Stories {
		state := kept.States[i]
		story := Story{
			ID: state.ID, Title: shownTitle(s.Title, s.Articles[0]), Importance: s.Importance, Topic: s.TopicName,
			Sentences: s.Sentences, Articles: s.Articles, Follow: s.Continues,
		}
		words += shownWords(story.Title, story.Sentences)
		switch {
		case s.Continues != nil: // the store reads the general news first
			reading.Followed, followed = append(reading.Followed, story), append(followed, state)
		case s.Section == store.SectionGeneral:
			reading.General, general = append(reading.General, story), append(general, state)
		default:
			reading.Tech, tech = append(reading.Tech, story), append(tech, state)
		}
	}
	for _, c := range kept.Close {
		if c.Section == store.SectionGeneral {
			reading.GeneralClose = append(reading.GeneralClose, c)
		} else {
			reading.TechClose = append(reading.TechClose, c)
		}
	}
	// In the order of the edition, as the list gives them (store.EditionHead.States).
	reading.States = append(append(append([]store.StoryState{}, followed...), general...), tech...)
	if len(kept.Stories) > 0 {
		minutes := max(1, (words+wordsPerMinute-1)/wordsPerMinute)
		reading.Minutes = &minutes
	}
	return reading, nil
}

// MarkRead records that userID finished the edition of date (YYYY-MM-DD), however old, and returns
// it with the date of its first mark (RG-123), or store.ErrNotFound.
func (r *Reader) MarkRead(ctx context.Context, userID, date string) (store.EditionHead, error) {
	return r.store.MarkEditionRead(ctx, userID, date)
}

// MarkStory changes the fields of change of the event storyID of the edition of date (YYYY-MM-DD) of
// userID, and returns its state, or store.ErrNotFound (edition-redesign design D1, D4).
func (r *Reader) MarkStory(ctx context.Context, userID, date string, storyID int64, change store.StoryChange) (store.StoryState, error) {
	return r.store.MarkEditionStory(ctx, userID, date, storyID, change)
}

// Gestures returns the swipe setting of userID, the defaults when never changed (RG-134).
func (r *Reader) Gestures(ctx context.Context, userID string) (store.EditionGestures, error) {
	return r.store.EditionGestures(ctx, userID)
}

// SetGestures replaces the swipe setting of userID and returns it as stored (RG-134).
func (r *Reader) SetGestures(ctx context.Context, userID string, g store.EditionGestures) (store.EditionGestures, error) {
	return r.store.SetEditionGestures(ctx, userID, g)
}

// shownTitle is the title an event is shown with: its own, or the one of its first article.
func shownTitle(own string, first store.EditionArticle) string { return cmp.Or(own, first.Title) }

// shownWords counts the words of an event as it is shown, its articles aside.
func shownWords(title string, sentences []store.EditionSentence) int {
	words := wordCount(title)
	for _, s := range sentences {
		words += wordCount(s.Text)
	}
	return words
}
