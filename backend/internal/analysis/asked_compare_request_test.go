package analysis_test

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The request of a comparison that a note asks for, and the reading of its answer, without a database
// (capture-note design D20, docs/prompt/compare/README.md). Every name, figure and text is invented.

// comparedTip is a fiche that says lines, one a line.
func comparedTip(t *testing.T, title string, lines ...string) store.ComparedFiche {
	t.Helper()
	fiche, err := json.Marshal(struct {
		Template string   `json:"template"`
		Tip      string   `json:"tip"`
		Steps    []string `json:"steps"`
	}{"tip", lines[0], lines[1:]})
	if err != nil {
		t.Fatal(err)
	}
	return store.ComparedFiche{Title: title, Fiche: fiche}
}

func compareRequest(t *testing.T) analysis.CompareRequest {
	t.Helper()
	compare, err := prompt.LoadCompare()
	if err != nil {
		t.Fatal(err)
	}
	r, ok, err := analysis.NewCompareRequest(testModel, compare,
		comparedTip(t, "Fictor 3.2", "Fictor compile les gros projets.", "Il coûte 12 € par mois.", "Il pèse 40 Mo.", "La doc est sur https://fictor.example/doc."),
		comparedTip(t, "Parlotte", "Parlotte discute avec les clients.", "Il coûte 8 € par mois.", "Il pèse 90 Mo.", "Sa licence libre rassure."))
	if err != nil || !ok {
		t.Fatalf("NewCompareRequest = %t, %v", ok, err)
	}
	return r
}

func TestCompareRequest(t *testing.T) {
	t.Parallel()

	t.Run("it holds the two fiches, each on its side, without address nor thinking", func(t *testing.T) {
		r := compareRequest(t)
		for _, member := range []string{"thinking", "output_config", "web_search", "fictor.example"} {
			if strings.Contains(string(r.Body), member) {
				t.Errorf("the body holds %q:\n%s", member, r.Body)
			}
		}
		var body struct {
			Model     string
			MaxTokens int `json:"max_tokens"`
			Messages  []struct{ Content []struct{ Text string } }
		}
		if err := json.Unmarshal(r.Body, &body); err != nil {
			t.Fatal(err)
		}
		const want = `{"ici":{"titre":"Fictor 3.2","texte":"Fictor compile les gros projets.\nIl coûte 12 € par mois.\nIl pèse 40 Mo.\nLa doc est sur …."},` +
			`"autre":{"titre":"Parlotte","texte":"Parlotte discute avec les clients.\nIl coûte 8 € par mois.\nIl pèse 90 Mo.\nSa licence libre rassure."}}`
		if got := body.Messages[0].Content[0].Text; got != want || body.Model != testModel || body.MaxTokens != 1000 {
			t.Errorf("message of %s, %d tokens:\n%s\nwant\n%s", body.Model, body.MaxTokens, got, want)
		}
	})

	t.Run("its highest cost holds an answer up to its cap", func(t *testing.T) {
		r, prices := compareRequest(t), analysis.Prices{InputPerMTok: 0.10, OutputPerMTok: 0.50}
		if highest := r.HighestCost(prices); highest < analysis.CallCost(analysis.Usage{Input: int64(len(r.Body) / 2), Output: 1000}, prices) || highest > 0.002 {
			t.Errorf("highest cost %v", highest)
		}
	})

	t.Run("neither side may be too long, nor out of its form", func(t *testing.T) {
		short, long := comparedTip(t, "Fictor", "court"), comparedTip(t, "Fictor", strings.Repeat("é", 16_000))
		broken := store.ComparedFiche{Title: "Fictor", Fiche: json.RawMessage(`{`)}
		for name, pair := range map[string][2]store.ComparedFiche{
			"the first": {long, short}, "the second": {short, long}, "a broken first": {broken, short}, "a broken second": {short, broken},
		} {
			if _, ok, err := analysis.NewCompareRequest(testModel, prompt.Compare{}, pair[0], pair[1]); ok || err != nil {
				t.Errorf("%s: ok %t, %v; want no request", name, ok, err)
			}
		}
	})
}

func TestCompareAnswer(t *testing.T) {
	t.Parallel()
	r := compareRequest(t)
	const long = "Fictor compile les gros projets "

	for _, tt := range []struct {
		name string
		row  [3]string
		want string // the class of what refuses it, "" for a row kept
	}{
		{"both sides", [3]string{"Prix", "12 € par mois", "8 € par mois"}, ""},
		{"a figure of the title", [3]string{"Version", "Fictor 3.2", ""}, ""},
		{"spaces around", [3]string{" Prix ", " 12 € par mois", "8 € par mois "}, ""},
		{"a side of 150 characters", [3]string{"Usage", strings.Repeat(long, 4) + strings.Repeat("é", 22), ""}, ""},
		{"no point", [3]string{" ", "12 € par mois", "8 € par mois"}, analysis.CompareForm},
		{"no side", [3]string{"Prix", "", " "}, analysis.CompareForm},
		{"a figure in the point", [3]string{"Prix 2026", "12 € par mois", ""}, analysis.CompareForm},
		{"a point of 41 characters", [3]string{strings.Repeat("é", 41), "12 € par mois", ""}, analysis.CompareForm},
		{"a point on two lines", [3]string{"Prix\nmensuel", "12 € par mois", ""}, analysis.CompareForm},
		{"a side of 151 characters", [3]string{"Usage", strings.Repeat(long, 4) + strings.Repeat("é", 23), ""}, analysis.CompareForm},
		{"a side on two lines", [3]string{"Prix", "12 €\npar mois", ""}, analysis.CompareForm},
		{"an address", [3]string{"Doc", "https://fictor.example/doc", ""}, analysis.CompareForm},
		{"formatting", [3]string{"Prix", "**12 €** par mois", ""}, analysis.CompareForm},
		{"a sign that does not show", [3]string{"Prix", "12\u200b € par mois", ""}, analysis.CompareForm},
		{"the figures of the other fiche", [3]string{"Prix", "8 € par mois", "12 € par mois"}, analysis.CompareInvented},
		{"a figure of neither", [3]string{"Prix", "12 € par mois", "7 € par mois"}, analysis.CompareInvented},
		{"the words of the other fiche", [3]string{"Licence", "licence libre", ""}, analysis.CompareElsewhere},
		{"the words of neither", [3]string{"Licence", "", "licence propriétaire fermée"}, analysis.CompareElsewhere},
		{"a verdict", [3]string{"Avis", "bien meilleur choix", ""}, analysis.CompareElsewhere},
	} {
		t.Run(tt.name, func(t *testing.T) {
			sure := [3]string{"Taille", "40 Mo", "90 Mo"}
			reading := r.Read(tableAnswer(t, true, tt.row, sure).Result)
			if tt.want == "" {
				if len(reading.Rows) != 2 || len(reading.Dropped) != 0 || reading.Rows[0].Aspect != strings.TrimSpace(tt.row[0]) || reading.Rows[0].Here != strings.TrimSpace(tt.row[1]) {
					t.Errorf("rows %+v, left out %+v; want both kept", reading.Rows, reading.Dropped)
				}
				return
			}
			if len(reading.Rows) != 1 || len(reading.Dropped) != 1 || reading.Dropped[0].Class != tt.want {
				t.Errorf("rows %+v, left out %+v; want the first left out as %s", reading.Rows, reading.Dropped, tt.want)
			}
		})
	}

	t.Run("a point is kept once, whatever its case and its accents, and five rows at most", func(t *testing.T) {
		var rows [][3]string
		for _, point := range []string{"Taille", "Prix", "TAILLE", "Prïx", "Usage", "Poids", "Place", "Disque"} {
			rows = append(rows, [3]string{point, "40 Mo", "90 Mo"})
		}
		reading := r.Read(tableAnswer(t, true, rows...).Result)
		var kept []string
		for _, row := range reading.Rows {
			kept = append(kept, row.Aspect)
		}
		if !slices.Equal(kept, []string{"Taille", "Prix", "Usage", "Poids", "Place"}) || len(reading.Dropped) != 2 {
			t.Errorf("kept %q, left out %+v", kept, reading.Dropped)
		}
	})

	t.Run("rows that each have one side are no comparison", func(t *testing.T) {
		reading := r.Read(tableAnswer(t, true, [3]string{"Taille", "40 Mo", ""}, [3]string{"Prix", "", "8 € par mois"}).Result)
		if len(reading.Rows) != 0 || len(reading.Alone) != 2 || reading.Unreadable {
			t.Errorf("reading %+v, want nothing kept and both told", reading)
		}
	})

	t.Run("two fiches that are not comparable give nothing", func(t *testing.T) {
		if reading := r.Read(tableAnswer(t, false, [3]string{"Taille", "40 Mo", "90 Mo"}).Result); len(reading.Rows) != 0 || reading.Unreadable {
			t.Errorf("reading %+v, want nothing", reading)
		}
	})

	row := `{"aspect":"Taille","here":"40 Mo","other":"90 Mo"}`
	call := func(name, input string) analysis.ToolCall {
		return analysis.ToolCall{Name: name, Input: json.RawMessage(input)}
	}
	good := call(prompt.CompareFiches, fmt.Sprintf(`{"comparable":true,"rows":[%s]}`, row))
	for name, answer := range map[string]analysis.Result{
		"no call":                 {StopReason: "end_turn"},
		"two calls":               {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{good, good}},
		"another tool":            {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{call(prompt.RelateFiches, string(good.Input))}},
		"cut by its cap":          {StopReason: "max_tokens", ToolCalls: []analysis.ToolCall{good}},
		"no comparable":           {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{call(prompt.CompareFiches, fmt.Sprintf(`{"rows":[%s]}`, row))}},
		"no rows":                 {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{call(prompt.CompareFiches, `{"comparable":true}`)}},
		"a row without a side":    {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{call(prompt.CompareFiches, fmt.Sprintf(`{"comparable":true,"rows":[%s,{"aspect":"Prix","here":"12 €"}]}`, row))}},
		"a side that is a number": {StopReason: "tool_use", ToolCalls: []analysis.ToolCall{call(prompt.CompareFiches, `{"comparable":true,"rows":[{"aspect":"Prix","here":12,"other":8}]}`)}},
	} {
		t.Run("an answer out of its form is lost: "+name, func(t *testing.T) {
			if reading := r.Read(answer); !reading.Unreadable || len(reading.Rows) != 0 {
				t.Errorf("reading %+v, want it unreadable", reading)
			}
		})
	}
	if reading := r.Read(analysis.Result{StopReason: "tool_use", ToolCalls: []analysis.ToolCall{good}}); len(reading.Rows) != 1 {
		t.Errorf("reading %+v, want the row: the forms above prove nothing", reading)
	}
}
