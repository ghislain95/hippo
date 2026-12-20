package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"maps"
	"path/filepath"
	"slices"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// budgetUSD is the monthly budget of the replayed service (MONTHLY_BUDGET_USD). What the trial may
// spend is capUSD.
const budgetUSD = 5

var (
	errNoSite  = errors.New("not one site could be read: check the network")
	errRefused = errors.New("the AI service refuses the request")
)

// variant is a way to ask the AI for an edition.
type variant struct {
	key    string // of the option -compare, "" for the way of the service
	label  string // in the report
	tuning newswriting.Tuning
}

var (
	asService = variant{label: "comme le service : outil proposé, réflexion courte pour trier"}
	// compared are the other ways -compare plays the first morning in (design D5).
	compared = []variant{
		{key: "tool", label: "outil forcé, sans réflexion", tuning: newswriting.Tuning{ForceTool: true}},
		{key: "low", label: "réflexion courte pour tout", tuning: newswriting.Tuning{Effort: "low"}},
		{key: "strict", label: "outil proposé, `strict`", tuning: newswriting.Tuning{Strict: true}},
	}
)

// player replays mornings as the service lives them: the reading of 5:00 saved in a database of its
// own, then the real maker, writer and reader of sites at 5:05.
type player struct {
	dir       string // of the databases
	paris     *time.Location
	catalogue store.FeedCatalogue
	sources   []store.FeedSource // the starting ones of catalogue
	trap      trap
	articles  []article
	readings  []time.Time
	caller    newswriting.Caller
	newSites  func() edition.Sites
	invented  func(text string, sources ...string) int
	// ledger is nil in a dry run.
	ledger *ledger
	// refusals is the number of requests the AI service has refused so far.
	refusals func() int
	report   *report
	// progress is told each request, once answered.
	progress func(m *morning, c call)
	capped   bool // the ledger refused a call
	// follows is how many events the run follows after its first morning, and followed those it
	// follows (design D15).
	follows  int
	followed []trialFollow
	// dismissals is how many events the run dismisses after its first morning (dismiss-learns design
	// D12).
	dismissals int
	// notice prints a line on the terminal: never a title.
	notice func(format string, args ...any)
}

// database is a database of the replay, as the edition reads and writes it. It keeps the last
// edition saved.
type database struct {
	*store.Store
	player *player
	userID string
	feeds  map[string]store.Feed // by key
	saved  *store.Edition
}

// SaveEdition implements edition.Store.
func (d *database) SaveEdition(ctx context.Context, userID string, e store.Edition) (store.SavedEdition, error) {
	saved, err := d.Store.SaveEdition(ctx, userID, e)
	if err != nil {
		return store.SavedEdition{}, err
	}
	d.saved = &e
	return saved, nil
}

// ReserveEditionCall implements newswriting.Ledger. A call that the ledger of the trial would refuse
// meets the cap of the editions: the edition is then made with what the AI already gave, which is
// paid, and the run stops after it. The meteredCaller is the guard of the money.
func (d *database) ReserveEditionCall(ctx context.Context, userID string, call store.NewEditionCall, limits store.EditionLimits) (int64, error) {
	if l := d.player.ledger; l != nil && !l.fits(call.MaxCostUSD) {
		d.player.capped = true
		return 0, store.ErrEditionCap
	}
	return d.Store.ReserveEditionCall(ctx, userID, call, limits)
}

// startingSources are the sources of catalogue that every user is given.
func startingSources(catalogue store.FeedCatalogue) (sources []store.FeedSource) {
	for _, s := range catalogue.Known {
		if slices.Contains(catalogue.Starting, s.Key) {
			sources = append(sources, s)
		}
	}
	return sources
}

// withTrap is the catalogue of the trial and the sources of the trap, which serve every topic.
func (p *player) withTrap() store.FeedCatalogue {
	with := store.FeedCatalogue{
		Known: slices.Concat(p.catalogue.Known, p.trap.sources), Starting: slices.Clone(p.catalogue.Starting), Normalize: p.catalogue.Normalize,
	}
	for _, s := range p.trap.sources {
		with.Starting = append(with.Starting, s.Key)
	}
	for _, topic := range p.catalogue.Topics {
		topic.Feeds = slices.Clone(topic.Feeds)
		for _, s := range p.trap.sources {
			topic.Feeds = append(topic.Feeds, s.Key) // a general one is not tied
		}
		with.Topics = append(with.Topics, topic)
	}
	return with
}

func (p *player) open(ctx context.Context, name string) (*database, error) {
	st, err := store.Open(ctx, filepath.Join(p.dir, name+".db"))
	if err != nil {
		return nil, err
	}
	d := &database{Store: st, player: p, feeds: map[string]store.Feed{}}
	feeds, err := func() ([]store.Feed, error) {
		var err error
		if d.userID, err = st.CreateUser(ctx, "owner", "tryedition"); err != nil {
			return nil, err
		}
		if _, err = st.ApplyCatalogue(ctx, d.userID, p.withTrap()); err != nil {
			return nil, err
		}
		return st.ActiveFeeds(ctx, d.userID)
	}()
	if err != nil {
		return nil, errors.Join(err, st.Close())
	}
	for _, f := range feeds {
		d.feeds[f.Key] = f
	}
	return d, nil
}

// read saves the reading at at: every source answers, with those of articles that are its own.
func (d *database) read(ctx context.Context, articles []article, at time.Time) error {
	entries := map[string][]store.FeedEntry{}
	for _, a := range articles {
		if d.feeds[a.source].LinkOnly {
			a.entry.Summary = "" // the list may have changed since the articles were saved (RG-112)
		}
		entries[a.source] = append(entries[a.source], a.entry)
	}
	for _, key := range slices.Sorted(maps.Keys(d.feeds)) {
		if _, err := d.SaveReading(ctx, d.userID, d.feeds[key].ID, store.FeedReading{At: at, Entries: entries[key]}); err != nil {
			return err
		}
	}
	return nil
}

// play replays readings, the first ones of the player, in the way v: each edition knows what those
// before it told. Only the way of the service also makes the editions of titles, to compare.
func (p *player) play(ctx context.Context, v variant, readings []time.Time) (err error) {
	name := "service"
	if v.key != "" {
		name = v.key
	}
	told, err := p.open(ctx, name)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, told.Close()) }()
	var titles *database
	if v.key == "" {
		if titles, err = p.open(ctx, "titles"); err != nil {
			return err
		}
		defer func() { err = errors.Join(err, titles.Close()) }()
	}
	for i, at := range readings {
		articles := publishedFor(p.articles, p.readings, i)
		m := &morning{reading: at, variant: v, arrived: p.arrived(articles)}
		if i == 0 {
			articles = append(articles, p.trap.at(at)...)
			m.trapped = true
		}
		p.report.begin(m, articles)
		if titles != nil {
			if err := p.makeTitles(ctx, titles, m, articles); err != nil {
				return err
			}
		}
		if err := told.read(ctx, articles, at); err != nil {
			return err
		}
		err := p.makeTold(ctx, told, m)
		if err == nil && v.key == "" && (p.follows > 0 || p.dismissals > 0) {
			err = p.follow(ctx, told, m, i)
		}
		if saveErr := p.report.save(); err == nil {
			err = saveErr
		}
		if errors.Is(err, errRefused) && v.key != "" {
			return nil // what the comparison asked is the answer
		}
		if err == nil && p.capped {
			err = errCap
		}
		if err != nil {
			return err
		}
	}
	return nil
}

// follow chooses the events to follow, then those to dismiss, after the first morning, and tells
// what the next ones made of the follows. The dismissed events are chosen among those not followed.
func (p *player) follow(ctx context.Context, d *database, m *morning, i int) error {
	switch {
	case i > 0 && p.follows > 0:
		return p.noteFollows(ctx, d, m)
	case i > 0:
		return nil
	}
	if p.follows > 0 {
		if err := p.chooseFollows(ctx, d, m); err != nil {
			return err
		}
	}
	if p.dismissals > 0 {
		return p.chooseDismissals(ctx, d, m)
	}
	return nil
}

// arrived counts articles by section; those of link-only sources also by media.
func (p *player) arrived(articles []article) (a arrivals) {
	a.linkOnly = map[string]int{}
	for _, article := range articles {
		i := slices.IndexFunc(p.sources, func(s store.FeedSource) bool { return s.Key == article.source })
		if i < 0 {
			continue // known left none of these
		}
		s := p.sources[i]
		if s.Section == store.SectionGeneral {
			a.general++
		} else {
			a.tech++
		}
		if s.LinkOnly {
			a.linkOnly[s.Media]++
		}
	}
	return a
}

// makeTitles makes the edition without the AI, as the service without a key.
func (p *player) makeTitles(ctx context.Context, d *database, m *morning, articles []article) error {
	if err := d.read(ctx, articles, m.reading); err != nil {
		return err
	}
	d.saved = nil
	edition.NewMaker(edition.Options{
		Store: d, Location: p.paris, Clock: newClock(m.reading.Add(5 * time.Minute)), Logger: slog.New(slog.DiscardHandler),
	}).Make(ctx)
	if d.saved == nil {
		return errors.Join(ctx.Err(), errors.New("the edition of titles could not be made"))
	}
	m.titles = d.saved.Stories
	return nil
}

// makeTold makes the edition of m with the AI at 5:05. A silent AI is asked once more at 6:00, the
// time from which the service waits no more: the edition is then made in any case (RG-116).
func (p *player) makeTold(ctx context.Context, d *database, m *morning) error {
	d.saved = nil
	for _, wait := range []time.Duration{5 * time.Minute, time.Hour} {
		c := newClock(m.reading.Add(wait))
		m.attempt = attempt{refusedSites: map[string]int{}, unsorted: map[string]bool{}, answered: map[string]bool{}}
		m.tries++
		calls, refusals := len(m.calls), p.refusals()
		logger := slog.New(slog.NewJSONHandler(&journal{morning: m, progress: p.progress, report: p.report}, nil))
		record := &recorder{morning: m, report: p.report}
		writer, err := newswriting.New(newswriting.Options{
			Caller: p.caller, Ledger: d, Invented: p.invented, BudgetUSD: budgetUSD, Location: p.paris, Now: c.Now, Logger: logger,
			Tuning: m.variant.tuning, OnRemoved: record.removed, OnSetAside: record.setAside,
		})
		if err != nil {
			return err
		}
		record.writer = writer
		edition.NewMaker(edition.Options{
			Store: d, Writer: record, Location: p.paris, Clock: c, Logger: logger,
			NewSites: func() edition.Sites { return &sites{Sites: p.newSites(), trap: p.trap, morning: m} },
		}).Make(ctx)
		switch {
		case ctx.Err() != nil:
			return context.Cause(ctx)
		case d.saved != nil:
			m.edition, m.close, m.made = d.saved.Stories, d.saved.Close, true
			return nil
		case p.refusals() > refusals:
			return errRefused
		case len(m.calls) == calls && !p.capped:
			return errNoSite
		}
	}
	return errors.New("the edition could not be made")
}

// clock is the one of a morning: it starts at its time and goes on as the real one.
type clock struct{ from, started time.Time }

func newClock(from time.Time) clock { return clock{from: from, started: time.Now()} }

// Now implements schedule.Clock.
func (c clock) Now() time.Time { return c.from.Add(time.Since(c.started)) }

// After implements schedule.Clock.
func (c clock) After(d time.Duration) <-chan time.Time { return time.After(d) }

// known keeps the articles whose source is in sources, and counts the others.
func known(articles []article, sources []store.FeedSource) (kept []article, others int) {
	for _, a := range articles {
		if slices.ContainsFunc(sources, func(s store.FeedSource) bool { return s.Key == a.source }) {
			kept = append(kept, a)
		}
	}
	return kept, len(articles) - len(kept)
}

// checkReadings refuses a morning that has no article.
func checkReadings(articles []article, readings []time.Time) error {
	for i, at := range readings {
		if len(publishedFor(articles, readings, i)) == 0 {
			return fmt.Errorf("no article for the morning of %s", at.Format(time.DateOnly))
		}
	}
	return nil
}
