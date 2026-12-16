package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"net/url"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// window is the age of the oldest article of an edition (RG-114).
const window = 48 * time.Hour

// article is a watch article of the saved database, with the key of its source in the starting list.
type article struct {
	source string
	entry  store.FeedEntry
}

// readArticles reads the watch articles of the database of Hippo at path, and never writes it. Nothing
// is written beside it either, unless changes wait in its journal (readOnly). It reads feeds.key and feed_entries only, as they are since the first migration of the watch:
// the file may be older than the editions, and were it a copy of the one of the NAS, no item would
// be read (RG-12).
func readArticles(ctx context.Context, path string) (articles []article, err error) {
	if info, err := os.Stat(path); err != nil || !info.Mode().IsRegular() {
		return nil, fmt.Errorf("the articles: %s is not a file that can be read", path)
	}
	dsn, err := readOnly(path)
	if err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", dsn) // the driver comes with internal/store
	if err != nil {
		return nil, fmt.Errorf("the articles: %w", err)
	}
	defer func() { _ = db.Close() }() // read only
	var users int
	var userID sql.Null[string]
	if err := db.QueryRowContext(ctx, `SELECT COUNT(DISTINCT user_id), MIN(user_id) FROM feed_entries`).Scan(&users, &userID); err != nil {
		return nil, fmt.Errorf("the articles: %s: %w", path, err)
	}
	if users != 1 {
		return nil, fmt.Errorf("the articles: %s holds those of %d users, want one", path, users)
	}
	rows, err := db.QueryContext(ctx,
		`SELECT f.key, e.url, e.normalized_url, e.title, COALESCE(e.summary, ''), e.published_at
		 FROM feed_entries e JOIN feeds f ON f.id = e.feed_id AND f.user_id = e.user_id
		 WHERE e.user_id = ? ORDER BY e.id`, userID.V)
	if err != nil {
		return nil, fmt.Errorf("the articles: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only
	for rows.Next() {
		var (
			a         article
			published string
		)
		if err := rows.Scan(&a.source, &a.entry.URL, &a.entry.NormalizedURL, &a.entry.Title, &a.entry.Summary, &published); err != nil {
			return nil, fmt.Errorf("the articles: %w", err)
		}
		if a.entry.PublishedAt, err = time.Parse(store.TimeLayout, published); err != nil {
			return nil, fmt.Errorf("the articles: a date: %w", err)
		}
		articles = append(articles, a)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("the articles: %w", err)
	}
	return articles, nil
}

// readOnly is the address of a read-only connection to the database at path. Without a journal that
// waits (« -wal »), it is opened as a file that nobody changes: SQLite then makes none of its own
// beside it. With one, SQLite reads both and needs their shared index, the file « -shm », which it
// may make or write; neither the database nor the journal changes.
func readOnly(path string) (string, error) {
	query := url.Values{"mode": {"ro"}}
	switch journal, err := os.Stat(path + "-wal"); {
	case errors.Is(err, fs.ErrNotExist), err == nil && journal.Size() == 0:
		query.Set("immutable", "1")
	case err != nil:
		return "", fmt.Errorf("the articles: %w", err)
	}
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: query.Encode()}
	return uri.String(), nil
}

// readingsOf are the readings of 5:00 of the mornings of list (YYYY-MM-DD, separated by spaces or
// commas), the first one first.
func readingsOf(list string, paris *time.Location) (readings []time.Time, err error) {
	for _, word := range words(list) {
		day, err := time.Parse(time.DateOnly, word)
		if err != nil {
			return nil, fmt.Errorf("the morning %q: want a date, YYYY-MM-DD", word)
		}
		readings = append(readings, time.Date(day.Year(), day.Month(), day.Day(), 5, 0, 0, 0, paris))
	}
	if len(readings) == 0 {
		return nil, errors.New("no morning to play")
	}
	slices.SortFunc(readings, time.Time.Compare)
	if len(slices.CompactFunc(slices.Clone(readings), time.Time.Equal)) != len(readings) {
		return nil, errors.New("a morning is asked twice")
	}
	return readings, nil
}

// words splits a list separated by spaces or commas.
func words(list string) []string {
	return strings.FieldsFunc(list, func(r rune) bool { return r == ' ' || r == ',' })
}

// publishedFor are the articles that the reading i finds: those published since the one before, or
// for 48 hours when there is none so recent.
func publishedFor(articles []article, readings []time.Time, i int) (found []article) {
	from := readings[i].Add(-window)
	for _, before := range readings[:i] {
		if before.After(from) {
			from = before
		}
	}
	for _, a := range articles {
		if a.entry.PublishedAt.After(from) && !a.entry.PublishedAt.After(readings[i]) {
			found = append(found, a)
		}
	}
	return found
}
