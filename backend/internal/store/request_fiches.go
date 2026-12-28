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

	"github.com/ghislain95/hippo/backend/internal/naming"
)

// This file finds the fiches that a capture note asks to compare with, without the AI (RG-158, capture-note
// design D20): the user chose the words, so that none of the filters of the links on a common subject holds.

// RequestedFiches returns the item itemID of userID as a comparison reads it, and the fiches that asked, one
// name or several between commas, brings: one for each name, in their order, then the others, MaxCandidates
// in all. A name brings first the items that have it for subject, by its normalised name (RG-54), then those
// whose title, that of the user if any, or tags hold it word for word, then those whose title, tags and fiche hold all its words; the
// item captured last first. What the web says of an item finds none: no comparison reads it.
//
// Neither side is ever private, deleted, a link alone, without a fiche or another user's (RG-12, RG-90,
// RG-125). An item that may not be compared answers nothing, and each fiche is given with the title of Hippo
// (hippoTitle). It reads in one read-only transaction: the
// texts are those of the analyses it names.
func (s *Store) RequestedFiches(ctx context.Context, userID, itemID, asked string) (ComparedFiche, []ComparedFiche, error) {
	tx, err := readOnlyTx(ctx, s.db)
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("requested fiches: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // read only: nothing to commit

	item, err := ficheOf(ctx, tx, userID, itemID)
	if errors.Is(err, sql.ErrNoRows) {
		return ComparedFiche{}, nil, nil
	}
	if err != nil {
		return ComparedFiche{}, nil, fmt.Errorf("requested fiches: %w", err)
	}
	var found [][]string // of each name
	for name := range strings.SplitSeq(asked, ",") {
		if letters(name) == 0 {
			continue
		}
		ids, err := namedFiches(ctx, tx, userID, itemID, strings.TrimSpace(name))
		if err != nil {
			return ComparedFiche{}, nil, fmt.Errorf("requested fiches: %w", err)
		}
		found = append(found, ids)
	}
	var fiches []ComparedFiche
	for _, id := range inTurn(found, MaxCandidates) {
		fiche, err := ficheOf(ctx, tx, userID, id)
		if err != nil {
			return ComparedFiche{}, nil, fmt.Errorf("requested fiches: %w", err)
		}
		fiches = append(fiches, fiche)
	}
	return item, fiches, nil
}

// inTurn takes the first of each list, then the others in the order of the lists, most in all, each once.
func inTurn(lists [][]string, most int) []string {
	var taken []string
	take := func(list []string, n int) {
		for _, id := range list {
			if n == 0 || len(taken) == most {
				return
			}
			if !slices.Contains(taken, id) {
				taken = append(taken, id)
				n--
			}
		}
	}
	for _, list := range lists {
		take(list, 1)
	}
	for _, list := range lists {
		take(list, most)
	}
	return taken
}

// ficheOf reads the item id of userID as a comparison does, sql.ErrNoRows when it may not leave.
func ficheOf(ctx context.Context, db querier, userID, id string) (ComparedFiche, error) {
	var (
		f               = ComparedFiche{Compared: Compared{ID: id}}
		fiche, analysed string
	)
	if err := db.QueryRowContext(ctx,
		`SELECT `+hippoTitle+`, fiche_json, analyzed_at FROM items
		 WHERE user_id = ? AND id = ? AND fiche_json IS NOT NULL AND analyzed_at IS NOT NULL AND `+mayLeave, userID, id).
		Scan(&f.Title, &fiche, &analysed); err != nil {
		return ComparedFiche{}, fmt.Errorf("read the fiche of item %s: %w", id, err)
	}
	f.Fiche = json.RawMessage(fiche)
	var err error
	if f.AnalyzedAt, err = parseTime(analysed); err != nil {
		return ComparedFiche{}, fmt.Errorf("read the fiche of item %s: analyzed_at: %w", id, err)
	}
	return f, nil
}

// namedFichesQuery finds the items that a name brings, the nearest first. The index of the search is every
// user's: the items are those of one only (RG-90). The CROSS JOINs keep the order of the tables: from the
// matches to the items. The index holds what the web says of an item beside its fiche: one
// that only its words bring is told apart when the web speaks of it, to be read again (saysWords). It holds
// the version of the user, too, of a fiche with passages (shown_text): their words name no fiche, and what
// they changed or removed still does (RG-164). The index cannot tell these: the last branch goes through every
// item of the user, one by one, for those that have a shown_text, and each of them is read again.
const namedFichesQuery = `WITH match (distance, item_id) AS (
		SELECT 0, item_id FROM item_subjects WHERE user_id = ?1 AND normalized_name = ?2
		UNION ALL SELECT 1, m.item_id FROM items_fts CROSS JOIN items_fts_rowids m ON m.fts_rowid = items_fts.rowid WHERE items_fts MATCH ?3
		UNION ALL SELECT 2, m.item_id FROM items_fts CROSS JOIN items_fts_rowids m ON m.fts_rowid = items_fts.rowid WHERE items_fts MATCH ?4
		UNION ALL SELECT 2, id FROM items WHERE user_id = ?1 AND shown_text IS NOT NULL)
	SELECT items.id, MIN(match.distance) = 2 AND (items.web_text <> '' OR items.shown_text IS NOT NULL) FROM match CROSS JOIN items ON items.id = match.item_id
	 WHERE items.user_id = ?1 AND items.id <> ?5 AND fiche_json IS NOT NULL AND analyzed_at IS NOT NULL AND ` + mayLeave + `
	 GROUP BY items.id ORDER BY MIN(match.distance), items.id DESC`

// namedFiches returns the items of userID that name brings, itemID aside, MaxCandidates at most: more would
// never be taken. An error of the search index quotes what it was asked: only its code is kept.
func namedFiches(ctx context.Context, db querier, userID, itemID, name string) ([]string, error) {
	rows, err := db.QueryContext(ctx, namedFichesQuery, userID, naming.CategoryKey(name), `{title tags} : `+ftsString(name),
		`{title search_text tags} : (`+everyWord(name)+`)`, itemID)
	if err != nil {
		return nil, searchError(err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	type match struct {
		id     string
		doubts bool // the web may be what holds its words
	}
	var matches []match
	for rows.Next() {
		var m match
		if err := rows.Scan(&m.id, &m.doubts); err != nil {
			return nil, searchError(err)
		}
		matches = append(matches, m)
	}
	if err := rows.Err(); err != nil {
		return nil, searchError(err)
	}
	var ids []string
	for _, m := range matches {
		if m.doubts {
			says, err := saysWords(ctx, db, userID, m.id, name)
			if err != nil {
				return nil, err
			}
			if !says {
				continue
			}
		}
		if ids = append(ids, m.id); len(ids) == MaxCandidates {
			break
		}
	}
	return ids, nil
}

// saysWords tells whether the title, the tags and the fiche of the item id of userID, together, hold every
// word of name, split and compared as the index of the search does.
func saysWords(ctx context.Context, db querier, userID, id, name string) (bool, error) {
	var text string
	if err := db.QueryRowContext(ctx,
		`SELECT title || ' ' || search_text || ' ' || COALESCE((SELECT group_concat(t.name, ' ') FROM item_tags it
		   JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id AND t.deleted_at IS NULL
		  WHERE it.user_id = items.user_id AND it.item_id = items.id), '')
		   FROM items WHERE user_id = ? AND id = ?`, userID, id).Scan(&text); err != nil {
		return false, fmt.Errorf("read the words of item %s: %w", id, err)
	}
	held := indexedWords(text)
	for word := range strings.FieldsSeq(name) {
		if letters(word) > 0 && !strings.Contains(held, indexedWords(word)) {
			return false, nil
		}
	}
	return true, nil
}

// indexedWords are the words of text as the index of the search splits and compares them, a space around each.
func indexedWords(text string) string {
	return " " + strings.Join(strings.FieldsFunc(naming.CategoryKey(text), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsNumber(r) }), " ") + " "
}

// everyWord is the expression of the search for every word of name, which holds a letter, in any order.
func everyWord(name string) string {
	var words []string
	for word := range strings.FieldsSeq(name) {
		if letters(word) > 0 {
			words = append(words, ftsString(word))
		}
	}
	return strings.Join(words, " ")
}
