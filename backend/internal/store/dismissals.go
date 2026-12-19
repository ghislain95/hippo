package store

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// The dismissed events that weigh (RG-133, RG-141, dismiss-learns design D1, D2, D7): those the
// sorting of the next editions is told, and those that propose less room for a topic. A dismissed
// event weighs while it is not followed: neither the origin nor a next step of an active follow.

// notFollowed is the condition, on the event s of the edition e, that it is neither linked as a next
// step to an active follow nor the origin of one: its place among the events of its section that are
// no next step, as FollowEvent finds it (news-follow design D3).
const notFollowed = `NOT EXISTS (SELECT 1 FROM edition_story_follows l JOIN follows f ON f.seq = l.follow_seq AND f.user_id = l.user_id
		   WHERE l.story_id = s.id AND l.user_id = s.user_id AND f.stopped_at IS NULL)
	 AND NOT EXISTS (SELECT 1 FROM follows f
		   WHERE f.user_id = s.user_id AND f.stopped_at IS NULL AND f.origin_date = e.date AND f.origin_made_at = e.made_at
		     AND f.origin_section = s.section
		     AND NOT EXISTS (SELECT 1 FROM edition_story_follows k WHERE k.story_id = s.id AND k.user_id = s.user_id)
		     AND f.origin_position = (SELECT count(*) FROM edition_stories o
		       WHERE o.user_id = s.user_id AND o.edition_id = s.edition_id AND o.section = s.section AND o.position <= s.position
		         AND NOT EXISTS (SELECT 1 FROM edition_story_follows k WHERE k.story_id = o.id AND k.user_id = o.user_id)))`

// WeighingDismissal is a dismissed event as the sorting of an edition may be told it. It holds
// nothing of an item (RG-12).
type WeighingDismissal struct {
	ID      int64  // edition_stories.id: never sent; a close event refers to it (design D4)
	Section string // SectionGeneral or SectionTech
	// Title is the one the AI wrote, "" without any.
	Title string
	// TopicID is the followed topic of an event of the tech watch that morning, 0 without any.
	TopicID int64
	// Articles are its articles, the first published first. An article is LinkOnly when it was that
	// morning, or, in an event without Title, when its host is now the one of a link-only source of
	// the user (RG-112), as ActiveFollow does.
	Articles []EditionArticle
}

// WeighingDismissals returns the events of userID dismissed in the editions dated from from to to,
// both included (YYYY-MM-DD), that are not followed: the latest edition first, then in the order of
// its events (EditionHead.States). One read-only transaction reads them.
func (s *Store) WeighingDismissals(ctx context.Context, userID, from, to string) ([]WeighingDismissal, error) {
	dismissals, err := s.weighingDismissals(ctx, userID, from, to)
	if err != nil {
		return nil, fmt.Errorf("list weighing dismissals: %w", err)
	}
	return dismissals, nil
}

func (s *Store) weighingDismissals(ctx context.Context, userID, from, to string) ([]WeighingDismissal, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return nil, err
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	rows, err := tx.QueryContext(ctx,
		`SELECT s.id, s.section, COALESCE(s.title, ''), COALESCE(s.topic_id, 0), a.title, a.url, a.link_only
		 FROM editions e
		 JOIN edition_stories s ON s.edition_id = e.id AND s.user_id = e.user_id
		 JOIN edition_articles a ON a.story_id = s.id AND a.user_id = s.user_id
		 WHERE e.user_id = ? AND e.date BETWEEN ? AND ? AND s.dismissed = 1 AND `+notFollowed+`
		 ORDER BY e.date DESC,
		   NOT EXISTS (SELECT 1 FROM edition_story_follows k WHERE k.story_id = s.id AND k.user_id = s.user_id),
		   s.section, s.position, a.position`,
		userID, from, to)
	if err != nil {
		return nil, err
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		dismissals []WeighingDismissal
		last       int64 // the ids start at 1
		untitled   bool
	)
	for rows.Next() {
		var (
			d       WeighingDismissal
			article EditionArticle
		)
		if err := rows.Scan(&d.ID, &d.Section, &d.Title, &d.TopicID, &article.Title, &article.URL, &article.LinkOnly); err != nil {
			return nil, err
		}
		if d.ID != last {
			dismissals, last = append(dismissals, d), d.ID
			untitled = untitled || d.Title == ""
		}
		current := &dismissals[len(dismissals)-1]
		current.Articles = append(current.Articles, article)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	if !untitled {
		return dismissals, nil
	}
	refusing, err := linkOnlyHosts(ctx, tx, userID)
	if err != nil {
		return nil, err
	}
	for i := range dismissals {
		if dismissals[i].Title != "" {
			continue
		}
		for j := range dismissals[i].Articles {
			if a := &dismissals[i].Articles[j]; refusing[hostOf(a.URL)] {
				a.LinkOnly = true
			}
		}
	}
	return dismissals, nil
}

// LessProposal is a followed topic for which Hippo proposes less room (RG-141, design D7).
type LessProposal struct {
	TopicID   int64
	Name      string // its name now
	Dismissed int    // its events of the tech watch dismissed and not followed
}

// minLessDismissals is the number of dismissed events of a topic that proposes less room for it
// (RG-141).
const minLessDismissals = 3

// LessProposals returns the followed topics of userID not at WeightLess, whose proposal was not
// declined at declinedBefore or later, with minLessDismissals or more events of the tech watch tied
// to them in the editions dated from from to to, both included (YYYY-MM-DD), dismissed and not
// followed: the most dismissed first, then by name. It reads no site and nothing of an item.
func (s *Store) LessProposals(ctx context.Context, userID, from, to string, declinedBefore time.Time) ([]LessProposal, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT t.id, t.name, count(*)
		 FROM topics t
		 JOIN edition_stories s ON s.topic_id = t.id AND s.user_id = t.user_id
		 JOIN editions e ON e.id = s.edition_id AND e.user_id = s.user_id
		 WHERE t.user_id = ? AND t.weight <> ? AND (t.less_declined_at IS NULL OR t.less_declined_at < ?)
		   AND e.date BETWEEN ? AND ? AND s.section = ? AND s.dismissed = 1 AND `+notFollowed+`
		 GROUP BY t.id
		 HAVING count(*) >= ?
		 ORDER BY count(*) DESC, t.name_key, t.id`,
		userID, WeightLess, declinedBefore.UTC().Format(TimeLayout), from, to, SectionTech, minLessDismissals)
	if err != nil {
		return nil, fmt.Errorf("list less proposals: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var proposals []LessProposal
	for rows.Next() {
		var p LessProposal
		if err := rows.Scan(&p.TopicID, &p.Name, &p.Dismissed); err != nil {
			return nil, fmt.Errorf("list less proposals: %w", err)
		}
		proposals = append(proposals, p)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list less proposals: %w", err)
	}
	return proposals, nil
}

// nullID is id as SQLite reads it: NULL for 0.
func nullID(id int64) sql.Null[int64] { return sql.Null[int64]{V: id, Valid: id != 0} }
