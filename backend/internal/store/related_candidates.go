package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode"
)

// This file finds the pairs of items to compare (E9-11, RG-144, related-items design D2), without the
// AI: by the subjects that the analysis keeps (RG-34), then by the titles and the tags of the items
// analysed before the subjects existed.

const (
	// MaxCandidates is the number of pairs compared for one analysis at most (RG-144).
	MaxCandidates = 3
	// commonSubject is the number of other items above which a subject brings none near by itself.
	commonSubject = 10
	// shortSubject is the length, in letters and digits, under which a subject is looked for in the subjects of
	// the other items only: « Go », « .NET » are ordinary words of a title.
	shortSubject = 4
)

// ComparedFiche is what a comparison reads of an item: the title Hippo gave it (hippoTitle), and its
// fiche as stored.
type ComparedFiche struct {
	Compared
	Title string
	Fiche json.RawMessage
}

// Candidate is an item to compare with another one, and the subjects of this other item, as written,
// that brought it near, in their order.
type Candidate struct {
	ComparedFiche
	Subjects []string
}

// RelatedCandidates returns the item itemID of userID as a comparison reads it, and the items to compare
// it with, MaxCandidates at most: those that share the most subjects first, then those whose shared
// subject is carried by the fewest items, then the last captured. An item shares a subject when it has
// it too, by its normalised name (RG-54), or when its title or its tags hold it word for word. A subject
// that names a live category counts for nothing, and one that more than commonSubject other items share
// only beside another one.
//
// Neither side is ever private, deleted, a link alone, without a fiche or another user's (RG-12, RG-90,
// RG-125), and the last captured has a sufficient content: a poor one completes nothing. A pair linked,
// one whose link the user removed, and one judged since the analysis of the item take no place. A link
// whose sentence no longer holds is judged again like any other pair; it stays until the answer
// (WriteRelation), or until the end of the comparisons (FinishRelating). An item
// that may not be compared answers nothing. It reads in one read-only transaction: the texts are those
// of the analyses it names.
func (s *Store) RelatedCandidates(ctx context.Context, userID, itemID string, holds Holds) (ComparedFiche, []Candidate, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("related candidates: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	var (
		item            ComparedFiche
		fiche, analysed string
		contentOK       sql.Null[bool]
	)
	err = tx.QueryRowContext(ctx,
		`SELECT id, `+hippoTitle+`, fiche_json, analyzed_at, content_ok FROM items
		 WHERE user_id = ? AND id = ? AND fiche_json IS NOT NULL AND analyzed_at IS NOT NULL AND `+mayLeave,
		userID, itemID).Scan(&item.ID, &item.Title, &fiche, &analysed, &contentOK)
	if errors.Is(err, sql.ErrNoRows) {
		return ComparedFiche{}, nil, nil
	}
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("related candidates: %w", err)
	}
	item.Fiche = json.RawMessage(fiche)
	if item.AnalyzedAt, err = parseTime(analysed); err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("related candidates of item %s: analyzed_at: %w", itemID, err)
	}
	subjects, err := telling(ctx, tx, userID, itemID)
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("related candidates: %w", err)
	}
	if len(subjects) == 0 {
		return item, nil, nil
	}
	doubtful, err := doubtfulLinks(ctx, tx, userID, itemID, holds)
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("related candidates: %w", err)
	}
	query, args, err := candidatesQuery(userID, itemID, analysed, !contentOK.Valid || contentOK.V, subjects, doubtful)
	if err != nil {
		return ComparedFiche{}, nil, err
	}
	candidates, err := readCandidates(ctx, tx, query, args, subjects)
	if err != nil {
		return ComparedFiche{}, nil, err
	}
	return item, candidates, nil
}

// subject is a name an item is about, as written and as compared (RG-54).
type subject struct{ name, normalized string }

// telling returns the subjects of an item, in their order, but those that name a live category of its
// user, active or proposed: they say where an item is filed, not what it is about.
func telling(ctx context.Context, db querier, userID, itemID string) ([]subject, error) {
	rows, err := db.QueryContext(ctx,
		`SELECT s.name, s.normalized_name FROM item_subjects s
		  WHERE s.user_id = ? AND s.item_id = ?
		    AND NOT EXISTS (SELECT 1 FROM categories c
		                     WHERE c.user_id = s.user_id AND c.name_key = s.normalized_name AND c.deleted_at IS NULL)
		  ORDER BY s.position`, userID, itemID)
	if err != nil {
		return nil, fmt.Errorf("read subjects: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var subjects []subject
	for rows.Next() {
		var s subject
		if err := rows.Scan(&s.name, &s.normalized); err != nil {
			return nil, fmt.Errorf("read subjects: %w", err)
		}
		subjects = append(subjects, s)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("read subjects: %w", err)
	}
	return subjects, nil
}

// letters is the number of letters and digits of s: the search splits the words on every other sign.
func letters(s string) int {
	n := 0
	for _, r := range s {
		if unicode.IsLetter(r) || unicode.IsNumber(r) {
			n++
		}
	}
	return n
}

// candidatesQuery is the query of RelatedCandidates for the item itemID, analysed at analysed, about
// subjects, of which there is one at least; doubtful, never nil, are the other items of its links that
// no longer hold. The CROSS JOINs keep the order of the tables: from the few
// matches of the indexes to the items.
func candidatesQuery(userID, itemID, analysed string, contentOK bool, subjects []subject, doubtful []string) (string, []any, error) {
	again, err := json.Marshal(doubtful)
	if err != nil {
		return "", nil, fmt.Errorf("related candidates: %w", err)
	}
	var (
		matches []string
		args    []any
	)
	for i, s := range subjects {
		matches = append(matches, `SELECT ?, item_id FROM item_subjects WHERE user_id = ? AND normalized_name = ?`)
		args = append(args, i, userID, s.normalized)
		if letters(s.name) >= shortSubject {
			// The index of the search is every user's: the items below are userID's only (RG-90).
			matches = append(matches, `SELECT ?, m.item_id FROM items_fts CROSS JOIN items_fts_rowids m ON m.fts_rowid = items_fts.rowid
				WHERE items_fts MATCH ?`)
			args = append(args, i, `{title tags} : `+ftsString(s.name))
		}
	}
	query := `WITH match (subject, item_id) AS (` + strings.Join(matches, ` UNION `) + `),
		carried (subject, id, content_ok) AS MATERIALIZED (
			SELECT match.subject, items.id, items.content_ok FROM match CROSS JOIN items ON items.id = match.item_id
			 WHERE items.user_id = ? AND items.id <> ? AND fiche_json IS NOT NULL AND ` + mayLeave + `),
		spread (subject, items) AS MATERIALIZED (SELECT subject, COUNT(*) FROM carried GROUP BY subject),
		closest (id, subjects, shared, rarest) AS (
			SELECT c.id, json_group_array(c.subject), COUNT(*), MIN(s.items)
			  FROM carried c JOIN spread s ON s.subject = c.subject
			 WHERE IIF(c.id > ?, c.content_ok, ?) IS NOT 0
			   AND NOT EXISTS (SELECT 1 FROM related_items r
			                    WHERE r.user_id = ? AND r.older_id = MIN(c.id, ?) AND r.newer_id = MAX(c.id, ?)
			                      AND CASE r.state WHEN '` + RelationNone + `' THEN r.decided_at >= ?
			                          WHEN '` + RelationLinked + `' THEN c.id NOT IN (SELECT value FROM json_each(?)) ELSE 1 END)
			 GROUP BY c.id HAVING COUNT(*) > 1 OR MIN(s.items) <= ?
			 ORDER BY COUNT(*) DESC, MIN(s.items), c.id DESC LIMIT ?)
		SELECT closest.id, closest.subjects, ` + hippoTitle + `, i.fiche_json, i.analyzed_at
		  FROM closest CROSS JOIN items i ON i.id = closest.id AND i.user_id = ?
		 ORDER BY closest.shared DESC, closest.rarest, closest.id DESC`
	return query, append(args, userID, itemID, itemID, boolInt(contentOK), userID, itemID, itemID, analysed,
		string(again), commonSubject, MaxCandidates, userID), nil
}

// readCandidates runs the query of candidatesQuery. An error of the search index quotes what it was
// asked, a subject here: only its code is kept (searchError).
func readCandidates(ctx context.Context, db querier, query string, args []any, subjects []subject) ([]Candidate, error) {
	rows, err := db.QueryContext(ctx, query, args...)
	if err != nil {
		return nil, fmt.Errorf("related candidates: %w", searchError(err))
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var candidates []Candidate
	for rows.Next() {
		var (
			c                       Candidate
			shared, fiche, analysed string
			positions               []int
		)
		if err := rows.Scan(&c.ID, &shared, &c.Title, &fiche, &analysed); err != nil {
			return nil, fmt.Errorf("related candidates: %w", searchError(err))
		}
		c.Fiche = json.RawMessage(fiche)
		if c.AnalyzedAt, err = parseTime(analysed); err != nil {
			return nil, fmt.Errorf("related candidate %s: analyzed_at: %w", c.ID, err)
		}
		if err := json.Unmarshal([]byte(shared), &positions); err != nil {
			return nil, fmt.Errorf("related candidate %s: subjects: %w", c.ID, err)
		}
		slices.Sort(positions)
		for _, position := range positions {
			c.Subjects = append(c.Subjects, subjects[position].name)
		}
		candidates = append(candidates, c)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("related candidates: %w", searchError(err))
	}
	return candidates, nil
}
