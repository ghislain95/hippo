package store_test

import (
	"errors"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check how a cover is written and read back (RG-147, item-covers design D1,
// D3, D7; image-covers design D1, D3, D5 for the captured images). The scenarios of the specification run
// through the worker, in internal/extraction, and the API, in internal/httpapi.

// newCover is a cover of 800 × 533 of userID with an id of its own.
func newCover(t *testing.T, st *store.Store, userID string) store.NewCover {
	t.Helper()
	id, err := st.NewID()
	if err != nil {
		t.Fatalf("NewID: %v", err)
	}
	return store.NewCover{ID: id, Path: userID + "/" + id + ".jpg", Width: 800, Height: 533, SizeBytes: 60_000}
}

// extractedImage is a new captured image of userID, extracted, a second after the previous item.
func (e *resultsEnv) extractedImage(t *testing.T, userID string) string {
	t.Helper()
	e.clock.Advance(time.Second)
	return extracted(t, e.st, userID, image(t, e.st, userID, nil), store.Extraction{Mode: "none"}).ID
}

// uncoverable are the items of a user that may have no cover, by name.
func (e *resultsEnv) uncoverable(t *testing.T) map[string]string {
	t.Helper()
	full := store.Extraction{Mode: "full", ContentText: ptr("Body")}
	deleted := e.extractedLink(t, e.users[0])
	if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
		t.Fatal(err)
	}
	gone := e.extractedImage(t, e.users[0])
	if _, err := e.st.DeleteItem(t.Context(), e.users[0], gone); err != nil {
		t.Fatal(err)
	}
	waiting, _ := capture(t, e.st, e.users[0], image(t, e.st, e.users[0], nil), keepNote)
	return map[string]string{
		"a deleted image":       gone,
		"a queued image":        waiting.ID,
		"another user's image":  e.extractedImage(t, e.users[1]),
		"a deleted link":        deleted,
		"a queued link":         e.atStatus(t, e.users[0], "queued"),
		"a link-only item":      extracted(t, e.st, e.users[0], link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID,
		"a note":                extracted(t, e.st, e.users[0], note("Une note"), full).ID,
		"another user's link":   e.extractedLink(t, e.users[1]),
		"an item never created": "01JB8Z6Q4M1X2Y3Z4A5B6C7D99",
	}
}

func TestKeepCover(t *testing.T) {
	t.Parallel()
	t.Run("an item is read with its cover everywhere, under a new revision", func(t *testing.T) {
		e := newResultsEnv(t)
		id, bare := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0])
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		cover := newCover(t, e.st, e.users[0])
		if kept, err := e.st.KeepCover(t.Context(), e.users[0], id, cover); err != nil || !kept {
			t.Fatalf("KeepCover = %t, %v", kept, err)
		}
		want := store.Cover{ID: cover.ID, Width: 800, Height: 533}
		item := e.item(t, e.users[0], id)
		if item.Cover == nil || *item.Cover != want {
			t.Errorf("cover = %+v, want %+v", item.Cover, want)
		}
		if item.ChangeSeq != store.SequenceForTest(t, e.st) || item.ChangeSeq <= before.ChangeSeq || !item.UpdatedAt.Equal(e.clock.Now()) {
			t.Errorf("change_seq %d (before %d), updated_at %v; want the next revision, now", item.ChangeSeq, before.ChangeSeq, item.UpdatedAt)
		}
		if len(item.Assets) != 0 {
			t.Errorf("assets = %+v: a cover is not an asset, which the analysis and the export read", item.Assets)
		}
		item.Cover, item.ChangeSeq, item.UpdatedAt = before.Cover, before.ChangeSeq, before.UpdatedAt
		if !reflect.DeepEqual(item, before) {
			t.Errorf("item %+v, want %+v: only its cover changes", item, before)
		}

		listed, err := e.st.ListItems(t.Context(), e.users[0], store.ListQuery{Limit: 10})
		if err != nil {
			t.Fatal(err)
		}
		synced, err := e.st.ReadSync(t.Context(), e.users[0], store.SyncWindow{From: before.ChangeSeq, Limit: 100})
		if err != nil {
			t.Fatal(err)
		}
		for name, items := range map[string][]store.Item{"list": listed, "sync": synced.Items} {
			found := map[string]*store.Cover{}
			for _, item := range items {
				found[item.ID] = item.Cover
			}
			if got := found[id]; got == nil || *got != want {
				t.Errorf("%s: cover = %+v, want %+v", name, got, want)
			}
			if got := found[bare]; got != nil {
				t.Errorf("%s: an item without cover has %+v", name, got)
			}
		}
		if row := storetest.Cover(t, e.path, e.users[0], id); row == nil || *row != (storetest.CoverRow{Outcome: store.CoverKept, Tries: 1, Path: cover.Path}) {
			t.Errorf("row = %+v, want the cover kept at the first try", row)
		}
	})

	t.Run("a captured image is read with its cover, apart from its image", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedImage(t, e.users[0])
		before := e.item(t, e.users[0], id)
		cover := newCover(t, e.st, e.users[0])
		if kept, err := e.st.KeepCover(t.Context(), e.users[0], id, cover); err != nil || !kept {
			t.Fatalf("KeepCover = %t, %v", kept, err)
		}
		after := e.item(t, e.users[0], id)
		if want := (store.Cover{ID: cover.ID, Width: 800, Height: 533}); after.Cover == nil || *after.Cover != want {
			t.Errorf("cover = %+v, want %+v", after.Cover, want)
		}
		if after.ChangeSeq <= before.ChangeSeq {
			t.Error("the revision did not advance: the app would never get the cover")
		}
		if len(after.Assets) != 1 || !reflect.DeepEqual(after.Assets, before.Assets) {
			t.Errorf("assets = %+v, want the captured image alone: the analysis and the export read them all", after.Assets)
		}
	})

	t.Run("the review answers the covers too", func(t *testing.T) {
		e := newListEnv(t)
		id := e.analysed(t, e.owner, dec3(9, 0, 0, 0))
		cover := storetest.GiveCover(t, e.st, e.owner, id)
		items := e.review(t, e.owner).Items
		if len(items) != 1 || items[0].Cover == nil || items[0].Cover.ID != cover.ID {
			t.Errorf("review = %+v, want the item with its cover %s", items, cover.ID)
		}
	})

	t.Run("nothing is written on what may have no cover", func(t *testing.T) {
		e := newResultsEnv(t)
		items := e.uncoverable(t)
		sequence := store.SequenceForTest(t, e.st)
		for name, id := range items {
			if kept, err := e.st.KeepCover(t.Context(), e.users[0], id, newCover(t, e.st, e.users[0])); err != nil || kept {
				t.Errorf("%s: KeepCover = %t, %v; want nothing kept", name, kept, err)
			}
			if outcome, err := e.st.WriteNoCover(t.Context(), e.users[0], id, true, true); err != nil || outcome != "" {
				t.Errorf("%s: WriteNoCover = %q, %v; want nothing written", name, outcome, err)
			}
			for _, user := range e.users {
				if row := storetest.Cover(t, e.path, user, id); row != nil {
					t.Errorf("%s: row %+v, want none", name, row)
				}
			}
		}
		if got := store.SequenceForTest(t, e.st); got != sequence {
			t.Errorf("sequence = %d, want %d unchanged", got, sequence)
		}
	})

	t.Run("a settled cover is never replaced", func(t *testing.T) {
		e := newResultsEnv(t)
		covered, none := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0])
		first := storetest.GiveCover(t, e.st, e.users[0], covered)
		if outcome, err := e.st.WriteNoCover(t.Context(), e.users[0], none, false, false); err != nil || outcome != store.CoverNone {
			t.Fatalf("WriteNoCover = %q, %v", outcome, err)
		}
		for _, id := range []string{covered, none} {
			before := storetest.Cover(t, e.path, e.users[0], id)
			if kept, err := e.st.KeepCover(t.Context(), e.users[0], id, newCover(t, e.st, e.users[0])); err != nil || kept {
				t.Errorf("KeepCover = %t, %v; want nothing kept", kept, err)
			}
			if outcome, err := e.st.WriteNoCover(t.Context(), e.users[0], id, true, true); err != nil || outcome != "" {
				t.Errorf("WriteNoCover = %q, %v; want nothing written", outcome, err)
			}
			if after := storetest.Cover(t, e.path, e.users[0], id); *after != *before {
				t.Errorf("row %+v, want %+v unchanged", after, before)
			}
		}
		if got := e.item(t, e.users[0], covered).Cover; got == nil || got.ID != first.ID {
			t.Errorf("cover = %+v, want the first one", got)
		}
	})
}

func TestWriteNoCover(t *testing.T) {
	t.Parallel()
	t.Run("changes nothing the item answers", func(t *testing.T) {
		e := newResultsEnv(t)
		for _, later := range []bool{false, true} {
			id := e.extractedLink(t, e.users[0])
			before, sequence := e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
			e.clock.Advance(time.Minute)
			if _, err := e.st.WriteNoCover(t.Context(), e.users[0], id, false, later); err != nil {
				t.Fatal(err)
			}
			if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
				t.Errorf("item %+v, want %+v", after, before)
			}
			if got := store.SequenceForTest(t, e.st); got != sequence {
				t.Errorf("sequence = %d, want %d unchanged", got, sequence)
			}
		}
	})

	t.Run("the third try is the last one", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		for try, want := range []string{store.CoverLater, store.CoverLater, store.CoverNone, ""} {
			if got, err := e.st.WriteNoCover(t.Context(), e.users[0], id, false, true); err != nil || got != want {
				t.Errorf("try %d: WriteNoCover = %q, %v; want %q", try+1, got, err, want)
			}
		}
		if row := storetest.Cover(t, e.path, e.users[0], id); row == nil || row.Outcome != store.CoverNone || row.Tries != store.MaxCoverTries {
			t.Errorf("row = %+v, want none at the third try", row)
		}
	})

	t.Run("a cover may come at a later try", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		if _, err := e.st.WriteNoCover(t.Context(), e.users[0], id, false, true); err != nil {
			t.Fatal(err)
		}
		cover := storetest.GiveCover(t, e.st, e.users[0], id)
		if row := storetest.Cover(t, e.path, e.users[0], id); row == nil || *row != (storetest.CoverRow{Outcome: store.CoverKept, Tries: 2, Path: cover.Path}) {
			t.Errorf("row = %+v, want the cover kept at the second try", row)
		}
	})
}

func TestImageToCopy(t *testing.T) {
	t.Parallel()
	t.Run("the first image of the item, by identifier", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedImage(t, e.users[0])
		captured := e.item(t, e.users[0], id).Assets[0]
		storetest.AddAsset(t, e.path, e.users[0], id, "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", "later.png")
		if path, err := e.st.ImageToCopy(t.Context(), e.users[0], id); err != nil || path != captured.Path {
			t.Errorf("ImageToCopy = %q, %v; want %q", path, err, captured.Path)
		}
		storetest.AddAsset(t, e.path, e.users[0], id, "00000000000000000000000001", "first.png")
		if path, err := e.st.ImageToCopy(t.Context(), e.users[0], id); err != nil || path != "first.png" {
			t.Errorf("ImageToCopy = %q, %v; want the first one", path, err)
		}
		if shown := e.item(t, e.users[0], id).Assets[0].Path; shown != "first.png" {
			t.Errorf("the item is read with %q first: the copy would not be the one of the image its fiche shows", shown)
		}
	})

	t.Run("nothing of what may have no cover, nor of a link", func(t *testing.T) {
		e := newResultsEnv(t)
		items := e.uncoverable(t)
		items["a link"] = e.extractedLink(t, e.users[0])
		storetest.AddAsset(t, e.path, e.users[0], items["a link"], "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", "link.png")
		for name, id := range items {
			if path, err := e.st.ImageToCopy(t.Context(), e.users[0], id); !errors.Is(err, store.ErrNotFound) || path != "" {
				t.Errorf("%s: ImageToCopy = %q, %v; want ErrNotFound", name, path, err)
			}
		}
	})
}

func TestNextImageWithoutCover(t *testing.T) {
	t.Parallel()
	// next is the image of userID to copy in the night, "" without any.
	next := func(t *testing.T, e *resultsEnv, userID string, night time.Time) string {
		t.Helper()
		found, err := e.st.NextImageWithoutCover(t.Context(), userID, night, nil)
		if err != nil {
			t.Fatal(err)
		}
		if found == nil {
			return ""
		}
		if want := e.item(t, userID, found.ItemID).Assets[0].Path; found.Path != want {
			t.Errorf("path %q, want the one of the first image, %q", found.Path, want)
		}
		return found.ItemID
	}

	t.Run("the never looked at first, newest first, then the least tried", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		var images []string
		for range 6 {
			images = append(images, e.extractedImage(t, user))
		}
		storetest.AddAsset(t, e.path, user, images[3], "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", "later.png")
		for _, look := range []string{images[5], images[5], images[4]} { // the two newest are to try again
			if _, err := e.st.WriteNoCover(t.Context(), user, look, true, true); err != nil {
				t.Fatal(err)
			}
		}
		storetest.GiveCover(t, e.st, user, images[0])
		if _, err := e.st.WriteNoCover(t.Context(), user, images[1], true, false); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(time.Hour)
		night := e.clock.Now()
		// Each look writes its row, which makes room for the next one: the two settled are never given.
		for i, want := range []string{images[3], images[2], images[4], images[5], ""} {
			got := next(t, e, user, night)
			if got != want {
				t.Fatalf("image %d = %q, want %q of %v", i, got, want, images)
			}
			if want == "" {
				break
			}
			if _, err := e.st.WriteNoCover(t.Context(), user, got, true, true); err != nil {
				t.Fatal(err)
			}
		}
	})

	t.Run("an image tried this night waits for the next one", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedImage(t, e.users[0])
		night := e.clock.Now()
		e.clock.Advance(time.Minute)
		if _, err := e.st.WriteNoCover(t.Context(), e.users[0], id, true, true); err != nil {
			t.Fatal(err)
		}
		if got := next(t, e, e.users[0], night); got != "" {
			t.Errorf("image %s, want none this night", got)
		}
		if got := next(t, e, e.users[0], night.Add(day)); got != id {
			t.Errorf("image %q, want %s the next night", got, id)
		}
	})

	t.Run("the images after one pass over those whose look was not written", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		// The oldest of all: a cursor that forgot the user would come to it (RG-90).
		e.extractedImage(t, e.users[1])
		var images []string
		for range 5 {
			images = append(images, e.extractedImage(t, user))
		}
		for _, look := range []string{images[4], images[4], images[1], images[3]} {
			if _, err := e.st.WriteNoCover(t.Context(), user, look, true, true); err != nil {
				t.Fatal(err)
			}
		}
		e.clock.Advance(time.Hour)
		var last *store.ImageWithoutCover
		for i, want := range []string{images[2], images[0], images[3], images[1], images[4], ""} {
			found, err := e.st.NextImageWithoutCover(t.Context(), user, e.clock.Now(), last)
			if err != nil {
				t.Fatal(err)
			}
			if got := found; (got == nil) != (want == "") || (got != nil && got.ItemID != want) {
				t.Fatalf("image %d = %+v, want %q of %v", i, got, want, images)
			}
			last = found
		}
	})

	t.Run("each user has their own", func(t *testing.T) {
		e := newResultsEnv(t)
		mine, theirs := e.extractedImage(t, e.users[0]), e.extractedImage(t, e.users[1])
		night := e.clock.Now().Add(day)
		if got := next(t, e, e.users[0], night); got != mine {
			t.Errorf("image %q, want %s", got, mine)
		}
		if got := next(t, e, e.users[1], night); got != theirs {
			t.Errorf("image %q of the other user, want %s", got, theirs)
		}
	})

	t.Run("never what may have no cover, nor a link without image, nor another user's", func(t *testing.T) {
		e := newResultsEnv(t)
		e.uncoverable(t)
		e.extractedLink(t, e.users[0])
		if got := next(t, e, e.users[0], e.clock.Now().Add(day)); got != "" {
			t.Errorf("image %s, want none", got)
		}
	})
}

func TestLinksWithoutCover(t *testing.T) {
	t.Parallel()
	// ids lists the ids of links.
	ids := func(links []store.LinkWithoutCover) (list []string) {
		for _, l := range links {
			list = append(list, l.ItemID)
		}
		return list
	}

	t.Run("the never looked at first, newest first, then the least tried", func(t *testing.T) {
		e := newResultsEnv(t)
		user := e.users[0]
		var links []string
		for range 6 {
			links = append(links, e.extractedLink(t, user))
		}
		for _, look := range []string{links[5], links[5], links[4]} { // the two newest are to try again
			if _, err := e.st.WriteNoCover(t.Context(), user, look, false, true); err != nil {
				t.Fatal(err)
			}
		}
		storetest.GiveCover(t, e.st, user, links[0])
		if _, err := e.st.WriteNoCover(t.Context(), user, links[1], false, false); err != nil {
			t.Fatal(err)
		}
		e.clock.Advance(time.Hour)
		night := e.clock.Now()
		want := []string{links[3], links[2], links[4], links[5]}
		all, err := e.st.LinksWithoutCover(t.Context(), user, night, nil, 10)
		if err != nil || !slices.Equal(ids(all), want) {
			t.Fatalf("LinksWithoutCover = %v, %v; want %v", ids(all), err, want)
		}
		if first := all[0]; first.Tries != 0 || first.URL != *e.item(t, user, first.ItemID).URL {
			t.Errorf("first = %+v, want no try and the address of the item", first)
		}
		// The same links one by one, each after the previous one.
		var after *store.LinkWithoutCover
		for i := range len(want) + 1 {
			page, err := e.st.LinksWithoutCover(t.Context(), user, night, after, 1)
			if err != nil {
				t.Fatal(err)
			}
			if i == len(want) {
				if len(page) != 0 {
					t.Errorf("a link after the last one: %+v", page)
				}
				break
			}
			if len(page) != 1 || page[0] != all[i] {
				t.Fatalf("link %d = %+v, want %+v", i, page, all[i])
			}
			after = &page[0]
		}
	})

	t.Run("a link tried this night waits for the next one", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		night := e.clock.Now()
		e.clock.Advance(time.Minute)
		if _, err := e.st.WriteNoCover(t.Context(), e.users[0], id, false, true); err != nil {
			t.Fatal(err)
		}
		if links, err := e.st.LinksWithoutCover(t.Context(), e.users[0], night, nil, 10); err != nil || len(links) != 0 {
			t.Errorf("LinksWithoutCover = %+v, %v; want none this night", links, err)
		}
		if links, err := e.st.LinksWithoutCover(t.Context(), e.users[0], night.Add(day), nil, 10); err != nil || !slices.Equal(ids(links), []string{id}) {
			t.Errorf("LinksWithoutCover = %+v, %v; want the link the next night", links, err)
		}
	})

	t.Run("never what may have no cover, nor kept news, nor what holds an image, nor another user's", func(t *testing.T) {
		e := newResultsEnv(t)
		e.uncoverable(t)
		storetest.AddAsset(t, e.path, e.users[0], e.extractedLink(t, e.users[0]), "7ZZZZZZZZZZZZZZZZZZZZZZZZZ", "preview.png")
		address := "https://example.com/image"
		pictured := image(t, e.st, e.users[0], nil)
		pictured.URL, pictured.NormalizedURL = &address, &address // no capture gives one: the kind alone decides
		extracted(t, e.st, e.users[0], pictured, store.Extraction{Mode: "none"})
		news := link("https://example.com/news")
		news.Source = "rss"
		extracted(t, e.st, e.users[0], news, store.Extraction{Mode: "full", ContentText: ptr("Body")})
		if links, err := e.st.LinksWithoutCover(t.Context(), e.users[0], e.clock.Now().Add(day), nil, 10); err != nil || len(links) != 0 {
			t.Errorf("LinksWithoutCover = %+v, %v; want none", links, err)
		}
	})
}

func TestWaitingLinks(t *testing.T) {
	t.Parallel()
	t.Run("the queued ones and those of the next batch, of this user alone", func(t *testing.T) {
		e := newResultsEnv(t)
		e.uncoverable(t) // one queued link among them, that of an extracted one of another user too
		add := func(address string, private bool, status string) {
			in := link(address)
			in.IsPrivate = private
			id := extracted(t, e.st, e.users[0], in, store.Extraction{Mode: "full", ContentText: ptr("Body")}).ID
			storetest.SetAnalysisState(t, e.path, e.users[0], id, status, nil, 0)
		}
		add("https://example.com/next", false, "extracted")
		add("https://example.com/private", true, "extracted")
		for _, status := range []string{"submitted", "analyzed", "failed"} {
			add("https://example.com/"+status, false, status)
		}
		queued := *e.item(t, e.users[0], e.atStatus(t, e.users[0], "queued")).URL
		links, err := e.st.WaitingLinks(t.Context(), e.users[0])
		if err != nil || len(links) != 3 || !slices.Contains(links, "https://example.com/next") || !slices.Contains(links, queued) {
			t.Errorf("WaitingLinks = %v, %v; want the two queued links and the one of the next batch", links, err)
		}
	})
}

func TestServedCover(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	id := e.extractedLink(t, e.users[0])
	cover := storetest.GiveCover(t, e.st, e.users[0], id)
	want := store.ServedImage{ID: cover.ID, Path: cover.Path, MimeType: "image/jpeg"}
	if got, err := e.st.ServedImage(t.Context(), e.users[0], cover.ID); err != nil || got != want {
		t.Errorf("ServedImage = %+v, %v; want %+v", got, err, want)
	}
	if _, err := e.st.ServedImage(t.Context(), e.users[1], cover.ID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("ServedImage of another user = %v, want ErrNotFound", err)
	}
	if paths, err := e.st.AssetPaths(t.Context()); err != nil || len(paths) != 1 || !paths[cover.Path] {
		t.Errorf("AssetPaths = %v, %v; want the file of the cover, which is no orphan", paths, err)
	}
	deleted, err := e.st.DeleteItem(t.Context(), e.users[0], id)
	if err != nil {
		t.Fatal(err)
	}
	if deleted.Cover == nil || *deleted.Cover != (store.DeletedCover{ID: cover.ID, Path: cover.Path}) {
		t.Errorf("DeleteItem returned the cover %+v, want %s", deleted.Cover, cover.ID)
	}
	if _, err := e.st.ServedImage(t.Context(), e.users[0], cover.ID); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("ServedImage after the deletion = %v, want ErrNotFound", err)
	}
	if row := storetest.Cover(t, e.path, e.users[0], id); row != nil {
		t.Errorf("row %+v left by the deletion", row)
	}
}
