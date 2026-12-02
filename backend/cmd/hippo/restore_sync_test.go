package main

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/oklog/ulid/v2"

	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/read-api/specs/backup/spec.md that need the service: a sync
// token of the live database against a backup, and the search of a restored backup. The others
// are in internal/backup.

// syncResult is what these tests read of a page of GET /api/sync.
type syncResult struct {
	Items []struct {
		ID string `json:"id"`
	} `json:"items"`
	NextCursor *string `json:"next_cursor"`
	SyncToken  *string `json:"sync_token"`
	Type       string  `json:"type"` // of a problem
}

// syncWith sends GET /api/sync with token, none when empty, limit=100.
func syncWith(t *testing.T, env map[string]string, token string) (int, syncResult) {
	t.Helper()
	query := url.Values{"limit": {"100"}}
	if token != "" {
		query.Set("sync_token", token)
	}
	status, content := api(t, env, http.MethodGet, "/api/sync?"+query.Encode(), "", nil)
	var res syncResult
	if err := json.Unmarshal(content, &res); err != nil {
		t.Fatalf("decode the sync answer: %v; %s", err, content)
	}
	return status, res
}

// tokenOf is the token of a full sync of the service of env, on a single page.
func tokenOf(t *testing.T, env map[string]string) string {
	t.Helper()
	status, res := syncWith(t, env, "")
	if status != http.StatusOK || res.SyncToken == nil {
		t.Fatalf("full sync answered %d, token %v; want 200 and a token on one page", status, res.SyncToken)
	}
	return *res.SyncToken
}

// takeBackup runs `hippo backup` with env and returns the name of the backup.
func takeBackup(t *testing.T, env map[string]string) string {
	t.Helper()
	code, stdout, stderr := backupCommandProcess(t, env)
	if code != 0 {
		t.Fatalf("backup exit code %d, stderr %q", code, stderr)
	}
	name, _ := backupLines(t, stdout)[0]["backup"].(string)
	return name
}

// restoreBackup copies the database and the images of the backup name of env into the empty
// data folder of a new environment, as the runbook's restore does, and returns it.
func restoreBackup(t *testing.T, env map[string]string, name string) map[string]string {
	t.Helper()
	restored := serviceEnv(t)
	folder := filepath.Join(env["BACKUP_DIR"], name)
	copyTree(t, filepath.Join(folder, "assets"), filepath.Join(restored["DATA_DIR"], "assets"))
	db, err := os.ReadFile(filepath.Join(folder, "hippo.db")) //nolint:gosec // a backup of this test
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(restored["DATA_DIR"], "hippo.db"), db, 0o640); err != nil { //nolint:gosec // as the runbook
		t.Fatal(err)
	}
	return restored
}

// wantSyncExpired sends a sync with token to the service of env and wants a 410 sync-expired.
func wantSyncExpired(t *testing.T, env map[string]string, token string) {
	t.Helper()
	status, res := syncWith(t, env, token)
	if status != http.StatusGone || res.Type != "urn:hippo:problem:sync-expired" {
		t.Errorf("sync answered %d %q, want 410 urn:hippo:problem:sync-expired", status, res.Type)
	}
}

func TestBackupEpoch(t *testing.T) {
	t.Run("A token of the live database is still accepted after a backup", func(t *testing.T) {
		env := serviceEnv(t)
		startService(t, env)
		captureNote(t, env, ulid.Make().String(), "Une note fictive", false)
		token := tokenOf(t, env)
		dbPath := filepath.Join(env["DATA_DIR"], "hippo.db")
		before := map[string][]byte{}
		for _, p := range []string{dbPath, dbPath + "-wal"} {
			content, err := os.ReadFile(p) //nolint:gosec // the test's own data folder
			if err != nil {
				t.Fatal(err)
			}
			before[p] = content
		}
		if len(before[dbPath+"-wal"]) == 0 {
			t.Fatal("the write-ahead log is empty: the test would prove nothing")
		}
		takeBackup(t, env)
		for p, content := range before {
			after, err := os.ReadFile(p) //nolint:gosec // the test's own data folder
			if err != nil || !bytes.Equal(after, content) {
				t.Errorf("%s changed during the backup (%v)", filepath.Base(p), err)
			}
		}
		if status, _ := syncWith(t, env, token); status != http.StatusOK {
			t.Errorf("sync with the token answered %d, want 200", status)
		}
	})

	t.Run("A restored backup refuses the tokens of the live database", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		_, item := captureNote(t, env, ulid.Make().String(), "Une note fictive", false)
		token := tokenOf(t, env)
		name := takeBackup(t, env)
		stop()
		restored := restoreBackup(t, env, name)
		startService(t, restored)
		wantSyncExpired(t, restored, token)
		status, res := syncWith(t, restored, "")
		if status != http.StatusOK || len(res.Items) != 1 || res.Items[0].ID != item.ID {
			t.Errorf("full sync answered %d with %v, want 200 with the backup's item %s", status, res.Items, item.ID)
		}
	})

	t.Run("Each backup gets its own epoch", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		captureNote(t, env, ulid.Make().String(), "Une note fictive", false)
		first := takeBackup(t, env)
		// Backups are named to the second: the second one waits for the next second.
		started := time.Now().Truncate(time.Second)
		waitFor(t, func() bool { return time.Now().Truncate(time.Second).After(started) }, "the next second")
		second := takeBackup(t, env)
		stop()

		restored := restoreBackup(t, env, first)
		stopRestored := startService(t, restored)
		token := tokenOf(t, restored)
		stopRestored()
		// The second backup in place of the first: same data folder, same address.
		db, err := os.ReadFile(filepath.Join(env["BACKUP_DIR"], second, "hippo.db"))
		if err != nil {
			t.Fatal(err)
		}
		dbPath := filepath.Join(restored["DATA_DIR"], "hippo.db")
		for _, p := range []string{dbPath + "-wal", dbPath + "-shm"} {
			if err := os.Remove(p); err != nil && !os.IsNotExist(err) {
				t.Fatal(err)
			}
		}
		if err := os.WriteFile(dbPath, db, 0o640); err != nil { //nolint:gosec // as the runbook
			t.Fatal(err)
		}
		startService(t, restored)
		wantSyncExpired(t, restored, token)
	})

	t.Run("A restored backup is searchable as before", func(t *testing.T) {
		env := serviceEnv(t)
		stop := startService(t, env)
		_, levain := captureNote(t, env, ulid.Make().String(), "Une note fictive", false)
		_, private := captureNote(t, env, ulid.Make().String(), "Une note confidentielle fictive", true)
		stop()
		// The analysis wrote the title, the status and the tag (E3-02): by storetest, the
		// service stopped.
		dbPath := filepath.Join(env["DATA_DIR"], "hippo.db")
		userID := onlyUser(t, dbPath)
		storetest.SetTitle(t, dbPath, userID, levain.ID, "Levain maison")
		analysed := time.Date(2026, 11, 29, 2, 0, 0, 0, time.UTC)
		storetest.SetAnalysisState(t, dbPath, userID, levain.ID, "analyzed", &analysed, 1)
		storetest.AttachTag(t, dbPath, userID, levain.ID, storetest.AddTag(t, dbPath, userID, "boulange"))
		startService(t, env)
		name := takeBackup(t, env)

		restored := restoreBackup(t, env, name)
		startService(t, restored)
		for q, want := range map[string]string{"levain": levain.ID, "boulange": levain.ID, "confidentiel": private.ID} {
			status, content := api(t, restored, http.MethodGet, "/api/items?"+url.Values{"q": {q}}.Encode(), "", nil)
			var page struct {
				Items []struct {
					ID string `json:"id"`
				} `json:"items"`
			}
			if err := json.Unmarshal(content, &page); err != nil {
				t.Fatal(err)
			}
			ids := []string{}
			for _, item := range page.Items {
				ids = append(ids, item.ID)
			}
			if status != http.StatusOK || !slices.Equal(ids, []string{want}) {
				t.Errorf("search %q answered %d %v, want 200 [%s]", q, status, ids, want)
			}
		}
	})
}

// onlyUser is the id of the single user of the database at path, read through the store.
func onlyUser(t *testing.T, path string) string {
	t.Helper()
	st := storetest.OpenAt(t, path, time.Now)
	ids, err := st.UserIDs(context.Background())
	if err != nil || len(ids) != 1 {
		t.Fatalf("UserIDs = %v, %v; want one user", ids, err)
	}
	if err := st.Close(); err != nil {
		t.Fatal(err)
	}
	return ids[0]
}
