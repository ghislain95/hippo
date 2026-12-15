package httpapi_test

import (
	"bytes"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestArticleIsNotAnItem follows « An article is not an item » of
// openspec/changes/news-collect/specs/news-collection/spec.md (RG-113).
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
				t.Errorf("the synchronisation answers the article: %s", p.raw)
			}
		}
		if items != 1 {
			t.Errorf("the synchronisation answers %d items, want 1", items)
		}
		if p := f.syncOK(t, testToken, params("sync_token", before)); len(p.Items) != 0 || bytes.Contains(p.raw, []byte(word)) {
			t.Errorf("the synchronisation since before the article answers %s, want nothing new", p.raw)
		}
		archive := f.export(t)
		if files := archive.markdown(); len(files) == 0 || !archive.hasItem(t, id) {
			t.Errorf("the archive holds %v, want the item", files)
		}
		for _, name := range archive.names() {
			if strings.Contains(name, word) || strings.Contains(archive.read(t, name), word) {
				t.Errorf("the entry %s of the archive holds the article", name)
			}
		}
	})
}
