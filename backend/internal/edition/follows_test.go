package edition_test

import (
	"context"
	"fmt"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/news-follow/specs (news-writing, news-following, news-edition,
// edition-reading) that the rules of the edition answer, with a fake AI and the real store (news-follow
// design D6 to D10). Every title, medium and link is fictional (ADR-0027).

// Fictional identifiers of follows, as an app chooses them.
const (
	followA = "01JFQ0F0110W00000000000001"
	followB = "01JFQ0F0110W00000000000002"
	followC = "01JFQ0F0110W00000000000003"
)

const seventeenth = "2026-12-17 05:00"

// stepStory is an event of the general news of name, of two articles of two media, with a title and
// the sentences the AI wrote; none when title is "".
func stepStory(name, title string, sentences ...string) store.EditionStory {
	var articles []store.EditionArticle
	for i, media := range []string{"Le Marais", "La Dune"} {
		url := fmt.Sprintf("https://suivi.example.org/%s-%d", name, i+1)
		articles = append(articles, store.EditionArticle{
			Source: "le-marais", Media: media, Title: fmt.Sprintf("Article %s %d", name, i+1), URL: url, NormalizedURL: url,
			PublishedAt: time.Date(2026, 12, 14, 3, 0, 0, 0, time.UTC),
		})
	}
	story := store.EditionStory{Section: store.SectionGeneral, Title: title, Importance: store.ImportanceNotable, Articles: articles}
	for _, text := range sentences {
		story.Sentences = append(story.Sentences, store.EditionSentence{Text: text, Sources: []int{1}})
	}
	return story
}

// edited saves an edition of date, made at 05:00 in Paris, of stories, and returns when it was made.
func (e *env) edited(date string, stories ...store.EditionStory) time.Time {
	e.t.Helper()
	madeAt := e.paris(date + " 05:00")
	storetest.AddEdition(e.t, e.st, e.userID, store.Edition{Date: date, MadeAt: madeAt, Stories: stories})
	return madeAt
}

// followAt has the owner follow, as id, the event at position of the general news of the edition of
// date made at madeAt.
func (e *env) followAt(id, date string, madeAt time.Time, position int) {
	e.t.Helper()
	origin := store.FollowOrigin{Date: date, MadeAt: madeAt, Section: store.SectionGeneral, Position: position}
	if _, made, err := e.st.FollowEvent(context.Background(), e.userID, id, origin); err != nil || !made {
		e.t.Fatalf("FollowEvent = %t, %v; want a new follow", made, err)
	}
}

// following has the owner follow, as ids, the written events of an edition of 15 December 2026, one
// for each id, the first one titled « Les dockers de Lorme bloquent le port ».
func (e *env) following(ids ...string) {
	e.t.Helper()
	var stories []store.EditionStory
	for i := range ids {
		stories = append(stories, stepStory(fmt.Sprint("origine", i), fmt.Sprintf("Les dockers de Lorme bloquent le port %d", i+1),
			fmt.Sprintf("Les dockers bloquent %d terminaux.", 9+i)))
	}
	stories[0].Title = "Les dockers de Lorme bloquent le port"
	madeAt := e.edited("2026-12-15", stories...)
	for i, id := range ids {
		e.followAt(id, "2026-12-15", madeAt, i+1)
	}
}

// heads are the follows of the owner, by their id.
func (e *env) heads() map[string]store.FollowHead {
	e.t.Helper()
	heads, err := e.st.Follows(context.Background(), e.userID)
	if err != nil {
		e.t.Fatal(err)
	}
	byID := map[string]store.FollowHead{}
	for _, h := range heads {
		byID[h.ID] = h
	}
	return byID
}

// thread is the follow id of the owner with its thread.
func (e *env) thread(id string) store.Follow {
	e.t.Helper()
	follow, err := e.st.Follow(context.Background(), e.userID, id)
	if err != nil {
		e.t.Fatal(err)
	}
	return follow
}

// reading is the edition of the day as the app reads it.
func (e *env) reading() edition.Reading {
	e.t.Helper()
	reading, err := e.readerAt(e.clock.Now()).Read(context.Background(), e.userID, e.clock.Now().Format(time.DateOnly))
	if err != nil {
		e.t.Fatalf("read the edition: %v; logs:\n%s", err, e.logs)
	}
	return reading
}

// titlesOf are the titles of the first article of each of stories.
func titlesOf(stories []edition.Story) (titles []string) {
	for _, s := range stories {
		titles = append(titles, s.Articles[0].Title)
	}
	return titles
}

// twoMedia has marais and dune announce the events n at fiveAM.
func (e *env) twoMedia(n ...int) {
	e.t.Helper()
	for _, s := range []store.FeedSource{marais, dune} {
		for _, event := range n {
			e.announce(s, fiveAM, e.entry(eventTitle(event), four))
		}
	}
}

// TestFollowedSorting follows « The sorting is told the last step of each followed event ».
func TestFollowedSorting(t *testing.T) {
	t.Parallel()

	t.Run("The written text of the last step is sent", func(t *testing.T) {
		e := newToldEnv(t, seventeenth, marais, dune, octet)
		e.following(followA, followB)
		storetest.AddStep(t, e.st, e.path, e.userID, followA, "2026-12-16", stepStory("seize", "Le port de Lorme rouvre", "Les terminaux rouvrent."))
		if _, err := e.st.ChangeFollow(t.Context(), e.userID, followB, true); err != nil {
			t.Fatal(err)
		}
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, seventeenth, e.entry(eventTitle(1), "2026-12-17 04:00"))
		}
		e.announce(octet, seventeenth, e.entry(eventTitle(2), "2026-12-17 04:00"))
		e.today()
		want := []edition.Followed{{ID: 1, Title: "Le port de Lorme rouvre", Sentences: []string{"Les terminaux rouvrent."}}}
		if len(e.writer.sorts) != 2 {
			t.Fatalf("%d sortings, want both", len(e.writer.sorts))
		}
		for _, req := range e.writer.sorts {
			if !reflect.DeepEqual(req.Followed, want) {
				t.Errorf("sorting of %s told %+v, want the step of 16 December alone, numbered 1", req.Section, req.Followed)
			}
		}
	})

	t.Run("A step without text sends the titles the AI may read", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		step := stepStory("titres", "")
		step.Sentences = nil
		third := step.Articles[1]
		third.Title, third.URL, third.NormalizedURL = "Les zibelineaccepte du port", "https://accepte.example.org/a", "https://accepte.example.org/a"
		// The first one is link-only: its title is the one the follow is shown with.
		step.Articles[0].Title, step.Articles[0].LinkOnly = "Les zibelinelien du port", true
		step.Articles[1].Title = "Les zibelinerefus du port"
		step.Articles = append(step.Articles, third)
		e.followAt(followA, "2026-12-15", e.edited("2026-12-15", step), 1)
		if got := e.heads()[followA].Title; got != "Les zibelinelien du port" {
			t.Fatalf("the follow is shown as %q, want the title of its link-only article", got)
		}
		e.sites.refused[step.Articles[1].URL] = true
		e.twoMedia(1)
		e.today()
		want := []edition.Followed{{ID: 1, Titles: []string{"Les zibelineaccepte du port"}}}
		if !reflect.DeepEqual(e.writer.sorts[0].Followed, want) {
			t.Errorf("followed %+v, want the title of the third article alone", e.writer.sorts[0].Followed)
		}
		sent := fmt.Sprintf("%+v %+v", e.writer.sorts, e.writer.writes)
		for _, word := range []string{"zibelinelien", "zibelinerefus"} {
			if strings.Contains(sent, word) {
				t.Errorf("a request holds %q", word)
			}
		}
		if slices.Contains(e.sites.asked, step.Articles[0].URL) || !slices.Contains(e.sites.asked, step.Articles[1].URL) {
			t.Errorf("sites asked for %v, want the page refused and not the link-only one", e.sites.asked)
		}
	})

	t.Run("a title whose site is now a link-only source of the user is not sent", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, phare)
		step := stepStory("hote", "")
		step.Sentences = nil
		// Not link-only when it was followed: the source of its site became so since.
		step.Articles[0].Title, step.Articles[0].URL = "Les zibelinephare du port", "https://le-phare.example.com/article"
		step.Articles[1].Title = "Les zibelineaccepte du port"
		e.followAt(followA, "2026-12-15", e.edited("2026-12-15", step), 1)
		e.twoMedia(1)
		e.today()
		want := []edition.Followed{{ID: 1, Titles: []string{"Les zibelineaccepte du port"}}}
		if !reflect.DeepEqual(e.writer.sorts[0].Followed, want) {
			t.Errorf("followed %+v, want the title of the other site alone", e.writer.sorts[0].Followed)
		}
		if slices.Contains(e.sites.asked, step.Articles[0].URL) {
			t.Errorf("sites asked for %v, want nothing of a link-only site", e.sites.asked)
		}
	})

	t.Run("A follow with nothing to send leaves the morning uncounted", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		written := stepStory("ecrit", "Le pont de Corval est fermé", "Le pont est fermé.")
		step := stepStory("refus", "")
		step.Sentences = nil
		step.Articles[0].LinkOnly = true
		madeAt := e.edited("2026-12-15", written, step)
		e.followAt(followA, "2026-12-15", madeAt, 1)
		e.followAt(followB, "2026-12-15", madeAt, 2)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 3)
		storetest.SetQuietMornings(t, e.path, e.userID, followB, 3)
		e.sites.refused[step.Articles[1].URL] = true
		e.twoMedia(1)
		e.today()
		if got := e.writer.sorts[0].Followed; len(got) != 1 || got[0].Title != "Le pont de Corval est fermé" {
			t.Errorf("followed %+v, want the written follow alone", got)
		}
		if heads := e.heads(); heads[followA].QuietMornings != 3 || heads[followB].QuietMornings != 3 {
			t.Errorf("follows %+v, want 3 quiet mornings each", heads)
		}
		if quiet := e.reading().FollowedQuiet; quiet != nil {
			t.Errorf("followed_quiet %v, want null", *quiet)
		}
		if l := e.logLines("news edition made"); len(l) != 1 || l[0]["followed"] != 1.0 || l[0]["quiet"] != 0.0 {
			t.Errorf("log lines %v, want one follow sent and none quiet", l)
		}
	})

	t.Run("A morning without any article to sort does not count", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 3)
		e.announce(marais, fiveAM) // read, without any article
		e.today()
		if len(e.writer.sorts) != 0 {
			t.Errorf("sortings %+v, want none", e.writer.sorts)
		}
		if got := e.heads()[followA].QuietMornings; got != 3 {
			t.Errorf("%d quiet mornings, want 3", got)
		}
		if quiet := e.reading().FollowedQuiet; quiet != nil {
			t.Errorf("followed_quiet %v, want null", *quiet)
		}
	})

	t.Run("a morning without any article to sort of a user without follows has nothing quiet", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.announce(marais, fiveAM)
		e.today()
		if quiet := e.reading().FollowedQuiet; quiet == nil || *quiet != 0 {
			t.Errorf("followed_quiet %v, want 0", quiet)
		}
	})

	t.Run("A follow continued by the general news is not told to the tech watch", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		e.following(followA, followB)
		e.twoMedia(1)
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four))
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1))}})
		e.today()
		general, tech := e.writer.sorts[0], e.writer.sorts[1]
		if len(general.Followed) != 2 {
			t.Fatalf("the general news are told %+v, want both follows", general.Followed)
		}
		second := general.Followed[1]
		second.ID = 1
		if !reflect.DeepEqual(tech.Followed, []edition.Followed{second}) {
			t.Errorf("the tech watch is told %+v, want the second follow alone, numbered 1", tech.Followed)
		}
		if told := tech.Told; len(told) == 0 || !reflect.DeepEqual(told[len(told)-1], store.ToldStory{Title: eventTitle(1)}) {
			t.Errorf("the tech watch is told %+v, want the headline of the next step", told)
		}
	})
}

// TestNextSteps follows « A next step enters on its own terms ».
func TestNextSteps(t *testing.T) {
	t.Parallel()

	// withFollow is an env that follows one event, and whose answers are scripted.
	withFollow := func(t *testing.T, sources ...store.FeedSource) *env {
		t.Helper()
		e := newToldEnv(t, fiveAM, sources...)
		e.following(followA)
		return e
	}
	wantSteps := func(t *testing.T, reading edition.Reading, titles ...string) {
		t.Helper()
		if got := titlesOf(reading.Followed); !slices.Equal(got, titles) {
			t.Errorf("next steps %q, want %q", got, titles)
		}
		for _, s := range reading.Followed {
			if s.Follow == nil || s.Follow.ID != followA {
				t.Errorf("next step %+v, want it to continue the follow", s)
			}
		}
	}

	t.Run("One medium is enough for a next step", func(t *testing.T) {
		e := withFollow(t, marais, dune)
		e.announce(marais, fiveAM, e.entry(eventTitle(1), four))
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("info", 1, eventTitle(1))}})
		e.today()
		reading := e.reading()
		wantSteps(t, reading, eventTitle(1))
		if len(reading.General) != 0 || reading.Followed[0].Importance != store.ImportanceInfo {
			t.Errorf("general news %+v and step %+v, want none and the step judged info", reading.General, reading.Followed)
		}
	})

	t.Run("A next step takes no place of its section", func(t *testing.T) {
		e := withFollow(t, marais, dune, crique)
		var a answer
		for n := range 10 {
			e.twoMedia(n)
			a.events = append(a.events, event("info", eventTitle(n)))
		}
		e.twoMedia(10)
		e.announce(crique, fiveAM, e.entry(eventTitle(10), four))
		a.events = append(a.events, stepOf("major", 1, eventTitle(10)))
		e.sorted(store.SectionGeneral, a)
		e.today()
		reading := e.reading()
		if len(reading.General) != 10 || slices.Contains(titlesOf(reading.General), eventTitle(10)) {
			t.Errorf("general news %q, want the ten events", titlesOf(reading.General))
		}
		wantSteps(t, reading, eventTitle(10))
	})

	t.Run("A next step of the tech watch takes no place of its topic", func(t *testing.T) {
		e := withFollow(t, octet)
		e.announce(octet, fiveAM, e.entry(eventTitle(1), four), e.entry(eventTitle(2), four), e.entry(eventTitle(3), four))
		e.sorted(store.SectionTech, answer{events: []named{stepOf("java", 1, eventTitle(1)), event("java", eventTitle(2)), event("java", eventTitle(3))}})
		e.today()
		reading := e.reading()
		if got := titlesOf(reading.Tech); !slices.Equal(got, []string{eventTitle(2), eventTitle(3)}) {
			t.Errorf("tech watch %q, want the two others", got)
		}
		wantSteps(t, reading, eventTitle(1))
		if topic := reading.Followed[0].Topic; topic != "Java et JVM" {
			t.Errorf("topic %q, want the one of the answer", topic)
		}
	})

	t.Run("A next step needs a new fact", func(t *testing.T) {
		e := withFollow(t, marais, dune)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1))}, aside: []string{eventTitle(1)}})
		e.today()
		reading := e.reading()
		wantSteps(t, reading)
		if len(reading.General) != 0 {
			t.Errorf("general news %q, want none", titlesOf(reading.General))
		}
	})

	t.Run("a next step all set aside leaves the place to the next event that names its follow", func(t *testing.T) {
		e := withFollow(t, marais, dune)
		e.twoMedia(1)
		e.announce(marais, fiveAM, e.entry(eventTitle(2), four))
		e.sorted(store.SectionGeneral, answer{
			events: []named{stepOf("notable", 1, eventTitle(1)), stepOf("info", 1, eventTitle(2))}, aside: []string{eventTitle(1)},
		})
		e.today()
		reading := e.reading()
		wantSteps(t, reading, eventTitle(2))
		if len(reading.General) != 0 {
			t.Errorf("general news %q, want none", titlesOf(reading.General))
		}
	})

	t.Run("Two events naming one follow give one next step", func(t *testing.T) {
		e := withFollow(t, marais, dune)
		e.twoMedia(1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1)), stepOf("notable", 1, eventTitle(2))}})
		e.today()
		reading := e.reading()
		wantSteps(t, reading, eventTitle(1))
		if got := titlesOf(reading.General); !slices.Equal(got, []string{eventTitle(2)}) {
			t.Errorf("general news %q, want the second event", got)
		}
	})

	t.Run("The general news continue a follow first", func(t *testing.T) {
		e := withFollow(t, marais, dune, octet)
		e.twoMedia(1)
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four))
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("info", 1, eventTitle(1))}})
		e.sorted(store.SectionTech, answer{events: []named{stepOf("java", 1, eventTitle(2))}})
		e.today()
		reading := e.reading()
		wantSteps(t, reading, eventTitle(1))
		if got := titlesOf(reading.Tech); !slices.Equal(got, []string{eventTitle(2)}) {
			t.Errorf("tech watch %q, want the other event", got)
		}
	})

	t.Run("An unknown follow is ignored", func(t *testing.T) {
		e := withFollow(t, marais, dune)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 9, eventTitle(1))}})
		e.today()
		reading := e.reading()
		wantSteps(t, reading)
		if got := titlesOf(reading.General); !slices.Equal(got, []string{eventTitle(1)}) || reading.General[0].Importance != "notable" {
			t.Errorf("general news %+v, want the event judged as any other", reading.General)
		}
	})
}

// TestStepWriting checks what the writing of a next step is given, and what is kept of its text
// (news-follow design D8).
func TestStepWriting(t *testing.T) {
	t.Parallel()

	t.Run("a next step is written after the other events, with its previous step", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA)
		e.twoMedia(1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1)), event("notable", eventTitle(2))}})
		e.today()
		events := e.writer.writes[0].Events
		previous := &edition.Followed{Title: "Les dockers de Lorme bloquent le port", Sentences: []string{"Les dockers bloquent 9 terminaux."}}
		if len(events) != 2 || events[0].Previous != nil || !reflect.DeepEqual(events[1].Previous, previous) ||
			events[1].Articles[0].Title != eventTitle(1) {
			t.Errorf("events written %+v, want the next step last, with its previous step", events)
		}
	})

	t.Run("the facts of a next step come before its disagreements, and an ordinary event has none", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA)
		e.twoMedia(1, 2)
		e.sorted(store.SectionGeneral, answer{events: []named{event("major", eventTitle(2)), stepOf("notable", 1, eventTitle(1))}})
		e.writer.write[store.SectionGeneral] = func(_ context.Context, req edition.WriteRequest) (texts []edition.Text, _ error) {
			for _, w := range req.Events {
				texts = append(texts, edition.Text{Event: w.ID, Title: "Un titre", Sentences: []edition.Sentence{
					{Text: "Un désaccord.", Sources: []int{w.Articles[0].ID, w.Articles[1].ID}, Disagreement: true},
					{Text: "Un fait.", Sources: []int{w.Articles[0].ID}},
				}})
			}
			return texts, nil
		}
		e.today()
		reading := e.reading()
		kinds := func(s edition.Story) (got []string) {
			for _, sentence := range s.Sentences {
				got = append(got, sentence.Text+" "+sentence.Kind)
			}
			return got
		}
		if got := kinds(reading.Followed[0]); !slices.Equal(got, []string{"Un fait. fact", "Un désaccord. disagreement"}) {
			t.Errorf("sentences of the next step %q, want the fact first", got)
		}
		if got := kinds(reading.General[0]); !slices.Equal(got, []string{"Un désaccord. fact", "Un fait. fact"}) {
			t.Errorf("sentences of the event %q, want two facts in their order", got)
		}
	})
}

// TestStepLength follows « An edition reads in six minutes at most » for the next steps.
func TestStepLength(t *testing.T) {
	t.Parallel()

	t.Run("The next steps are shortened last", func(t *testing.T) {
		// 12 events and 2 next steps of 3 sentences, each with a title of five words: 1,450 words.
		e := newToldEnv(t, fiveAM, marais, octet)
		e.following(followA, followB)
		var general, tech answer
		for n := range 6 {
			e.announce(marais, fiveAM, e.entry(eventTitle(n), four))
			e.announce(octet, fiveAM, e.entry(eventTitle(n+10), four))
			general.events = append(general.events, event("major", eventTitle(n)))
			tech.events = append(tech.events, event(storetest.FiveTopics[n%5].Key, eventTitle(n+10)))
		}
		e.announce(marais, fiveAM, e.entry(eventTitle(6), four))
		e.announce(octet, fiveAM, e.entry(eventTitle(16), four))
		general.events = append(general.events, stepOf("major", 1, eventTitle(6)))
		tech.events = append(tech.events, stepOf("java", 1, eventTitle(16))) // the second follow, the first in this request
		e.sorted(store.SectionGeneral, general)
		e.sorted(store.SectionTech, tech)
		for _, section := range []string{store.SectionGeneral, store.SectionTech} {
			e.writer.write[section] = func(_ context.Context, req edition.WriteRequest) (texts []edition.Text, _ error) {
				for i, w := range req.Events {
					last := 33
					if w.Previous == nil && i%2 == 1 {
						last = 32
					}
					text := edition.Text{Event: w.ID, Title: "Un titre de cinq mots", Sentences: []edition.Sentence{
						sentence(1, 33), sentence(2, 33), sentence(3, last),
					}}
					for j := range text.Sentences {
						text.Sentences[j].Sources = []int{w.Articles[0].ID}
					}
					texts = append(texts, text)
				}
				return texts, nil
			}
		}
		made := e.today()
		if n := wordsOf(made); n > 1380 || n < 1380-40 {
			t.Errorf("%d words, want just under 1,380", n)
		}
		steps := 0
		for _, s := range made.Stories {
			if s.Follow != 0 {
				steps++
				if len(s.Sentences) != 3 {
					t.Errorf("next step of %s with %d sentences, want its three", s.Section, len(s.Sentences))
				}
			}
		}
		if steps != 2 {
			t.Errorf("%d next steps, want 2", steps)
		}
	})
}

// TestThreads follows « A next step is added to its thread with the edition » and « A follow stops by
// itself after fourteen quiet mornings ».
func TestThreads(t *testing.T) {
	t.Parallel()

	// continued is an env of the morning of now, whose answer names the first follow on an event of two
	// media.
	continued := func(t *testing.T, now string) *env {
		t.Helper()
		e := newToldEnv(t, now, marais, dune)
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, now, e.entry(eventTitle(1), now[:11]+"04:00"))
		}
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1))}})
		return e
	}
	// quiet is an env of fiveAM with one follow of n quiet mornings and an event of two media that
	// continues nothing.
	quiet := func(t *testing.T, n int) *env {
		t.Helper()
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		e.following(followA)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, n)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{event("notable", eventTitle(1))}})
		return e
	}

	t.Run("A next step lengthens the thread", func(t *testing.T) {
		e := continued(t, seventeenth)
		e.followAt(followA, "2026-12-16", e.edited("2026-12-16", stepStory("seize", "Le port de Lorme est bloqué", "Le port est bloqué.")), 1)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 4)
		e.today()
		follow := e.thread(followA)
		var days []string
		for _, step := range follow.Thread {
			days = append(days, step.Date)
		}
		if !slices.Equal(days, []string{"2026-12-17", "2026-12-16"}) || follow.Title != "Titre rédigé" ||
			follow.LastStepOn != "2026-12-17" || follow.QuietMornings != 0 || follow.Steps != 2 {
			t.Errorf("follow %+v with steps of %v, want the step of 17 December first, its title, and no quiet morning", follow.FollowHead, days)
		}
		if got := follow.Thread[0].Story.Sentences; len(got) != 1 || got[0].Text != "Phrase rédigée." {
			t.Errorf("step %+v, want the text of that morning", follow.Thread[0])
		}
	})

	t.Run("A follow stopped while the edition is made keeps its step", func(t *testing.T) {
		e := continued(t, fiveAM)
		e.following(followA)
		answered := e.writer.sort[store.SectionGeneral]
		e.writer.sort[store.SectionGeneral] = func(ctx context.Context, req edition.SortRequest) (edition.Sorting, error) {
			if _, err := e.st.ChangeFollow(ctx, e.userID, followA, true); err != nil {
				t.Fatal(err)
			}
			return answered(ctx, req)
		}
		e.today()
		follow := e.thread(followA)
		if len(follow.Thread) != 2 || follow.Thread[0].Date != "2026-12-16" || follow.StoppedBy != store.StoppedByUser {
			t.Errorf("follow %+v of %d steps, want the step of that morning and still stopped by the user", follow.FollowHead, len(follow.Thread))
		}
	})

	t.Run("Fourteen quiet mornings stop a follow", func(t *testing.T) {
		e := quiet(t, 13)
		e.today()
		head := e.heads()[followA]
		if head.StoppedAt == nil || !head.StoppedAt.Equal(e.paris(fiveAM)) || head.StoppedBy != store.StoppedByQuiet || head.QuietMornings != 14 {
			t.Errorf("follow %+v, want it stopped by itself at the time the edition was made, after 14 quiet mornings", head)
		}
	})

	t.Run("A morning without the AI does not count", func(t *testing.T) {
		e := quiet(t, 13)
		for _, step := range []string{"sort", "write"} {
			for _, section := range []string{store.SectionGeneral, store.SectionTech} {
				e.failing(step, section, fmt.Errorf("refused: %w", edition.ErrNoText))
			}
		}
		e.today()
		if head := e.heads()[followA]; head.QuietMornings != 13 || head.StoppedAt != nil {
			t.Errorf("follow %+v, want 13 quiet mornings and active", head)
		}
	})

	t.Run("A sorting that failed does not count", func(t *testing.T) {
		e := quiet(t, 3)
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four))
		e.failing("sort", store.SectionTech, fmt.Errorf("2 unusable answers: %w", edition.ErrNoText))
		e.today()
		if got := e.heads()[followA].QuietMornings; got != 3 {
			t.Errorf("%d quiet mornings, want 3", got)
		}
	})

	t.Run("A day without edition does not count", func(t *testing.T) {
		const nineteenth = "2026-12-19 05:00"
		e := newToldEnv(t, nineteenth, marais, dune)
		e.followAt(followA, "2026-12-16", e.edited("2026-12-16", stepStory("seize", "Le port de Lorme est bloqué", "Le port est bloqué.")), 1)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 3)
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, nineteenth, e.entry(eventTitle(1), "2026-12-19 04:00"))
		}
		e.today()
		if got := e.heads()[followA].QuietMornings; got != 4 {
			t.Errorf("%d quiet mornings, want 4", got)
		}
	})

	t.Run("a follow stopped during the edition without a next step gains no quiet morning", func(t *testing.T) {
		e := quiet(t, 3)
		answered := e.writer.sort[store.SectionGeneral]
		e.writer.sort[store.SectionGeneral] = func(ctx context.Context, req edition.SortRequest) (edition.Sorting, error) {
			if _, err := e.st.ChangeFollow(ctx, e.userID, followA, true); err != nil {
				t.Fatal(err)
			}
			return answered(ctx, req)
		}
		e.today()
		if head := e.heads()[followA]; head.QuietMornings != 3 || head.StoppedBy != store.StoppedByUser {
			t.Errorf("follow %+v, want 3 quiet mornings and stopped by the user", head)
		}
		if quiet := e.reading().FollowedQuiet; quiet == nil || *quiet != 0 {
			t.Errorf("followed_quiet %v, want 0: the follow stopped is not counted", quiet)
		}
		if l := e.logLines("news edition made"); len(l) != 1 || l[0]["followed"] != 1.0 || l[0]["quiet"] != 0.0 {
			t.Errorf("log lines %v, want one follow sent and none quiet", l)
		}
	})

	t.Run("A follow made during the edition counts from the next one", func(t *testing.T) {
		e := quiet(t, 0)
		madeAt := e.edited("2026-12-14", stepStory("quatorze", "Un tunnel sous la Brune", "Le tunnel est percé."))
		answered := e.writer.sort[store.SectionGeneral]
		e.writer.sort[store.SectionGeneral] = func(ctx context.Context, req edition.SortRequest) (edition.Sorting, error) {
			e.followAt(followB, "2026-12-14", madeAt, 1)
			return answered(ctx, req)
		}
		e.today()
		if heads := e.heads(); heads[followB].QuietMornings != 0 || heads[followA].QuietMornings != 1 {
			t.Errorf("follows %+v, want no quiet morning for the one made during the edition", heads)
		}
		for _, req := range e.writer.sorts {
			if len(req.Followed) != 1 || req.Followed[0].Title != "Les dockers de Lorme bloquent le port" {
				t.Errorf("sorting told %+v, want the first follow alone", req.Followed)
			}
		}
	})

	t.Run("An edition saved again counts once", func(t *testing.T) {
		e := quiet(t, 3)
		allow := storetest.RefuseEditionQuietCount(t, e.path) // the last write of the save
		e.makeAt(fiveAM)
		if got := e.heads()[followA].QuietMornings; got != 3 || len(e.logLines("news edition failed")) != 1 {
			t.Fatalf("%d quiet mornings after a refused save, want 3; logs:\n%s", got, e.logs)
		}
		allow()
		e.makeAt("2026-12-16 05:15")
		if got := e.heads()[followA].QuietMornings; got != 4 {
			t.Errorf("%d quiet mornings, want 4", got)
		}
	})
}

// TestSavedFollows follows « An edition is saved whole or not at all » for the follows.
func TestSavedFollows(t *testing.T) {
	t.Parallel()

	t.Run("An edition that cannot be saved leaves the follows as they were", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA, followB)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 2)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 2, eventTitle(1))}})
		storetest.RefuseEditionSentenceWrites(t, e.path)
		e.makeAt(fiveAM)
		if made := e.editions(); len(made) != 1 { // the edition of 15 December
			t.Fatalf("editions %+v, want none of the day", made)
		}
		heads := e.heads()
		if heads[followA].QuietMornings != 2 {
			t.Errorf("first follow %+v, want 2 quiet mornings", heads[followA])
		}
		if second := e.thread(followB); len(second.Thread) != 1 || second.Title != "Les dockers de Lorme bloquent le port 2" {
			t.Errorf("second follow %+v of %d steps, want no new step and its title unchanged", second.FollowHead, len(second.Thread))
		}
	})

	t.Run("an edition refused at its last write leaves the follows as they were", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA, followB)
		storetest.SetQuietMornings(t, e.path, e.userID, followA, 13)
		storetest.SetQuietMornings(t, e.path, e.userID, followB, 5)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 2, eventTitle(1))}})
		allow := storetest.RefuseEditionQuietCount(t, e.path)
		e.makeAt(fiveAM)
		if made := e.editions(); len(made) != 1 || len(e.logLines("news edition failed")) != 1 {
			t.Fatalf("editions %+v, want none of the day and the failure logged", made)
		}
		heads := e.heads()
		if a := heads[followA]; a.QuietMornings != 13 || a.StoppedAt != nil {
			t.Errorf("calm follow %+v, want 13 quiet mornings and active", a)
		}
		second := e.thread(followB)
		if len(second.Thread) != 1 || second.Title != "Les dockers de Lorme bloquent le port 2" || second.QuietMornings != 5 || second.Steps != 1 {
			t.Errorf("continued follow %+v of %d steps, want it as it was", second.FollowHead, len(second.Thread))
		}
		if n := storetest.StepLinks(t, e.path, e.userID); n != 0 {
			t.Errorf("%d next steps linked, want none", n)
		}
		// Saved at the next try, the edition writes it all.
		allow()
		e.makeAt("2026-12-16 05:15")
		if heads := e.heads(); heads[followA].StoppedBy != store.StoppedByQuiet || heads[followB].Steps != 2 || heads[followB].QuietMornings != 0 {
			t.Errorf("follows %+v, want the first stopped by itself and the second continued", heads)
		}
		if n := storetest.StepLinks(t, e.path, e.userID); n != 1 {
			t.Errorf("%d next steps linked, want one", n)
		}
	})
}

// TestFollowedQuiet follows « An edition tells how many followed events had nothing new », as the
// reader gives it to the API.
func TestFollowedQuiet(t *testing.T) {
	t.Parallel()

	t.Run("A morning with the AI counts the quiet follows", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA, followB, followC)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 2, eventTitle(1))}})
		e.today()
		if quiet := e.reading().FollowedQuiet; quiet == nil || *quiet != 2 {
			t.Errorf("followed_quiet %v, want 2", quiet)
		}
	})

	t.Run("A morning without the AI says it could not look", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		e.following(followA, followB, followC)
		e.twoMedia(1)
		e.today()
		if reading := e.reading(); reading.FollowedQuiet != nil || len(reading.Followed) != 0 {
			t.Errorf("followed_quiet %v and next steps %+v, want null and none", reading.FollowedQuiet, reading.Followed)
		}
		if l := e.logLines("news edition made"); len(l) != 1 || l[0]["followed"] != 0.0 || l[0]["quiet"] != 0.0 {
			t.Errorf("log lines %v, want no follow sent", l)
		}
	})

	t.Run("An edition of a user without follows has nothing quiet", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		e.twoMedia(1)
		e.today()
		if quiet := e.reading().FollowedQuiet; quiet == nil || *quiet != 0 {
			t.Errorf("followed_quiet %v, want 0", quiet)
		}
	})
}

// TestFollowLogs follows « The logs of the edition hold no content » for the follows.
func TestFollowLogs(t *testing.T) {
	t.Parallel()

	t.Run("The log line counts the follows", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.following(followA, followB, followC)
		storetest.SetQuietMornings(t, e.path, e.userID, followB, 13)
		e.twoMedia(1)
		e.sorted(store.SectionGeneral, answer{events: []named{stepOf("notable", 1, eventTitle(1))}})
		e.today()
		lines := e.logLines("news edition made")
		if len(lines) != 1 {
			t.Fatalf("%d lines, want 1", len(lines))
		}
		for name, want := range map[string]float64{"followed": 3, "steps": 1, "quiet": 2, "stopped": 1, "general": 0} {
			if lines[0][name] != want {
				t.Errorf("line %v: %s = %v, want %v", lines[0], name, lines[0][name], want)
			}
		}
		for _, leak := range []string{"dockers", "Lorme", "terminaux", "suivi.example", "rédig", followA[:12]} {
			if strings.Contains(e.logs.String(), leak) {
				t.Errorf("the logs hold %q:\n%s", leak, e.logs)
			}
		}
	})
}

// TestKeepLikely follows « A request stays under its size limit » for the follows (news-follow design
// D12): what is kept first when a request is full. The real Writer measures it
// (internal/newswriting).
func TestKeepLikely(t *testing.T) {
	t.Parallel()

	t.Run("both sorting requests keep first the groups that match the last step of a follow", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune, octet)
		e.following(followA)
		e.twoMedia(1)
		e.announce(marais, fiveAM, e.entry("Port de Lorme : les dockers lèvent le blocage", "2026-12-15 06:00"))
		e.announce(octet, fiveAM, e.entry(eventTitle(2), four), e.entry("Lorme : les dockers du port en grève", "2026-12-15 06:00"))
		e.today()
		general, tech := e.writer.sorts[0], e.writer.sorts[1]
		if !slices.Equal(general.Keep, []int{1, 0}) {
			t.Errorf("general news kept in the order %v of %+v, want the likely group first", general.Keep, general.Groups)
		}
		if len(tech.Keep) != 2 || tech.Groups[tech.Keep[0]][0].Title != "Lorme : les dockers du port en grève" {
			t.Errorf("tech watch kept in the order %v of %+v, want the likely group first", tech.Keep, tech.Groups)
		}
	})

	t.Run("without any follow, the order of the general news is their own", func(t *testing.T) {
		e := newToldEnv(t, fiveAM, marais, dune)
		e.twoMedia(1)
		e.today()
		if keep := e.writer.sorts[0].Keep; keep != nil {
			t.Errorf("kept in the order %v, want none given", keep)
		}
	})
}
