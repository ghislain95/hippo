package newswriting_test

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"testing"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/newswriting/prompt"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The same answers through the checks in Go and through the JSON schemas the AI is given (design
// D5): what a schema accepts is read whole; what Go refuses, the schema refuses too. In between, Go
// is the more tolerant of the two, and keeps what can be used.

// compiled is the schema of the tool name, as the contract writes it: the one sent says its bounds in
// words (schema.Wire).
func compiled(t *testing.T, name string) *jsonschema.Schema {
	t.Helper()
	prompts, err := prompt.Load()
	if err != nil {
		t.Fatal(err)
	}
	doc, err := jsonschema.UnmarshalJSON(strings.NewReader(string(prompts.Tools[name].Contract)))
	if err != nil {
		t.Fatal(err)
	}
	compiler := jsonschema.NewCompiler()
	compiler.DefaultDraft(jsonschema.Draft2020)
	if err := compiler.AddResource("tool.json", doc); err != nil {
		t.Fatal(err)
	}
	schema, err := compiler.Compile("tool.json")
	if err != nil {
		t.Fatal(err)
	}
	return schema
}

// accepts tells whether schema accepts the answer raw.
func accepts(t *testing.T, schema *jsonschema.Schema, raw string) bool {
	t.Helper()
	doc, err := jsonschema.UnmarshalJSON(strings.NewReader(raw))
	if err != nil {
		t.Fatalf("answer %s: %v", raw, err)
	}
	return schema.Validate(doc) == nil
}

// wantForm checks that an unusable answer, asked twice, gave edition.ErrNoText, and that any other
// one was asked once and read.
func wantForm(t *testing.T, e *env, step string, usable bool, err error) {
	t.Helper()
	asked, outcome := 1, "ok"
	if !usable {
		asked, outcome = 2, "invalid"
	}
	if usable != (err == nil) || !usable && !errors.Is(err, edition.ErrNoText) {
		t.Errorf("error %v, want it usable: %t", err, usable)
	}
	if n := len(e.ai.requests(step)); n != asked {
		t.Errorf("%d requests, want %d", n, asked)
	}
	for _, l := range e.lines("news edition call") {
		if l["outcome"] != outcome {
			t.Errorf("log line %v, want the outcome %q", l, outcome)
		}
	}
}

// TestSortingAnswers reads the answers to a sorting.
func TestSortingAnswers(t *testing.T) {
	t.Parallel()
	const none = `"set_aside":[]`
	events := func(list ...edition.SortedEvent) edition.Sorting { return edition.Sorting{Events: list} }
	major := edition.SortedEvent{Articles: []int{1, 2}, Importance: "major"}
	java := edition.SortedEvent{Articles: []int{1, 2}, Topic: "java"}

	for _, c := range []struct {
		what, section, answer string
		schema, usable        bool
		want                  edition.Sorting
	}{
		{
			"two events and two articles set aside", store.SectionGeneral, `{"events":[{"articles":[1,2],"importance":"major"},{"articles":[3],"importance":"info"}],` +
				`"set_aside":[{"article":4,"reason":"already_told"},{"article":5,"reason":"price_forecast"}]}`, true, true,
			edition.Sorting{Events: []edition.SortedEvent{major, {Articles: []int{3}, Importance: "info"}}, SetAside: []int{4, 5}},
		},
		{"an event of the tech watch", store.SectionTech, `{"events":[{"articles":[1,2],"topic":"java"}],` + none + `}`, true, true, events(java)},
		{"nothing to name", store.SectionGeneral, `{"events":[],"set_aside":[]}`, true, true, edition.Sorting{}},

		{"no set_aside", store.SectionGeneral, `{"events":[]}`, false, false, edition.Sorting{}},
		{"no events", store.SectionGeneral, `{"set_aside":[]}`, false, false, edition.Sorting{}},
		{"events null", store.SectionGeneral, `{"events":null,` + none + `}`, false, false, edition.Sorting{}},
		{"events as an object", store.SectionGeneral, `{"events":{},` + none + `}`, false, false, edition.Sorting{}},
		{"a list in place of the object", store.SectionGeneral, `[]`, false, false, edition.Sorting{}},
		{"a member in another case", store.SectionGeneral, `{"Events":[],` + none + `}`, false, false, edition.Sorting{}},
		{"an event without its articles", store.SectionGeneral, `{"events":[{"importance":"major"}],` + none + `}`, false, false, edition.Sorting{}},
		{"an event without its importance", store.SectionGeneral, `{"events":[{"articles":[1]}],` + none + `}`, false, false, edition.Sorting{}},
		{"an importance that is a number", store.SectionGeneral, `{"events":[{"articles":[1],"importance":3}],` + none + `}`, false, false, edition.Sorting{}},
		{"the importance in the tech watch", store.SectionTech, `{"events":[{"articles":[1],"importance":"major"}],` + none + `}`, false, false, edition.Sorting{}},
		{"the topic in the general news", store.SectionGeneral, `{"events":[{"articles":[1],"topic":"java"}],` + none + `}`, false, false, edition.Sorting{}},
		{"numbers as text", store.SectionGeneral, `{"events":[{"articles":["1"],"importance":"major"}],` + none + `}`, false, false, edition.Sorting{}},
		{"a fraction of an article", store.SectionGeneral, `{"events":[{"articles":[1.5],"importance":"major"}],` + none + `}`, false, false, edition.Sorting{}},
		{"an article set aside without its number", store.SectionGeneral, `{"events":[],"set_aside":[{"reason":"already_told"}]}`, false, false, edition.Sorting{}},
		{"an article set aside without a reason", store.SectionGeneral, `{"events":[],"set_aside":[{"article":1}]}`, false, false, edition.Sorting{}},

		{
			"members the schema does not have, empty or not", store.SectionGeneral, `{"events":[{"articles":[1,2],"importance":"major","topic":null,"note":"x"}],` + none + `,"comment":""}`,
			false, true, events(major),
		},
		{"the importance beside the topic in the tech watch", store.SectionTech, `{"events":[{"articles":[1,2],"topic":"java","importance":7}],` + none + `}`, false, true, events(java)},
		{
			"an unknown reason", store.SectionGeneral, `{"events":[],"set_aside":[{"article":1,"reason":"boring"},{"article":2,"reason":"already_told"}]}`,
			false, true,
			edition.Sorting{SetAside: []int{2}},
		},
		{
			"an event without any article", store.SectionGeneral, `{"events":[{"articles":[],"importance":"major"}],` + none + `}`, false, true,
			events(edition.SortedEvent{Articles: []int{}, Importance: "major"}),
		},
	} {
		t.Run(c.what, func(t *testing.T) {
			tool := map[string]string{store.SectionGeneral: prompt.SortGeneral, store.SectionTech: prompt.SortTech}[c.section]
			if got := accepts(t, compiled(t, tool), c.answer); got != c.schema {
				t.Errorf("the schema accepts it: %t, want %t", got, c.schema)
			}
			e := newEnv(t, fiveAM)
			e.ai.on("sort "+c.section, input(json.RawMessage(c.answer)))
			req := oneArticle()
			req.Section = c.section
			got, err := e.writerWith(e.st).Sort(t.Context(), e.userID, req)
			wantForm(t, e, "sort "+c.section, c.usable, err)
			if !reflect.DeepEqual(got, c.want) {
				t.Errorf("sorting %+v, want %+v", got, c.want)
			}
		})
	}

	t.Run("a member written twice is unusable, which a schema cannot tell", func(t *testing.T) {
		e := newEnv(t, fiveAM)
		// Not through json.Marshal, which would refuse it: as the service may send it.
		raw := strings.Replace(answerJSON(prompt.SortGeneral, object{"events": []object{}, "set_aside": []object{}}, "tool_use", 1, 1),
			`"events":[]`, `"events":[],"events":[]`, 1)
		e.ai.on("sort general", body(raw))
		_, err := e.writerWith(e.st).Sort(t.Context(), e.userID, oneArticle())
		wantForm(t, e, "sort general", false, err)
	})
}

// oneEvent is a writing of one event told by two articles of two media, numbered 1 and 2.
func oneEvent(section string) edition.WriteRequest {
	return edition.WriteRequest{Date: "2026-12-16", Section: section, Events: []edition.WriteEvent{{ID: 1, Articles: []edition.Article{
		{ID: 1, Media: "Le Marais", Title: barrage}, {ID: 2, Media: "La Dune", Title: barrageToo},
	}}}}
}

// TestWritingAnswers reads the answers to a writing.
func TestWritingAnswers(t *testing.T) {
	t.Parallel()
	text := func(title string, sentences ...edition.Sentence) []edition.Text {
		return []edition.Text{{Event: 1, Title: title, Sentences: sentences}}
	}
	whole := text("Un titre", edition.Sentence{Text: "Une phrase.", Sources: []int{1, 2}})
	answer := func(title, sentences string) string {
		return fmt.Sprintf(`{"events":[{"event":1,"title":%s,"sentences":%s}]}`, title, sentences)
	}
	long := func(n int) string { return strings.Repeat("é", n) }

	for _, c := range []struct {
		what, answer   string
		schema, usable bool
		want           []edition.Text
	}{
		{"a title and a sentence", answer(`"Un titre"`, `[{"text":"Une phrase.","sources":[1,2]}]`), true, true, whole},
		{"nothing told", `{"events":[]}`, true, true, nil},
		{
			"texts at their bounds", answer(`"`+long(120)+`"`, `[{"text":"`+long(300)+`","sources":[1]}]`), true, true,
			text(long(120), edition.Sentence{Text: long(300), Sources: []int{1}}),
		},

		{"no events", `{}`, false, false, nil},
		{"events null", `{"events":null}`, false, false, nil},
		{"no number", `{"events":[{"title":"Un titre","sentences":[{"text":"Une phrase.","sources":[1]}]}]}`, false, false, nil},
		{"no title", `{"events":[{"event":1,"sentences":[{"text":"Une phrase.","sources":[1]}]}]}`, false, false, nil},
		{"a title null", answer(`null`, `[{"text":"Une phrase.","sources":[1]}]`), false, false, nil},
		{"no sentences", `{"events":[{"event":1,"title":"Un titre"}]}`, false, false, nil},
		{"sentences that are text", answer(`"Un titre"`, `["Une phrase."]`), false, false, nil},
		{"a sentence without text", answer(`"Un titre"`, `[{"sources":[1]}]`), false, false, nil},
		{"a sentence without sources", answer(`"Un titre"`, `[{"text":"Une phrase."}]`), false, false, nil},
		{"one source in place of a list", answer(`"Un titre"`, `[{"text":"Une phrase.","sources":1}]`), false, false, nil},
		{"an author that is a list", answer(`"Un titre"`, `[{"text":"Une phrase.","sources":[1],"forecast_by":[]}]`), false, false, nil},

		{
			"members the schema does not have, empty or not", `{"events":[{"event":1,"title":"Un titre","sentences":[{"text":"Une phrase.","sources":[1,2],"date":""}],"topic":"java"}],"note":null}`,
			false, true, whole,
		},
		{"no author, written empty", answer(`"Un titre"`, `[{"text":"Une phrase.","sources":[1,2],"forecast_by":""}]`), false, true, whole},
		{"no author, written null", answer(`"Un titre"`, `[{"text":"Une phrase.","sources":[1,2],"forecast_by":null}]`), false, true, whole},
		{
			"texts out of their bounds", answer(`"`+long(121)+`"`, `[{"text":"`+long(301)+`","sources":[1]},{"text":"","sources":[1]},{"text":"Une phrase.","sources":[1,2]}]`),
			false, true, text("", edition.Sentence{Text: "Une phrase.", Sources: []int{1, 2}}),
		},
		{"a sentence whose list of sources is empty", answer(`"Un titre"`, `[{"text":"Rien.","sources":[]},{"text":"Une phrase.","sources":[1,2]}]`), false, true, whole},
		{"no sentence at all", answer(`"Un titre"`, `[]`), false, true, text("Un titre")},
	} {
		t.Run(c.what, func(t *testing.T) {
			if got := accepts(t, compiled(t, prompt.WriteEvents), c.answer); got != c.schema {
				t.Errorf("the schema accepts it: %t, want %t", got, c.schema)
			}
			e := newEnv(t, fiveAM)
			e.ai.on("write general", input(json.RawMessage(c.answer)))
			got, err := e.writerWith(e.st).Write(t.Context(), e.userID, oneEvent(store.SectionGeneral))
			wantForm(t, e, "write general", c.usable, err)
			if !reflect.DeepEqual(got, c.want) {
				t.Errorf("texts %+v, want %+v", got, c.want)
			}
		})
	}
}
