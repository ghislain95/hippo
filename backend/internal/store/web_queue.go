package store

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

// This file keeps the queue of the web searches (E9-12, RG-143, web-supplement design D3): a query, so that
// a restart loses nothing.

// WebItem is an item to search on the web, as its request is built (web-supplement design D5).
type WebItem struct {
	ID              string
	AnalyzedAt      time.Time
	Title, Question string
	// Fiche is the plain text of its fiche (items.search_text), a value a line.
	Fiche string
	URL   string
	// Note is its capture note, nil without one: it never leaves. SiteName and Sources, the texts that its
	// words are compared with, are read with a note only.
	Note     *string
	SiteName *string
	Sources  ItemSources
	// SearchedAt is the date of the supplement it has, nil without any.
	SearchedAt *time.Time
}

// toSearch is the condition of the queue on a row of items, bound to its user and to
// MaxWebSearchesPerAnalysis: a public link analysed with a question, that has some text of its source, since
// the fiche of a link of the home network can only come from its capture note (RG-27), whose analysis has
// neither been searched nor had the most calls it may, and whose supplement the user did not remove.
const toSearch = `user_id = ? AND kind = 'link' AND status = 'analyzed' AND web_question IS NOT NULL AND web_removed = 0
		    AND analyzed_at IS NOT NULL AND web_analyzed_at IS NOT analyzed_at AND ` + mayLeave + `
		    AND (COALESCE(content_text, '') <> '' OR COALESCE(transcript, '') <> '' OR COALESCE(screen_text, '') <> '')
		    AND (SELECT COUNT(*) FROM web_calls c WHERE c.user_id = items.user_id AND c.item_id = items.id
		            AND c.analyzed_at = items.analyzed_at) < ?`

// CountItemsToSearch is the number of items of userID in the queue of ItemsToSearch.
func (s *Store) CountItemsToSearch(ctx context.Context, userID string) (int, error) {
	var n int
	if err := s.db.QueryRowContext(ctx, `SELECT COUNT(*) FROM items WHERE `+toSearch, userID, MaxWebSearchesPerAnalysis).Scan(&n); err != nil {
		return 0, fmt.Errorf("count the items to search: %w", err)
	}
	return n, nil
}

// ItemsToSearch returns the items of userID whose last analysis left a question that no web search has
// answered, limit at most, the one analysed last first. They are read once, long before the last one
// leaves: ReserveWebSearch reads each again.
func (s *Store) ItemsToSearch(ctx context.Context, userID string, limit int) ([]WebItem, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT id, analyzed_at, title, web_question, search_text, COALESCE(url, ''), web_searched_at, user_note,
		        CASE WHEN user_note IS NOT NULL THEN site_name END, CASE WHEN user_note IS NOT NULL THEN content_text END,
		        CASE WHEN user_note IS NOT NULL THEN transcript END, CASE WHEN user_note IS NOT NULL THEN screen_text END
		   FROM items WHERE `+toSearch+` ORDER BY analyzed_at DESC, id DESC LIMIT ?`,
		userID, MaxWebSearchesPerAnalysis, limit)
	if err != nil {
		return nil, fmt.Errorf("items to search: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var items []WebItem
	for rows.Next() {
		var (
			item                                             WebItem
			analysed                                         string
			searched, note, site, content, transcript, shown sql.Null[string]
		)
		if err := rows.Scan(&item.ID, &analysed, &item.Title, &item.Question, &item.Fiche, &item.URL, &searched, &note,
			&site, &content, &transcript, &shown); err != nil {
			return nil, fmt.Errorf("items to search: %w", err)
		}
		if item.AnalyzedAt, err = parseTime(analysed); err != nil {
			return nil, fmt.Errorf("items to search: item %s: analyzed_at: %w", item.ID, err)
		}
		if searched.Valid {
			date, err := parseTime(searched.V)
			if err != nil {
				return nil, fmt.Errorf("items to search: item %s: web_searched_at: %w", item.ID, err)
			}
			item.SearchedAt = &date
		}
		item.Note, item.SiteName = ptr(note), ptr(site)
		item.Sources = ItemSources{Content: ptr(content), Transcript: ptr(transcript), ScreenText: ptr(shown)}
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("items to search: %w", err)
	}
	return items, nil
}
