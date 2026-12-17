package httpapi_test

import (
	"encoding/base64"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file read the voice of a reel through the API (RG-106, change reel-voice): one
// subtest per scenario of the deltas, named after it. Those where it is listened to are in
// reel_listening_test.go.

const reelURL = "https://www.instagram.com/reel/EEEEEEEEEE5/"

// heardReel is an extracted reel of userID whose voice was listened to, with its transcript when it
// was read.
func (f fixture) heardReel(t *testing.T, userID, outcome, transcript string) string {
	t.Helper()
	id := f.extractedItem(t, userID, linkTo(reelURL))
	f.clock.Advance(time.Minute)
	storetest.GiveVoice(t, f.store, userID, id, f.clock.Now(), outcome, transcript, 0.004)
	return id
}

// sourcesOf are the reel_sources of the detail of id, checked against the contract.
func (f fixture) sourcesOf(t *testing.T, id string) map[string]any {
	t.Helper()
	raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
	wantItemSchema(t, raw)
	if _, present := item["content_text"]; present {
		t.Error("the item carries its extracted content")
	}
	sources, _ := item["reel_sources"].(map[string]any)
	return sources
}

func bodyOf(t *testing.T, resp *http.Response) string {
	t.Helper()
	raw, err := io.ReadAll(resp.Body)
	if err != nil || resp.StatusCode != http.StatusOK {
		t.Fatalf("status %d, %v; want 200", resp.StatusCode, err)
	}
	return string(raw)
}

func TestReelSourcesDetail(t *testing.T) {
	t.Parallel()
	t.Run("A reel that was listened to carries its transcript", func(t *testing.T) {
		f := newFixture(t)
		transcript := strings.Repeat("Mélange le sarrasin et laisse reposer 25 minutes. ", 390) + "Fin."
		id := f.heardReel(t, f.userID, store.VoiceRead, transcript)
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"caption": true, "voice": "read", "in_fiche": false, "transcript": transcript})
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"caption": true, "voice": "read", "in_fiche": true, "transcript": transcript})
	})

	t.Run("A voice that is missing says why", func(t *testing.T) {
		f := newFixture(t)
		captured, _, err := f.store.CaptureItem(t.Context(), f.userID, linkTo(reelURL), nil)
		if err != nil {
			t.Fatal(err)
		}
		id := captured.ID
		batchID := f.submit(t, id) // extracted in fallback: its caption was not read
		f.applied(t, batchID, id, "tip", tipFiche, "testing", "go")
		if written, err := f.store.WriteVoiceOutcome(t.Context(), f.userID, id, store.VoiceNoVideo); err != nil || !written {
			t.Fatalf("WriteVoiceOutcome = %t, %v", written, err)
		}
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"caption": false, "voice": "no_video", "in_fiche": false, "transcript": nil})
	})

	t.Run("An item never listened to has no sources", func(t *testing.T) {
		f := newFixture(t)
		_, image := capturedItem(t, f.captureImage(t, testToken, imagePart(imagetest.PNG(4, 4))), http.StatusCreated)
		_, reel := capturedItem(t, f.capture(t, testToken, `{"url": "`+reelURL+`", "is_private": true}`), http.StatusCreated)
		for name, id := range map[string]string{
			"web page":     f.newLink(t, testToken, false),
			"note":         f.noteItem(t, "Arroser les plantes", false),
			"image":        image["id"].(string),
			"private reel": reel["id"].(string),
		} {
			raw, item := capturedItem(t, f.get(t, "/api/items/"+id, testToken), http.StatusOK)
			if sources, present := item["reel_sources"]; !present || sources != nil {
				t.Errorf("%s: reel_sources = %v, present %t; want null", name, sources, present)
			}
			wantItemSchema(t, raw)
		}
	})

	t.Run("Another user's transcript is never answered", func(t *testing.T) {
		f := newFixture(t)
		const secret = "le zanzibar des autres"
		id := f.heardReel(t, f.otherID, store.VoiceRead, secret)
		if resp := f.get(t, "/api/items/"+id, testToken); resp.StatusCode != http.StatusNotFound {
			t.Errorf("detail: status %d, want 404", resp.StatusCode)
		}
		if body := bodyOf(t, f.get(t, "/api/sync", testToken)); strings.Contains(body, secret) || strings.Contains(body, id) {
			t.Error("the sync answers the reel of another user")
		}
		if body := bodyOf(t, f.get(t, "/api/sync", otherToken)); !strings.Contains(body, secret) {
			t.Error("the other user does not get their transcript: the test proves nothing")
		}
	})
}

func TestTranscriptIsNotSearched(t *testing.T) {
	t.Parallel()
	t.Run("A word only said finds nothing", func(t *testing.T) {
		f := newFixture(t)
		id := f.heardReel(t, f.userID, store.VoiceRead, "on l'appelle zanzibar")
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		if found := f.search(t, "zanzibar"); len(found.Entries) != 0 {
			t.Errorf("%d items found by a word of the transcript", len(found.Entries))
		}
		if found := f.search(t, "astuce"); len(found.Entries) != 1 {
			t.Errorf("%d items found by a word of the fiche, want the reel", len(found.Entries))
		}
	})
}

func TestDeletedTranscript(t *testing.T) {
	t.Parallel()
	t.Run("The transcript goes with its reel", func(t *testing.T) {
		f := newFixture(t)
		id := f.heardReel(t, f.userID, store.VoiceRead, "zanzibarspoken")
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		if held := storetest.Holding(t, f.dbPath, "zanzibarspoken"); len(held) == 0 {
			t.Fatal("the database does not hold the transcript: the test proves nothing")
		}
		f.deleted(t, id)
		if held := storetest.Holding(t, f.dbPath, "zanzibarspoken"); len(held) != 0 {
			t.Errorf("the transcript is still in %v", held)
		}
		wantCost(t, f.statsOf(t, testToken), 0.004)
	})
}

func TestReelVoiceSync(t *testing.T) {
	t.Parallel()
	t.Run("The update of the voices brings no item again", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeItemCost(t, path)
		storetest.CreateAtVersion(t, path, 25) // as the version before left it
		token := "t1." + base64.RawURLEncoding.EncodeToString(fmt.Appendf(nil, `{"e":%q,"s":%d,"t":%d}`,
			storetest.DatabaseEpoch(t, path), seed.Sequence, fixtureStart.Add(-time.Hour).UnixMilli()))

		f := newFixtureAt(t, path) // the service starts on it and migrates it
		if got := keys(all(f.syncPages(t, testToken, params("sync_token", token))).Items); len(got) != 0 {
			t.Errorf("the sync answers the items %v, want none", got)
		}
	})
}
