package news_test

import (
	"net/url"
	"os"
	"slices"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// TestDefaultCatalogue checks what the catalogue of the service promises (news-sources design D1, D2).
func TestDefaultCatalogue(t *testing.T) {
	t.Parallel()
	catalogue := news.DefaultCatalogue()
	topics := map[string]news.CatalogueTopic{}
	for _, topic := range catalogue.Topics {
		topics[topic.Key] = topic
	}

	t.Run("holds the 44 sources and 5 topics of the start, 61 other sources and 11 other topics", func(t *testing.T) {
		counts := map[string]int{}
		for _, s := range catalogue.Sources {
			counts[map[bool]string{true: "starting ", false: "other "}[s.Starting]+s.Section]++
		}
		for _, topic := range catalogue.Topics {
			counts[map[bool]string{true: "starting topics", false: "other topics"}[topic.Starting]]++
		}
		for what, want := range map[string]int{
			"starting general": 16, "starting tech": 28, "other tech": 61, "other general": 0, "starting topics": 5, "other topics": 11,
		} {
			if counts[what] != want {
				t.Errorf("%s: %d, want %d", what, counts[what], want)
			}
		}
	})

	t.Run("every source has a key and an address of its own, a name, a media, a site and a language", func(t *testing.T) {
		keys, addresses := map[string]bool{}, map[string]bool{}
		for _, s := range catalogue.Sources {
			u, err := url.Parse(s.URL)
			if err != nil || u.Scheme != "https" || u.Host == "" {
				t.Errorf("%s: address %q, want an https one", s.Key, s.URL)
			}
			if s.Key == "" || s.Name == "" || s.Media == "" || s.Site == "" || strings.ContainsAny(s.Site, "/: ") ||
				s.Language != "fr" && s.Language != "en" || keys[s.Key] || addresses[s.URL] {
				t.Errorf("source %+v: a fact is missing, or its key or address is taken", s)
			}
			if strings.HasPrefix(s.Key, "own-") { // the keys of the sources users add
				t.Errorf("source %s has a key of the sources added by users", s.Key)
			}
			keys[s.Key], addresses[s.URL] = true, true
			for _, never := range []string{"zonebourse", "jardin-eden"} {
				if strings.Contains(s.URL, never) {
					t.Errorf("%s is in the catalogue", never)
				}
			}
		}
	})

	t.Run("every topic has a key of its own, and a name and words within the limits of the table", func(t *testing.T) {
		if len(topics) != len(catalogue.Topics) {
			t.Errorf("%d keys for %d topics", len(topics), len(catalogue.Topics))
		}
		for _, topic := range catalogue.Topics {
			name, text := utf8.RuneCountInString(topic.Name), utf8.RuneCountInString(topic.Text)
			if topic.Key == "" || name < 1 || name > 40 || text < 1 || text > 500 {
				t.Errorf("topic %+v: a name of %d characters and words of %d, want 40 and 500 at most", topic, name, text)
			}
			if strings.HasPrefix(topic.Key, "theme-") { // the keys of the topics users create, in a request
				t.Errorf("topic %s has a key of the topics created by users", topic.Key)
			}
		}
	})

	t.Run("every source that is not general serves a topic, and a starting one a starting topic", func(t *testing.T) {
		used := map[string]int{}
		for _, s := range catalogue.Sources {
			if (s.Section == store.SectionTech) != (len(s.Topics) > 0) {
				t.Errorf("%s of %s is proposed for %v", s.Key, s.Section, s.Topics)
			}
			starting := false
			for _, key := range s.Topics {
				topic, known := topics[key]
				if !known {
					t.Errorf("%s is proposed for the unknown topic %q", s.Key, key)
				}
				starting = starting || topic.Starting
				used[key]++
			}
			if s.Section == store.SectionTech && s.Starting != starting {
				t.Errorf("%s: starting %t, with the topics %v", s.Key, s.Starting, s.Topics)
			}
		}
		for key := range topics {
			if used[key] < 4 {
				t.Errorf("the topic %s has %d sources, want 4 at least", key, used[key])
			}
		}
	})

	t.Run("the starting links are those of the design", func(t *testing.T) {
		got := map[string][]string{}
		for _, topic := range catalogue.Feeds().Topics {
			for _, key := range topic.Feeds {
				got[key] = append(got[key], topic.Key)
			}
		}
		for links, sources := range map[string]string{
			"java ai infra databases companies": "hacker-news",
			"java":                              "spring inside-java",
			"java ai":                           "infoq",
			"java ai databases":                 "developpez",
			"ai":                                "openai deepmind hugging-face simon-willison",
			"ai infra":                          "the-new-stack github-changelog",
			"ai companies":                      "next numerama mit-technology-review techcrunch",
			"infra":                             "kubernetes cncf docker linuxfr",
			"infra companies":                   "the-register",
			"infra databases companies":         "le-monde-informatique",
			"databases":                         "postgresql",
			"companies":                         "bfm-entreprises bbc-business the-quantum-insider maddyness ars-technica la-tribune",
		} {
			for source := range strings.FieldsSeq(sources) {
				if !slices.Equal(got[source], strings.Fields(links)) {
					t.Errorf("%s serves %v, want %s", source, got[source], links)
				}
				delete(got, source)
			}
		}
		if len(got) != 0 {
			t.Errorf("links that the design does not have: %v", got)
		}
	})

	t.Run("the sources of one publisher are one media", func(t *testing.T) {
		media, bySite := map[string]string{}, map[string]string{}
		for _, s := range catalogue.Sources {
			media[s.Key] = s.Media
			if other, seen := bySite[s.Site]; seen && other != s.Media {
				t.Errorf("the site %s is of the media %s and %s", s.Site, other, s.Media)
			}
			bySite[s.Site] = s.Media
		}
		for key, want := range map[string]string{
			"bfm-entreprises": "BFM", "bfm-economie": "BFM", "bbc-world": "BBC", "bbc-business": "BBC", "bbc-economy": "BBC",
			"apple-newsroom": "Apple", "apple-developer": "Apple",
		} {
			if media[key] != want {
				t.Errorf("%s is of the media %q, want %q", key, media[key], want)
			}
		}
	})

	t.Run("one source alone is not chosen at first: the one that sells advice", func(t *testing.T) {
		for _, s := range catalogue.Sources {
			if s.Unticked != (s.Key == "le-revenu") || s.Key == "le-revenu" && s.Note == "" {
				t.Errorf("source %+v", s)
			}
		}
	})

	// They are sent as they are: the README of the prompts is where they are read again.
	t.Run("the topics are those of the prompt contract", func(t *testing.T) {
		raw, err := os.ReadFile("../../../docs/prompt/edition/README.md")
		if err != nil {
			t.Fatal(err)
		}
		_, section, _ := strings.Cut(string(raw), "\n### Les seize thèmes\n")
		section, _, _ = strings.Cut(section, "\n## ")
		var documented []news.CatalogueTopic
		for line := range strings.Lines(section) {
			cells := strings.Split(strings.Trim(strings.TrimSpace(line), "|"), "|")
			if len(cells) != 3 {
				continue
			}
			for i := range cells {
				cells[i] = strings.TrimSpace(cells[i])
			}
			if key := strings.Trim(cells[0], "`"); key != "key" && !strings.HasPrefix(key, "-") {
				documented = append(documented, news.CatalogueTopic{Key: key, Name: cells[1], Text: cells[2], Starting: len(documented) < 5})
			}
		}
		if len(documented) != 16 {
			t.Fatalf("%d topics documented, want 16", len(documented))
		}
		for i, want := range documented {
			if i >= len(catalogue.Topics) || catalogue.Topics[i] != want {
				t.Errorf("topic %d, want the one documented %+v", i+1, want)
			}
		}
	})
}
