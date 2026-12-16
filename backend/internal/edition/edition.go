// Package edition makes the morning edition of the watch (« édition »): the articles of the last
// 48 hours that no edition gave yet, grouped by event from the words of their titles, without any AI call
// (RG-114 to RG-116). It decides when an edition is due, groups and orders; the store reads and
// writes. The loop that reads the sources calls it, through cmd/hippo: neither package knows the
// other, and an edition is never made beside a reading.
package edition

import (
	"context"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/schedule"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// window is the longest time an edition covers, and the age of its oldest article (RG-114).
	window = 48 * time.Hour
	// networkWait is how long an edition waits for a reading that gets an answer.
	networkWait = time.Hour
	// lastCall is the time before noon from which an edition waits no more: the next call may
	// come 15 minutes later, plus a round of 11 minutes whose requests all time out.
	lastCall = 30 * time.Minute
)

// The hours of Paris between which an edition is made (RG-114): from the reading of 5:00,
// before noon.
var (
	opening = schedule.Daily{Hour: 5}
	closing = schedule.Daily{Hour: 12}
)

// Options configures a Maker. Every field is required.
type Options struct {
	Store    *store.Store
	Location *time.Location // Europe/Paris
	Clock    schedule.Clock
	// Logger receives dates, counts and durations only: never a title, an address, nor the name
	// of a source or of a media (design D10).
	Logger *slog.Logger
}

// Maker makes the editions of every user. It is not safe for concurrent use: the loop of the
// collector is its only caller.
type Maker struct {
	store    *store.Store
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
		store: opts.Store, location: opts.Location, clock: opts.Clock, logger: opts.Logger,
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
	if err != nil || facts.Exists {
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
	stories, err := compose(ctx, candidates)
	if err != nil {
		return err
	}
	made := store.Edition{
		Date: date, MadeAt: now, Stories: stories,
		Unread: facts.LastSuccess == nil || !facts.LastSuccess.After(since),
	}
	if err := m.store.SaveEdition(ctx, userID, made); err != nil {
		return err
	}
	m.logMade(ctx, made, len(candidates))
	return nil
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

func (m *Maker) logMade(ctx context.Context, made store.Edition, considered int) {
	groups, articles := map[string]int{}, 0
	for _, s := range made.Stories {
		groups[s.Section]++
		articles += len(s.Articles)
	}
	level := slog.LevelInfo
	if made.Unread {
		level = slog.LevelWarn
	}
	m.logger.Log(ctx, level, "news edition made", slog.String("date", made.Date), slog.Bool("unread", made.Unread),
		slog.Int("considered", considered), slog.Int("general", groups[store.SectionGeneral]), slog.Int("tech", groups[store.SectionTech]),
		slog.Int("articles", articles), slog.Duration("duration", m.clock.Now().Sub(made.MadeAt)))
}
