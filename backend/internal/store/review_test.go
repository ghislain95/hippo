package store_test

import (
	"context"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The store side of GET /api/review (morning-review design D4). Analysis dates are set by
// storetest, out of order and equal where the test needs it; the dates of a real analysis are
// tested in results_test.go and internal/analysis.

func (e *listEnv) review(t *testing.T, userID string) store.ReviewData {
	t.Helper()
	data, err := e.st.ReadReview(context.Background(), userID)
	if err != nil {
		t.Fatalf("ReadReview: %v", err)
	}
	return data
}

// analysed is an item of userID analysed at date.
func (e *listEnv) analysed(t *testing.T, userID string, date time.Time) string {
	t.Helper()
	id := e.item(t, userID, "")
	storetest.SetAnalysisState(t, e.path, userID, id, "analyzed", &date, 0)
	return id
}

func TestReadReview(t *testing.T) {
	t.Parallel()
	t.Run("before any review, every live analysed item, latest first, then by greater id", func(t *testing.T) {
		e := newListEnv(t)
		x1, x2, x3 := e.analysed(t, e.owner, dec3(2, 0, 0, 0)), e.analysed(t, e.owner, dec3(4, 0, 0, 0)), e.analysed(t, e.owner, dec3(3, 0, 0, 0))
		d1, d2 := e.analysed(t, e.owner, dec3(1, 0, 0, 1)), e.analysed(t, e.owner, dec3(1, 0, 0, 1))
		old := e.analysed(t, e.owner, dec3(1, 0, 0, 0))
		data := e.review(t, e.owner)
		assertIDs(t, "items", itemIDs(data.Items), x2, x3, x1, max(d1, d2), min(d1, d2), old)
		if data.LastReviewAt != nil {
			t.Errorf("LastReviewAt = %v, want none", data.LastReviewAt)
		}
	})

	t.Run("after a review, only what was analysed later, to the millisecond", func(t *testing.T) {
		e := newListEnv(t)
		e.analysed(t, e.owner, dec3(9, 59, 59, 999))
		e.analysed(t, e.owner, dec3(10, 0, 0, 0))
		after := e.analysed(t, e.owner, dec3(10, 0, 0, 1))
		updateReview(t, e.st, e.owner, always(dec3(10, 0, 0, 0)))
		data := e.review(t, e.owner)
		assertIDs(t, "items", itemIDs(data.Items), after)
		if data.LastReviewAt == nil || !data.LastReviewAt.Equal(dec3(10, 0, 0, 0)) {
			t.Errorf("LastReviewAt = %v, want 10:00", data.LastReviewAt)
		}
		if got := data.Items[0].AnalyzedAt; got == nil || !got.Equal(dec3(10, 0, 0, 1)) {
			t.Errorf("AnalyzedAt = %v, want 10:00:00.001", got)
		}
	})

	t.Run("whatever the current status, never analysed and deleted items left out", func(t *testing.T) {
		e := newListEnv(t)
		date := dec3(2, 0, 0, 0)
		var want []string
		for _, status := range []string{"extracted", "submitted", "analyzed", "failed"} {
			id := e.item(t, e.owner, "")
			date = date.Add(-time.Minute)
			storetest.SetAnalysisState(t, e.path, e.owner, id, status, &date, 0)
			want = append(want, id)
		}
		for _, status := range []string{"queued", "extracted", "submitted", "failed"} {
			storetest.SetAnalysisState(t, e.path, e.owner, e.item(t, e.owner, ""), status, nil, 0)
		}
		gone := e.analysed(t, e.owner, dec3(3, 0, 0, 0))
		if _, err := e.st.DeleteItem(context.Background(), e.owner, gone); err != nil {
			t.Fatal(err)
		}
		assertIDs(t, "items", itemIDs(e.review(t, e.owner).Items), want...)
	})

	t.Run("reads no fiche, capture note, annotations nor assets", func(t *testing.T) {
		e := newListEnv(t)
		in := link("https://example.com/noted")
		in.UserNote = ptr("une note")
		in.Asset = &store.NewAsset{ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DE0", Path: "x.jpg", MimeType: "image/jpeg", SizeBytes: 1}
		item, _ := capture(t, e.st, e.owner, in, nil)
		date := dec3(2, 0, 0, 0)
		storetest.SetAnalysisState(t, e.path, e.owner, item.ID, "analyzed", &date, 0)
		storetest.SetAnnotations(t, e.path, e.owner, item.ID, ptr("une annotation"))
		storetest.SetFicheJSON(t, e.path, e.owner, item.ID, `{"template":"tip","tip":["broken"]}`)
		if full := e.items(t, e.owner, store.ListQuery{})[0]; full.FicheJSON == nil || full.UserNote == nil || full.Annotations == nil ||
			len(full.Assets) != 1 {
			t.Fatalf("set-up: item %+v", full)
		}
		got := e.review(t, e.owner).Items[0]
		if got.ID != item.ID || got.FicheJSON != nil || got.UserNote != nil || got.Annotations != nil || got.Assets == nil ||
			len(got.Assets) != 0 {
			t.Errorf("item %s: fiche %s, note %v, annotations %v, assets %v; want none of them", got.ID, got.FicheJSON, got.UserNote,
				got.Annotations, got.Assets)
		}
		if got.Title != item.Title || got.URL == nil || *got.URL != *item.URL || got.Status != "analyzed" || got.CreatedAt != item.CreatedAt {
			t.Errorf("item %+v, want the other columns of %+v", got, item)
		}
	})

	t.Run("every item has its live tags, over the bulk chunk", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		dev := e.categoryID(t, user, "Dev")
		untagged := e.extractedLink(t, user)
		e.writeCall(t, user, untagged, untaggedTip(dev))
		const n = 205
		want := make([]string, n+1)
		want[n] = untagged
		for i := range n {
			id := e.extractedLink(t, user) // a second later than the previous one
			e.writeCall(t, user, id, validTip(dev, "commun", "mort", fmt.Sprintf("tag-%d", i)))
			want[n-1-i] = id
		}
		tags := storetest.TagIDs(t, e.path, user)
		storetest.DeleteTag(t, e.path, user, tags["mort"])
		data, err := e.st.ReadReview(context.Background(), user)
		if err != nil {
			t.Fatal(err)
		}
		assertIDs(t, "items", itemIDs(data.Items), want...)
		for i, item := range data.Items[:n] {
			if own := tags[fmt.Sprintf("tag-%d", n-1-i)]; !slices.Equal(item.TagIDs, []int64{tags["commun"], own}) {
				t.Errorf("item %d has tags %v, want %d and %d", i, item.TagIDs, tags["commun"], own)
			}
		}
		if last := data.Items[n]; last.TagIDs == nil || len(last.TagIDs) != 0 {
			t.Errorf("the untagged item has tags %v, want an empty list", last.TagIDs)
		}
	})

	t.Run("live proposals in creation order, whatever their date, with the user's counts", func(t *testing.T) {
		e := newListEnv(t)
		root := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Zythologie", Status: "proposed", ProposalReason: ptr("z")})
		sub := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Ambrée", ParentID: &root, Status: "proposed", ProposalReason: ptr("a")})
		gone := storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Partie", Status: "proposed"})
		storetest.DeleteCategory(t, e.path, e.owner, gone)
		storetest.SetCategoryColor(t, e.path, e.owner, root, ptr("#3A7D44"))
		item := e.item(t, e.owner, "")
		storetest.SetItemCategory(t, e.path, e.owner, item, &sub)
		for _, key := range []string{"wine", "ale", "gone"} {
			storetest.AddProposedType(t, e.path, e.owner, item, storetest.NewProposedType{Key: key, Name: key, Reason: "r " + key})
		}
		storetest.SetItemType(t, e.path, e.owner, item, "ale")
		storetest.DeleteContentType(t, e.path, "gone")
		// A review completed since does not hide them, and their date does not order them.
		updateReview(t, e.st, e.owner, always(time.Now().Add(time.Hour)))
		storetest.SetCategoryColor(t, e.path, e.owner, root, ptr("#3A7D45"))

		data := e.review(t, e.owner)
		if len(data.ProposedCategories) != 2 || data.ProposedCategories[0].ID != root || data.ProposedCategories[1].ID != sub {
			t.Fatalf("categories = %+v, want the root then its subcategory", data.ProposedCategories)
		}
		first, second := data.ProposedCategories[0], data.ProposedCategories[1]
		if first.ItemCount != 1 || second.ItemCount != 1 || first.Status != "proposed" || *first.ProposalReason != "z" ||
			second.DisplayColor() != "#3A7D45" || second.Color != nil {
			t.Errorf("categories = %+v, want their counts, reason and colours", data.ProposedCategories)
		}
		if len(data.ProposedContentTypes) != 2 || data.ProposedContentTypes[0].Key != "wine" || data.ProposedContentTypes[1].Key != "ale" ||
			data.ProposedContentTypes[0].ItemCount != 0 || data.ProposedContentTypes[1].ItemCount != 1 ||
			*data.ProposedContentTypes[1].ProposalReason != "r ale" {
			t.Errorf("content types = %+v, want wine then ale with their counts", data.ProposedContentTypes)
		}
		page := e.readSync(t, e.owner, store.SyncWindow{Full: true, Limit: 100})
		for _, c := range page.Categories {
			if c.ID == sub && (c.ItemCount != second.ItemCount || c.DisplayColor() != second.DisplayColor() || !c.UpdatedAt.Equal(second.UpdatedAt)) {
				t.Errorf("the sync reads %+v, the review %+v", c, second)
			}
		}
	})

	t.Run("another user's items, tags, categories and date are never read", func(t *testing.T) {
		e := newListEnv(t)
		theirs := e.analysed(t, e.other, dec3(2, 0, 0, 0))
		storetest.AttachTag(t, e.path, e.other, theirs, storetest.AddTag(t, e.path, e.other, "leur"))
		cat := storetest.AddCategory(t, e.path, e.other, storetest.NewCategory{Name: "La leur", Status: "proposed"})
		storetest.SetItemCategory(t, e.path, e.other, theirs, &cat)
		storetest.AddProposedType(t, e.path, e.other, theirs, storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
		updateReview(t, e.st, e.other, always(dec3(1, 0, 0, 0)))
		data := e.review(t, e.owner)
		if len(data.Items) != 0 || len(data.ProposedCategories) != 0 || data.LastReviewAt != nil {
			t.Errorf("review = %+v, want nothing of the other user", data)
		}
		// A content type is shared by every user (ADR-0022), the count is the user's.
		if len(data.ProposedContentTypes) != 1 || data.ProposedContentTypes[0].ItemCount != 0 {
			t.Errorf("content types = %+v, want wine counted for nothing", data.ProposedContentTypes)
		}
		assertIDs(t, "the other's items", itemIDs(e.review(t, e.other).Items), theirs)
	})

	t.Run("an empty review has empty lists, never nil", func(t *testing.T) {
		e := newListEnv(t)
		data := e.review(t, e.owner)
		if data.Items == nil || data.ProposedCategories == nil || data.ProposedContentTypes == nil || len(data.Items) != 0 ||
			len(data.ProposedCategories) != 0 || len(data.ProposedContentTypes) != 0 {
			t.Errorf("review = %+v, want empty lists", data)
		}
	})

	t.Run("items, proposals and the date come from one snapshot", func(t *testing.T) {
		e := newListEnv(t)
		seen := e.analysed(t, e.owner, dec3(2, 0, 0, 0))
		read, done := store.HoldReviewForTest(t, e.st, e.owner)
		defer done()
		assertIDs(t, "items", itemIDs(read().Items), seen)
		e.analysed(t, e.owner, dec3(3, 0, 0, 0))
		storetest.AddCategory(t, e.path, e.owner, storetest.NewCategory{Name: "Nouvelle", Status: "proposed"})
		updateReview(t, e.st, e.owner, always(dec3(2, 0, 0, 0)))
		data := read()
		assertIDs(t, "items of the held read", itemIDs(data.Items), seen)
		if len(data.ProposedCategories) != 0 || data.LastReviewAt != nil {
			t.Errorf("the held read sees %+v, %v", data.ProposedCategories, data.LastReviewAt)
		}
	})
}

// untaggedTip is validTip without any tag.
func untaggedTip(categoryID int64) store.Analysis {
	a := validTip(categoryID)
	a.Tags = []string{}
	return a
}
