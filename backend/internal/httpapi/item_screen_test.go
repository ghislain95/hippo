package httpapi_test

import (
	"encoding/base64"
	"fmt"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file read the screen of a reel through the API (RG-107, change reel-images):
// one subtest per scenario of the deltas, named after it. Those where it is looked at run through
// the pass.

// seenReel is an extracted reel of userID whose screen was read, with its texts for a reading.
func (f fixture) seenReel(t *testing.T, userID, outcome, text, shown string) string {
	t.Helper()
	id := f.extractedItem(t, userID, linkTo(reelURL))
	f.clock.Advance(time.Minute)
	storetest.GiveScreen(t, f.store, userID, id, f.clock.Now(), outcome, text, shown, 0.003)
	return id
}

func TestReelScreenDetail(t *testing.T) {
	t.Parallel()
	t.Run("A reel that was looked at carries its screen text", func(t *testing.T) {
		f := newFixture(t)
		text := strings.Repeat("$ fictif deploy --env essai\n", 700) + "Fin."
		shown := strings.Repeat("Un terminal sur fond noir.\n", 140) + "Fin."
		id := f.extractedItem(t, f.userID, linkTo(reelURL))
		f.clock.Advance(time.Minute)
		storetest.GiveVoice(t, f.store, f.userID, id, f.clock.Now(), store.VoiceRead, "Colle ce lien.", 0.004)
		storetest.GiveScreen(t, f.store, f.userID, id, f.clock.Now(), store.ScreenRead, text, shown, 0.003)
		assertMembers(t, f.sourcesOf(t, id), map[string]any{
			"screen": "read", "screen_in_fiche": false, "screen_text": text, "screen_shown": shown,
		})
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		assertMembers(t, f.sourcesOf(t, id), map[string]any{
			"caption": true, "voice": "read", "in_fiche": true,
			"screen": "read", "screen_in_fiche": true, "screen_text": text, "screen_shown": shown,
		})
	})

	t.Run("A reel looked at but not listened to has a null voice", func(t *testing.T) {
		f := newFixture(t)
		id := f.seenReel(t, f.userID, store.ScreenRead, "$ fictif init --projet demo", "")
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		assertMembers(t, f.sourcesOf(t, id), map[string]any{
			"voice": nil, "in_fiche": false, "transcript": nil,
			"screen": "read", "screen_in_fiche": true, "screen_text": "$ fictif init --projet demo", "screen_shown": nil,
		})
	})

	t.Run("A reel listened to before the screen has a null screen", func(t *testing.T) {
		f := newFixture(t)
		id := f.heardReel(t, f.userID, store.VoiceRead, "Laisse reposer 25 minutes.")
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		assertMembers(t, f.sourcesOf(t, id), map[string]any{
			"voice": "read", "screen": nil, "screen_in_fiche": false, "screen_text": nil, "screen_shown": nil,
		})
	})

	t.Run("A screen that is missing says why", func(t *testing.T) {
		f := newFixture(t)
		id := f.seenReel(t, f.userID, store.ScreenBudget, "", "")
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		assertMembers(t, f.sourcesOf(t, id), map[string]any{
			"screen": "budget", "screen_in_fiche": false, "screen_text": nil, "screen_shown": nil,
		})
	})

	t.Run("A fiche older than its screen does not claim it", func(t *testing.T) {
		f := newFixture(t)
		id := f.extractedItem(t, f.userID, linkTo(reelURL))
		f.clock.Advance(time.Minute)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		f.clock.Advance(time.Minute)
		storetest.GiveScreen(t, f.store, f.userID, id, f.clock.Now(), store.ScreenCover, "Recette du dimanche", "", 0.003)
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"screen": "cover", "screen_in_fiche": false})
	})
}

func TestScreenTextIsNotSearched(t *testing.T) {
	t.Parallel()
	t.Run("A word only on screen finds nothing", func(t *testing.T) {
		f := newFixture(t)
		id := f.seenReel(t, f.userID, store.ScreenRead, "on l'appelle zanzibar", "un quokka sourit")
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		for _, word := range []string{"zanzibar", "quokka"} {
			if found := f.search(t, word); len(found.Entries) != 0 {
				t.Errorf("%d items found by %q, a word of the screen", len(found.Entries), word)
			}
		}
		if found := f.search(t, "astuce"); len(found.Entries) != 1 {
			t.Errorf("%d items found by a word of the fiche, want the reel", len(found.Entries))
		}
	})
}

func TestDeletedScreenText(t *testing.T) {
	t.Parallel()
	t.Run("The screen text goes with its reel", func(t *testing.T) {
		f := newFixture(t)
		id := f.heardReel(t, f.userID, store.VoiceRead, "zanzibarspoken")
		f.clock.Advance(time.Minute)
		storetest.GiveScreen(t, f.store, f.userID, id, f.clock.Now(), store.ScreenRead, "zanzibarwritten", "zanzibarshown", 0.003)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		for _, marker := range []string{"zanzibarwritten", "zanzibarshown"} {
			if held := storetest.Holding(t, f.dbPath, marker); len(held) == 0 {
				t.Fatalf("the database does not hold %q: the test proves nothing", marker)
			}
		}
		_, token := f.fullSync(t)
		f.deleted(t, id)
		pages := f.syncPages(t, testToken, params("sync_token", token))
		var tombstone bool
		for _, p := range pages {
			for _, gone := range p.Deleted.Items {
				tombstone = tombstone || gone["id"] == id
			}
			for _, marker := range []string{"zanzibarwritten", "zanzibarshown"} {
				if strings.Contains(string(p.raw), marker) {
					t.Errorf("the sync answers %q", marker)
				}
			}
		}
		if !tombstone {
			t.Error("the sync does not answer the tombstone")
		}
		for _, marker := range []string{"zanzibarwritten", "zanzibarshown"} {
			if held := storetest.Holding(t, f.dbPath, marker); len(held) != 0 {
				t.Errorf("%q is still in %v", marker, held)
			}
		}
		wantCost(t, f.statsOf(t, testToken), 0.007)
	})
}

func TestReelScreenSync(t *testing.T) {
	t.Parallel()
	t.Run("The update of the screens brings no item again", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeItemCost(t, path)
		storetest.CreateAtVersion(t, path, 30) // as the version before left it
		storetest.GiveVoiceBeforeScreen(t, path, seed.UserID, seed.Analysed, "Laisse reposer 25 minutes.")
		token := "t1." + base64.RawURLEncoding.EncodeToString(fmt.Appendf(nil, `{"e":%q,"s":%d,"t":%d}`,
			storetest.DatabaseEpoch(t, path), seed.Sequence, fixtureStart.Add(-time.Hour).UnixMilli()))

		f := newFixtureAt(t, path) // the service starts on it and migrates it
		if got := keys(all(f.syncPages(t, testToken, params("sync_token", token))).Items); len(got) != 0 {
			t.Errorf("the sync answers the items %v, want none", got)
		}
		item := f.storedItem(t, seed.UserID, seed.Analysed)
		if item.Transcript == nil || item.ScreenOutcome != nil {
			t.Errorf("transcript %v, screen %v; want the voice kept and no screen", item.Transcript, item.ScreenOutcome)
		}
	})
}

// The other user's screen text, as their transcript, is never answered.
func TestOtherUsersScreenText(t *testing.T) {
	t.Parallel()
	t.Run("Another user's transcript is never answered", func(t *testing.T) {
		f := newFixture(t)
		const written, shown = "le zanzibar écrit des autres", "le quokka montré des autres"
		id := f.heardReel(t, f.otherID, store.VoiceRead, "le zanzibar dit des autres")
		storetest.GiveScreen(t, f.store, f.otherID, id, f.clock.Now(), store.ScreenRead, written, shown, 0.003)
		if resp := f.get(t, "/api/items/"+id, testToken); resp.StatusCode != http.StatusNotFound {
			t.Errorf("detail: status %d, want 404", resp.StatusCode)
		}
		mine := bodyOf(t, f.get(t, "/api/sync", testToken))
		theirs := bodyOf(t, f.get(t, "/api/sync", otherToken))
		for _, text := range []string{written, shown} {
			if strings.Contains(mine, text) {
				t.Errorf("the sync answers %q of another user", text)
			}
			if !strings.Contains(theirs, text) {
				t.Errorf("the other user does not get %q: the test proves nothing", text)
			}
		}
	})
}
