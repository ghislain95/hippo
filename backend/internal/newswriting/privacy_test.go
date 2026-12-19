package newswriting_test

import (
	"fmt"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What never leaves with an edition, nor enters a log line (RG-12, RG-90, RG-92, design D15, D16).

// TestItems follows « No item is ever sent ».
func TestItems(t *testing.T) {
	t.Parallel()

	// itemsOf gives the owner of e a private item and a public one, and returns the words of their own
	// that each part of them holds.
	itemsOf := func(t *testing.T, e *env) (words []string) {
		t.Helper()
		for _, private := range []bool{true, false} {
			// word is a word of its own for each part of the item.
			word := func(part string) string {
				w := fmt.Sprintf("zibeline%s%t", part, private)
				words = append(words, w)
				return w
			}
			url, note, content := "https://"+word("url")+".example.com/a", "Une "+word("note"), "Une page de "+word("contenu")
			item, _, err := e.st.CaptureItem(t.Context(), e.userID, store.NewItem{
				Kind: "link", Source: "share", Status: "queued", Title: "Une " + word("titre"), URL: &url, UserNote: &note, IsPrivate: private,
			}, nil)
			if err != nil {
				t.Fatal(err)
			}
			if ok, err := e.st.WriteExtraction(t.Context(), e.userID, item.ID, store.Extraction{Mode: "full", ContentText: &content}); err != nil || !ok {
				t.Fatalf("WriteExtraction = %v, %v", ok, err)
			}
			annotation := "Une " + word("annotation")
			storetest.SetAnnotations(t, e.path, e.userID, item.ID, &annotation)
			storetest.AddTagsCarriedBy(t, e.path, e.userID, []string{word("tag")}, item.ID)
		}
		return words
	}
	// wantNone checks that no request of e and no site holds words, nor the identifier of the follow,
	// and that every request holds sent, the last step of the follow.
	wantNone := func(t *testing.T, e *env, words []string, sent string) {
		t.Helper()
		received := e.ai.requests("")
		if len(received) != 4 || len(words) != 12 {
			t.Fatalf("%d requests and %d words, want 4 and 12; logs:\n%s", len(received), len(words), e.logs)
		}
		for _, r := range received {
			for _, word := range append(words, "zibeline", followID) {
				if strings.Contains(string(r.raw), word) {
					t.Errorf("the request to %s holds %q", r.step(), word)
				}
			}
			if r.step() == "sort general" && !strings.Contains(r.user, sent) {
				t.Errorf("the request to %s does not hold the follow: %.300s", r.step(), r.user)
			}
		}
		for _, asked := range e.web.requests() {
			if strings.Contains(asked, "zibeline") {
				t.Errorf("the site of an item was asked for %s", asked)
			}
		}
	}

	t.Run("An edition sends nothing of the items", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.follow("Vélo à Lille", "Les pistes.") // the topics of the user leave, and nothing else of theirs
		e.followed(lorme("Les dockers de Lorme bloquent le port", "Les dockers bloquent le port de Lorme."))
		words := itemsOf(t, e)
		e.today()
		wantNone(t, e, words, "Les dockers bloquent le port de Lorme.")
	})

	t.Run("Nothing of an item reaches a follow", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.followed(lorme("")) // a step without text: the titles of its articles leave
		words := itemsOf(t, e)
		e.today()
		wantNone(t, e, words, "Lorme, article 1")
	})

	t.Run("Nothing of an item reaches a dismissal", func(t *testing.T) {
		e := aDay(t, fiveAM)
		// A dismissed event without a title of its own: the titles of its articles leave. Its article
		// was kept as an item, then made private; another item is public.
		story := e.pastStory("", "Le port de Lorme ferme sa digue")
		page := story.Articles[0].URL
		e.dismissedFor(e.userID, "2026-12-15", story)
		var words []string
		for _, private := range []bool{true, false} {
			word := func(part string) string {
				w := fmt.Sprintf("hermine%s%t", part, private)
				words = append(words, w)
				return w
			}
			url := "http://autre.example.com/" + fmt.Sprint(private)
			if private {
				url = page
			}
			note, content := "Une "+word("note"), "Une page de "+word("contenu")
			item, _, err := e.st.CaptureItem(t.Context(), e.userID, store.NewItem{
				Kind: "link", Source: "share", Status: "queued", Title: "Une " + word("titre"), URL: &url, UserNote: &note, IsPrivate: private,
			}, nil)
			if err != nil {
				t.Fatal(err)
			}
			if ok, err := e.st.WriteExtraction(t.Context(), e.userID, item.ID, store.Extraction{Mode: "full", ContentText: &content}); err != nil || !ok {
				t.Fatalf("WriteExtraction = %v, %v", ok, err)
			}
			storetest.AddTagsCarriedBy(t, e.path, e.userID, []string{word("tag")}, item.ID)
		}
		e.today()
		received := e.ai.requests("")
		if len(received) != 4 || len(words) != 8 {
			t.Fatalf("%d requests and %d words, want 4 and 8; logs:\n%s", len(received), len(words), e.logs)
		}
		for _, r := range received {
			for _, word := range append(words, "hermine") {
				if strings.Contains(string(r.raw), word) {
					t.Errorf("the request to %s holds %q", r.step(), word)
				}
			}
			if strings.HasPrefix(r.step(), "sort") && !strings.Contains(r.user, "Le port de Lorme ferme sa digue") {
				t.Errorf("the request to %s does not hold the dismissed event: %.300s", r.step(), r.user)
			}
		}
	})
}

// TestUsers follows « Each user's edition is sent and counted apart ».
func TestUsers(t *testing.T) {
	t.Parallel()

	t.Run("Another user's articles and spend do not count", func(t *testing.T) {
		e := newEnv(t, fiveAM, marais, dune)
		otherID := e.user("other")
		for _, s := range e.sources {
			e.announce(s, e.entry(barrage, "", four))
			e.announceTo(otherID, s, e.entry(ferry, "Une zibeline.", four))
		}
		storetest.AddEditionCall(t, e.st, otherID, e.paris("2026-12-10 05:00"), 1.50)
		wantStrings(t, "sentences", texts(e.today().Stories[0]), "Phrase rédigée.")
		e.wantSent([]string{"Valdorme", "Aravelles", "zibeline"}, "Valdorme")
		others := storetest.Editions(t, e.path, otherID)
		if len(others) != 1 || len(others[0].Stories) != 1 || others[0].Stories[0].Articles[0].Title != ferry {
			t.Fatalf("editions of the other user %+v, want one with their event", others)
		}
		wantPlain(t, others[0].Stories[0])
		if mine, theirs := len(e.calls()), len(storetest.EditionCalls(t, e.path, otherID)); mine != 2 || theirs != 1 {
			t.Errorf("%d calls of the first user and %d of the second, want 2 and the former one", mine, theirs)
		}
	})
}

// TestLogs follows « The logs of the writing hold no content ».
func TestLogs(t *testing.T) {
	t.Parallel()

	t.Run("The log lines count and hold no content", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.web.refuseClaude("refus.example.com")
		e.announce(octet, e.entryOn("refus.example.com/a", noyau, "Il démarre.", four))
		e.ai.on("write general", writing(func(r request) []object {
			ids := r.ids(barrage, barrageToo)
			return []object{told(1, "Le barrage a 12 fissures", sentence("La paroi cède.", ids[0]), sentence("Elle a 12 fissures.", ids[1]))}
		}))
		e.ai.on("write tech", usualWith(8000, 700))
		e.today()

		type line = map[string]any
		common := line{"level": "INFO", "msg": "news edition call", "outcome": "ok", "status": 0.0, "error_type": "", "model": "claude-haiku-5-5", "left_out": 0.0, "duration": 0.0}
		removed := line{"removed_form": 0.0, "removed_source": 0.0, "removed_figure": 0.0, "removed_link": 0.0, "removed_forecast": 0.0, "removed_disagreement": 0.0, "removed_titles": 0.0}
		with := func(base line, more ...any) line {
			l := line{}
			for k, v := range base {
				l[k] = v
			}
			for i := 0; i < len(more); i += 2 {
				l[more[i].(string)] = more[i+1]
			}
			return l
		}
		prompts, err := prompt.Load()
		if err != nil {
			t.Fatal(err)
		}
		sorted := with(common, "prompt_version", float64(prompts.Sort.Version), "dismissed", 0.0, "close", 0.0)
		written := with(common, "prompt_version", float64(prompts.Write.Version))
		for k, v := range removed {
			written[k] = v
		}
		want := []line{
			with(sorted, "section", "general", "kind", "sort", "sent", 2.0, "input_tokens", 12_000.0, "output_tokens", 900.0, "cost_usd", 0.00165),
			with(sorted, "section", "tech", "kind", "sort", "sent", 1.0, "input_tokens", 12_000.0, "output_tokens", 900.0, "cost_usd", 0.00165),
			with(written, "section", "general", "kind", "write", "sent", 2.0, "input_tokens", 12_000.0, "output_tokens", 900.0, "cost_usd", 0.00165,
				"removed_figure", 1.0, "removed_titles", 1.0),
			with(written, "section", "tech", "kind", "write", "sent", 1.0, "input_tokens", 8000.0, "output_tokens", 700.0, "cost_usd", 0.00115),
		}
		got := e.lines("news edition call")
		if len(got) != len(want) {
			t.Fatalf("%d lines, want one for each request", len(got))
		}
		for i := range got {
			delete(got[i], "time")
			if cost, _ := got[i]["cost_usd"].(float64); near(cost, want[i]["cost_usd"].(float64)) {
				got[i]["cost_usd"] = want[i]["cost_usd"]
			}
			if fmt.Sprint(got[i]) != fmt.Sprint(want[i]) {
				t.Errorf("line %d\n%v, want\n%v", i, got[i], want[i])
			}
		}
		if l := e.lines("news edition sites"); len(l) != 1 || l[0]["hosts"] != 4.0 || l[0]["refused"] != 1.0 || l[0]["unreadable"] != 0.0 || l[0]["articles_refused"] != 1.0 {
			t.Errorf("log lines of the sites %v, want one site of four that refuses", l)
		}
		if l := e.lines("news edition made"); len(l) != 1 || l[0]["told"] != 2.0 {
			t.Errorf("log lines of the edition %v, want two events told", l)
		}
		for _, leak := range []string{
			"Valdorme", "barrage", "compilateur", "noyau", "démarre", "paroi", "fissure", "rédigé", "cède", "zibeline", // titles, summaries, sentences, thinking
			"example", "http", "127.0.0.1", // addresses and hosts
			"Marais", "marais", "Dune", "dune", "Octet", "octet", "java", "Java",
		} {
			if strings.Contains(e.logs.String(), leak) {
				t.Errorf("the logs hold %q:\n%s", leak, e.logs)
			}
		}
	})

	t.Run("no error of the AI nor of a site puts content in a log line", func(t *testing.T) {
		for what, answer := range map[string]reply{
			"refused": status(400, "invalid_request_error"), "silent": silence, "cut": cutReply, "not a message": body("<html>Une zibeline</html>"),
		} {
			e := aDay(t, "2026-12-16 08:00")
			e.web.refuse("site1.example.com/robots.txt", 503)
			e.ai.on("sort general", answer)
			e.ai.on("write tech", answer)
			e.today()
			for _, leak := range []string{"zibeline", "Valdorme", "compilateur", "example", "http:", "127.0.0.1"} {
				if strings.Contains(e.logs.String(), leak) {
					t.Errorf("%s: the logs hold %q:\n%s", what, leak, e.logs)
				}
			}
		}
	})
}
