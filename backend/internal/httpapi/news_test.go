package httpapi_test

import (
	"bytes"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestArticleIsNotAnItem follows « An article is not an item » of
// openspec/specs/news-collection/spec.md (RG-113).
func TestArticleIsNotAnItem(t *testing.T) {
	t.Parallel()
	t.Run("The API answers nothing of an article", func(t *testing.T) {
		const word = "zibeline"
		f := newExportFixture(t)
		id := f.readItem(t, testToken, "Un titre ordinaire")
		_, before := f.fullSync(t)
		const url = "https://example.com/veille/" + word
		storetest.AddFeedEntry(t, f.store, f.userID, store.FeedEntry{
			URL: url, NormalizedURL: url, Title: "La " + word + " du marais", Summary: "Une " + word + " passe.", PublishedAt: f.clock.Now(),
		}, f.clock.Now())
		if articles := storetest.FeedEntries(t, f.dbPath, f.userID); len(articles) != 1 {
			t.Fatalf("%d articles, want 1", len(articles))
		}
		wantItemAlone(t, f, id, word, before)
	})
}

// TestEditionIsNotAnItem follows « An edition is never among the items » of
// openspec/changes/news-today/specs/news-edition/spec.md (RG-113, RG-124).
func TestEditionIsNotAnItem(t *testing.T) {
	t.Parallel()
	t.Run("The routes of the items answer nothing of an edition", func(t *testing.T) {
		const word = "zibeline"
		f := newExportFixture(t)
		id := f.readItem(t, testToken, "Un titre ordinaire")
		_, before := f.fullSync(t)
		now := f.clock.Now()
		storetest.AddEdition(t, f.store, f.userID, store.Edition{Date: now.Format(time.DateOnly), MadeAt: now, Stories: []store.EditionStory{{
			Section: store.SectionTech,
			Articles: []store.EditionArticle{
				{Source: "Le Marais", Media: "Le Marais", Title: "La " + word + " du marais", URL: "https://example.com/veille/" + word, PublishedAt: now},
			},
			Title: "Une " + word + " au marais", Topic: "java",
			Sentences: []store.EditionSentence{{Text: "La " + word + " est sortie du marais.", Sources: []int{1}}},
		}}})
		if editions := storetest.Editions(t, f.dbPath, f.userID); len(editions) != 1 {
			t.Fatalf("%d editions, want 1", len(editions))
		}
		wantItemAlone(t, f, id, word, before)
	})
}

// wantItemAlone checks that the library, the search, the synchronisation (whole, then since the
// token before) and the export answer the item id alone, and hold word nowhere.
func wantItemAlone(t *testing.T, f fixture, id, word, before string) {
	t.Helper()
	list := f.list(t, "")
	if !slices.Equal(list.IDs, []string{id}) || bytes.Contains(list.Raw, []byte(word)) {
		t.Errorf("the list answers %v, want the item alone: %s", list.IDs, list.Raw)
	}
	if found := f.search(t, word); len(found.IDs) != 0 || bytes.Contains(found.Raw, []byte(word)) {
		t.Errorf("the search answers %v, want nothing: %s", found.IDs, found.Raw)
	}
	pages, _ := f.fullSync(t)
	items := 0
	for _, p := range pages {
		items += len(p.Items)
		if bytes.Contains(p.raw, []byte(word)) {
			t.Errorf("the synchronisation holds %q: %s", word, p.raw)
		}
	}
	if items != 1 {
		t.Errorf("the synchronisation answers %d items, want 1", items)
	}
	if p := f.syncOK(t, testToken, params("sync_token", before)); len(p.Items) != 0 || bytes.Contains(p.raw, []byte(word)) {
		t.Errorf("the synchronisation since the token answers %s, want nothing new", p.raw)
	}
	archive := f.export(t)
	if files := archive.markdown(); len(files) == 0 || !archive.hasItem(t, id) {
		t.Errorf("the archive holds %v, want the item", files)
	}
	for _, name := range archive.names() {
		if strings.Contains(name, word) || strings.Contains(archive.read(t, name), word) {
			t.Errorf("the entry %s of the archive holds %q", name, word)
		}
	}
}
