package storetest_test

import (
	"context"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

func TestMergeHelpers(t *testing.T) {
	ctx := context.Background()
	at := time.Date(2026, 11, 2, 10, 0, 0, 0, time.UTC)
	link := func(t *testing.T, st *store.Store, userID, url string) string {
		t.Helper()
		item, _, err := st.CaptureItem(ctx, userID, store.NewItem{
			Kind: "link", Source: "share", Status: "queued", Title: "example.com",
			URL: &url, NormalizedURL: &url,
		}, nil)
		if err != nil {
			t.Fatalf("CaptureItem: %v", err)
		}
		return item.ID
	}

	t.Run("MergeContentType moves every user's items and leaves a tombstone with its key and target", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, err := st.CreateUser(ctx, "owner", "hash")
		if err != nil {
			t.Fatal(err)
		}
		other, err := st.CreateUser(ctx, "other", "hash2")
		if err != nil {
			t.Fatal(err)
		}
		mine, theirs := link(t, st, owner, "https://example.com/a"), link(t, st, other, "https://example.com/b")
		storetest.AddProposedType(t, path, owner, mine, storetest.NewProposedType{Key: "podcast", Name: "Podcast", Reason: "zanzibar"})
		storetest.SetItemType(t, path, other, theirs, "podcast")
		storetest.MergeContentType(t, path, "podcast", "resource", at)
		for _, c := range []struct{ userID, id string }{{owner, mine}, {other, theirs}} {
			item, err := st.Item(ctx, c.userID, c.id)
			if err != nil || item.TypeKey == nil || *item.TypeKey != "resource" {
				t.Errorf("item %s of type %v (%v), want resource", c.id, item.TypeKey, err)
			}
		}
		rows := storetest.ContentTypeRows(t, path)
		podcast := rows[len(rows)-1]
		for _, want := range []string{`key="podcast"`, `name=""`, `proposal_reason=<nil>`, `merged_into_id=6`, `deleted_at="2026-11-02T10:00:00.000Z"`} {
			if !strings.Contains(podcast, want) {
				t.Errorf("tombstone %s, want %s", podcast, want)
			}
		}
	})

	t.Run("MergeTag moves the items once, the names and leaves a tombstone named -", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, err := st.CreateUser(ctx, "owner", "hash")
		if err != nil {
			t.Fatal(err)
		}
		both, one := link(t, st, owner, "https://example.com/a"), link(t, st, owner, "https://example.com/b")
		golang, goTag := storetest.AddTag(t, path, owner, "golang"), storetest.AddTag(t, path, owner, "go")
		storetest.AttachTag(t, path, owner, both, golang)
		storetest.AttachTag(t, path, owner, both, goTag)
		storetest.AttachTag(t, path, owner, one, golang)
		storetest.AddFormerTagName(t, path, owner, "lang-go", golang, at)
		storetest.MergeTag(t, path, owner, golang, goTag, at)
		for _, id := range []string{both, one} {
			item, err := st.Item(ctx, owner, id)
			if err != nil || !slices.Equal(item.TagIDs, []int64{goTag}) {
				t.Errorf("item %s carries %v (%v), want only go (%d)", id, item.TagIDs, err, goTag)
			}
		}
		if got := storetest.FormerTagNames(t, path, owner); len(got) != 2 || got["golang"] != goTag || got["lang-go"] != goTag {
			t.Errorf("former names %v, want golang and lang-go to go", got)
		}
		if rows := strings.Join(storetest.TagRows(t, path), "\n"); strings.Contains(rows, `"golang"`) || !strings.Contains(rows, `name="-"`) {
			t.Errorf("tags:\n%s\nwant no golang and a tombstone named -", rows)
		}
	})

	t.Run("AddFormerTagName keeps the last tag of a name", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		owner, err := st.CreateUser(ctx, "owner", "hash")
		if err != nil {
			t.Fatal(err)
		}
		a, b := storetest.AddTag(t, path, owner, "kubernetes"), storetest.AddTag(t, path, owner, "k-8")
		storetest.AddFormerTagName(t, path, owner, "k8s", a, at)
		storetest.AddFormerTagName(t, path, owner, "k8s", b, at.Add(time.Hour))
		if got := storetest.FormerTagNames(t, path, owner); len(got) != 1 || got["k8s"] != b {
			t.Errorf("former names %v, want k8s to k-8 (%d)", got, b)
		}
	})
}
