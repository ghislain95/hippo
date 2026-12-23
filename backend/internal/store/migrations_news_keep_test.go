package store_test

import (
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// newsKeepVersion is the number of *_news_keep.sql: the one place of this file to change when the
// migration is renumbered (with latestVersion, for the whole package).
const newsKeepVersion = 23

// TestMigrationNewsKeep checks the migration of the refusals of the AI (news-keep design D2).
func TestMigrationNewsKeep(t *testing.T) {
	t.Parallel()
	// before is a database just before the migration: an edition of the first user with three
	// articles, announced by a link-only source, by an ordinary one, and by an ordinary one that a
	// link-only source of the other user announced too.
	before := func(t *testing.T) (seed store.Version6ForTest, path string) {
		t.Helper()
		seed, path = beforeEditionText(t)
		storetest.CreateAtVersion(t, path, newsKeepVersion-1)
		db := rawDB(t, path)
		const (
			feed = `INSERT INTO feeds (id, user_id, key, name, media, section, url, link_only)
				VALUES (?1, ?2, 'source-' || ?1, 'Source fictive', 'Source fictive', 'tech', 'https://example.com/feed', ?3)`
			entry = `INSERT INTO feed_entries (user_id, feed_id, link_only, url, normalized_url, title, published_at, collected_at)
				VALUES (?, ?, ?, ?4, ?4, 'Un titre', '2026-12-16T03:00:00.000Z', '2026-12-16T03:30:00.000Z')`
			article = `INSERT INTO edition_articles (user_id, story_id, position, source, media, title, url, normalized_url, published_at)
				VALUES (?, 2, ?, 'Source fictive', 'Source fictive', 'Un titre', ?3, ?3, '2026-12-16T03:00:00.000Z')`
			refusing, ordinary, theirs = "https://example.com/refusing", "https://example.com/ordinary", "https://example.com/theirs"
		)
		for _, row := range []struct {
			statement string
			args      []any
		}{
			{feed, []any{11, seed.UserID, 1}},
			{feed, []any{12, seed.UserID, 0}},
			{feed, []any{13, seed.OtherUserID, 1}},
			{entry, []any{seed.UserID, 11, 1, refusing}},
			{entry, []any{seed.UserID, 12, 0, ordinary}},
			{entry, []any{seed.UserID, 12, 0, theirs}},
			{entry, []any{seed.OtherUserID, 13, 1, theirs}},
			{article, []any{seed.UserID, 2, refusing}},
			{article, []any{seed.UserID, 3, ordinary}},
			{article, []any{seed.UserID, 4, theirs}},
		} {
			if _, err := db.ExecContext(t.Context(), row.statement, row.args...); err != nil {
				t.Fatalf("seed the watch: %v", err)
			}
		}
		return seed, path
	}

	t.Run("The editions already kept are marked by their sources", func(t *testing.T) {
		seed, path := before(t)
		st := storetest.OpenAt(t, path, time.Now)
		got, err := st.KeptEdition(t.Context(), seed.UserID, "2026-12-16")
		if err != nil {
			t.Fatal(err)
		}
		if got.Date != "2026-12-16" || !got.MadeAt.Equal(editionTime) || got.ReadAt != nil || got.Unread || len(got.Stories) != 2 {
			t.Errorf("edition %+v, want the day, the date it was made and the two events unchanged", got)
		}
		var marked []string
		for _, s := range got.Stories {
			for _, a := range s.Articles {
				if a.LinkOnly {
					marked = append(marked, a.URL)
				}
			}
		}
		if !slices.Equal(marked, []string{"https://example.com/refusing"}) {
			t.Errorf("articles marked %v, want the one of the user's link-only source alone", marked)
		}
	})

	t.Run("gives each item and article its column and changes nothing else, the sequence included", func(t *testing.T) {
		_, path := before(t)
		db := rawDB(t, path)
		rows := func() []string {
			lines := dumpRows(t, db)
			for i, line := range lines {
				line = strings.TrimSuffix(line, ", link_only=0")
				if strings.Contains(line, "position=") { // an article, the only rows the migration may mark
					line = strings.TrimSuffix(line, ", link_only=1")
				}
				lines[i] = line
			}
			return lines
		}
		want, sequence := rows(), sequenceOf(t, db)
		storetest.CreateAtVersion(t, path, newsKeepVersion)
		db = rawDB(t, path)
		if got := rows(); !slices.Equal(got, want) {
			t.Errorf("rows changed by the migration:\nbefore %v\nafter  %v", want, got)
		}
		if got := sequenceOf(t, db); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged: no item is synced again", got, sequence)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q", got)
		}
	})
}

// TestLinkOnlyItemInDatabase follows « A link-only item never reaches the AI » of news-keeping: the
// database itself holds the rule, on the pinned driver.
func TestLinkOnlyItemInDatabase(t *testing.T) {
	t.Parallel()
	t.Run("A text of a link-only item is refused by the database", func(t *testing.T) {
		st, path, userID, _ := openWithOwnerAndOther(t, newClock())
		item := extracted(t, st, userID, link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true})
		db := rawDB(t, path)
		for _, change := range []string{
			`content_text = 'Un contenu'`, `content_text = ''`, `fiche_json = '{"template":"tip"}'`,
			`status = 'submitted'`, `status = 'analyzed'`, `status = 'failed'`,
		} {
			_, err := db.ExecContext(t.Context(), `UPDATE items SET `+change+` WHERE id = ?`, item.ID)
			if err == nil || !strings.Contains(err.Error(), "CHECK constraint failed") {
				t.Errorf("%s: %v, want it refused", change, err)
			}
		}
		// The same item, its mark aside, holds them: it is the mark that refuses.
		ordinary := extracted(t, st, userID, link("https://le-cap.example.com/b"), store.Extraction{Mode: "fallback"})
		if _, err := db.ExecContext(t.Context(), `UPDATE items SET content_text = 'Un contenu' WHERE id = ?`, ordinary.ID); err != nil {
			t.Errorf("a content of an ordinary item: %v", err)
		}
		if _, err := db.ExecContext(t.Context(), `UPDATE items SET link_only = 1 WHERE id = ?`, ordinary.ID); err == nil {
			t.Error("an item with a content became link-only")
		}
	})

	t.Run("an extraction with a content cannot make an item link-only", func(t *testing.T) {
		st, _, userID, _ := openWithOwnerAndOther(t, newClock())
		item, _ := capture(t, st, userID, link("https://le-cap.example.com/a"), keepNote)
		written, err := st.WriteExtraction(t.Context(), userID, item.ID, store.Extraction{Mode: "full", ContentText: ptr("Un contenu"), LinkOnly: true})
		if err == nil || written {
			t.Errorf("WriteExtraction = %t, %v; want it refused", written, err)
		}
	})
}
