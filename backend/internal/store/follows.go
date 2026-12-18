package store

import (
	"cmp"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"strings"
	"time"
)

// The followed events of the editions and their threads (RG-128, news-follow design D1 to D4,
// D11; ADR-0048). A follow is not an item: none of its tables is synced, searched, exported nor
// read by the analysis, and no write here advances the sequence. Its thread is a copy of what the
// editions told of it, which outlives them.

// MaxActiveFollows is how many events a user follows at most (RG-128).
const MaxActiveFollows = 10

// Who stopped a follow.
const (
	StoppedByUser  = "user"
	StoppedByQuiet = "quiet" // after 14 quiet mornings
)

// FollowRetention is how long a stopped follow is kept, to be taken up again (RG-128): as long as
// an edition, so that the editions that link it are always deleted first (design D11).
const FollowRetention = EditionRetention

var (
	// ErrFollowLimit: the user follows MaxActiveFollows events already.
	ErrFollowLimit = errors.New("limit of the followed events reached")
	// ErrFollowRefused: every article of the event is link-only, so nothing of it may reach the AI,
	// which could not recognise its next step (RG-112, RG-121).
	ErrFollowRefused = errors.New("every medium of the event refuses the AI")
)

// FollowOrigin names the event followed: its place in a section of the edition of a day made at a
// time (design D3).
type FollowOrigin struct {
	Date     string // in Paris, YYYY-MM-DD
	MadeAt   time.Time
	Section  string // SectionGeneral or SectionTech
	Position int    // in the events of its section that are no next step, from 1
}

// FollowHead is a follow without its thread.
type FollowHead struct {
	ID string // ULID chosen by the app
	// Title is the shown title of its last step.
	Title string
	// StartedOn and LastStepOn are the days of its first and last steps, in Paris.
	StartedOn, LastStepOn string
	Steps, QuietMornings  int
	// StoppedAt is nil while it is active; StoppedBy is then "".
	StoppedAt *time.Time
	StoppedBy string
	Origin    FollowOrigin
}

// Follow is a follow and its thread, the latest step first.
type Follow struct {
	FollowHead
	Thread []FollowStep
}

// FollowStep is a step of a thread: the event as the edition of Date told it.
type FollowStep struct {
	Date string // in Paris, YYYY-MM-DD
	// Title is the shown title: the one written, else the one of its first article.
	Title string
	Story EditionStory
}

// shownTitle is the title an event is shown with: its own, or the one of its first article.
func shownTitle(story EditionStory) string {
	if len(story.Articles) == 0 {
		return story.Title
	}
	return cmp.Or(story.Title, story.Articles[0].Title)
}

// stepBody is the copy of an event in follow_steps (design D2): written once, read whole. Its
// members are the file's, apart from the Go names.
type stepBody struct {
	Title      string         `json:"title"` // "" without any written
	Section    string         `json:"section"`
	Importance string         `json:"importance"`
	Topic      string         `json:"topic"`
	TopicName  string         `json:"topic_name"`
	Sentences  []stepSentence `json:"sentences"`
	Articles   []stepArticle  `json:"articles"`
}

type stepSentence struct {
	Text    string `json:"text"`
	Kind    string `json:"kind"`
	Sources []int  `json:"sources"`
}

type stepArticle struct {
	Media       string    `json:"media"`
	Title       string    `json:"title"`
	URL         string    `json:"url"`
	PublishedAt time.Time `json:"published_at"`
	LinkOnly    bool      `json:"link_only"`
}

// encodeStep is the body of the step of story.
func encodeStep(story EditionStory) (string, error) {
	body := stepBody{
		Title: story.Title, Section: story.Section, Importance: story.Importance, Topic: story.Topic, TopicName: story.TopicName,
		Sentences: make([]stepSentence, 0, len(story.Sentences)), Articles: make([]stepArticle, 0, len(story.Articles)),
	}
	for _, s := range story.Sentences {
		body.Sentences = append(body.Sentences, stepSentence{Text: s.Text, Kind: cmp.Or(s.Kind, SentenceFact), Sources: append([]int{}, s.Sources...)})
	}
	for _, a := range story.Articles {
		body.Articles = append(body.Articles, stepArticle{
			Media: a.Media, Title: a.Title, URL: a.URL, PublishedAt: a.PublishedAt.UTC(), LinkOnly: a.LinkOnly,
		})
	}
	raw, err := json.Marshal(body)
	if err != nil {
		return "", fmt.Errorf("encode step: %w", err)
	}
	return string(raw), nil
}

// decodeStep is the event of a body of follow_steps.
func decodeStep(raw string) (EditionStory, error) {
	var body stepBody
	if err := json.Unmarshal([]byte(raw), &body); err != nil {
		return EditionStory{}, fmt.Errorf("decode step: %w", err)
	}
	story := EditionStory{
		Section: body.Section, Title: body.Title, Importance: body.Importance, Topic: body.Topic, TopicName: body.TopicName,
	}
	for _, s := range body.Sentences {
		story.Sentences = append(story.Sentences, EditionSentence(s))
	}
	for _, a := range body.Articles {
		story.Articles = append(story.Articles, EditionArticle{
			Media: a.Media, Title: a.Title, URL: a.URL, PublishedAt: a.PublishedAt, LinkOnly: a.LinkOnly,
		})
	}
	return story, nil
}

// followColumns are the columns scanFollowHead reads, of follows f.
const followColumns = `f.id, f.title, (SELECT min(date) FROM follow_steps WHERE follow_seq = f.seq AND user_id = f.user_id),
	f.last_step_date, f.steps, f.quiet_mornings, f.stopped_at, COALESCE(f.stopped_by, ''),
	f.origin_date, f.origin_made_at, f.origin_section, f.origin_position`

// scanFollowHead reads the followColumns of a row, then its other columns into more.
func scanFollowHead(scan func(dest ...any) error, more ...any) (FollowHead, error) {
	var (
		head            FollowHead
		started, origin string
		stopped         sql.Null[string]
	)
	if err := scan(append([]any{
		&head.ID, &head.Title, &started, &head.LastStepOn, &head.Steps, &head.QuietMornings,
		&stopped, &head.StoppedBy, &head.Origin.Date, &origin, &head.Origin.Section, &head.Origin.Position,
	}, more...)...); err != nil {
		return FollowHead{}, err
	}
	head.StartedOn = started
	var err error
	if head.Origin.MadeAt, err = parseTime(origin); err != nil {
		return FollowHead{}, err
	}
	if stopped.Valid {
		at, err := parseTime(stopped.V)
		if err != nil {
			return FollowHead{}, err
		}
		head.StoppedAt = &at
	}
	return head, nil
}

// followHead reads the follow of id of userID in q, and its seq; ErrNotFound when the user has none
// (RG-90).
func followHead(ctx context.Context, q querier, userID, id string) (FollowHead, int64, error) {
	var seq int64
	head, err := scanFollowHead(q.QueryRowContext(ctx,
		`SELECT `+followColumns+`, f.seq FROM follows f WHERE f.user_id = ? AND f.id = ?`, userID, id).Scan, &seq)
	if errors.Is(err, sql.ErrNoRows) {
		return FollowHead{}, 0, ErrNotFound
	}
	if err != nil {
		return FollowHead{}, 0, err
	}
	return head, seq, nil
}

// FollowEvent makes the event origin names of userID a follow of identifier id, its thread holding
// one step, a copy of the event (design D2 to D4). It returns the follow and whether it made it:
//   - a follow of id the user has already is returned unchanged, whatever origin says (RG-102);
//   - a follow of the same event under another id is returned, taken up again when it was stopped;
//   - ErrNotFound for a day without edition of the user, another made_at, or a position beyond its
//     section (RG-90);
//   - ErrFollowRefused when every article of the event is link-only;
//   - ErrFollowLimit when MaxActiveFollows are followed already.
//
// The checks and the count are made in the transaction that writes: two iPhones cannot pass the
// limit together.
func (s *Store) FollowEvent(ctx context.Context, userID, id string, origin FollowOrigin) (FollowHead, bool, error) {
	head, made, err := s.followEvent(ctx, userID, id, origin)
	if err != nil {
		return FollowHead{}, false, fmt.Errorf("follow event: %w", err)
	}
	return head, made, nil
}

func (s *Store) followEvent(ctx context.Context, userID, id string, origin FollowOrigin) (FollowHead, bool, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FollowHead{}, false, err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	if head, _, err := followHead(ctx, tx, userID, id); !errors.Is(err, ErrNotFound) {
		return head, false, err // a creation sent again, or a failure
	}
	if origin.Position < 1 {
		return FollowHead{}, false, ErrNotFound
	}
	madeAt := origin.MadeAt.UTC().Format(TimeLayout)
	var editionID int64
	err = tx.QueryRowContext(ctx, `SELECT id FROM editions WHERE user_id = ? AND date = ? AND made_at = ?`,
		userID, origin.Date, madeAt).Scan(&editionID)
	if errors.Is(err, sql.ErrNoRows) {
		return FollowHead{}, false, ErrNotFound
	}
	if err != nil {
		return FollowHead{}, false, err
	}
	// The event at its place among those of its section that are no next step (design D5).
	var storyID int64
	err = tx.QueryRowContext(ctx,
		`SELECT s.id FROM edition_stories s
		 WHERE s.user_id = ? AND s.edition_id = ? AND s.section = ?
		   AND NOT EXISTS (SELECT 1 FROM edition_story_follows l WHERE l.story_id = s.id AND l.user_id = s.user_id)
		 ORDER BY s.position LIMIT 1 OFFSET ?`,
		userID, editionID, origin.Section, origin.Position-1).Scan(&storyID)
	if errors.Is(err, sql.ErrNoRows) {
		return FollowHead{}, false, ErrNotFound
	}
	if err != nil {
		return FollowHead{}, false, err
	}

	var seq int64
	head, err := scanFollowHead(tx.QueryRowContext(ctx,
		`SELECT `+followColumns+`, f.seq FROM follows f
		 WHERE f.user_id = ? AND f.origin_date = ? AND f.origin_made_at = ? AND f.origin_section = ? AND f.origin_position = ?`,
		userID, origin.Date, madeAt, origin.Section, origin.Position).Scan, &seq)
	switch {
	case err == nil: // the same event, followed from another iPhone
		if head.StoppedAt != nil {
			if err := resumeFollow(ctx, tx, userID, seq); err != nil {
				return FollowHead{}, false, err
			}
		}
		head, _, err = followHead(ctx, tx, userID, head.ID)
		if err != nil {
			return FollowHead{}, false, err
		}
		return head, false, tx.Commit()
	case !errors.Is(err, sql.ErrNoRows):
		return FollowHead{}, false, err
	}

	story, err := followedStory(ctx, tx, userID, storyID)
	if err != nil {
		return FollowHead{}, false, err
	}
	if !readable(story) {
		return FollowHead{}, false, ErrFollowRefused
	}
	if err := roomForAFollow(ctx, tx, userID); err != nil {
		return FollowHead{}, false, err
	}
	body, err := encodeStep(story)
	if err != nil {
		return FollowHead{}, false, err
	}
	if err := tx.QueryRowContext(ctx,
		`INSERT INTO follows (id, user_id, origin_date, origin_made_at, origin_section, origin_position, title, created_at,
		   last_step_date, steps) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1) RETURNING seq`,
		id, userID, origin.Date, madeAt, origin.Section, origin.Position, shownTitle(story),
		s.now().UTC().Format(TimeLayout), origin.Date).Scan(&seq); err != nil {
		return FollowHead{}, false, err
	}
	if _, err := tx.ExecContext(ctx, `INSERT INTO follow_steps (user_id, follow_seq, date, body) VALUES (?, ?, ?, ?)`,
		userID, seq, origin.Date, body); err != nil {
		return FollowHead{}, false, err
	}
	head, _, err = followHead(ctx, tx, userID, id)
	if err != nil {
		return FollowHead{}, false, err
	}
	return head, true, tx.Commit()
}

// followedStory reads the event of storyID of userID, whole.
func followedStory(ctx context.Context, tx *sql.Tx, userID string, storyID int64) (EditionStory, error) {
	sentences, err := editionSentences(ctx, tx, userID, ofStory, storyID)
	if err != nil {
		return EditionStory{}, err
	}
	stories, err := editionStories(ctx, tx, userID, ofStory, storyID, sentences)
	if err != nil {
		return EditionStory{}, err
	}
	if len(stories) != 1 {
		return EditionStory{}, ErrNotFound
	}
	return stories[0], nil
}

// readable tells whether an article of story may reach the AI.
func readable(story EditionStory) bool {
	for _, a := range story.Articles {
		if !a.LinkOnly {
			return true
		}
	}
	return false
}

// roomForAFollow fails with ErrFollowLimit when userID follows MaxActiveFollows events already.
func roomForAFollow(ctx context.Context, tx *sql.Tx, userID string) error {
	var active int
	if err := tx.QueryRowContext(ctx, `SELECT count(*) FROM follows WHERE user_id = ? AND stopped_at IS NULL`,
		userID).Scan(&active); err != nil {
		return err
	}
	if active >= MaxActiveFollows {
		return ErrFollowLimit
	}
	return nil
}

// resumeFollow takes up again the stopped follow seq of userID, its quiet mornings back to 0, or
// fails with ErrFollowLimit.
func resumeFollow(ctx context.Context, tx *sql.Tx, userID string, seq int64) error {
	if err := roomForAFollow(ctx, tx, userID); err != nil {
		return err
	}
	_, err := tx.ExecContext(ctx,
		`UPDATE follows SET stopped_at = NULL, stopped_by = NULL, quiet_mornings = 0 WHERE user_id = ? AND seq = ?`, userID, seq)
	return err
}

// ChangeFollow stops the follow id of userID, by the user, at the store's time, or takes it up
// again (design D4), and returns it. The same state again changes nothing: a stop keeps its first
// date (RG-102). ErrNotFound for a follow the user has not (RG-90); ErrFollowLimit when taking it
// up again would pass MaxActiveFollows.
func (s *Store) ChangeFollow(ctx context.Context, userID, id string, stopped bool) (FollowHead, error) {
	head, err := s.changeFollow(ctx, userID, id, stopped)
	if err != nil {
		return FollowHead{}, fmt.Errorf("change follow: %w", err)
	}
	return head, nil
}

func (s *Store) changeFollow(ctx context.Context, userID, id string, stopped bool) (FollowHead, error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return FollowHead{}, err
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	head, seq, err := followHead(ctx, tx, userID, id)
	if err != nil {
		return FollowHead{}, err
	}
	switch {
	case stopped && head.StoppedAt == nil:
		if _, err := tx.ExecContext(ctx, `UPDATE follows SET stopped_at = ?, stopped_by = ? WHERE user_id = ? AND seq = ?`,
			s.now().UTC().Format(TimeLayout), StoppedByUser, userID, seq); err != nil {
			return FollowHead{}, err
		}
	case !stopped && head.StoppedAt != nil:
		if err := resumeFollow(ctx, tx, userID, seq); err != nil {
			return FollowHead{}, err
		}
	default:
		return head, nil // nothing to write
	}
	if head, _, err = followHead(ctx, tx, userID, id); err != nil {
		return FollowHead{}, err
	}
	return head, tx.Commit()
}

// Follows returns every follow of userID, active and stopped, without its thread, the latest made
// first.
func (s *Store) Follows(ctx context.Context, userID string) ([]FollowHead, error) {
	rows, err := s.db.QueryContext(ctx, `SELECT `+followColumns+` FROM follows f WHERE f.user_id = ? ORDER BY f.seq DESC`, userID)
	if err != nil {
		return nil, fmt.Errorf("list follows: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var heads []FollowHead
	for rows.Next() {
		head, err := scanFollowHead(rows.Scan)
		if err != nil {
			return nil, fmt.Errorf("list follows: %w", err)
		}
		heads = append(heads, head)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list follows: %w", err)
	}
	return heads, nil
}

// Follow returns the follow id of userID and its thread, the latest step first, or ErrNotFound
// (RG-90). One read-only transaction reads it: a step added meanwhile is in both or in neither.
func (s *Store) Follow(ctx context.Context, userID, id string) (Follow, error) {
	follow, err := s.follow(ctx, userID, id)
	if errors.Is(err, ErrNotFound) {
		return Follow{}, ErrNotFound
	}
	if err != nil {
		return Follow{}, fmt.Errorf("read follow: %w", err)
	}
	return follow, nil
}

func (s *Store) follow(ctx context.Context, userID, id string) (Follow, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return Follow{}, err
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	head, seq, err := followHead(ctx, tx, userID, id)
	if err != nil {
		return Follow{}, err
	}
	rows, err := tx.QueryContext(ctx, `SELECT date, body FROM follow_steps WHERE user_id = ? AND follow_seq = ? ORDER BY date DESC`,
		userID, seq)
	if err != nil {
		return Follow{}, err
	}
	defer func() { _ = rows.Close() }() // read only
	follow := Follow{FollowHead: head}
	for rows.Next() {
		var date, body string
		if err := rows.Scan(&date, &body); err != nil {
			return Follow{}, err
		}
		story, err := decodeStep(body)
		if err != nil {
			return Follow{}, err
		}
		follow.Thread = append(follow.Thread, FollowStep{Date: date, Title: shownTitle(story), Story: story})
	}
	if err := rows.Err(); err != nil {
		return Follow{}, err
	}
	return follow, nil
}

// ActiveFollow is a follow active when an edition starts, with its last step (news-follow design
// D6, D10).
type ActiveFollow struct {
	Seq int64 // never sent: the requests number the follows (RG-121)
	// Last is the copy of its last step. Its Title is the one the AI wrote, "" without any: never the
	// shown title of a step without one, which may be the title of a link-only article. In a step
	// without any sentence, an article is also LinkOnly when its host is now the one of a link-only
	// source of the user (RG-112).
	Last EditionStory
}

// ActiveFollows returns the follows of userID that are not stopped, the first made first, each with
// its last step. It reads neither follows.title, the shown title of that step, nor any item.
func (s *Store) ActiveFollows(ctx context.Context, userID string) ([]ActiveFollow, error) {
	active, err := s.activeFollows(ctx, userID)
	if err != nil {
		return nil, fmt.Errorf("list active follows: %w", err)
	}
	return active, nil
}

func (s *Store) activeFollows(ctx context.Context, userID string) ([]ActiveFollow, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	rows, err := tx.QueryContext(ctx,
		`SELECT f.seq, s.body FROM follows f
		 JOIN follow_steps s ON s.follow_seq = f.seq AND s.user_id = f.user_id AND s.date = f.last_step_date
		 WHERE f.user_id = ? AND f.stopped_at IS NULL ORDER BY f.seq`, userID)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		active []ActiveFollow
		untold bool // a last step has no sentence: its titles may be sent
	)
	for rows.Next() {
		var (
			f    ActiveFollow
			body string
		)
		if err := rows.Scan(&f.Seq, &body); err != nil {
			return nil, err
		}
		if f.Last, err = decodeStep(body); err != nil {
			return nil, err
		}
		untold = untold || len(f.Last.Sentences) == 0
		active = append(active, f)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if !untold {
		return active, nil
	}
	refusing, err := linkOnlyHosts(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	for i := range active {
		last := &active[i].Last
		if len(last.Sentences) > 0 {
			continue
		}
		for j := range last.Articles {
			if refusing[hostOf(last.Articles[j].URL)] {
				last.Articles[j].LinkOnly = true
			}
		}
	}
	return active, nil
}

// linkOnlyHosts are the hosts of the link-only sources of userID and of the pages they announced, as
// hostOf writes them: in doubt, a site that a source of the user keeps from the AI is kept from it
// whatever announced the page (RG-112).
func linkOnlyHosts(ctx context.Context, tx *sql.Tx, userID string) (map[string]bool, error) {
	rows, err := tx.QueryContext(ctx,
		`SELECT url FROM feeds WHERE user_id = ?1 AND link_only = 1
		 UNION SELECT url FROM feed_entries WHERE user_id = ?1 AND link_only = 1`, userID)
	if err != nil {
		return nil, fmt.Errorf("link-only hosts: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	hosts := map[string]bool{}
	for rows.Next() {
		var address string
		if err := rows.Scan(&address); err != nil {
			return nil, fmt.Errorf("link-only hosts: %w", err)
		}
		if host := hostOf(address); host != "" {
			hosts[host] = true
		}
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("link-only hosts: %w", err)
	}
	return hosts, nil
}

// hostOf is the host of address, lower case and without « www. », "" when it has none.
func hostOf(address string) string {
	u, err := url.Parse(address)
	if err != nil {
		return ""
	}
	return strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
}

// PurgeFollows deletes the follows stopped before before, FollowRetention ago, with their
// threads, and returns how many. A follow that a kept edition still links waits for it: the
// database would refuse its deletion (design D11).
//
// Maintenance across users, like PurgeEditions: the statement does not filter user_id. It reads no
// content and answers no client (the documented exception to RG-90).
func (s *Store) PurgeFollows(ctx context.Context, before time.Time) (int, error) {
	result, err := s.db.ExecContext(ctx,
		`DELETE FROM follows WHERE stopped_at < ?
		   AND NOT EXISTS (SELECT 1 FROM edition_story_follows l WHERE l.follow_seq = follows.seq AND l.user_id = follows.user_id)`,
		before.UTC().Format(TimeLayout))
	if err != nil {
		return 0, fmt.Errorf("purge follows: %w", err)
	}
	n, err := result.RowsAffected()
	if err != nil {
		return 0, fmt.Errorf("purge follows: %w", err)
	}
	return int(n), nil
}
