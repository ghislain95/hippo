package promptev_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// TestTranscriptOfACase: the transcript of a case goes to the AI as the one of a real reel, and its
// fiche is checked against it (reel-voice design D9, D11).
func TestTranscriptOfACase(t *testing.T) {
	t.Parallel()
	const spoken = "Laisser agir 45 minutes. Le plan est sur https://voix.example.net/plan"
	fiche := tipAnswer()["fiche"].(object)
	playOne := func(t *testing.T, input, expected object, answers ...object) (promptev.Result, *analysistest.Analyzer) {
		t.Helper()
		folder := t.TempDir()
		writeCase(t, folder, "01-reel", input, expected, nil)
		service := analysistest.New(nil)
		for _, answer := range answers {
			service.ScriptMessages(analysistest.Answered(answered(t, answer)))
		}
		return play(t, service, load(t, folder), nil).Results[0], service
	}

	t.Run("it follows the content in both messages, and a figure only said is a missing fact", func(t *testing.T) {
		t.Parallel()
		completed := tipAnswer().with("fiche", fiche.with("steps", []string{"Laisser agir **15 minutes**, puis 45 minutes."}))
		r, service := playOne(t, linkInput.with("transcript", spoken), linkExpected.with("max_missing_facts", 0), tipAnswer(), completed)
		if r.Outcome != promptev.OutcomeValid || r.Second.Before.Facts != 1 || r.Second.After.Facts != 0 || len(r.Failures) != 0 {
			t.Errorf("result %+v, want the 45 added by the second pass", r)
		}
		bodies := service.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		block, err := json.Marshal("\n</contenu>\n<transcription>\n" + spoken + "\n</transcription>")
		if err != nil {
			t.Fatal(err)
		}
		for i, body := range bodies {
			if text := strings.ReplaceAll(string(body), "<", `\u003c`); !strings.Contains(strings.ReplaceAll(text, ">", `\u003e`), strings.Trim(string(block), `"`)) {
				t.Errorf("the message %d has not the transcript after the content", i+1)
			}
		}
	})

	t.Run("a caption that was not read leaves the voice alone to check the fiche against", func(t *testing.T) {
		t.Parallel()
		input := linkInput.without("content").without("title").with("extraction", "fallback").with("transcript", "Le vinaigre blanc chaud. Laisser agir 15 minutes.")
		r, service := playOne(t, input, linkExpected.with("max_missing_facts", 0), tipAnswer())
		if r.Outcome != promptev.OutcomeValid || len(r.Failures) != 0 || len(r.UnknownFacts) != 0 {
			t.Errorf("result %+v, want no failure", r)
		}
		_, message, _ := strings.Cut(string(service.MessageBodies()[0]), "forme: link")
		if strings.Contains(message, "contenu>") || !strings.Contains(message, "Laisser agir 15 minutes") {
			t.Error("want the transcript without any content")
		}
	})

	t.Run("an address only said is an invented link", func(t *testing.T) {
		t.Parallel()
		told := fiche.with("steps", []string{"Laisser agir 15 puis 45 minutes : https://voix.example.net/plan"})
		r, _ := playOne(t, linkInput.with("transcript", spoken), linkExpected, tipAnswer().with("fiche", told))
		if len(r.Failures) != 1 || !r.Failures[0].Blocking || !strings.Contains(r.Failures[0].Text, "voix.example.net") {
			t.Errorf("failures %+v, want the address", r.Failures)
		}
	})

	t.Run("a transcript costs nothing in the budget of the case", func(t *testing.T) {
		t.Parallel()
		r, _ := playOne(t, linkInput.with("transcript", "Bonjour."), linkExpected, tipAnswer())
		if without, _ := playOne(t, linkInput, linkExpected, tipAnswer()); r.CostUSD != without.CostUSD {
			t.Errorf("cost %v, want %v as without transcript", r.CostUSD, without.CostUSD)
		}
	})
}
