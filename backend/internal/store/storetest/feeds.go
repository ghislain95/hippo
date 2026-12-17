package storetest

import (
	"context"
	"database/sql"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// FeedRow is a source of the watch as stored, every column but its user (news-collect design D2,
// news-sources design D2).
type FeedRow struct {
	ID                       int64
	Key, Name, Media         string
	Section, URL             string
	LinkOnly, Active         bool
	ETag, LastModified       string // "" for NULL
	LastAttempt, LastSuccess *time.Time
	FailingSince             *time.Time
	FailureReason            string // "" for NULL
	Site, Language           string // "" for NULL
	OwnAddress               bool
	LatestArticle            *time.Time
}

// FeedEntryRow is a watch article as stored.
type FeedEntryRow struct {
	FeedKey            string
	URL, NormalizedURL string
	Title              string
	Summary            string // "" for NULL: the database refuses an empty summary
	LinkOnly           bool
	Published          time.Time
	Collected          time.Time
}

// Feeds reads, read-only, every source of userID by key, the inactive ones and the facts about
// their readings included: no API reads them yet, and the service reads the active ones only.
func Feeds(t testing.TB, path, userID string) map[string]FeedRow {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT id, key, name, media, section, url, link_only, active, coalesce(etag, ''), coalesce(last_modified, ''),
		   last_attempt_at, last_success_at, failing_since, coalesce(failure_reason, ''), site, coalesce(language, ''), own_address, last_article_at
		 FROM feeds WHERE user_id = ?`, userID)
	if err != nil {
		t.Fatalf("read feeds: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	feeds := map[string]FeedRow{}
	for rows.Next() {
		var (
			f                                 FeedRow
			attempt, success, failing, latest sql.Null[string]
		)
		if err := rows.Scan(&f.ID, &f.Key, &f.Name, &f.Media, &f.Section, &f.URL, &f.LinkOnly, &f.Active, &f.ETag, &f.LastModified,
			&attempt, &success, &failing, &f.FailureReason, &f.Site, &f.Language, &f.OwnAddress, &latest); err != nil {
			t.Fatalf("read feeds: %v", err)
		}
		f.LastAttempt, f.LastSuccess, f.FailingSince = storedDate(t, attempt), storedDate(t, success), storedDate(t, failing)
		f.LatestArticle = storedDate(t, latest)
		feeds[f.Key] = f
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read feeds: %v", err)
	}
	return feeds
}

// FeedEntries reads, read-only, the watch articles of userID in the order they were first kept,
// with the columns the edition does not read (store.EditionCandidates).
func FeedEntries(t testing.TB, path, userID string) []FeedEntryRow {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT f.key, e.url, e.normalized_url, e.title, coalesce(e.summary, ''), e.link_only, e.published_at, e.collected_at
		 FROM feed_entries e JOIN feeds f ON f.id = e.feed_id AND f.user_id = e.user_id
		 WHERE e.user_id = ? ORDER BY e.id`, userID)
	if err != nil {
		t.Fatalf("read feed entries: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var entries []FeedEntryRow
	for rows.Next() {
		var (
			e                    FeedEntryRow
			published, collected sql.Null[string]
		)
		if err := rows.Scan(&e.FeedKey, &e.URL, &e.NormalizedURL, &e.Title, &e.Summary, &e.LinkOnly, &published, &collected); err != nil {
			t.Fatalf("read feed entries: %v", err)
		}
		e.Published, e.Collected = *storedDate(t, published), *storedDate(t, collected)
		entries = append(entries, e)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read feed entries: %v", err)
	}
	return entries
}

func storedDate(t testing.TB, raw sql.Null[string]) *time.Time {
	t.Helper()
	if !raw.Valid {
		return nil
	}
	date, err := time.Parse(store.TimeLayout, raw.V)
	if err != nil {
		t.Fatalf("stored date %q: %v", raw.V, err)
	}
	return &date
}

// AddFeedEntry gives userID, through the store, the source « le-marais », their only one unless they
// had others, with the article entry, collected at at.
func AddFeedEntry(t testing.TB, st *store.Store, userID string, entry store.FeedEntry, at time.Time) {
	t.Helper()
	ctx := context.Background()
	if _, err := st.ApplyCatalogue(ctx, userID, CatalogueOf(nil, store.FeedSource{
		Key: "le-marais", Name: "Le Marais", Media: "Le Marais", Section: store.SectionGeneral, URL: "https://le-marais.example.com/feed",
	})); err != nil {
		t.Fatalf("ApplyCatalogue: %v", err)
	}
	feeds, err := st.ActiveFeeds(ctx, userID)
	i := slices.IndexFunc(feeds, func(f store.Feed) bool { return f.Key == "le-marais" })
	if err != nil || i < 0 {
		t.Fatalf("ActiveFeeds = %v, %v; want le-marais", feeds, err)
	}
	saved, err := st.SaveReading(ctx, userID, feeds[i].ID, store.FeedReading{At: at, Entries: []store.FeedEntry{entry}})
	if err != nil || saved.Added != 1 {
		t.Fatalf("SaveReading = %+v, %v; want one article added", saved, err)
	}
}

// SetFeedActive turns the source key of userID on or off, by SQL, until the app does it
// (news-sources).
func SetFeedActive(t testing.TB, path, userID, key string, active bool) {
	t.Helper()
	if n := ExecWithoutSequence(t, path, `UPDATE feeds SET active = ? WHERE user_id = ? AND key = ?`, active, userID, key); n != 1 {
		t.Fatalf("set feed active: %d rows written, want 1", n)
	}
}

// RefuseFeedEntryWrites makes the database at path refuse every new watch article, by a trigger,
// until allow is called: a reading whose articles cannot be saved (news-collect).
func RefuseFeedEntryWrites(t testing.TB, path string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_feed_entry"
	refuseOn(t, path, "INSERT", "feed_entries", name, "1")
	return func() {
		t.Helper()
		ExecWithoutSequence(t, path, `DROP TRIGGER `+name)
	}
}

// RefuseFeedEntryPurge makes every later deletion of a watch article fail, as RefuseItemPurge
// does for an item.
func RefuseFeedEntryPurge(t testing.TB, path string) {
	t.Helper()
	refuseOn(t, path, "DELETE", "feed_entries", "storetest_refuse_feed_entry_purge", "1")
}
