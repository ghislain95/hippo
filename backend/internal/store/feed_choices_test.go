package store_test

import (
	"errors"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What a user changes of the topics and the sources (news-sources design D6 to D8). The scenarios of
// the delta news-choices run through the API (internal/httpapi/news_choices_test.go); here are two
// writers at once, the writes refused half-way, and the second user.

// aiOnly proposes the source « turing » for the topic ai alone.
var aiOnly = func() store.NewsRules {
	rules := storetest.NewsRules
	rules.Proposed = func(topic, feed string) bool { return topic == "ai" && feed == "turing" }
	return rules
}()

var turing = store.FeedSource{Key: "turing", Name: "Turing", Media: "Turing", Section: "tech", URL: "https://turing.example.com/feed", LinkOnly: true}

// choicesOf reads everything userID chose, to compare.
func choicesOf(t *testing.T, st *store.Store, userID string) store.NewsChoices {
	t.Helper()
	choices, err := st.NewsChoices(t.Context(), userID, feedTime, feedTime, feedTime)
	if err != nil {
		t.Fatal(err)
	}
	return choices
}

// manySources are n sources of section, numbered from 1.
func manySources(section string, n int) (sources []store.FeedSource) {
	for i := range n {
		key := fmt.Sprintf("%s-%d", section, i+1)
		sources = append(sources, store.FeedSource{Key: key, Name: key, Media: key, Section: section, URL: "https://" + key + ".example.com/feed"})
	}
	return sources
}

// atOnce runs write n times at the same time, and returns how many succeeded; every other one must
// fail with refusal.
func atOnce(t *testing.T, n int, refusal error, write func(i int) error) (done int) {
	t.Helper()
	var (
		wg sync.WaitGroup
		mu sync.Mutex
	)
	start := make(chan struct{})
	for i := range n {
		wg.Go(func() {
			<-start
			err := write(i)
			mu.Lock()
			defer mu.Unlock()
			switch {
			case err == nil:
				done++
			case !errors.Is(err, refusal):
				t.Errorf("write %d: %v, want %v", i, err, refusal)
			}
		})
	}
	close(start)
	wg.Wait()
	return done
}

func TestNewsChangesAtOnce(t *testing.T) {
	t.Parallel()
	t.Run("two topics of one name, and one proposal twice", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		names := []string{"Vélo à Lille", "velo a LILLE", "VÉLO  à Lille"}
		if done := atOnce(t, 6, store.ErrNameTaken, func(i int) error {
			_, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Name: names[i%3], Text: "Les pistes."}, aiOnly)
			return err
		}); done != 1 {
			t.Errorf("%d topics of one name, want 1", done)
		}
		if done := atOnce(t, 4, store.ErrAlreadyFollowed, func(i int) error {
			_, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Key: "java", Name: fmt.Sprint("Java ", i), Text: "Du Java."}, aiOnly)
			return err
		}); done != 1 {
			t.Errorf("%d topics of one key, want 1", done)
		}
	})

	t.Run("the last place of the topics", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		for i := range 19 {
			storetest.AddTopic(t, st, userID, fmt.Sprint("Thème ", i), "Un texte.")
		}
		if done := atOnce(t, 5, store.ErrNewsLimit, func(i int) error {
			_, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Name: fmt.Sprint("Autre ", i), Text: "Un texte."}, aiOnly)
			return err
		}); done != 1 {
			t.Errorf("%d topics more, want 1", done)
		}
	})

	t.Run("the last place of the sources, whatever makes one read", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		sources := append(manySources("general", 119), octet, turing)
		sources = append(sources, store.FeedSource{Key: "coupe", Name: "Coupé", Media: "Coupé", Section: "general", URL: "https://coupe.example.com/feed"})
		storetest.StartNews(t, st, userID, sources...)
		storetest.SetFeedActive(t, st, userID, "coupe", false)
		for _, key := range []string{"octet", "turing"} {
			storetest.UnlinkFeed(t, st, userID, key, "Java et JVM")
		}
		java, octetID, cut := storetest.TopicID(t, st, userID, "Java et JVM"), storetest.FeedID(t, st, userID, "octet"), storetest.FeedID(t, st, userID, "coupe")
		on := true
		if done := atOnce(t, 4, store.ErrNewsLimit, func(i int) error {
			switch i {
			case 0:
				return st.LinkFeed(t.Context(), userID, java, octetID, aiOnly)
			case 1:
				return st.ChangeFeed(t.Context(), userID, cut, store.FeedChange{Active: &on}, aiOnly)
			case 2:
				_, err := st.AddFeed(t.Context(), userID, store.NewFeed{FeedSource: phare}, aiOnly)
				return err
			default:
				_, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Key: "ai", Name: "IA", Text: "De l'IA.", Feeds: []store.FeedSource{turing}}, aiOnly)
				return err
			}
		}); done != 1 {
			t.Errorf("%d changes passed, want 1", done)
		}
		if feeds, err := st.ActiveFeeds(t.Context(), userID); err != nil || len(feeds) != 120 {
			t.Errorf("%d sources read, %v; want 120", len(feeds), err)
		}
	})

	t.Run("one address added twice, and given to two sources", func(t *testing.T) {
		st, _, userID, _ := newsStore(t)
		storetest.StartNews(t, st, userID, marais, phare, octet)
		forms := []string{"https://commun.example.com/feed", "https://Commun.example.com/feed/?utm_source=a", "https://commun.example.com/feed#haut"}
		if done := atOnce(t, 3, store.ErrAlreadyFollowed, func(i int) error {
			_, err := st.AddFeed(t.Context(), userID, store.NewFeed{FeedSource: store.FeedSource{
				Key: fmt.Sprint("own-", i), Name: "Commun", Media: "Commun", Section: "general", URL: forms[i],
			}}, aiOnly)
			return err
		}); done != 1 {
			t.Errorf("%d sources at one address, want 1", done)
		}
		ids := []int64{storetest.FeedID(t, st, userID, "le-marais"), storetest.FeedID(t, st, userID, "le-phare")}
		if done := atOnce(t, 2, store.ErrAlreadyFollowed, func(i int) error {
			return st.ChangeFeed(t.Context(), userID, ids[i], store.FeedChange{Address: &store.FeedAddress{URL: "https://autre.example.com/feed", Own: true}}, aiOnly)
		}); done != 1 {
			t.Errorf("%d sources moved to one address, want 1", done)
		}
	})
}

func TestNewsChangesRefused(t *testing.T) {
	t.Parallel()
	// start is a user with a general source, one of a topic, and a link-only one of the topic ai.
	start := func(t *testing.T) (st *store.Store, path, userID string) {
		t.Helper()
		st, path, userID, _ = newsStore(t)
		storetest.StartNews(t, st, userID, marais, octet)
		if _, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Key: "ai", Name: "IA pour le dev", Text: "De l'IA.", Feeds: []store.FeedSource{turing}}, aiOnly); err != nil {
			t.Fatal(err)
		}
		return st, path, userID
	}

	t.Run("a change refused half-way writes nothing", func(t *testing.T) {
		st, path, userID := start(t)
		java, ai := storetest.TopicID(t, st, userID, "Java et JVM"), storetest.TopicID(t, st, userID, "IA pour le dev")
		id := func(key string) int64 { return storetest.FeedID(t, st, userID, key) }
		pixel := store.FeedSource{Key: "pixel", Name: "Pixel", Media: "Pixel", Section: "tech", URL: "https://pixel.example.com/feed"}
		refusing := pixel
		refusing.Key, refusing.URL, refusing.LinkOnly = "own-refus", "https://refus.example.com/feed", true
		off := false
		follow := func(topic store.NewTopic) func() error {
			return func() error { _, err := st.FollowTopic(t.Context(), userID, topic, aiOnly); return err }
		}
		add := func(feed store.NewFeed) func() error {
			return func() error { _, err := st.AddFeed(t.Context(), userID, feed, aiOnly); return err }
		}
		change := func(key string, change store.FeedChange) func() error {
			return func() error { return st.ChangeFeed(t.Context(), userID, id(key), change, aiOnly) }
		}
		before, rows := choicesOf(t, st, userID), storetest.Feeds(t, path, userID)
		for name, c := range map[string]struct {
			do   func() error
			want error
		}{
			"a topic with a source unknown after one given": {follow(store.NewTopic{Name: "a", Text: "a", FeedIDs: []int64{id("octet"), 999}, Feeds: []store.FeedSource{pixel}}), store.ErrUnknownFeed},
			"a topic with a general source":                 {follow(store.NewTopic{Name: "a", Text: "a", FeedIDs: []int64{id("le-marais")}, Feeds: []store.FeedSource{pixel}}), store.ErrGeneralFeed},
			"a topic of the user with a link-only source":   {follow(store.NewTopic{Name: "a", Text: "a", FeedIDs: []int64{id("turing")}, Feeds: []store.FeedSource{pixel}}), store.ErrAIRefused},
			"a source with a topic unknown after another":   {add(store.NewFeed{FeedSource: pixel, TopicIDs: []int64{java, 999}}), store.ErrUnknownTopic},
			"a link-only source for a topic":                {add(store.NewFeed{FeedSource: refusing, TopicIDs: []int64{ai}}), store.ErrAIRefused},
			"a source whose redirect leads to one held":     {add(store.NewFeed{FeedSource: pixel, Also: []string{marais.URL + "/"}}), store.ErrAlreadyFollowed},
			"a key held at another address":                 {add(store.NewFeed{FeedSource: store.FeedSource{Key: "octet", Section: "general", URL: pixel.URL}}), store.ErrAlreadyFollowed},
			"a cut with an address refused": {
				change("octet", store.FeedChange{Active: &off, Address: &store.FeedAddress{URL: refusing.URL, LinkOnly: true, Own: true}}), store.ErrAIRefused,
			},
			"a cut with the address of another": {change("octet", store.FeedChange{Active: &off, Address: &store.FeedAddress{URL: marais.URL, Own: true}}), store.ErrAlreadyFollowed},
			"a link-only address of one's own for a source proposed here": {
				change("turing", store.FeedChange{Address: &store.FeedAddress{URL: refusing.URL, LinkOnly: true, Own: true}}), store.ErrAIRefused,
			},
		} {
			err := c.do()
			if !errors.Is(err, c.want) || strings.Contains(err.Error(), "example") {
				t.Errorf("%s: %v, want %v, without any address", name, err, c.want)
			}
			if after := choicesOf(t, st, userID); !reflect.DeepEqual(after, before) || !reflect.DeepEqual(storetest.Feeds(t, path, userID), rows) {
				t.Errorf("%s: the choices changed:\n%+v\n%+v", name, before, after)
			}
		}
	})

	t.Run("a link-only source keeps the address of the catalogue for the topics it is proposed for", func(t *testing.T) {
		st, _, userID := start(t)
		move := func() error {
			return st.ChangeFeed(t.Context(), userID, storetest.FeedID(t, st, userID, "turing"),
				store.FeedChange{Address: &store.FeedAddress{URL: "https://turing.example.com/nouveau", LinkOnly: true}}, aiOnly)
		}
		if err := move(); err != nil {
			t.Errorf("the address of the catalogue: %v, want it taken", err)
		}
	})

	t.Run("a source that becomes to read is asked at once, and one that was stays as it was", func(t *testing.T) {
		st, path, userID := start(t)
		for key, reason := range map[string]string{"octet": "status", "le-marais": ""} {
			id := storetest.FeedID(t, st, userID, key)
			if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{At: feedTime}); err != nil {
				t.Fatal(err)
			}
			if reason != "" {
				if err := st.SaveReadingFailure(t.Context(), userID, id, store.ReadingFailure{At: feedTime, Reason: reason}); err != nil {
					t.Fatal(err)
				}
			}
			storetest.SetFeedActive(t, st, userID, key, true) // it is on already: nothing changes
			if f := storetest.Feeds(t, path, userID)[key]; f.LastAttempt == nil {
				t.Errorf("%s: last attempt forgotten", key)
			}
			storetest.SetFeedActive(t, st, userID, key, false)
			storetest.SetFeedActive(t, st, userID, key, true)
		}
		feeds := storetest.Feeds(t, path, userID)
		if feeds["octet"].LastAttempt != nil || feeds["octet"].FailingSince == nil || feeds["le-marais"].LastAttempt != nil {
			t.Errorf("sources %+v, want both to ask at once, octet still failing", feeds)
		}
		// Read again, untied from its only topic, then tied to it, and twice rather than once.
		octetID := storetest.FeedID(t, st, userID, "octet")
		read := func() {
			t.Helper()
			if _, err := st.SaveReading(t.Context(), userID, octetID, store.FeedReading{At: feedTime}); err != nil {
				t.Fatal(err)
			}
		}
		read()
		storetest.UnlinkFeed(t, st, userID, "octet", "Java et JVM")
		storetest.SetFeedActive(t, st, userID, "octet", false)
		storetest.SetFeedActive(t, st, userID, "octet", true)
		if f := storetest.Feeds(t, path, userID)["octet"]; f.LastAttempt == nil {
			t.Error("last attempt forgotten for a source that no topic uses: nobody will ask it")
		}
		storetest.LinkFeed(t, st, userID, "octet", "Java et JVM")
		if f := storetest.Feeds(t, path, userID)["octet"]; f.LastAttempt != nil {
			t.Errorf("source %+v, want it to ask at once", f)
		}
		read()
		storetest.LinkFeed(t, st, userID, "octet", "Java et JVM")
		storetest.LinkFeed(t, st, userID, "octet", "IA pour le dev")
		if f := storetest.Feeds(t, path, userID)["octet"]; f.LastAttempt == nil {
			t.Error("last attempt forgotten for a source that was read already")
		}
	})

	t.Run("a reading asked before a retry is not saved", func(t *testing.T) {
		st, path, userID := start(t)
		id := storetest.FeedID(t, st, userID, "le-marais")
		if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{At: feedTime}); err != nil {
			t.Fatal(err)
		}
		asked, err := st.ActiveFeed(t.Context(), userID, id)
		if err != nil {
			t.Fatal(err)
		}
		if err := st.ForgetFailure(t.Context(), userID, id); err != nil {
			t.Fatal(err)
		}
		later := feedTime.Add(2 * time.Hour)
		if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{Asked: &asked, At: later, ETag: `"v1"`}); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("SaveReading: %v, want ErrNotFound", err)
		}
		if f := storetest.Feeds(t, path, userID)["le-marais"]; f.LastAttempt != nil || f.ETag != "" {
			t.Errorf("source %+v, want it still to ask at once, in full", f)
		}
		if asked, err = st.ActiveFeed(t.Context(), userID, id); err != nil {
			t.Fatal(err)
		}
		if _, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{Asked: &asked, At: later}); err != nil {
			t.Errorf("SaveReading of the source as it is: %v", err)
		}
	})

	t.Run("a reading of a former address is not saved", func(t *testing.T) {
		st, path, userID := start(t)
		id := storetest.FeedID(t, st, userID, "le-marais")
		storetest.SetOwnAddress(t, st, userID, "le-marais", "https://autre.example.com/feed")
		before := storetest.Feeds(t, path, userID)
		asked := store.Feed{URL: marais.URL}
		_, err := st.SaveReading(t.Context(), userID, id, store.FeedReading{Asked: &asked, At: feedTime, ETag: `"v1"`, Entries: []store.FeedEntry{article("a", "")}})
		failure := st.SaveReadingFailure(t.Context(), userID, id, store.ReadingFailure{Asked: &asked, At: feedTime, Reason: "status"})
		if !errors.Is(err, store.ErrNotFound) || !errors.Is(failure, store.ErrNotFound) {
			t.Errorf("SaveReading: %v, SaveReadingFailure: %v; want ErrNotFound", err, failure)
		}
		if !reflect.DeepEqual(storetest.Feeds(t, path, userID), before) || len(storetest.FeedEntries(t, path, userID)) != 0 {
			t.Error("something of the former address was kept")
		}
	})
}

// TestNewsChangesIsolateUsers checks that no change reaches the topics and sources of another user
// (RG-90).
func TestNewsChangesIsolateUsers(t *testing.T) {
	t.Parallel()
	st, path, userID, otherID := newsStore(t)
	for _, id := range []string{userID, otherID} {
		storetest.StartNews(t, st, id, marais, octet)
	}
	java, otherJava := storetest.TopicID(t, st, userID, "Java et JVM"), storetest.TopicID(t, st, otherID, "Java et JVM")
	octetID, otherOctet := storetest.FeedID(t, st, userID, "octet"), storetest.FeedID(t, st, otherID, "octet")
	before, own := choicesOf(t, st, otherID), choicesOf(t, st, userID)
	name, off := "Autre", false
	for what, c := range map[string]struct{ got, want error }{
		"UpdateTopic": {func() error {
			_, err := st.UpdateTopic(t.Context(), userID, otherJava, store.TopicEdit{Name: &name})
			return err
		}(), store.ErrNotFound},
		"UnfollowTopic":                  {st.UnfollowTopic(t.Context(), userID, otherJava), store.ErrNotFound},
		"LinkFeed, the other's topic":    {st.LinkFeed(t.Context(), userID, otherJava, octetID, aiOnly), store.ErrNotFound},
		"LinkFeed, the other's source":   {st.LinkFeed(t.Context(), userID, java, otherOctet, aiOnly), store.ErrNotFound},
		"LinkFeed, both the other's":     {st.LinkFeed(t.Context(), userID, otherJava, otherOctet, aiOnly), store.ErrNotFound},
		"UnlinkFeed, the other's source": {st.UnlinkFeed(t.Context(), userID, java, otherOctet), store.ErrNotFound},
		"UnlinkFeed, both the other's":   {st.UnlinkFeed(t.Context(), userID, otherJava, otherOctet), store.ErrNotFound},
		"ChangeFeed":                     {st.ChangeFeed(t.Context(), userID, otherOctet, store.FeedChange{Active: &off}, aiOnly), store.ErrNotFound},
		"ForgetFailure":                  {st.ForgetFailure(t.Context(), userID, otherOctet), store.ErrNotFound},
		"ChosenFeed":                     {func() error { _, err := st.ChosenFeed(t.Context(), userID, otherOctet, feedTime); return err }(), store.ErrNotFound},
		"FollowTopic": {func() error {
			_, err := st.FollowTopic(t.Context(), userID, store.NewTopic{Name: "a", Text: "a", FeedIDs: []int64{otherOctet}}, aiOnly)
			return err
		}(), store.ErrUnknownFeed},
		"AddFeed": {func() error {
			_, err := st.AddFeed(t.Context(), userID, store.NewFeed{FeedSource: turing, TopicIDs: []int64{otherJava}}, aiOnly)
			return err
		}(), store.ErrUnknownTopic},
	} {
		if !errors.Is(c.got, c.want) {
			t.Errorf("%s: %v, want %v", what, c.got, c.want)
		}
	}
	if after := choicesOf(t, st, otherID); !reflect.DeepEqual(after, before) {
		t.Errorf("the choices of the other user changed:\n%+v\n%+v", before, after)
	}
	if after := choicesOf(t, st, userID); !reflect.DeepEqual(after, own) {
		t.Errorf("the choices of the user changed:\n%+v\n%+v", own, after)
	}

	// What one user follows, names or holds is free for the other one, and counts for them alone.
	storetest.AddTopic(t, st, otherID, "Vélo à Lille", "Les pistes.")
	storetest.AddTopic(t, st, userID, "Vélo à Lille", "Les pistes.")
	storetest.AddOwnFeed(t, st, otherID, turing)
	storetest.AddOwnFeed(t, st, userID, turing)
	page := article("a", "")
	for _, id := range []string{userID, otherID} {
		save(t, st, path, id, "octet", store.FeedReading{At: feedTime, Entries: []store.FeedEntry{page}}, store.SavedReading{Added: 1})
	}
	storetest.AddEdition(t, st, otherID, store.Edition{Date: "2026-12-15", MadeAt: feedTime, Stories: []store.EditionStory{{
		Section: "tech", Articles: []store.EditionArticle{{Title: "a", URL: page.URL, NormalizedURL: page.NormalizedURL, PublishedAt: feedTime}},
	}}})
	for id, want := range map[string]int{userID: 0, otherID: 1} {
		feeds, err := st.ChosenFeeds(t.Context(), id, feedTime.Add(time.Hour))
		i := slices.IndexFunc(feeds, func(f store.ChosenFeed) bool { return f.Key == "octet" })
		if err != nil || i < 0 || feeds[i].Retained != want || feeds[i].LastWeek != 1 {
			t.Errorf("sources %+v, %v; want %d article retained of 1", feeds, err, want)
		}
	}
}

func TestStartWithAnAddressFollowed(t *testing.T) {
	t.Parallel()
	t.Run("a starting source at an address of the user is that source, for new topics", func(t *testing.T) {
		st, path, userID, _ := newsStore(t)
		// The reading was off: the user added by hand what the catalogue starts with, and cut it.
		mine := store.FeedSource{Key: "own-abcdefgh1234", Name: "Mon Octet", Media: "Octet", Section: "tech", URL: "https://OCTET.example.com/feed/?utm_source=a"}
		storetest.AddOwnFeed(t, st, userID, mine)
		storetest.SetFeedActive(t, st, userID, mine.Key, false)
		general := store.FeedSource{Key: "own-general12345", Name: "Pixel", Media: "Pixel", Section: "general", URL: "https://pixel.example.com/feed"}
		storetest.AddOwnFeed(t, st, userID, general)
		pixel := general
		pixel.Key, pixel.Section = "pixel", "tech"
		catalogue := storetest.CatalogueOf(nil, marais, octet, pixel)
		apply(t, st, userID, catalogue, store.AppliedCatalogue{Started: true, Topics: 1, Added: 1, Links: 1})
		feeds := storetest.Feeds(t, path, userID)
		if len(feeds) != 3 || feeds[mine.Key].URL != mine.URL || feeds[mine.Key].Active {
			t.Errorf("sources %+v, want le-marais given, and the two of the user as they were", feeds)
		}
		if links, want := storetest.FeedTopics(t, path, userID), map[string][]string{mine.Key: {"java"}}; !reflect.DeepEqual(links, want) {
			t.Errorf("links %v, want %v: a source the user put in the general news serves none", links, want)
		}
		apply(t, st, userID, catalogue, store.AppliedCatalogue{})
	})
}
