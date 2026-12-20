package storetest

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"strings"
	"sync"
	"testing"

	"modernc.org/sqlite"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Editions reads, read-only, every morning edition of userID by date, with its events in the
// order of their section (general, then tech) and position, their articles and their text (each
// sentence of its kind), and the follow of a next step, apart from store.KeptEdition, which it helps
// to check. It fails the test when the positions of a
// section, of an event or of its sentences are not 1, 2, 3…
func Editions(t testing.TB, path, userID string) []store.Edition {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT e.id, e.date, e.made_at, e.unread, s.id, s.section, s.position,
		   s.title, s.importance, s.topic, s.topic_name, l.follow_seq, a.position, a.source, a.media, a.title, a.url, a.normalized_url, a.published_at, a.link_only
		 FROM editions e
		 LEFT JOIN edition_stories s ON s.edition_id = e.id AND s.user_id = e.user_id
		 LEFT JOIN edition_story_follows l ON l.story_id = s.id AND l.user_id = s.user_id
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
		texts                = storedSentences(t, db, userID)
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
			written, importance, topic, topicName  sql.Null[string]
			follow                                 sql.Null[int64]
			linkOnly                               sql.Null[bool]
		)
		if err := rows.Scan(&id, &edition.Date, &made, &edition.Unread, &story, &inSection, &storyPosition,
			&written, &importance, &topic, &topicName, &follow, &position, &source, &media, &title, &address, &normalized, &publish, &linkOnly); err != nil {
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
			current.Stories = append(current.Stories, store.EditionStory{
				Section: section, Title: written.V, Importance: importance.V, Topic: topic.V, TopicName: topicName.V, Sentences: texts[story.V],
				Follow: follow.V,
			})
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
			Source: source.V, Media: media.V, Title: title.V, URL: address.V, NormalizedURL: normalized.V,
			PublishedAt: *storedDate(t, publish), LinkOnly: linkOnly.V,
		})
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read editions: %v", err)
	}
	return editions
}

// storedSentences reads the sentences of every event of userID, by the id of the event.
func storedSentences(t testing.TB, db *sql.DB, userID string) map[int64][]store.EditionSentence {
	t.Helper()
	rows, err := db.QueryContext(context.Background(),
		`SELECT s.story_id, s.position, s.text, s.kind, a.article
		 FROM edition_sentences s
		 LEFT JOIN edition_sentence_sources a ON a.story_id = s.story_id AND a.sentence = s.position AND a.user_id = s.user_id
		 WHERE s.user_id = ? ORDER BY s.story_id, s.position, a.article`, userID)
	if err != nil {
		t.Fatalf("read the sentences of the editions: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	texts := map[int64][]store.EditionSentence{}
	for rows.Next() {
		var (
			story    int64
			position int
			text     string
			kind     string
			article  sql.Null[int]
		)
		if err := rows.Scan(&story, &position, &text, &kind, &article); err != nil {
			t.Fatalf("read the sentences of the editions: %v", err)
		}
		if position == len(texts[story])+1 {
			texts[story] = append(texts[story], store.EditionSentence{Text: text, Kind: kindOf(kind)})
		}
		if position != len(texts[story]) {
			t.Fatalf("a sentence at position %d, want %d", position, len(texts[story])+1)
		}
		if article.Valid {
			last := &texts[story][position-1]
			last.Sources = append(last.Sources, article.V)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read the sentences of the editions: %v", err)
	}
	return texts
}

// kindOf is the kind of a sentence as the tests write it: a fact is left empty, as the edition gives
// it to SaveEdition.
func kindOf(kind string) string {
	if kind == store.SentenceFact {
		return ""
	}
	return kind
}

// AddEdition saves edition for userID, through the store.
func AddEdition(t testing.TB, st *store.Store, userID string, edition store.Edition) {
	t.Helper()
	if _, err := st.SaveEdition(context.Background(), userID, edition); err != nil {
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

// RefuseCloseArticleWrites makes the database at path refuse the articles of every new close event
// (dismiss-learns design D4), as RefuseEditionWrites does those of the events.
func RefuseCloseArticleWrites(t testing.TB, path string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_close_article"
	refuseOn(t, path, "INSERT", "edition_close_articles", name, "1")
	return func() {
		t.Helper()
		ExecWithoutSequence(t, path, `DROP TRIGGER `+name)
	}
}

// RefuseEditionSentenceWrites makes the database at path refuse the sentences of every new edition, as
// RefuseEditionWrites does its articles.
func RefuseEditionSentenceWrites(t testing.TB, path string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_edition_sentence"
	refuseOn(t, path, "INSERT", "edition_sentences", name, "1")
	return func() {
		t.Helper()
		ExecWithoutSequence(t, path, `DROP TRIGGER `+name)
	}
}

// RefuseEditionQuietCount makes the database at path refuse the count of the quiet follows of every
// new edition, the last statement of store.SaveEdition (news-follow design D10), until allow is
// called: everything else of the edition, its next steps and its quiet mornings included, was written
// before the refusal.
func RefuseEditionQuietCount(t testing.TB, path string) (allow func()) {
	t.Helper()
	const name = "storetest_refuse_edition_quiet"
	refuseOn(t, path, "UPDATE OF followed_quiet", "editions", name, "1")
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

// editionReads are the functions of OnEditionRead not run yet, by the path of their database.
var editionReads sync.Map

// A function is known to the connections opened after it only: it is registered before any test
// opens a database.
func init() {
	sqlite.MustRegisterScalarFunction("storetest_edition_read", 1, func(_ *sqlite.FunctionContext, args []driver.Value) (driver.Value, error) {
		if run, ok := editionReads.LoadAndDelete(args[0]); ok {
			run.(func())()
		}
		return int64(1), nil
	})
}

// OnEditionRead runs run once, in the middle of the next reading of the sentences of an edition in
// the database at path: what a reading meets when the base changes under it, without any delay to
// guess. run is called by the goroutine that reads, and must not end the test. The sentences become
// a view: no edition with a text can be saved afterwards.
func OnEditionRead(t testing.TB, path string, run func()) {
	t.Helper()
	editionReads.Store(path, run)
	t.Cleanup(func() { editionReads.Delete(path) })
	ExecWithoutSequence(t, path, `ALTER TABLE edition_sentences RENAME TO storetest_edition_sentences`)
	ExecWithoutSequence(t, path, `CREATE VIEW edition_sentences AS
		SELECT * FROM storetest_edition_sentences WHERE storetest_edition_read('`+strings.ReplaceAll(path, "'", "''")+`')`)
}

// Holding lists, as table.column, sorted and each once, the places of the database at path with a
// value that holds text, whatever the case of its ASCII letters, in any table and for any user: what a deletion leaves.
func Holding(t testing.TB, path, text string) []string {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	ctx := context.Background()
	rows, err := db.QueryContext(ctx, `SELECT m.name, c.name FROM sqlite_master m JOIN pragma_table_info(m.name) c
		WHERE m.type = 'table' ORDER BY m.name, c.name`)
	if err != nil {
		t.Fatalf("list columns: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	var columns [][2]string
	for rows.Next() {
		var c [2]string
		if err := rows.Scan(&c[0], &c[1]); err != nil {
			t.Fatalf("list columns: %v", err)
		}
		columns = append(columns, c)
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("list columns: %v", err)
	}
	var places []string
	for _, c := range columns {
		var held bool
		if err := db.QueryRowContext(ctx, // the names are those of the schema
			`SELECT EXISTS (SELECT 1 FROM "`+c[0]+`" WHERE instr(lower(CAST("`+c[1]+`" AS TEXT)), lower(?)) > 0)`, text).Scan(&held); err != nil {
			t.Fatalf("read %s.%s: %v", c[0], c[1], err)
		}
		if held {
			places = append(places, c[0]+"."+c[1])
		}
	}
	return places
}

// EditionStoryStates returns the state of every event of every edition, every user's, one line
// each: its id, its user, whether it is read and dismissed (edition-redesign).
func EditionStoryStates(t testing.TB, path string) []string {
	t.Helper()
	return tableRows(t, path, "edition_stories", `SELECT id, user_id, read, dismissed FROM edition_stories ORDER BY id`)
}
