package main

import (
	"context"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/oklog/ulid/v2"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/edit-and-delete/specs/item-deletion/spec.md that the
// service answers at start-up and before the nightly backup: requirements « Tombstones are
// purged after 30 days », « Orphan image files are removed at start-up » and the restart part
// of « The images of a deleted item are removed from disk » (design D8, D9).

const day = 24 * time.Hour

// deletedAgo captures a link of the owner of testToken in the database at path, and deletes it
// age ago, by a store whose clock is set back: it returns the owner and the item.
func deletedAgo(t *testing.T, path string, age time.Duration, now time.Time) (userID, itemID string) {
	t.Helper()
	ctx := context.Background()
	st := storetest.OpenAt(t, path, func() time.Time { return now.Add(-age) })
	userID, err := st.EnsureSingleUser(ctx, auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	url := "https://example.com/" + ulid.Make().String()
	item, _, err := st.CaptureItem(ctx, userID, store.NewItem{
		Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &url, NormalizedURL: &url,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := st.DeleteItem(ctx, userID, item.ID); err != nil {
		t.Fatal(err)
	}
	return userID, item.ID
}

// logEntry decodes the first JSON log line of logs whose message is msg, nil when none.
func logEntry(t *testing.T, logs, msg string) map[string]any {
	t.Helper()
	for _, raw := range strings.Split(logs, "\n") {
		if strings.TrimSpace(raw) == "" {
			continue
		}
		var entry map[string]any
		if err := json.Unmarshal([]byte(raw), &entry); err != nil {
			t.Fatalf("log line %q: %v", raw, err)
		}
		if entry["msg"] == msg {
			return entry
		}
	}
	return nil
}

func TestTombstonePurge(t *testing.T) {
	t.Run("The purge runs at start-up", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		userID, old := deletedAgo(t, path, 31*day, time.Now())
		_, young := deletedAgo(t, path, 29*day, time.Now())
		_, logs := startServiceWithLogs(t, env)
		if storetest.HasItem(t, path, userID, old) {
			t.Error("the item deleted 31 days ago is still in the database")
		}
		if !storetest.HasItem(t, path, userID, young) {
			t.Error("the item deleted 29 days ago is gone")
		}
		if entry := logEntry(t, logs.String(), "purge tombstones"); entry["items"] != 1.0 || entry["level"] != "INFO" ||
			entry["former_tag_names"] != 0.0 {
			t.Errorf("purge log line %v, want one item purged at info, and no former tag name", entry)
		}
	})

	t.Run("a failed purge at start-up does not stop the service", func(t *testing.T) {
		env := serviceEnv(t)
		path := filepath.Join(env["DATA_DIR"], "hippo.db")
		deletedAgo(t, path, 31*day, time.Now())
		storetest.RefuseItemPurge(t, path)
		_, logs := startServiceWithLogs(t, env)
		if entry := logEntry(t, logs.String(), "purge tombstones"); entry["level"] != "ERROR" || entry["error"] == nil {
			t.Errorf("purge log line %v, want the failure at error level", entry)
		}
	})
}

// assetFiles lists the files under the assets folder of env, relative to it, slash-separated.
func assetFiles(t *testing.T, env map[string]string) map[string]bool {
	t.Helper()
	root := filepath.Join(env["DATA_DIR"], "assets")
	found := map[string]bool{}
	err := filepath.WalkDir(root, func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		rel, err := filepath.Rel(root, path)
		found[filepath.ToSlash(rel)] = true
		return err
	})
	if err != nil {
		t.Fatal(err)
	}
	return found
}

// imageOnDisk captures an image through the service of env and returns the path of its file,
// relative to the assets folder.
func imageOnDisk(t *testing.T, env map[string]string) (itemID, rel string) {
	t.Helper()
	_, item := captureImage(t, env, ulid.Make().String(), imagetest.PNG(8, 8))
	files := assetFiles(t, env)
	for path := range files {
		if strings.HasPrefix(filepath.Base(path), item.Assets[0].ID+".") {
			return item.ID, path
		}
	}
	t.Fatalf("no file for asset %s among %v", item.Assets[0].ID, files)
	return "", ""
}

// writeAsset writes a file at rel under the assets folder of env.
func writeAsset(t *testing.T, env map[string]string, rel string) {
	t.Helper()
	path := filepath.Join(env["DATA_DIR"], "assets", filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte("x"), 0o640); err != nil {
		t.Fatal(err)
	}
}

// coveredLink writes, in the database and the assets folder of env, an extracted link of the owner of
// testToken with a cover whose file holds content (RG-147), before the service starts. It returns the
// path of the file, relative to the assets folder.
func coveredLink(t *testing.T, env map[string]string, content string) (rel string) {
	t.Helper()
	ctx := context.Background()
	st := storetest.OpenAt(t, filepath.Join(env["DATA_DIR"], "hippo.db"), time.Now)
	userID, err := st.EnsureSingleUser(ctx, auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	url := "https://example.com/couverture"
	item, _, err := st.CaptureItem(ctx, userID, store.NewItem{
		Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &url, NormalizedURL: &url,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	if written, err := st.WriteExtraction(ctx, userID, item.ID, store.Extraction{Mode: "full", ContentText: &content}); err != nil || !written {
		t.Fatalf("WriteExtraction = %t, %v", written, err)
	}
	rel = storetest.GiveCover(t, st, userID, item.ID).Path
	path := filepath.Join(env["DATA_DIR"], "assets", filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(content), 0o640); err != nil {
		t.Fatal(err)
	}
	return rel
}

func TestOrphanImages(t *testing.T) {
	t.Run("A file left by a crash during a capture is removed", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		_, kept := imageOnDisk(t, env)
		stop()
		orphan := filepath.Dir(kept) + "/" + ulid.Make().String() + ".jpg"
		writeAsset(t, env, orphan)
		_, logs := startServiceWithLogs(t, env)
		files := assetFiles(t, env)
		if files[orphan] || !files[kept] {
			t.Errorf("files %v, want %s removed and %s kept", files, orphan, kept)
		}
		if entry := logEntry(t, logs.String(), "removed orphan images"); entry["count"] != 1.0 {
			t.Errorf("log line %v, want one removed file counted", entry)
		}
		if strings.Contains(logs.String(), orphan) || strings.Contains(logs.String(), kept) {
			t.Error("the logs name a file")
		}
	})

	t.Run("The file of a cover is not an orphan", func(t *testing.T) {
		env := serviceEnv(t)
		cover := coveredLink(t, env, "octets")
		orphan := filepath.Dir(cover) + "/" + ulid.Make().String() + ".jpg"
		writeAsset(t, env, orphan)
		_, logs := startServiceWithLogs(t, env)
		if files := assetFiles(t, env); files[orphan] || !files[cover] {
			t.Errorf("files %v, want %s removed and the cover %s kept", files, orphan, cover)
		}
		if entry := logEntry(t, logs.String(), "removed orphan images"); entry["count"] != 1.0 {
			t.Errorf("log line %v, want one removed file counted", entry)
		}
	})

	t.Run("Unknown files are left alone", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		_, kept := imageOnDisk(t, env)
		stop()
		user := filepath.Dir(kept)
		unknown := []string{user + "/.DS_Store", user + "/@eaDir/x.jpg", user + "/notes.txt"}
		for _, rel := range unknown {
			writeAsset(t, env, rel)
		}
		startService(t, env)
		files := assetFiles(t, env)
		for _, rel := range append(unknown, kept) {
			if !files[rel] {
				t.Errorf("%s was removed", rel)
			}
		}
	})

	t.Run("An empty database never empties the assets folder", func(t *testing.T) {
		env := serviceEnv(t)
		user := ulid.Make().String()
		images := []string{user + "/" + ulid.Make().String() + ".jpg", user + "/" + ulid.Make().String() + ".png"}
		for _, rel := range images {
			writeAsset(t, env, rel)
		}
		_, logs := startServiceWithLogs(t, env)
		files := assetFiles(t, env)
		for _, rel := range images {
			if !files[rel] {
				t.Errorf("%s was removed", rel)
			}
		}
		if entry := logEntry(t, logs.String(), "orphan scan skipped"); entry["level"] != "WARN" || entry["files"] != 2.0 {
			t.Errorf("log line %v, want a warning counting the 2 files", entry)
		}
	})

	t.Run("A file that cannot be removed is removed at the next start", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		// Another image stays: a database without any asset removes nothing (design D9).
		_, kept := imageOnDisk(t, env)
		itemID, rel := imageOnDisk(t, env)
		userDir := filepath.Join(env["DATA_DIR"], "assets", filepath.Dir(rel))
		// The user folder refuses the unlink: the file cannot be removed by the deletion.
		if err := os.Chmod(userDir, 0o500); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = os.Chmod(userDir, 0o750) })
		if status, body := api(t, env, http.MethodDelete, "/api/items/"+itemID, "", nil); status != http.StatusNoContent {
			t.Fatalf("DELETE answered %d: %s", status, body)
		}
		if !assetFiles(t, env)[rel] {
			t.Fatal("the file was removed by the deletion, want it left on disk")
		}
		stop()
		if err := os.Chmod(userDir, 0o750); err != nil {
			t.Fatal(err)
		}
		startService(t, env)
		if _, err := os.Stat(filepath.Join(env["DATA_DIR"], "assets", filepath.FromSlash(rel))); !errors.Is(err, fs.ErrNotExist) {
			t.Errorf("the file after the start: %v, want removed", err)
		}
		if !assetFiles(t, env)[kept] {
			t.Error("the other image's file was removed")
		}
	})
}

// TestRemoveOrphanImages checks the scan alone on a closed store: a failure is logged and
// removes nothing.
func TestRemoveOrphanImages(t *testing.T) {
	t.Run("a database that cannot be read removes nothing", func(t *testing.T) {
		env := serviceEnv(t)
		rel := ulid.Make().String() + "/" + ulid.Make().String() + ".jpg"
		writeAsset(t, env, rel)
		assets, err := openAssets(filepath.Join(env["DATA_DIR"], "assets"), slog.New(slog.DiscardHandler))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = assets.Close() })
		st, err := store.Open(context.Background(), filepath.Join(t.TempDir(), "hippo.db"))
		if err != nil {
			t.Fatal(err)
		}
		if err := st.Close(); err != nil {
			t.Fatal(err)
		}
		logs := &syncBuffer{}
		removeOrphanImages(context.Background(), st, assets, slog.New(slog.NewJSONHandler(logs, nil)))
		if !assetFiles(t, env)[rel] {
			t.Error("the file was removed")
		}
		if entry := logEntry(t, logs.String(), "orphan scan failed"); entry["level"] != "ERROR" {
			t.Errorf("log line %v, want the failure at error level", entry)
		}
	})
}
