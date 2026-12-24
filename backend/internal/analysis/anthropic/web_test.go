package anthropic_test

import (
	"context"
	"io"
	"net/http"
	"reflect"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/anthropic"
)

// The answers to a web search (web-supplement design D8, D16): bodies in the shape of the documentation
// of the tool, their contents invented.

const (
	webThinking = `{"type":"thinking","thinking":"` + leak + `","signature":"c2ln"}`
	webUse      = `{"type":"server_tool_use","id":"srvtoolu_01","name":"web_search","input":{"query":"` + leak + `"},"caller":{"type":"direct"}}`
	webResults  = `{"type":"web_search_tool_result","tool_use_id":"srvtoolu_01","content":[{"type":"web_search_result",` +
		`"url":"https://orane.example/","title":"Orane","encrypted_content":"` + leak + `","page_age":"May 12, 2026"}],"caller":{"type":"direct"}}`
	webNoResult = `{"type":"web_search_tool_result","tool_use_id":"srvtoolu_01","content":[]}`
	webCited    = `{"type":"text","text":"La version 9.2 d'Orane est sortie le 12 mai 2026.","citations":[` +
		`{"type":"web_search_result_location","url":"https://www.orane.example/notes","title":"Notes d'Orane","encrypted_index":"` + leak + `","cited_text":"Orane 9.2, 12 mai 2026"},` +
		`{"type":"web_search_result_location","url":"https://tyl.example/orane","title":null,"encrypted_index":"x","cited_text":"Orane 9.2"}]}`
)

// webFailure is a search that failed: one object instead of a list.
func webFailure(code string) string {
	return `{"type":"web_search_tool_result","tool_use_id":"srvtoolu_01","content":{"type":"web_search_tool_result_error","error_code":"` + code + `"}}`
}

// webAnswer is a message whose content is blocks, billed for searches.
func webAnswer(searches string, blocks ...string) string {
	return `{"id":"msg_03","type":"message","role":"assistant","model":"claude-haiku-5-5","content":[` + strings.Join(blocks, ",") +
		`],"stop_reason":"end_turn","usage":{"input_tokens":15000,"output_tokens":1200` + searches + `}}`
}

func TestWebSearchAnswer(t *testing.T) {
	ctx := context.Background()
	read := func(t *testing.T, answer string) analysis.Result {
		t.Helper()
		s := newServer(t, func(w http.ResponseWriter, _ *http.Request) { _, _ = io.WriteString(w, answer) })
		got, err := send(ctx, t, newClient(t, s))
		if err != nil {
			t.Fatalf("Message: %v", err)
		}
		return got
	}
	const billed = `,"server_tool_use":{"web_search_requests":2,"web_fetch_requests":0}`

	t.Run("reads the text with its pages, and how many searches were billed", func(t *testing.T) {
		got := read(t, webAnswer(billed, webThinking, webUse, webResults, webCited, `{"type":"text","text":"\nOrane "}`,
			`{"type":"text","text":"est libre.","citations":null}`))
		want := []analysis.TextBlock{
			{Text: "La version 9.2 d'Orane est sortie le 12 mai 2026.", Citations: []analysis.Citation{
				{URL: "https://www.orane.example/notes", PageTitle: "Notes d'Orane", CitedText: "Orane 9.2, 12 mai 2026"},
				{URL: "https://tyl.example/orane", CitedText: "Orane 9.2"},
			}},
			{Text: "\nOrane "},
			{Text: "est libre."},
		}
		if !reflect.DeepEqual(got.Blocks, want) || got.SearchErrors != nil {
			t.Errorf("blocks = %+v, errors %v; want %+v", got.Blocks, got.SearchErrors, want)
		}
		if want := (analysis.Usage{Input: 15_000, Output: 1_200, WebSearches: 2}); got.Usage != want {
			t.Errorf("usage = %+v, want %+v", got.Usage, want)
		}
		if got.Text != "La version 9.2 d'Orane est sortie le 12 mai 2026.\nOrane est libre." || len(got.ToolCalls) != 0 {
			t.Errorf("text = %q, %d tool calls", got.Text, len(got.ToolCalls))
		}
	})

	t.Run("a text cut by a search does not go on after it", func(t *testing.T) {
		got := read(t, webAnswer(billed, `{"type":"text","text":"Je cherche."}`, webUse, webResults, webCited, webThinking, `{"type":"text","text":"Fin."}`))
		var apart []bool
		for _, block := range got.Blocks {
			apart = append(apart, block.Apart)
		}
		if !reflect.DeepEqual(apart, []bool{false, true, true}) {
			t.Errorf("apart = %v, want the last two", apart)
		}
	})

	t.Run("nothing of the searches nor of their results is kept", func(t *testing.T) {
		got := read(t, webAnswer(billed, webThinking, webUse, webResults, webCited))
		for _, block := range got.Blocks {
			for _, c := range block.Citations {
				if strings.Contains(block.Text+c.URL+c.PageTitle+c.CitedText, leak) {
					t.Errorf("the result holds the search: %+v", block)
				}
			}
		}
	})

	for _, tc := range []struct {
		name   string
		blocks []string
		want   []string
	}{
		{"a search that failed says why", []string{webUse, webFailure("unavailable")}, []string{"unavailable"}},
		{"each failure is told", []string{webFailure("too_many_requests"), webFailure("max_uses_exceeded")}, []string{"too_many_requests", "max_uses_exceeded"}},
		{"a list after a failure is an answer", []string{webFailure("unavailable"), webResults}, nil},
		{"an empty list is an answer", []string{webFailure("unavailable"), webNoResult}, nil},
		{"no search at all is no failure", []string{`{"type":"text","text":"RIEN"}`}, nil},
		{"a code that is no class is not repeated", []string{webFailure("Orane 9.2")}, []string{"other"}},
		{"a result of another shape is a failure", []string{`{"type":"web_search_tool_result","content":"` + leak + `"}`, `{"type":"web_search_tool_result"}`}, []string{"other", "other"}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if got := read(t, webAnswer("", tc.blocks...)); !reflect.DeepEqual(got.SearchErrors, tc.want) || got.Usage.WebSearches != 0 {
				t.Errorf("errors = %v, %d searches; want %v, none", got.SearchErrors, got.Usage.WebSearches, tc.want)
			}
		})
	}

	t.Run("a citation of another kind or shape is left out, the text stays", func(t *testing.T) {
		got := read(t, webAnswer("", `{"type":"text","text":"Un.","citations":[{"type":"char_location","cited_text":"x","document_index":0},{"type":"web_search_result_location","url":7},"x"]}`,
			`{"type":"text","text":"Deux.","citations":"x"}`))
		if want := []analysis.TextBlock{{Text: "Un."}, {Text: "Deux."}}; !reflect.DeepEqual(got.Blocks, want) {
			t.Errorf("blocks = %+v, want %+v", got.Blocks, want)
		}
	})

	t.Run("a line of a batch reads as before, whatever its citations", func(t *testing.T) {
		line := `{"custom_id":"01A","result":{"type":"succeeded","message":` +
			webAnswer("", `{"type":"text","text":"Un.","citations":"x"}`, `{"type":"tool_use","name":"classify_item","input":{}}`, webFailure("unavailable")) + "}}\n"
		got, err := anthropic.NewResultReader(io.NopCloser(strings.NewReader(line))).Next()
		if err != nil || got.Text != "" || got.Blocks != nil || got.SearchErrors != nil || len(got.ToolCalls) != 1 {
			t.Errorf("Next = %+v, %v; want the tool call alone", got, err)
		}
	})
}
