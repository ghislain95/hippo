package factcheck_test

import (
	"encoding/json"
	"fmt"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
)

// withText is the fiche raw with the search text the backend stores for it.
func withText(t *testing.T, raw string) factcheck.Fiche {
	t.Helper()
	text, err := analysis.SearchText(json.RawMessage(raw))
	if err != nil {
		t.Fatalf("SearchText(%s): %v", raw, err)
	}
	return factcheck.Fiche{JSON: json.RawMessage(raw), SearchText: text}
}

// jobs is the fiche of the tests, as a map whose members a test changes.
func jobs(changes map[string]string) string {
	members := map[string]string{
		"template":    `"tech_article"`,
		"tldr":        `"Une file de jobs dans PostgreSQL 17.2, avec un lot de 20."`,
		"key_changes": `["Le lot de 100 donne 9100 jobs par seconde."]`,
		"details": `[{"heading":"Schéma","body":"Le bail est locked_until.","code":[{"language":"sql",` +
			`"code":"SELECT id\nFROM jobs\nLIMIT 10","caption":null}]}]`,
		"versions": `[{"name":"PostgreSQL","version":"17.2"}]`,
		"pitfalls": `["Rendre chaque tâche idempotente.","Ne pas indexer le bail.","Surveiller le vacuum."]`,
		"links":    `[]`,
	}
	for key, value := range changes {
		members[key] = value
	}
	var b strings.Builder
	for _, key := range []string{"template", "tldr", "key_changes", "details", "versions", "pitfalls", "links"} {
		if members[key] != "" {
			fmt.Fprintf(&b, ",%q:%s", key, members[key])
		}
	}
	return "{" + b.String()[1:] + "}"
}

const jobsSource = "A queue in PostgreSQL 17.2. Each claim has a locked_until lease of five minutes.\n" +
	"Batch size 20: 7900 jobs per second\nBatch size 100: 9100 jobs per second\nBatch size 1: 640 jobs per second\n" +
	"SELECT id\nFROM jobs\nLIMIT 10\nUse --skip-locked and mode = fast."

func TestCompare(t *testing.T) {
	t.Parallel()
	jobsItem := factcheck.Item{Source: jobsSource, Title: "Une file de jobs", URL: "https://example.com/jobs?id=4"}
	const completed = `["Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900."]`
	for _, tc := range []struct {
		name    string
		changes map[string]string
		refusal factcheck.Refusal
		missing int
	}{
		{"a missing fact is added", map[string]string{"key_changes": completed}, factcheck.Accepted, 2},
		{"every missing fact is added, others reworded", map[string]string{
			"key_changes": `["9 100 jobs par seconde avec 100, 7 900 avec 20 et 640 avec 1.","Option --skip-locked."]`,
		}, factcheck.Accepted, 0},
		{"a number in words in the source is no invention", map[string]string{
			"key_changes": completed, "pitfalls": `["Rendre chaque tâche idempotente.","Ne pas indexer le bail.","Surveiller le vacuum.","Le bail dure 5 minutes."]`,
		}, factcheck.Accepted, 2},
		{"a setting of the source written another way is no invention", map[string]string{
			"key_changes": `["Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900 avec mode=fast."]`,
		}, factcheck.Accepted, 2},
		{
			"a longer code block that holds the first one",
			map[string]string{"key_changes": completed, "details": `[{"heading":"Schéma",` +
				`"body":"Le bail est locked_until.","code":[{"language":"sql","code":"-- lot\r\nSELECT id  \r\nFROM jobs\r\nLIMIT 10\r\n","caption":null}]}]`},
			factcheck.Accepted, 2,
		},

		{"another template", map[string]string{"key_changes": completed, "template": `"tutorial"`}, factcheck.OtherTemplate, 2},
		{
			"no missing fact added",
			map[string]string{"tldr": `"Une longue file de jobs dans PostgreSQL 17.2, avec un lot de 20."`},
			factcheck.NothingAdded, 3,
		},
		{
			"a fact lost",
			map[string]string{"key_changes": `["Le lot de 100 est plus rapide, celui de 20 donne 7900 jobs par seconde."]`},
			factcheck.FactLost, 3,
		},
		{"a code-like word lost", map[string]string{"key_changes": completed, "details": strings.Replace(
			`[{"heading":"Schéma","body":"Le bail est locked_until.","code":[{"language":"sql","code":"SELECT id\nFROM jobs\nLIMIT 10","caption":null}]}]`,
			"locked_until", "une colonne de la table", 1)}, factcheck.FactLost, 3},
		{
			"a figure invented",
			map[string]string{"key_changes": `["Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900, puis 8200."]`},
			factcheck.FactInvented, 2,
		},
		{
			"an option invented",
			map[string]string{"key_changes": `["Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900 avec --fast-mode."]`},
			factcheck.FactInvented, 2,
		},
		{"a setting with another value invented", map[string]string{
			"key_changes": `["Le lot de 100 donne 9100 jobs par seconde, celui de 20 en donne 7900 avec mode=slow."]`,
		}, factcheck.FactInvented, 2},
		{"an entry without figure dropped", map[string]string{
			"key_changes": completed,
			"pitfalls":    `["Rendre chaque tâche idempotente, et ne pas indexer le bail.","Surveiller le vacuum."]`,
		}, factcheck.ListShortened, 2},
		{"a list left out", map[string]string{"key_changes": completed, "pitfalls": ""}, factcheck.ListShortened, 2},
		{"a text emptied", map[string]string{"tldr": `" "`, "key_changes": completed, "links": `["17.2","PostgreSQL"]`}, factcheck.MemberEmptied, 2},
		{
			"a line of code dropped",
			map[string]string{"key_changes": completed, "details": `[{"heading":"Schéma",` +
				`"body":"Le bail est locked_until, et la limite de 10.","code":[{"language":"sql","code":"SELECT id\nFROM jobs","caption":null}]}]`},
			factcheck.CodeAltered, 2,
		},
		{
			"a line of code completed",
			map[string]string{"key_changes": completed, "details": `[{"heading":"Schéma",` +
				`"body":"Le bail est locked_until, et la limite de 10.","code":[{"language":"sql","code":"SELECT id\nFROM jobs\nLIMIT 100","caption":null}]}]`},
			factcheck.CodeAltered, 2,
		},
		{"a shorter text", map[string]string{"tldr": `"PostgreSQL 17.2"`, "key_changes": completed}, factcheck.TextShortened, 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got, err := factcheck.Compare(jobsItem, withText(t, jobs(nil)), withText(t, jobs(tc.changes)))
			if err != nil {
				t.Fatalf("Compare: %v", err)
			}
			if got.Refusal != tc.refusal || got.Missing != tc.missing {
				t.Errorf("Compare = %+v, want %q with %d missing", got, tc.refusal, tc.missing)
			}
		})
	}

	t.Run("the stored title holds its facts for both fiches", func(t *testing.T) {
		first := withText(t, `{"template":"note","idea":"Un pool.","key_points":[],"leads":[]}`)
		second := withText(t, `{"template":"note","idea":"Un pool de 35.","key_points":[],"leads":[]}`)
		got, err := factcheck.Compare(factcheck.Item{Source: "Le pool de 35 connexions pour 6 services", Title: "Pour 6 services"}, first, second)
		if err != nil || got.Refusal != factcheck.Accepted || got.Missing != 0 {
			t.Errorf("Compare = %+v, %v; want accepted with nothing missing", got, err)
		}
	})

	link := func(url string) string { return `[{"label":"Voir","url":"` + url + `"}]` }
	linked := jobsItem
	linked.Note = "voir notes.example.org/a"
	linked.Source += "\nRead (https://docs.example.org/Locks/), or wiki.example.org/queue."
	for _, tc := range []struct {
		name, links string
		refusal     factcheck.Refusal
	}{
		{"a link of the source", link("https://docs.example.org/Locks"), factcheck.Accepted},
		{"a link of the source, with another scheme", link("http://DOCS.example.org/Locks/"), factcheck.Accepted},
		{"a link the source writes without scheme", link("https://wiki.example.org/queue"), factcheck.Accepted},
		{"the link of the item", link("https://example.com/jobs?id=4"), factcheck.Accepted},
		{"the root of the site of the item", link("https://www.example.com/"), factcheck.Accepted},
		{"a link of the capture note", link("https://notes.example.org/a"), factcheck.Accepted},
		{"a link of the first fiche", link("https://first.example.org/a"), factcheck.Accepted},
		{"the link of the item without its tracking", link("https://example.com/jobs"), factcheck.LinkInvented}, // id is no tracking
		{"a link invented", link("https://docs.example.org/Locks/fast"), factcheck.LinkInvented},
		{"a link cut", link("https://wiki.example.org"), factcheck.LinkInvented},
		{"a link whose end only is known", link("https://evil-wiki.example.org/queue"), factcheck.LinkInvented},
		{"a link invented in a text", `[{"label":"Voir www.example.net.","url":"https://example.com/jobs?id=4"}]`, factcheck.LinkInvented},
	} {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			first := withText(t, jobs(map[string]string{"links": link("https://first.example.org/a")}))
			got, err := factcheck.Compare(linked, first, withText(t, jobs(map[string]string{"key_changes": completed, "links": tc.links})))
			if err != nil || got.Refusal != tc.refusal {
				t.Errorf("Compare = %+v, %v; want %q", got, err, tc.refusal)
			}
		})
	}

	t.Run("the link of the item without its tracking parameters is no invention", func(t *testing.T) {
		shared := jobsItem
		shared.URL = "https://example.com/jobs?utm_source=ios&igsh=abc"
		got, err := factcheck.Compare(shared, withText(t, jobs(nil)),
			withText(t, jobs(map[string]string{"key_changes": completed, "links": link("https://example.com/jobs")})))
		if err != nil || got.Refusal != factcheck.Accepted {
			t.Errorf("Compare = %+v, %v; want accepted", got, err)
		}
	})

	t.Run("a number of the fiche set to null is emptied", func(t *testing.T) {
		recipe := func(cook, tip string) factcheck.Fiche {
			return withText(t, `{"template":"recipe","servings":null,"prep_minutes":null,"cook_minutes":`+cook+
				`,"ingredients":[{"name":"courge","quantity":"1 kg"}],"steps":["Cuire 45 minutes."],"tips":["`+tip+`"]}`)
		}
		got, err := factcheck.Compare(factcheck.Item{Source: "1 kg, 45 minutes à 180 °C", Title: "Gratin"}, recipe("45", "Au four."), recipe("null", "Au four à 180 °C."))
		if err != nil || got.Refusal != factcheck.MemberEmptied {
			t.Errorf("Compare = %+v, %v; want %q", got, err, factcheck.MemberEmptied)
		}
	})

	t.Run("the fact lost in the noise of the page counts", func(t *testing.T) {
		first := withText(t, `{"template":"note","idea":"Noté 4/5.","key_points":[],"leads":[]}`)
		second := withText(t, `{"template":"note","idea":"Le soir, 35 euros.","key_points":[],"leads":[]}`)
		got, err := factcheck.Compare(factcheck.Item{Source: "Notre note : 4/5. Le soir, 35 euros."}, first, second)
		if err != nil || got.Refusal != factcheck.FactLost {
			t.Errorf("Compare = %+v, %v; want %q", got, err, factcheck.FactLost)
		}
	})

	t.Run("a fiche that cannot be read is an error that quotes nothing", func(t *testing.T) {
		good, bad := withText(t, jobs(nil)), factcheck.Fiche{JSON: json.RawMessage(`{"secret`)}
		for _, pair := range [][2]factcheck.Fiche{{good, bad}, {bad, good}} {
			if _, err := factcheck.Compare(jobsItem, pair[0], pair[1]); err == nil || strings.Contains(err.Error(), "secret") {
				t.Errorf("Compare error %v", err)
			}
		}
	})
}

// TestCompareEvalCase completes the fiche of case 05 with its three lost throughputs.
func TestCompareEvalCase(t *testing.T) {
	t.Parallel()
	c := loadCase(t, "05-postgres-queue-english")
	first := withText(t, string(c.fiche))
	const before = "Mesures sur PostgreSQL 17.2, 4 vCPU, 16 Go de mémoire, 16 workers, handlers vides."
	if !strings.Contains(string(c.fiche), before) {
		t.Fatal("the fixture changed")
	}
	second := withText(t, strings.Replace(string(c.fiche), before,
		before+" Lot de 1 : 640 jobs par seconde ; lot de 20 : 7 900 ; lot de 100 : 9 100.", 1))
	got, err := factcheck.Compare(factcheck.Item{Source: c.source, Title: c.title}, first, second)
	if err != nil || got.Refusal != factcheck.Accepted || got.Missing != 0 {
		t.Errorf("Compare = %+v, %v; want accepted with nothing missing", got, err)
	}
	if got, err = factcheck.Compare(factcheck.Item{Source: c.source, Title: c.title}, second, first); err != nil || got.Refusal != factcheck.NothingAdded || got.Missing != 3 {
		t.Errorf("Compare the other way = %+v, %v; want %q with 3 missing", got, err, factcheck.NothingAdded)
	}
}
