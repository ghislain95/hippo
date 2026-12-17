package newswriting_test

import (
	"net/http"
	"net/http/httptest"
	"net/netip"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// What the sites of the articles let the AI read, and what is sent of them (RG-112, RG-121, design
// D3), with the real reader of sites.

// wantSent checks which of words the requests to the AI hold: sent, and no other one of them.
func (e *env) wantSent(words []string, sent ...string) {
	e.t.Helper()
	received := e.ai.requests("")
	if len(received) == 0 {
		e.t.Fatalf("no request; logs:\n%s", e.logs)
	}
	for _, word := range words {
		held := slices.ContainsFunc(received, func(r request) bool { return strings.Contains(string(r.raw), word) })
		if want := slices.Contains(sent, word); held != want {
			e.t.Errorf("a request holds %q: %t, want %t", word, held, want)
		}
	}
}

// TestPublishers follows « Only what its publisher lets an AI read is sent ».
func TestPublishers(t *testing.T) {
	t.Parallel()

	t.Run("Nothing of a link-only source is sent", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, phare, octet, linkOnly(pixel))
		e.follow("Vélo à Lille", "Les pistes.")
		e.announce(octet, e.entry(compilateur, "", four))
		e.announce(linkOnly(pixel), e.entry("Une belette", "", four))
		const full, linked = "Zibeline : le barrage de Valdorme inquiète un ingénieur", "Loutre : un ingénieur ausculte le barrage à Valdorme"
		e.announce(marais, e.entry(full, "", "2026-12-16 02:00"))
		e.announce(phare, e.entry(linked, "", "2026-12-16 03:00"))
		made := e.today()
		e.wantSent([]string{"Zibeline", "Loutre", "Le Phare", "belette", "Pixel", `\"group\"`, "Vélo à Lille", compilateur}, "Zibeline", "Vélo à Lille", compilateur)
		for _, r := range e.ai.requests("") {
			if len(r.Articles) > 1 || len(r.Events) > 0 && len(r.Events[0].Articles) != 1 {
				t.Errorf("request %s, want one article, of the only source of its section that may be sent", r.user)
			}
		}
		wantStrings(t, "general news", titles(made, store.SectionGeneral), full+" | "+linked)
	})

	t.Run("A page a link-only source announced is not sent from another one", func(t *testing.T) {
		e := newEnv(t, "2026-12-06 05:00", octet, linkOnly(pixel))
		page := e.entry("Une loutre", "", "2026-12-06 04:00")
		e.announce(linkOnly(pixel), page)
		e.clock.Set(e.paris(fiveAM))
		page.Title, page.Summary, page.PublishedAt = "Une belette", "Une hermine.", e.paris(four)
		e.announce(octet, page, e.entry("Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "belette", "hermine", "zibeline"}, "zibeline")
	})

	t.Run("A site that refuses the AI this morning becomes link-only", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		refused := e.entryOn("refus.example.com/a", "Loutre : un ingénieur ausculte le barrage à Valdorme", "Une hermine.", "2026-12-16 02:00")
		e.web.refuseClaude("refus.example.com")
		e.announce(marais, refused)
		e.announce(dune, e.entry("Zibeline : le barrage de Valdorme inquiète un ingénieur", "", "2026-12-16 03:00"))
		made := e.today()
		e.wantSent([]string{"Zibeline", "Loutre", "hermine", "Le Marais"}, "Zibeline")
		if len(made.Stories) != 1 || len(made.Stories[0].Articles) != 2 || made.Stories[0].Articles[0].URL != refused.URL || made.Stories[0].Articles[0].Title != refused.Title {
			t.Errorf("edition %+v, want the refused article with its title and link", made)
		}
	})

	// Of edition-reading (news-keep): the edition keeps what it learnt of each article.
	t.Run("The articles the AI could not read are marked", func(t *testing.T) {
		e := newEnv(t, fiveAM, phare, marais, octet)
		e.web.refuseClaude("refus.example.com")
		e.announce(phare, e.entry("Zibeline : le barrage de Valdorme inquiète un ingénieur", "", "2026-12-16 02:00"))
		e.announce(marais, e.entryOn("refus.example.com/a", "Loutre : un ingénieur ausculte le barrage à Valdorme", "", "2026-12-16 03:00"))
		e.announce(octet, e.entry(compilateur, "", four))
		e.make()
		e.wantMarks(map[string]bool{"Le Phare": true, "Le Marais": true, "Octet": false})
	})

	t.Run("A refusal of one folder leaves the other pages", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.web.serve("site.example.com/robots.txt", "text/plain", "User-agent: *\nDisallow: /prive/\n")
		e.announce(octet, e.entryOn("site.example.com/prive/a", "Une loutre", "", four), e.entryOn("site.example.com/public/a", "Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "zibeline"}, "zibeline")
	})

	t.Run("A site without robots.txt refuses nothing", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.web.refuse("site.example.com/robots.txt", http.StatusNotFound)
		e.announce(octet, e.entryOn("site.example.com/a", "Une zibeline", "Une hermine.", four))
		e.today()
		e.wantSent([]string{"zibeline", "hermine"}, "zibeline", "hermine")
	})

	t.Run("A robots.txt that cannot be read counts as a refusal", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.robots = 300 * time.Millisecond
		e.restart()
		e.web.refuse("un.example.com/robots.txt", http.StatusForbidden)
		e.web.refuse("deux.example.com/robots.txt", http.StatusServiceUnavailable)
		e.web.handle("trois.example.com/robots.txt", func(_ http.ResponseWriter, r *http.Request) { <-r.Context().Done() })
		e.web.serve("quatre.example.com/robots.txt", "text/html", "<!DOCTYPE html><html><body>Accueil</body></html>")
		e.announce(octet,
			e.entryOn("un.example.com/a", "Une loutre", "", four), e.entryOn("deux.example.com/a", "Une hermine", "", four),
			e.entryOn("trois.example.com/a", "Une belette", "", four), e.entryOn("quatre.example.com/a", "Une martre", "", four),
			e.entryOn("cinq.example.com/a", "Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "hermine", "belette", "martre", "zibeline"}, "zibeline")
		if l := e.lines("news edition sites")[0]; l["hosts"] != 5.0 || l["unreadable"] != 4.0 || l["refused"] != 4.0 || l["articles_refused"] != 4.0 {
			t.Errorf("log line %v, want four sites of five unreadable", l)
		}
	})

	t.Run("A page announced by an aggregator follows its own site", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.web.serve("octet.example.com/robots.txt", "text/plain", "User-agent: *\nAllow: /\n")
		e.web.refuseClaude("refus.example.com")
		e.announce(octet, e.entryOn("refus.example.com/a", "Une loutre", "", four), e.entryOn("octet.example.com/a", "Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "zibeline"}, "zibeline")
	})

	t.Run("A local address is never contacted", func(t *testing.T) {
		var reached atomic.Int32
		box := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { reached.Add(1) }))
		t.Cleanup(box.Close)
		address := strings.TrimPrefix(box.URL, "http://")
		e := newEnv(t, fiveAM, octet)
		e.web.home["box.example.com"] = netip.MustParseAddrPort(address)
		e.web.redirect("detour.example.com/robots.txt", "box.example.com/robots.txt")
		e.announce(octet, e.entryOn(address+"/a", "Une loutre", "", four), e.entryOn("box.example.com/a", "Une hermine", "", four),
			e.entryOn("detour.example.com/a", "Une belette", "", four), e.entry("Une zibeline", "", four))
		e.today()
		e.wantSent([]string{"loutre", "hermine", "belette", "zibeline"}, "zibeline")
		if n := reached.Load(); n != 0 {
			t.Errorf("%d requests to the home network, want none", n)
		}
	})

	t.Run("each try asks the sites again: a refusal of yesterday does not hold", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.web.refuseClaude("site.example.com")
		e.announce(octet, e.entryOn("site.example.com/a", "Une loutre", "", four), e.entry("Une belette", "", four))
		e.today()
		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.web.refuse("site.example.com/robots.txt", http.StatusNotFound)
		e.announce(octet, e.entryOn("site.example.com/b", "Une zibeline", "", "2026-12-17 04:00"))
		e.today()
		e.wantSent([]string{"zibeline"}, "zibeline")
	})
}

// prose is the text of a page, long enough to be read whole, which starts with word.
func prose(word string) string {
	return word + strings.Repeat(" et encore une phrase du texte", 20) + "."
}

// TestPages follows « The text of a chosen tech article is read on its own site ».
func TestPages(t *testing.T) {
	t.Parallel()
	// chosen has the AI keep the article title alone.
	chosen := func(e *env, title string) {
		e.ai.on("sort tech", sorting(func(r request) []object { return []object{{"articles": r.ids(title), "topic": "java"}} }))
	}
	// written is the only article of the writing of the tech watch.
	written := func(t *testing.T, e *env) sent {
		t.Helper()
		received := e.ai.requests("write tech")
		if len(received) != 1 || len(received[0].Events) != 1 || len(received[0].Events[0].Articles) != 1 {
			t.Fatalf("writings %+v, want one of one article; logs:\n%s", received, e.logs)
		}
		return received[0].Events[0].Articles[0]
	}

	t.Run("The text of a chosen article is sent", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.announce(octet, e.entryOn("un.example.com/a", compilateur, "Un résumé.", four), e.entryOn("deux.example.com/a", noyau, "", four))
		e.web.article("un.example.com/a", prose("Zibeline"))
		e.web.article("deux.example.com/a", prose("Loutre"))
		chosen(e, compilateur)
		e.today()
		if a := written(t, e); !strings.HasPrefix(a.Text, "Zibeline et encore") || a.Title != compilateur || a.Summary != "Un résumé." {
			t.Errorf("article %+v, want its text", a)
		}
		asked := e.web.requests()
		if slices.Contains(asked, "deux.example.com/a") || !slices.Contains(asked, "un.example.com/a") {
			t.Errorf("pages asked %v, want the one of the chosen article alone", asked)
		}
	})

	t.Run("A page that cannot be read leaves the summaries", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.announce(octet, e.entryOn("un.example.com/a", compilateur, "Un résumé.", four))
		e.web.refuse("un.example.com/a", http.StatusForbidden)
		made := e.today()
		if a := written(t, e); a.Text != "" || a.Title != compilateur || a.Summary != "Un résumé." {
			t.Errorf("article %+v, want its title and summary alone", a)
		}
		wantStrings(t, "sentences", texts(made.Stories[0]), "Phrase rédigée.")
	})

	t.Run("A page that redirects to a site that refuses is not sent", func(t *testing.T) {
		e := newEnv(t, fiveAM, octet)
		e.announce(octet, e.entryOn("un.example.com/a", compilateur, "", four))
		e.web.redirect("un.example.com/a", "refus.example.com/b")
		e.web.refuseClaude("refus.example.com")
		e.web.article("refus.example.com/b", prose("Loutre"))
		e.today()
		if a := written(t, e); a.Text != "" {
			t.Errorf("text %.40q, want none", a.Text)
		}
		e.wantSent([]string{"Loutre"})
	})

	t.Run("the pages of the general news are not asked", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		for _, s := range e.sources {
			e.announce(s, e.entry(barrage, "", four))
		}
		e.today()
		for _, asked := range e.web.requests() {
			if !strings.HasSuffix(asked, "/robots.txt") {
				t.Errorf("the page %s was asked", asked)
			}
		}
	})
}
