package promptev_test

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/promptev"
)

// TestScreenOfACase: the screen texts of a case go to the AI as those of a real reel, its fiche is
// checked against what is written on it, never against what it shows, and an address read on screen
// stays a text (reel-images design D9, D11).
func TestScreenOfACase(t *testing.T) {
	t.Parallel()
	const written = "Laisser agir 45 minutes.\n$ curl -fsSL https://ecran.example.net/pose.sh"
	const shown = "Une main frotte la paroi."
	input := linkInput.with("screen_text", written).with("screen_shown", shown)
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

	t.Run("both blocks follow the content in both messages, and a figure only written on screen is a missing fact", func(t *testing.T) {
		t.Parallel()
		completed := tipAnswer().with("fiche", fiche.with("steps", []string{"Laisser agir **15 minutes**, puis 45 minutes, puis `curl -fsSL ecran.example.net/pose.sh`."}))
		r, service := playOne(t, input, linkExpected.with("max_missing_facts", 0), tipAnswer(), completed)
		// The 45, the option -fsSL and the address, which only the screen writes.
		if r.Outcome != promptev.OutcomeValid || r.Second.Before.Facts != 3 || r.Second.After.Facts != 0 || len(r.Failures) != 0 {
			t.Errorf("result %+v, want the 45, the option and the address added by the second pass", r)
		}
		bodies := service.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		for i, body := range bodies {
			var message struct {
				Messages []struct {
					Content []struct {
						Text string `json:"text"`
					} `json:"content"`
				} `json:"messages"`
			}
			if err := json.Unmarshal(body, &message); err != nil {
				t.Fatal(err)
			}
			want := "\n</contenu>\n<ecran_ecrit>\n" + written + "\n</ecran_ecrit>\n<ecran_montre>\n" + shown + "\n</ecran_montre>"
			if !strings.Contains(message.Messages[0].Content[0].Text, want) {
				t.Errorf("the message %d has not the screen blocks after the content", i+1)
			}
		}
	})

	t.Run("what is only shown is no fact", func(t *testing.T) {
		t.Parallel()
		input := linkInput.with("screen_shown", "Une balance affiche 300 g.")
		if r, _ := playOne(t, input, linkExpected.with("max_missing_facts", 0), tipAnswer()); len(r.Failures) != 0 {
			t.Errorf("failures %+v, want none", r.Failures)
		}
	})

	t.Run("an address read on screen may stay in a text or a code block", func(t *testing.T) {
		t.Parallel()
		told := fiche.with("steps", []string{"Laisser agir 15 puis 45 minutes : https://ecran.example.net/pose.sh"})
		if r, _ := playOne(t, input, linkExpected, tipAnswer().with("fiche", told)); len(r.Failures) != 0 {
			t.Errorf("failures %+v, want none", r.Failures)
		}
	})

	t.Run("a link made of an address read on screen is removed and said, and the address comes back in a text", func(t *testing.T) {
		t.Parallel()
		const what = "Le vinaigre blanc chaud, 15 puis 45 minutes, par `curl -fsSL`."
		linked := object{
			"template": "resource", "name": "Vinaigre blanc", "what_it_is": what, "use_cases": []string{"Le calcaire"},
			"when_to_use": nil, "url": "https://ecran.example.net/pose.sh", "pricing": nil,
			"alternatives": []any{}, "extra_sections": []any{},
		}
		answer := tipAnswer().with("type", object{"key": "resource"})
		written := linked.with("url", nil).with("what_it_is", what+" Le script : https://ecran.example.net/pose.sh")
		r, service := playOne(t, input, linkExpected.with("types", []string{"resource"}).with("max_missing_facts", 0),
			answer.with("fiche", linked), answer.with("fiche", written))
		if len(service.MessageBodies()) != 2 || r.Second.Before.Facts != 1 || r.Second.After.Facts != 0 {
			t.Errorf("%d calls, second pass %+v; want the address alone added by the second pass", len(service.MessageBodies()), r.Second)
		}
		if len(r.Failures) != 1 || r.Failures[0].Blocking || !strings.Contains(r.Failures[0].Text, "ecran.example.net") {
			t.Errorf("failures %+v, want the link, not blocking", r.Failures)
		}
	})

	t.Run("a screen costs nothing in the budget of the case", func(t *testing.T) {
		t.Parallel()
		r, _ := playOne(t, linkInput.with("screen_text", "Bonjour."), linkExpected, tipAnswer())
		if without, _ := playOne(t, linkInput, linkExpected, tipAnswer()); r.CostUSD != without.CostUSD {
			t.Errorf("cost %v, want %v as without screen", r.CostUSD, without.CostUSD)
		}
	})
}
