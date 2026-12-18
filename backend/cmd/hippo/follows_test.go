package main

import (
	"context"
	"maps"
	"net/http"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The purge of the followed events (news-follow design D11), as the service runs it: at start-up
// and before the nightly backup, right after the old editions. Every title and link is fictional.

// Fictional identifiers of follows, chosen by an app.
const (
	oldFollowID   = "01JFQ0F0110W0000000000F031"
	youngFollowID = "01JFQ0F0110W0000000000F029"
)

// followWord is in every text of the events followed: a log that holds it holds content.
const followWord = "zibeline"

// followsAgo gives the owner of testToken, in the database at path, an edition made 40 days before
// now whose two events are followed, the first stopped 31 days before now, the second 29 days.
func followsAgo(t *testing.T, path string, now time.Time) (userID string) {
	t.Helper()
	clock := now.Add(-40 * day)
	st := storetest.OpenAt(t, path, func() time.Time { return clock })
	userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
	if err != nil {
		t.Fatal(err)
	}
	date := clock.Format(time.DateOnly)
	storetest.AddEdition(t, st, userID, store.Edition{Date: date, MadeAt: clock, Stories: []store.EditionStory{
		followedStory(store.SectionGeneral, clock), followedStory(store.SectionTech, clock),
	}})
	for id, stopped := range map[string]time.Duration{oldFollowID: 31 * day, youngFollowID: 29 * day} {
		section := store.SectionGeneral
		if id == youngFollowID {
			section = store.SectionTech
		}
		clock = now.Add(-40 * day)
		if _, _, err := st.FollowEvent(t.Context(), userID, id, store.FollowOrigin{Date: date, MadeAt: now.Add(-40 * day), Section: section, Position: 1}); err != nil {
			t.Fatal(err)
		}
		clock = now.Add(-stopped)
		if _, err := st.ChangeFollow(t.Context(), userID, id, true); err != nil {
			t.Fatal(err)
		}
	}
	return userID
}

// followedStory is an event of section, made at, with followWord in its title, its sentence, its
// media and its link.
func followedStory(section string, at time.Time) store.EditionStory {
	url := "https://example.com/" + followWord + "/" + section
	return store.EditionStory{
		Section: section, Title: "Évènement " + followWord,
		Articles:  []store.EditionArticle{{Source: "Octet", Media: "Média " + followWord, Title: "Titre " + followWord, URL: url, NormalizedURL: url, PublishedAt: at}},
		Sentences: []store.EditionSentence{{Text: "Phrase " + followWord + ".", Sources: []int{1}}},
	}
}

// wantNoFollowContent checks that the line of the purge of the follows counts count, at info, and
// that no log line holds a text or an identifier of a follow.
func wantNoFollowContent(t *testing.T, logs string, count int) {
	t.Helper()
	if entry := logEntry(t, logs, "purge follows"); entry["count"] != float64(count) || entry["level"] != "INFO" {
		t.Errorf("purge log line %v, want %d follows counted at info", entry, count)
	}
	for _, text := range []string{followWord, oldFollowID, youngFollowID} {
		if strings.Contains(logs, text) {
			t.Errorf("the logs hold %q", text)
		}
	}
}

func TestFollowPurge(t *testing.T) {
	t.Run("A stopped follow is deleted thirty days later, after its editions", func(t *testing.T) {
		t.Run("A follow stopped 31 days ago is deleted at start-up", func(t *testing.T) {
			env := serviceEnv(t)
			path := filepath.Join(env["DATA_DIR"], "hippo.db")
			userID := followsAgo(t, path, time.Now())
			_, logs := startServiceWithLogs(t, env)
			if got := storetest.Follows(t, path, userID); !maps.Equal(got, map[string]int{youngFollowID: 1}) {
				t.Errorf("follows %v, want the one stopped 29 days ago, with its step", got)
			}
			wantNoFollowContent(t, logs.String(), 1)
		})

		t.Run("The thread outlives its editions", func(t *testing.T) {
			env := serviceEnv(t)
			path := filepath.Join(env["DATA_DIR"], "hippo.db")
			now := time.Now()
			clock := now.Add(-31 * day)
			st := storetest.OpenAt(t, path, func() time.Time { return clock })
			userID, err := st.EnsureSingleUser(context.Background(), auth.HashToken(testToken))
			if err != nil {
				t.Fatal(err)
			}
			date := clock.Format(time.DateOnly)
			storetest.AddEdition(t, st, userID, store.Edition{Date: date, MadeAt: clock, Stories: []store.EditionStory{followedStory(store.SectionGeneral, clock)}})
			if _, _, err := st.FollowEvent(t.Context(), userID, youngFollowID, store.FollowOrigin{Date: date, MadeAt: clock, Section: store.SectionGeneral, Position: 1}); err != nil {
				t.Fatal(err)
			}
			_, logs := startServiceWithLogs(t, env)
			if editions := storetest.Editions(t, path, userID); len(editions) != 0 {
				t.Errorf("editions %+v, want the one of 31 days ago gone", editions)
			}
			status, body := askService(t, env, http.MethodGet, "/api/follows/"+youngFollowID)
			for _, text := range []string{"Évènement " + followWord, "Phrase " + followWord, "https://example.com/" + followWord + "/general", `"date":"` + date + `"`} {
				if status != http.StatusOK || !strings.Contains(body, text) {
					t.Errorf("status %d, body %s; want 200 with %q", status, body, text)
				}
			}
			wantNoFollowContent(t, logs.String(), 0)
		})
	})
}
