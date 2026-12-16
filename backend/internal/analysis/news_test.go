package analysis_test

import (
	"bytes"
	"fmt"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestPassWatchArticles follows « An article is not an item » of
// openspec/specs/news-collection/spec.md (RG-112, RG-113).
func TestPassWatchArticles(t *testing.T) {
	t.Parallel()
	t.Run("The nightly analysis sends nothing of an article", func(t *testing.T) {
		const word = "zibeline"
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		item := e.link(t, userID, "https://example.com/ordinaire", nil, full)
		const url = "https://example.com/veille/" + word
		now := time.Now()
		storetest.AddFeedEntry(t, e.st, userID, store.FeedEntry{
			URL: url, NormalizedURL: url, Title: "La " + word + " du marais", Summary: "Une " + word + " passe.", PublishedAt: now,
		}, now)

		e.run(t, e.passConfig(t))

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || fmt.Sprint(bodies[0].IDs()) != fmt.Sprint([]string{item}) {
			t.Fatalf("sent %v in %d bodies, want one batch with only %s", e.sentIDs(), len(bodies), item)
		}
		for _, marker := range []string{word, "marais"} {
			if bytes.Contains(bodies[0].Raw, []byte(marker)) {
				t.Errorf("the body contains %q", marker)
			}
		}
	})
}

// TestPassEditions follows « An edition is never among the items » of
// openspec/changes/news-today/specs/news-edition/spec.md (RG-113, RG-124).
func TestPassEditions(t *testing.T) {
	t.Parallel()
	t.Run("The nightly analysis sends nothing of an edition", func(t *testing.T) {
		const word = "zibeline"
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		item := e.link(t, userID, "https://example.com/ordinaire", nil, full)
		now := time.Now()
		storetest.AddEdition(t, e.st, userID, store.Edition{Date: now.Format(time.DateOnly), MadeAt: now, Stories: []store.EditionStory{{
			Section: store.SectionTech,
			Articles: []store.EditionArticle{
				{Source: "Le Marais", Media: "Le Marais", Title: "La " + word + " du marais", URL: "https://example.com/veille/" + word, PublishedAt: now},
			},
			Title: "Une " + word + " au marais", Topic: "java",
			Sentences: []store.EditionSentence{{Text: "La " + word + " est sortie du marais.", Sources: []int{1}}},
		}}})

		e.run(t, e.passConfig(t))

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || fmt.Sprint(bodies[0].IDs()) != fmt.Sprint([]string{item}) {
			t.Fatalf("sent %v in %d bodies, want one batch with only %s", e.sentIDs(), len(bodies), item)
		}
		for _, marker := range []string{word, "marais", "Marais"} {
			if bytes.Contains(bodies[0].Raw, []byte(marker)) {
				t.Errorf("the body contains %q", marker)
			}
		}
	})
}
