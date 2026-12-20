// Package edition makes the morning edition of the watch (« édition »): the articles of the last
// 48 hours that no edition gave yet, gathered by the words of their titles, then sorted and told
// by the AI when a Writer is given (RG-114 to RG-121). It decides when an edition is due, what
// enters it and in which order; the store reads and writes, the Writer asks the AI, the Sites ask
// the publishers. Without a Writer, or when the AI does not answer, the edition gives the titles
// alone (RG-116). The loop that reads the sources calls it, through cmd/hippo: neither package
// knows the other, and an edition is never made beside a reading.
package edition

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// window is the longest time an edition covers, and the age of its oldest article (RG-114).
	window = 48 * time.Hour
	// toldDays is the number of days before an edition whose events come back only with a new fact
	// (RG-114).
	toldDays = 2
	// networkWait is how long an edition waits for a reading that gets an answer.
	networkWait = time.Hour
	// lastCall is the time before noon from which an edition waits no more: the next call may
	// come 15 minutes later, plus a round of 30 minutes whose 120 requests all time out.
	lastCall = 45 * time.Minute
	// aiTime is the longest time the steps with the AI and the sites take together, and aiMargin
	// the time before noon they end at: what is not answered then is not waited for.
	aiTime   = 15 * time.Minute
	aiMargin = 5 * time.Minute
)

// The hours of Paris between which an edition is made (RG-114): from the reading of 5:00,
// before noon.
var (
	opening = schedule.Daily{Hour: 5}
	closing = schedule.Daily{Hour: 12}
	// silenceEnds is the hour until which an edition waits for an AI that does not answer (RG-116).
	silenceEnds = schedule.Daily{Hour: 6}
)

// Options configures a Maker. Every field is required but Writer and NewSites.
type Options struct {
	Store Store
	// Writer sorts and tells the articles; nil makes every edition without the AI, and no site is
	// asked anything. A nil pointer in it is not nil: leave the field out.
	Writer Writer
	// NewSites gives the Sites of one try, at its start: what a site answered one morning says
	// nothing of the next. Required with a Writer, never called without.
	NewSites func() Sites
	Location *time.Location // Europe/Paris
	Clock    schedule.Clock
	// Logger receives dates, counts and durations only: never a title, an address, nor the name
	// of a source or of a media (design D10).
	Logger *slog.Logger
}

// Maker makes the editions of every user. It is not safe for concurrent use: the loop of the
// collector is its only caller.
type Maker struct {
	store    Store
	writer   Writer
	newSites func() Sites
	location *time.Location
	clock    schedule.Clock
	logger   *slog.Logger
	// silentSince is when each user's sources were first found without any answer that morning.
	// It is the only thing not read from the database: a restart starts the wait again.
	silentSince map[string]time.Time
}

// NewMaker returns a maker configured by opts.
func NewMaker(opts Options) *Maker {
	return &Maker{
		store: opts.Store, writer: opts.Writer, newSites: opts.NewSites, location: opts.Location, clock: opts.Clock, logger: opts.Logger,
		silentSince: map[string]time.Time{},
	}
}

// Make makes the edition of the day of each user on their own (RG-90), when it is due and not
// made yet. It is called after every round of the collector: an edition that could not be saved
// is logged, leaves nothing and is made again at the next call. A stop is no error.
func (m *Maker) Make(ctx context.Context) {
	users, err := m.store.UserIDs(ctx)
	if err != nil {
		m.failed(ctx, err)
		return
	}
	for _, userID := range users {
		if err := m.makeFor(ctx, userID); err != nil {
			m.failed(ctx, err)
		}
	}
}

func (m *Maker) failed(ctx context.Context, err error) {
	if ctx.Err() != nil {
		return
	}
	// The store's errors name tables and statements, never a value of a row.
	m.logger.ErrorContext(ctx, "news edition failed", slog.String("error", err.Error()))
}

// makeFor makes the edition of userID if it is due (design D2, D3).
func (m *Maker) makeFor(ctx context.Context, userID string) error {
	now := m.clock.Now()
	year, month, day := now.In(m.location).Date()
	opens, closes := opening.RunAt(year, month, day, m.location), closing.RunAt(year, month, day, m.location)
	if now.Before(opens) || !now.Before(closes) {
		return nil
	}
	date := now.In(m.location).Format(time.DateOnly)
	facts, err := m.store.EditionFacts(ctx, userID, date, now)
	// Without any source to read, there is nothing to wait for nor to tell (RG-114, RG-127).
	if err != nil || facts.Exists || !facts.HasSources {
		return err
	}
	// An attempt is recorded only when a site answered: without any since the opening, the
	// network is down, or the reading is still to come.
	asked := facts.LastAttempt != nil && !facts.LastAttempt.Before(opens)
	if !asked && !m.waitedEnough(userID, now, opens, closes) {
		return nil
	}

	// The sources could not be read when none was since the previous edition, or for 48 hours.
	since := now.Add(-window)
	if facts.Previous != nil && facts.Previous.After(since) {
		since = *facts.Previous
	}
	candidates, err := m.store.EditionCandidates(ctx, userID, store.EditionWindow{
		Previous: facts.Previous, Oldest: now.Add(-window), Now: now,
	})
	if err != nil {
		return err
	}
	made, err := m.stories(ctx, userID, date, now, closes, candidates)
	if errors.Is(err, errPostponed) {
		m.logger.WarnContext(ctx, "news edition postponed", slog.String("date", date))
		return nil
	}
	if err != nil {
		return err
	}
	edition := store.Edition{
		Date: date, MadeAt: now, Stories: made.stories, Followed: made.followed, Looked: made.looked, Close: made.close,
		Unread: facts.LastSuccess == nil || !facts.LastSuccess.After(since),
	}
	saved, err := m.store.SaveEdition(ctx, userID, edition)
	if err != nil {
		return err
	}
	m.logMade(ctx, edition, saved, len(candidates), made.cut, made.sent)
	return nil
}

// stories makes the events of the edition of date, with the AI when there is one and the time for
// it, and tells which follows were active and whether all were looked for (news-follow design D10). The follows are read when the
// try starts: one made later counts from the next edition.
func (m *Maker) stories(ctx context.Context, userID, date string, now, closes time.Time, candidates []store.EditionCandidate) (result, error) {
	active, err := m.store.ActiveFollows(ctx, userID)
	if err != nil {
		return result{}, err
	}
	left := min(aiTime, closes.Add(-aiMargin).Sub(now))
	if m.writer == nil || left <= 0 {
		general, tech, err := groupBoth(ctx, candidates)
		if err != nil {
			return result{}, err
		}
		return withoutAny(general, tech, active), nil
	}
	// With ctx: the time of the AI starts after them.
	general, tech, err := groupBoth(ctx, candidates)
	if err != nil {
		return result{}, err
	}
	year, month, day := now.In(m.location).Date()
	// By days and not by hours: a try that starts a few seconds later than the one of two days ago
	// would forget what that edition told.
	twoDaysAgo := time.Date(year, month, day-toldDays, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
	told, err := m.store.ToldStories(ctx, userID, twoDaysAgo, date)
	if err != nil {
		return result{}, err
	}
	topics, err := m.store.Topics(ctx, userID)
	if err != nil {
		return result{}, err
	}
	// The editions of the 7 days before, by dates as told (RG-133): fixed when the try starts.
	weekAgo := time.Date(year, month, day-dismissedDays, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
	yesterday := time.Date(year, month, day-1, 0, 0, 0, 0, time.UTC).Format(time.DateOnly)
	weighing, err := m.store.WeighingDismissals(ctx, userID, weekAgo, yesterday)
	if err != nil {
		return result{}, err
	}
	t := &try{
		writer: m.writer, sites: m.newSites(), clock: m.clock, logger: m.logger,
		userID: userID, date: date, told: told, topics: topicsOf(topics), active: active, weighing: weighing,
		patient: now.Before(silenceEnds.RunAt(year, month, day, m.location)),
	}
	timed, cancel := context.WithTimeout(ctx, left)
	defer cancel()
	made, err := t.run(timed, general, tech)
	if ctx.Err() != nil {
		return result{}, ctx.Err() // a stop, not the end of the time
	}
	return made, err
}

// waitedEnough tells whether the edition of userID, whose sources were not asked since opens, is
// to be made all the same. A wait of another morning starts again. The elapsed time does not
// follow a wall clock moved meanwhile: the instants of the system clock carry a monotonic reading.
func (m *Maker) waitedEnough(userID string, now, opens, closes time.Time) bool {
	since, waiting := m.silentSince[userID]
	if !waiting || since.Before(opens) {
		since = now
		m.silentSince[userID] = since
	}
	return now.Sub(since) >= networkWait || !now.Before(closes.Add(-lastCall))
}

func (m *Maker) logMade(ctx context.Context, made store.Edition, saved store.SavedEdition, considered, cut, sent int) {
	groups, articles, told, closeBy := map[string]int{}, 0, 0, map[string]int{}
	for _, c := range made.Close {
		closeBy[c.Section]++
	}
	for _, s := range made.Stories {
		if s.Follow == 0 {
			groups[s.Section]++
		}
		articles += len(s.Articles)
		if len(s.Sentences) > 0 {
			told++
		}
	}
	level := slog.LevelInfo
	if made.Unread {
		level = slog.LevelWarn
	}
	// Counts only: never a title, nor anything that names a follow or a topic (news-follow design D16,
	// dismiss-learns design D11).
	m.logger.Log(ctx, level, "news edition made", slog.String("date", made.Date), slog.Bool("unread", made.Unread),
		slog.Int("considered", considered), slog.Int("general", groups[store.SectionGeneral]), slog.Int("tech", groups[store.SectionTech]),
		slog.Int("articles", articles), slog.Int("told", told), slog.Int("cut", cut),
		slog.Int("followed", sent), slog.Int("steps", saved.Steps), slog.Int("quiet", saved.Quiet), slog.Int("stopped", saved.Stopped),
		slog.Int("close_general", closeBy[store.SectionGeneral]), slog.Int("close_tech", closeBy[store.SectionTech]),
		slog.Duration("duration", m.clock.Now().Sub(made.MadeAt)))
}
