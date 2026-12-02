package editing_test

import (
	"context"
	"errors"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// remover is an AssetRemover that records the files it is asked to remove and fails on fail.
type remover struct {
	removed []string
	fail    map[string]error
	during  func(rel string)
}

func (r *remover) Remove(rel string) error {
	if r.during != nil {
		r.during(rel)
	}
	r.removed = append(r.removed, rel)
	return r.fail[rel]
}

// imageItem captures an image of the owner with the capture note note, its asset row
// referencing a file that the test's remover stands for.
func (e env) imageItem(t *testing.T, note string) (store.Item, string) {
	t.Helper()
	id, err := e.st.NewID()
	if err != nil {
		t.Fatal(err)
	}
	path := e.user + "/" + id + ".png"
	item := e.capture(t, store.NewItem{
		Kind: "image", Source: "share", Status: "queued", Title: note, UserNote: &note,
		Asset: &store.NewAsset{ID: id, Path: path, MimeType: "image/png", SizeBytes: 3},
	})
	return item, path
}

func TestDelete(t *testing.T) {
	ctx := context.Background()

	t.Run("deletes the item, then removes its files", func(t *testing.T) {
		e := newEnv(t)
		item, path := e.imageItem(t, "zanzibar")
		files := &remover{during: func(string) {
			if _, err := e.st.Item(ctx, e.user, item.ID); !errors.Is(err, store.ErrNotFound) {
				t.Errorf("the item is still readable while its file is removed: %v", err)
			}
		}}
		if err := e.svc.Delete(ctx, e.user, item.ID, files); err != nil {
			t.Fatal(err)
		}
		if len(files.removed) != 1 || files.removed[0] != path {
			t.Errorf("removed %v, want [%s]", files.removed, path)
		}
		logs := e.logs.String()
		if !containsAll(logs, `"msg":"delete item"`, item.ID, `"assets":1`, `"files_not_removed":0`) || strings.Contains(logs, "zanzibar") {
			t.Errorf("logs = %s, want a delete item line with ids and counts only", logs)
		}
	})

	t.Run("a file that cannot be removed does not fail the deletion", func(t *testing.T) {
		e := newEnv(t)
		item, path := e.imageItem(t, "zanzibar")
		files := &remover{fail: map[string]error{path: errors.New("remove asset file: permission denied")}}
		if err := e.svc.Delete(ctx, e.user, item.ID, files); err != nil {
			t.Fatalf("Delete = %v, want nil", err)
		}
		if _, err := e.st.Item(ctx, e.user, item.ID); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("Item after the deletion: %v, want ErrNotFound", err)
		}
		logs := e.logs.String()
		if !containsAll(logs, `"files_not_removed":1`, item.Assets[0].ID, "permission denied") || strings.Contains(logs, path) {
			t.Errorf("logs = %s, want the asset id and the error class, never the path", logs)
		}
	})

	t.Run("an item already deleted removes nothing", func(t *testing.T) {
		e := newEnv(t)
		item, _ := e.imageItem(t, "zanzibar")
		if err := e.svc.Delete(ctx, e.user, item.ID, &remover{}); err != nil {
			t.Fatal(err)
		}
		files := &remover{}
		if err := e.svc.Delete(ctx, e.user, item.ID, files); err != nil || len(files.removed) != 0 {
			t.Errorf("second Delete = %v, removed %v; want nil and nothing", err, files.removed)
		}
	})

	t.Run("an unknown item is not found", func(t *testing.T) {
		e := newEnv(t)
		if err := e.svc.Delete(ctx, e.user, "01JB8Z6Q4M1X2Y3Z4A5B6C7D8Z", &remover{}); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("err = %v, want ErrNotFound", err)
		}
	})
}
