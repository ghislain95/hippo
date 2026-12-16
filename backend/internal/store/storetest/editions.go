package storetest

import (
	"context"
	"database/sql"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Editions reads, read-only, every morning edition of userID by date, with its groups in the
// order of their section (general, then tech) and position, and their articles: no function of
// the store reads an edition before the app shows it (news-today). It fails the test when the
// positions of a section or of a group are not 1, 2, 3…
func Editions(t testing.TB, path, userID string) []store.Edition {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT e.id, e.date, e.made_at, e.unread, s.id, s.section, s.position,
		   a.position, a.source, a.media, a.title, a.url, a.normalized_url, a.published_at
		 FROM editions e
		 LEFT JOIN edition_stories s ON s.edition_id = e.id AND s.user_id = e.user_id
		 LEFT JOIN edition_articles a ON a.story_id = s.id AND a.user_id = s.user_id
		 WHERE e.user_id = ? ORDER BY e.date, s.section, s.position, a.position`, userID)
	if err != nil {
		t.Fatalf("read editions: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var (
		editions             []store.Edition
		editionID, storyID   int64 // of the last row: the ids start at 1
		section              string
		storyCount, articles int64
	)
	for rows.Next() {
		var (
			id                                     int64
			edition                                store.Edition
			made                                   sql.Null[string]
			story, storyPosition, position         sql.Null[int64]
			inSection                              sql.Null[string]
			source, media, title, address, publish sql.Null[string]
			normalized                             sql.Null[string]
		)
		if err := rows.Scan(&id, &edition.Date, &made, &edition.Unread, &story, &inSection, &storyPosition,
			&position, &source, &media, &title, &address, &normalized, &publish); err != nil {
			t.Fatalf("read editions: %v", err)
		}
		if id != editionID {
			edition.MadeAt = *storedDate(t, made)
			editions = append(editions, edition)
			editionID, storyID, section = id, 0, ""
		}
		if !story.Valid {
			continue // an empty edition
		}
		current := &editions[len(editions)-1]
		if story.V != storyID {
			if inSection.V != section {
				section, storyCount = inSection.V, 0
			}
			current.Stories = append(current.Stories, store.EditionStory{Section: section})
			storyID, articles = story.V, 0
			storyCount++
		}
		articles++
		if storyPosition.V != storyCount || position.V != articles {
			t.Fatalf("edition of %s, %s: group at position %d and article at position %d, want %d and %d",
				current.Date, section, storyPosition.V, position.V, storyCount, articles)
		}
		last := &current.Stories[len(current.Stories)-1]
		last.Articles = append(last.Articles, store.EditionArticle{
			Source: source.V, Media: media.V, Title: title.V, URL: address.V, NormalizedURL: normalized.V, PublishedAt: *storedDate(t, publish),
		})
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read editions: %v", err)
	}
	return editions
}

// AddEdition saves edition for userID, through the store.
func AddEdition(t testing.TB, st *store.Store, userID string, edition store.Edition) {
	t.Helper()
	if err := st.SaveEdition(context.Background(), userID, edition); err != nil {
		t.Fatalf("SaveEdition: %v", err)
	}
}

// RefuseEditionWrites makes the database at path refuse the articles of every new edition, by a
// trigger, until allow is called: an edition that cannot be saved whole (news-edition).
func RefuseEditionWrites(t testing.TB, path string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_edition_article"
	refuseOn(t, path, "INSERT", "edition_articles", name, "1")
	return func() {
		t.Helper()
		ExecWithoutSequence(t, path, `DROP TRIGGER `+name)
	}
}

// RefuseEditionPurge makes every later deletion of an edition fail, as RefuseItemPurge does for
// an item.
func RefuseEditionPurge(t testing.TB, path string) {
	t.Helper()
	refuseOn(t, path, "DELETE", "editions", "storetest_refuse_edition_purge", "1")
}
