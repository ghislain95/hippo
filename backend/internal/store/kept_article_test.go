package store_test

import (
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestKeptArticle checks what the watch knows of a page (news-keep design D3).
func TestKeptArticle(t *testing.T) {
	t.Parallel()
	const page = "https://example.com/a"
	// editionWith is an edition of day with the page, told by media.
	editionWith := func(day, media, title string, linkOnly bool) store.Edition {
		return store.Edition{Date: day, MadeAt: editionTime, Stories: []store.EditionStory{{
			Section: store.SectionTech, Articles: []store.EditionArticle{
				{Source: "Une source", Media: media, Title: title, URL: page + "#top", NormalizedURL: page, PublishedAt: editionTime, LinkOnly: linkOnly},
			},
		}}}
	}
	// announced has the link-only source of userID announce the page.
	announced := func(t *testing.T, st *store.Store, path, userID string) {
		t.Helper()
		storetest.StartNews(t, st, userID, phare)
		if _, err := st.SaveReading(t.Context(), userID, storetest.Feeds(t, path, userID)[phare.Key].ID, store.FeedReading{
			At: editionTime, Entries: []store.FeedEntry{{URL: page, NormalizedURL: page, Title: "Un titre du phare", PublishedAt: editionTime.Add(-time.Hour)}},
		}); err != nil {
			t.Fatal(err)
		}
	}
	want := func(t *testing.T, st *store.Store, userID string, want store.KeptArticle) {
		t.Helper()
		if got, err := st.KeptArticle(t.Context(), userID, page); err != nil || got != want {
			t.Errorf("KeptArticle = %+v, %v; want %+v", got, err, want)
		}
	}

	t.Run("nothing of a page the watch never gave", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		want(t, st, userID, store.KeptArticle{})
	})

	t.Run("the media and the title of the latest edition, the mark of any", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		storetest.AddEdition(t, st, userID, editionWith("2026-12-16", "Octet", "Un titre récent", false))
		storetest.AddEdition(t, st, userID, editionWith("2026-12-14", "Le Cap", "Un titre ancien", true))
		want(t, st, userID, store.KeptArticle{Media: "Octet", Title: "Un titre récent", LinkOnly: true})
	})

	t.Run("the mark of an article of the watch, without any edition", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		storetest.AddEdition(t, st, userID, editionWith("2026-12-16", "Octet", "Un titre", false))
		want(t, st, userID, store.KeptArticle{Media: "Octet", Title: "Un titre"})
		announced(t, st, path, userID)
		want(t, st, userID, store.KeptArticle{Media: "Octet", Title: "Un titre", LinkOnly: true})
	})

	t.Run("nothing of another user (RG-90)", func(t *testing.T) {
		st, path, userID, otherID := newsStore(t)
		storetest.AddEdition(t, st, otherID, editionWith("2026-12-16", "Le Cap", "Un titre", true))
		announced(t, st, path, otherID)
		want(t, st, userID, store.KeptArticle{})
	})
}

// TestLinkOnlyItemNeverWaits checks the one condition of the nightly queue (news-keep design D2): the
// selection, the submission and both counts leave a link-only item out.
func TestLinkOnlyItemNeverWaits(t *testing.T) {
	t.Parallel()
	clock := newClock()
	st, _, userID, _ := openWithOwnerAndOther(t, clock)
	refused := extracted(t, st, userID, link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true})
	waiting := extracted(t, st, userID, link("https://octet.example.com/a"), store.Extraction{Mode: "full", ContentText: ptr("Body")})
	if got := queueIDs(t, st, userID, 200); len(got) != 1 || got[0] != waiting.ID {
		t.Errorf("AnalysisQueue = %v, want %s alone", got, waiting.ID)
	}
	if got, err := st.WaitingCount(t.Context(), userID); err != nil || got != 1 {
		t.Errorf("WaitingCount = %d, %v; want 1", got, err)
	}
	stats, err := st.Stats(t.Context(), userID, clock.Now().AddDate(0, -1, 0), clock.Now().AddDate(0, 1, 0))
	if err != nil || stats.Queue != 1 || stats.ByStatus["extracted"] != 2 {
		t.Errorf("Stats = %+v, %v; want 2 extracted items, 1 in the queue", stats, err)
	}
	// Selected by mistake, it does not move.
	_, moved, err := st.SubmitBatch(t.Context(), userID, store.NewBatch{Model: "claude-haiku-test", PromptVersion: 1, EnvelopeVersion: 1},
		[]string{refused.ID, waiting.ID})
	if err != nil || len(moved) != 1 || moved[0] != waiting.ID {
		t.Errorf("SubmitBatch moved %v, %v; want %s alone", moved, err, waiting.ID)
	}
	got, err := st.ItemForAnalysis(t.Context(), userID, refused.ID)
	if err != nil || !got.LinkOnly || got.Status != "extracted" {
		t.Errorf("ItemForAnalysis = %+v, %v; want it link-only and extracted", got, err)
	}
}
