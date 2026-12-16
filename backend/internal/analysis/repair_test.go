package analysis_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
)

// techInput is a valid input of a tech_article with fiche.
func techInput(categoryID int64, fiche string) input {
	return tipInput(categoryID).with("type", map[string]any{"key": "tech_article"}).with("fiche", json.RawMessage(fiche))
}

// techFiche is a valid tech_article fiche whose only section holds extra, a list of members
// that starts with a comma, and whose only code block holds codeExtra.
func techFiche(extra, codeExtra string) string {
	return `{"template":"tech_article","tldr":"Résumé.","key_changes":[],"details":[{"heading":"Partie","body":"Texte.",` +
		`"code":[{"language":"go","code":"x := 1"` + codeExtra + `}]` + extra + `}],"versions":[],"pitfalls":[],"links":[]}`
}

// The scenarios of « An unknown empty member is removed from a response » (haiku-5-5, design
// D5), played through a batch on a real database.
func TestUnknownEmptyMembers(t *testing.T) {
	t.Parallel()

	// analysed checks that the item id is analysed at its first attempt with the fiche want.
	analysed := func(t *testing.T, e *resultsEnv, id, want string) {
		t.Helper()
		it := e.item(t, e.userID, id)
		if it.Status != "analyzed" || it.Attempts != 0 {
			t.Fatalf("item is %s with %d attempts, want analyzed, 0", it.Status, it.Attempts)
		}
		if string(it.FicheJSON) != want {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, want)
		}
	}

	t.Run("A null unknown member does not reject the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"_":null`, ""))))
		analysed(t, e, ids[0], techFiche("", ""))
	})

	t.Run("Each empty value is removed at any depth", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := `{"extra":[],` + strings.TrimPrefix(techFiche(`,"more":{}`, `,"note":null`), "{")
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), fiche).with("comment", "")))
		analysed(t, e, ids[0], techFiche("", ""))
	})

	t.Run("An unknown member with a value rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		report := e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"remarque":"à vérifier"`, ""))))
		e.wantRejected(t, ids[0], 1)
		if report.Items[0].Reason != "schema" {
			t.Errorf("reason %q, want schema", report.Items[0].Reason)
		}
	})

	t.Run("An empty member of another type's fiche is removed", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := json.RawMessage(strings.TrimSuffix(string(tipFiche), "}") + `,"versions":[]}`)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("fiche", fiche)))
		analysed(t, e, ids[0], string(tipFiche))
	})

	t.Run("A known empty member is kept", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche("", ""))))
		if got := string(e.item(t, e.userID, ids[0]).FicheJSON); !strings.Contains(got, `"pitfalls":[]`) {
			t.Errorf("fiche %s, want its empty pitfalls", got)
		}
	})

	t.Run("A repeated empty member rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche(`,"_":null,"_":null`, ""))))
		e.wantRejected(t, ids[0], 1)
	})

	t.Run("An empty alternative of the category rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		dev := e.categoryID(t, e.userID, "Dev")
		e.apply(t, b, valid(t, ids[0], tipInput(dev).with("category", map[string]any{"id": dev, "proposed": nil})))
		e.wantRejected(t, ids[0], 1)
	})

	t.Run("The search text keeps the order of the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		fiche := json.RawMessage(`{"template":"generic","key_points":["point premier"],"_":null,"summary":"résumé second","sections":[]}`)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("type", event).with("fiche", fiche)))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" {
			t.Fatalf("item is %s, want analyzed", it.Status)
		}
		text, err := analysis.SearchText(it.FicheJSON)
		if err != nil || text != "point premier\nrésumé second" {
			t.Errorf("search text %q, %v; want the key points before the summary", text, err)
		}
	})
}

// The scenarios of « An empty string stands for an unknown value » (haiku-5-5, design D13).
func TestEmptyStringsOfAResponse(t *testing.T) {
	t.Parallel()

	t.Run("An empty string is stored as null", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], techInput(e.categoryID(t, e.userID, "Dev"), techFiche("", `,"caption":""`)).with("content_issue", "")))
		it := e.item(t, e.userID, ids[0])
		if it.Status != "analyzed" || it.ContentIssue != nil || string(it.FicheJSON) != techFiche("", `,"caption":null`) {
			t.Errorf("item %s, content issue %v, fiche %s; want analyzed, null, a null caption in its place", it.Status, it.ContentIssue, it.FicheJSON)
		}
		if strings.Contains(e.logs.String(), "removed_members") {
			t.Errorf("an empty string is counted as a removed member:\n%s", e.logs)
		}
	})

	t.Run("An empty string is not an address", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/a", nil, full)
		fiche := `{"template":"resource","name":"Outil","what_it_is":"Un outil.","use_cases":["Tester."],"when_to_use":"","url":"","pricing":"","alternatives":[]}`
		e.answer(valid(t, "", tipInput(e.categoryID(t, e.userID, "Dev")).with("type", map[string]any{"key": "resource"}).with("fiche", json.RawMessage(fiche))))
		it := e.mustAnalyze(t, id)
		if want := strings.ReplaceAll(fiche, `""`, "null"); it.Status != "analyzed" || string(it.FicheJSON) != want {
			t.Errorf("item %s, fiche %s\nwant analyzed, %s", it.Status, it.FicheJSON, want)
		}
		if strings.Contains(e.logs.String(), "removed_links") {
			t.Errorf("an empty string is counted as a removed link:\n%s", e.logs)
		}
	})

	t.Run("An empty string where the schema wants a text rejects the response", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.apply(t, b, valid(t, ids[0], tipInput(e.categoryID(t, e.userID, "Dev")).with("title", "")))
		e.wantRejected(t, ids[0], 1)
	})
}

// « Removed members are counted, not named » (haiku-5-5, design D5), in a batch and in an
// immediate analysis.
func TestRemovedMembersLogs(t *testing.T) {
	t.Parallel()
	withMember := func(t *testing.T, categoryID int64) input {
		return tipInput(categoryID).with("fiche", json.RawMessage(strings.TrimSuffix(string(tipFiche), "}")+`,"DISTINCTIVE":null}`))
	}
	wantCount := func(t *testing.T, e *env, msg string) {
		t.Helper()
		found := false
		for _, line := range e.logLines(t) {
			found = found || line["msg"] == msg && line["removed_members"] == float64(1)
		}
		if !found {
			t.Errorf("no line %q counts one removed member in:\n%s", msg, e.logs)
		}
		if strings.Contains(e.logs.String(), "DISTINCTIVE") {
			t.Errorf("a log line names the removed member:\n%s", e.logs)
		}
	}

	t.Run("Removed members are counted, not named", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], withMember(t, e.categoryID(t, e.userID, "Dev"))))
		e.followAll(t, e.cfg)
		e.wantStatus(t, e.userID, ids[0], "analyzed")
		wantCount(t, e.env, "analysis follow-up")
	})

	t.Run("a rejected response counts its removed members too", func(t *testing.T) {
		e := newResultsEnv(t)
		b, ids := e.submitted(t, 1)
		e.ended(b, valid(t, ids[0], withMember(t, e.categoryID(t, e.userID, "Dev")).without("title")))
		e.followAll(t, e.cfg)
		e.wantRejected(t, ids[0], 1)
		wantCount(t, e.env, "analysis follow-up")
	})

	t.Run("an immediate analysis counts them on its line", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.link(t, e.userID, "https://example.com/a", nil, full)
		answer := e.validTip(t, analysis.Usage{})
		answer.ToolCalls = []analysis.ToolCall{withMember(t, e.categoryID(t, e.userID, "Dev")).call(t)}
		e.answer(answer)
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" {
			t.Fatalf("item is %s, want analyzed", it.Status)
		}
		wantCount(t, e.env, "immediate analysis")
	})
}
