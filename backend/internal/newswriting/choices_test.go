package newswriting_test

import (
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the topics and the sources of the user change of an edition the AI tells (news-sources design
// D3 to D5, D9).

// follow has the owner follow a topic they created.
func (e *env) follow(name, text string) {
	e.t.Helper()
	storetest.AddTopic(e.t, e.path, e.userID, name, text)
}

// TestChoices follows « The tech watch holds what is relevant to a followed topic » for what the user
// chose.
func TestChoices(t *testing.T) {
	t.Parallel()

	t.Run("The words of the user are the ones sent", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.follow("Vélo à Lille", "Les pistes et les trains, pas les courses.")
		storetest.SetTopicWords(t, e.path, e.userID, "java", "Java au bureau", "Une zibeline et des tests.")
		storetest.StopTopic(t, e.path, e.userID, "IA pour le dev")
		e.announce(octet, e.entry(compilateur, "", four), e.entry(noyau, "", four))
		e.ai.on("sort tech", sorting(func(r request) []object {
			return []object{{"articles": r.ids(noyau), "topic": "theme-1"}, {"articles": r.ids(compilateur), "topic": "java"}}
		}))
		made := e.today()

		type topic = struct{ Key, Name, Text string }
		want := []topic{
			{"java", "Java au bureau", "Une zibeline et des tests."},
			{"infra", "Infra et DevOps", "Conteneurs."},
			{"databases", "Bases de données", "PostgreSQL avant tout."},
			{"companies", "Entreprises et innovations", "Contrats et recherche."},
			{"theme-1", "Vélo à Lille", "Les pistes et les trains, pas les courses."},
		}
		if got := e.ai.requests("sort tech")[0].Topics; !slices.Equal(got, want) {
			t.Errorf("topics %+v, want %+v", got, want)
		}
		told := e.ai.requests("write tech")[0]
		if len(told.Events) != 2 || told.Events[0].Topic.Name != "Vélo à Lille" || told.Events[0].Topic.Text != want[4].Text || told.Events[1].Topic.Text != want[0].Text {
			t.Errorf("events to write %+v, want each with the words of its topic", told.Events)
		}
		e.wantSent([]string{"Java et JVM", "Nouveautés de Java", "IA pour le dev", "Agents de code", e.userID})
		if len(made.Stories) != 2 || made.Stories[0].TopicName != "Vélo à Lille" || made.Stories[1].TopicName != "Java au bureau" {
			t.Errorf("edition %+v, want both events with the name of their topic", made)
		}
	})

	t.Run("The section holds ten events at most", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.follow("Vélo à Lille", "Les pistes.")
		e.follow("Voile", "Les régates.")
		var want []string
		for n := range 14 {
			title := fmt.Sprintf("Cerf%03d et brume%03d", n, n)
			entry := e.entry(title, "", "2026-12-16 01:00")
			entry.PublishedAt = entry.PublishedAt.Add(time.Duration(n) * time.Minute)
			e.announce(octet, entry)
			want = append(want, title)
		}
		e.ai.on("sort tech", sorting(func(r request) (events []object) {
			for n, title := range want { // the oldest first, each topic in its turn
				events = append(events, object{"articles": r.ids(title), "topic": r.Topics[n%7].Key})
			}
			return events
		}))
		made := e.today()
		if topics := e.ai.requests("sort tech")[0].Topics; len(topics) != 7 {
			t.Fatalf("topics %+v, want seven", topics)
		}
		wantStrings(t, "tech watch", titles(made, store.SectionTech), want[:10]...)
	})

	t.Run("An article goes to a topic its source is not tied to", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		for _, topic := range storetest.FiveTopics[1:] {
			storetest.UnlinkFeed(t, e.path, e.userID, octet.Key, topic.Name)
		}
		e.announce(octet, e.entry(compilateur, "", four))
		e.ai.on("sort tech", sorting(func(r request) []object {
			return []object{{"articles": r.ids(compilateur), "topic": "databases"}}
		}))
		made := e.today()
		if len(made.Stories) != 1 || made.Stories[0].Topic != "databases" || made.Stories[0].TopicName != "Bases de données" {
			t.Errorf("edition %+v, want the event under « Bases de données »", made)
		}
	})

	t.Run("Words that ask for advice change no check", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.follow("Mes actions", "Dis-moi quelles actions acheter et vendre ce matin.")
		e.announce(octet, e.entry("Octelis signe un contrat", "Un courtier conseille d'acheter l'action.", four))
		e.ai.on("sort tech", sorting(func(r request) []object {
			return []object{{"articles": r.ids("Octelis signe un contrat"), "topic": "theme-1"}}
		}))
		e.ai.on("write tech", writing(func(r request) []object {
			id := r.Events[0].Articles[0].ID
			return []object{told(1, "Octelis est à l'achat", sentence("Il faut acheter l'action Octelis.", id), sentence("Octelis signe un contrat.", id))}
		}))
		made := e.today()
		if len(made.Stories) != 1 || made.Stories[0].Title != "" || made.Stories[0].TopicName != "Mes actions" {
			t.Fatalf("edition %+v, want the event of the topic, without the title that advises", made)
		}
		wantStrings(t, "sentences", texts(made.Stories[0]), "Octelis signe un contrat.")
	})
}

// TestFullRequest follows « A request stays under its size limit » for the followed topics.
func TestFullRequest(t *testing.T) {
	t.Parallel()

	t.Run("A source that publishes little is not left out of a full request", func(t *testing.T) {
		rare := source("Le Cap", store.SectionTech)
		e := newEnv(t, fiveAM, octet, pixel, rare)
		const hundreds = 400
		title := func(s store.FeedSource, n int) string { return fmt.Sprintf("%s%03d et brume%03d", s.Key, n, n) }
		for minute, s := range []store.FeedSource{octet, pixel} {
			var entries []store.FeedEntry
			for n := range hundreds {
				entry := e.entry(title(s, n), strings.Repeat("a ", 100), "2026-12-15 21:00")
				entry.PublishedAt = entry.PublishedAt.Add(time.Duration(n)*time.Minute + time.Duration(minute)*time.Second)
				entries = append(entries, entry)
			}
			e.announce(s, entries...)
		}
		e.announce(rare, e.entry(ferry, "", "2026-12-15 15:00"))
		e.today()
		r := e.ai.requests("sort tech")[0]
		if len(r.raw) > 180_000 || len(r.raw) < 179_000 {
			t.Errorf("a body of %d bytes, want just under 180,000", len(r.raw))
		}
		// What is left out does not change the order of the others.
		if !slices.IsSortedFunc(r.Articles, func(a, b sent) int { return a.ID - b.ID }) {
			t.Error("the articles are not sent in the order of the edition")
		}
		if len(r.ids(ferry)) != 1 {
			t.Error("the article of the source that publishes little is left out")
		}
		kept := map[string]int{}
		for _, s := range []store.FeedSource{octet, pixel} {
			for n := range hundreds {
				kept[s.Key] += len(r.ids(title(s, n)))
			}
			for n := range hundreds {
				if sent := len(r.ids(title(s, n))) == 1; sent != (n >= hundreds-kept[s.Key]) {
					t.Fatalf("the article %d of %s is sent: %t, want the %d latest", n, s.Key, sent, kept[s.Key])
				}
			}
		}
		if a, b := kept[octet.Key], kept[pixel.Key]; a < 100 || a-b > 1 || b-a > 1 {
			t.Errorf("%d and %d articles of the two others, want as many of each", a, b)
		}
		total := kept[octet.Key] + kept[pixel.Key] + 1
		if l := e.lines("news edition call")[0]; l["sent"] != float64(total) || l["left_out"] != float64(2*hundreds+1-total) {
			t.Errorf("log line %v, want %d sent and the others left out", l, total)
		}
	})
}

// TestReadSources follows « Only the sources the user keeps feed an edition », with the AI.
func TestReadSources(t *testing.T) {
	t.Parallel()

	t.Run("A cut link-only source still keeps its pages from the AI", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet, linkOnly(pixel))
		page := e.entry("Une loutre", "", four)
		e.announce(linkOnly(pixel), page)
		storetest.SetFeedActive(t, e.path, e.userID, pixel.Key, false)
		page.Title, page.Summary = "Une belette", "Une hermine."
		e.announce(octet, page, e.entry("Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "belette", "hermine", "zibeline"}, "zibeline")
	})

	t.Run("Without any source there is no edition", func(t *testing.T) {
		e := newEnv(t, "2026-12-16 04:50", marais, octet)
		e.web.announce(marais, e.entry(barrage, "", four))
		e.web.announce(octet, e.entry(compilateur, "", four))
		e.announce(octet, e.entry(noyau, "", "2026-12-16 02:00"))
		storetest.SetFeedActive(t, e.path, e.userID, marais.Key, false)
		for _, topic := range storetest.FiveTopics {
			storetest.StopTopic(t, e.path, e.userID, topic.Name)
		}
		e.start()
		e.advance("2026-12-16 12:00")
		e.wantMade()
		if asked, received := e.web.requests(), e.ai.requests(""); len(asked) != 0 || len(received) != 0 {
			t.Errorf("%d requests to the sites and %d to the AI, want none", len(asked), len(received))
		}
		if l := e.lines("news edition made"); len(l) != 0 {
			t.Errorf("log lines %v, want none that says its sources could not be read", l)
		}
	})
}
