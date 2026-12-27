package store_test

import (
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// takesExample stands for the judge of internal/capture, which the store does not know: the addresses of
// extractedLink and atStatus take a preview.
func takesExample(rawURL string) bool { return strings.HasPrefix(rawURL, "https://example.com/") }

// newPreview is a preview of userID, its file supposed on disk.
func newPreview(t *testing.T, st *store.Store, userID string) store.NewAsset {
	t.Helper()
	id, err := st.NewID()
	if err != nil {
		t.Fatalf("NewID: %v", err)
	}
	return store.NewAsset{
		ID: id, Path: userID + "/" + id + ".png", MimeType: "image/png", Width: ptr[int64](1024), Height: ptr[int64](1024), SizeBytes: 4321,
	}
}

// preview adds a preview to the item id of userID, which must keep it.
func (e *resultsEnv) preview(t *testing.T, userID, id string) store.NewAsset {
	t.Helper()
	in := newPreview(t, e.st, userID)
	if kept, err := e.st.AddSharePreview(t.Context(), userID, id, in, takesExample); err != nil || !kept {
		t.Fatalf("AddSharePreview = %t, %v; want it kept", kept, err)
	}
	return in
}

// TestAddSharePreview checks the transaction of a preview (link-preview design D2); the scenarios of its
// spec run through the API (internal/httpapi, TestSharePreview).
func TestAddSharePreview(t *testing.T) {
	t.Parallel()
	t.Run("only the image and the revision of a waiting item change", func(t *testing.T) {
		for _, status := range []string{"queued", "extracted", "failed"} {
			e := newResultsEnv(t)
			id := e.atStatus(t, e.users[0], status)
			before := e.item(t, e.users[0], id)
			e.clock.Advance(time.Minute)
			in := e.preview(t, e.users[0], id)
			after := e.item(t, e.users[0], id)
			if len(after.Assets) != 1 || after.Assets[0].ID != in.ID || after.Assets[0].Path != in.Path || after.Assets[0].SizeBytes != in.SizeBytes {
				t.Fatalf("%s: assets = %+v, want %+v", status, after.Assets, in)
			}
			// Not « later than before »: the state of a failed item is dated by the real clock, not by this one.
			if after.ChangeSeq <= before.ChangeSeq || !after.UpdatedAt.Equal(e.clock.Now()) {
				t.Errorf("%s: seq %d → %d, updated_at %v; want it greater, and %v", status, before.ChangeSeq, after.ChangeSeq, after.UpdatedAt, e.clock.Now())
			}
			after.Assets, after.ChangeSeq, after.UpdatedAt = before.Assets, before.ChangeSeq, before.UpdatedAt
			if !reflect.DeepEqual(after, before) {
				t.Errorf("%s: item %+v, want %+v", status, after, before)
			}
		}
	})

	t.Run("an analysed item waits for the night again, its fiche kept", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.atStatus(t, e.users[0], "analyzed")
		before := e.item(t, e.users[0], id)
		e.preview(t, e.users[0], id)
		after := e.item(t, e.users[0], id)
		if after.Status != "extracted" || after.Attempts != 0 || after.LastError != nil || !reflect.DeepEqual(after.FicheJSON, before.FicheJSON) {
			t.Errorf("item %+v, want it extracted with the fiche of %+v", after, before)
		}
		if queue := queueIDs(t, e.st, e.users[0], 10); len(queue) != 1 || queue[0] != id {
			t.Errorf("queue = %v, want the item: it is out of its former batch", queue)
		}
	})

	t.Run("the first refusal is answered, and nothing is written", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		// An item that several reasons refuse answers the first of the order of the contract.
		private := e.extractedLink(t, user)
		e.preview(t, user, private)
		if _, err := e.st.SetPrivate(t.Context(), user, private, true); err != nil {
			t.Fatal(err)
		}
		deleted := e.extractedLink(t, user)
		if _, err := e.st.DeleteItem(t.Context(), user, deleted); err != nil {
			t.Fatal(err)
		}
		linkOnly := store.Extraction{Mode: "fallback", LinkOnly: true}
		full := store.Extraction{Mode: "full", ContentText: ptr("Body")}
		refused := map[string]struct {
			id   string
			want error
		}{
			"an unknown item":        {"01JB8Z6Q4M1X2Y3Z4A5B6C7D99", store.ErrNotFound},
			"a deleted item":         {deleted, store.ErrNotFound},
			"another user's item":    {e.extractedLink(t, e.users[1]), store.ErrNotFound},
			"a private item":         {private, store.ErrPrivate},
			"another address":        {extracted(t, e.st, user, link("https://other.example.org/a"), full).ID, store.ErrNoSharePreview},
			"another link-only site": {extracted(t, e.st, user, link("https://other.example.org/b"), linkOnly).ID, store.ErrNoSharePreview},
			"a note":                 {extracted(t, e.st, user, note("Une note"), full).ID, store.ErrNoSharePreview},
			"a captured image":       {e.extractedImage(t, user), store.ErrNoSharePreview},
			"a link-only post":       {extracted(t, e.st, user, link("https://example.com/link-only"), linkOnly).ID, store.ErrLinkOnly},
			"a submitted post":       {e.atStatus(t, user, "submitted"), store.ErrSubmitted},
		}
		sequence := store.SequenceForTest(t, e.st)
		for name, tc := range refused {
			if kept, err := e.st.AddSharePreview(t.Context(), user, tc.id, newPreview(t, e.st, user), takesExample); !errors.Is(err, tc.want) || kept {
				t.Errorf("%s: AddSharePreview = %t, %v; want %v", name, kept, err, tc.want)
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
	})

	t.Run("a second preview is not kept, whatever the state", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		first := e.preview(t, e.users[0], id)
		for _, status := range []string{"extracted", "submitted", "analyzed"} {
			storetest.SetAnalysisState(t, e.path, e.users[0], id, status, nil, 0)
			before := e.item(t, e.users[0], id)
			if kept, err := e.st.AddSharePreview(t.Context(), e.users[0], id, newPreview(t, e.st, e.users[0]), takesExample); err != nil || kept {
				t.Errorf("%s: AddSharePreview = %t, %v; want nothing kept", status, kept, err)
			}
			if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) || after.Assets[0].ID != first.ID {
				t.Errorf("%s: item %+v, want %+v", status, after, before)
			}
		}
	})
}

// TestCoverOfPreview checks what the store says of the cover of a shared preview (link-preview design D5).
func TestCoverOfPreview(t *testing.T) {
	t.Parallel()
	// next lists the items whose preview is to copy, in order.
	next := func(t *testing.T, e *resultsEnv, userID string) (ids []string) {
		t.Helper()
		var last *store.ImageWithoutCover
		for {
			found, err := e.st.NextPreviewWithoutCover(t.Context(), userID, last)
			if err != nil {
				t.Fatal(err)
			}
			if found == nil {
				return ids
			}
			if want := e.item(t, userID, found.ItemID).Assets[0].Path; found.Path != want {
				t.Errorf("path %q, want %q", found.Path, want)
			}
			ids, last = append(ids, found.ItemID), found
		}
	}

	t.Run("a link settled without cover gets one to make from its preview", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		settled, covered := e.extractedLink(t, user), e.extractedLink(t, user)
		if _, err := e.st.WriteNoCover(t.Context(), user, settled, false, false); err != nil {
			t.Fatal(err)
		}
		storetest.GiveCover(t, e.st, user, covered)
		e.preview(t, user, settled)
		e.preview(t, user, covered)
		if got, want := next(t, e, user), []string{covered, settled}; !reflect.DeepEqual(got, want) {
			t.Errorf("previews to copy = %v, want %v", got, want)
		}
		storetest.GiveCover(t, e.st, user, settled)
		if e.item(t, user, settled).Cover == nil {
			t.Error("no cover, want the copy of the preview")
		}
	})

	t.Run("a look at the page writes nothing once a preview is there", func(t *testing.T) {
		e := newResultsEnv(t)
		user, id := e.users[0], e.extractedLink(t, e.users[0])
		e.preview(t, user, id)
		for _, later := range []bool{false, true} {
			if outcome, err := e.st.WriteNoCover(t.Context(), user, id, false, later); err != nil || outcome != "" {
				t.Errorf("WriteNoCover = %q, %v; want nothing written: the cover would never come", outcome, err)
			}
		}
		if got := next(t, e, user); len(got) != 1 {
			t.Errorf("previews to copy = %v, want the item", got)
		}
	})

	t.Run("one to try again is left to the night, among the captured images", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		captured, id := e.extractedImage(t, user), e.extractedLink(t, user)
		e.preview(t, user, id)
		if outcome, err := e.st.WriteNoCover(t.Context(), user, id, true, true); err != nil || outcome != store.CoverLater {
			t.Fatalf("WriteNoCover = %q, %v; want later", outcome, err)
		}
		if got := next(t, e, user); len(got) != 0 {
			t.Errorf("previews to copy = %v, want none: neither a second try nor a captured image", got)
		}
		e.clock.Advance(time.Hour)
		var night []string
		var last *store.ImageWithoutCover
		for {
			found, err := e.st.NextImageWithoutCover(t.Context(), user, e.clock.Now(), last)
			if err != nil {
				t.Fatal(err)
			}
			if found == nil {
				break
			}
			night, last = append(night, found.ItemID), found
		}
		if want := []string{captured, id}; !reflect.DeepEqual(night, want) {
			t.Errorf("images of the night = %v, want %v", night, want)
		}
	})

	t.Run("never a queued item, a link-only one, nor another user's", func(t *testing.T) {
		e := newResultsEnv(t)
		e.preview(t, e.users[0], e.atStatus(t, e.users[0], "queued"))
		linkOnly := extracted(t, e.st, e.users[0], link("https://example.com/link-only"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		storetest.AddAsset(t, e.path, e.users[0], linkOnly, "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", "preview.png")
		theirs := e.extractedLink(t, e.users[1])
		e.preview(t, e.users[1], theirs)
		if got := next(t, e, e.users[0]); len(got) != 0 {
			t.Errorf("previews to copy = %v, want none", got)
		}
		if got := next(t, e, e.users[1]); len(got) != 1 || got[0] != theirs {
			t.Errorf("previews of the other user = %v, want %s", got, theirs)
		}
	})
}

// TestImageSinceRequest checks that an item whose image came after its request was written waits for the
// next night (link-preview design D2).
func TestImageSinceRequest(t *testing.T) {
	t.Parallel()
	t.Run("a batch leaves it out, and writes nothing on it", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		post, other := e.extractedLink(t, user), e.extractedLink(t, user)
		e.preview(t, user, post)
		before, sequence := e.item(t, user, post), store.SequenceForTest(t, e.st)
		if batchID, moved, err := e.st.SubmitBatch(t.Context(), user, testBatch, []string{post}); err != nil || batchID != "" || len(moved) != 0 {
			t.Errorf("SubmitBatch = %q, %v, %v; want no batch", batchID, moved, err)
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
		if _, moved, err := e.st.SubmitBatch(t.Context(), user, testBatch, []string{post, other}); err != nil || !reflect.DeepEqual(moved, []string{other}) {
			t.Errorf("SubmitBatch moved %v, %v; want the other link", moved, err)
		}
		if after := e.item(t, user, post); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want %+v", after, before)
		}
		holding := testBatch
		holding.Images = map[string]int{post: 1}
		if _, moved, err := e.st.SubmitBatch(t.Context(), user, holding, []string{post}); err != nil || !reflect.DeepEqual(moved, []string{post}) {
			t.Errorf("SubmitBatch moved %v, %v; want the post, whose request holds its image", moved, err)
		}
	})

	t.Run("the answer of a direct call is written, and only the status differs", func(t *testing.T) {
		written := map[int]store.Item{}
		for sent, want := range map[int]string{0: "extracted", 1: "analyzed"} {
			e := newResultsEnv(t)
			user := e.users[0]
			id := e.analysed(t, user) // a second analysis: its reading position goes back to 0
			storetest.SetAnalysisState(t, e.path, user, id, "extracted", nil, 2)
			e.preview(t, user, id)
			a := validTip(e.categoryID(t, user, "Dev"))
			a.SentImages = sent
			if got := e.writeCall(t, user, id, a); got.Settlement != store.SettledAnalyzed || got.Reason != "" {
				t.Errorf("%d images sent: written %+v, want the analysis written", sent, got)
			}
			after := e.item(t, user, id)
			if after.Status != want || after.Attempts != 0 || after.AnalyzedAt == nil {
				t.Errorf("%d images sent: item %s, %d attempts, analyzed at %v; want %s, 0 and a date", sent, after.Status, after.Attempts, after.AnalyzedAt, want)
			}
			if queue := queueIDs(t, e.st, user, 10); (len(queue) == 1) != (want == "extracted") {
				t.Errorf("%d images sent: queue %v, want the item there only when it waits", sent, queue)
			}
			written[sent] = after
		}
		if !reflect.DeepEqual(written[0].FicheJSON, written[1].FicheJSON) || written[0].Title != written[1].Title {
			t.Errorf("fiches %s and %s, want the same", written[0].FicheJSON, written[1].FicheJSON)
		}
	})
}
