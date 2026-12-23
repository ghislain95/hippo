package schema

import (
	"bytes"
	"encoding/json"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/envelopetest"
)

func decodeAny(t *testing.T, raw []byte) any {
	t.Helper()
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		t.Fatal(err)
	}
	return v
}

func answerWith(fiche string) []byte {
	return []byte(`{"type":{"key":"tip"},"category":{"id":5},"tags":["a-b","c-d"],"title":"T","fiche":` + fiche +
		`,"language":"fr","freshness":"timeless","content_ok":true,"content_issue":null,` + envelopetest.Rest + `}`)
}

// TestLinkMembers ties the links that RemoveLinks finds to the bundle: a new member whose name or
// description speaks of a link, but that has not the pattern of one, would keep its invented
// addresses unseen.
func TestLinkMembers(t *testing.T) {
	members, err := readTree(ClassifyItem)
	if err != nil {
		t.Fatal(err)
	}
	var doc struct {
		Defs map[string]json.RawMessage `json:"$defs"`
	}
	if err := json.Unmarshal(ClassifyItem, &doc); err != nil {
		t.Fatal(err)
	}
	// found are the members under which the removal sees a link; named those that look like one.
	var found, named []string
	var find func(path string, nodes []*node)
	find = func(path string, nodes []*node) {
		for _, n := range members.expand(nodes) {
			if n.Pattern == linkPattern {
				found = append(found, path)
			}
			if n.Items != nil {
				find(path+"[]", []*node{n.Items})
			}
			for name, p := range n.Properties {
				find(path+"."+name, []*node{p})
			}
		}
	}
	looksLikeLink := regexp.MustCompile(`(?i)url|uri|link|lien|href|website|site officiel`)
	for def := range members.Defs {
		template, ok := strings.CutPrefix(def, ficheDefPrefix)
		if !ok {
			continue
		}
		find(template, []*node{members.Defs[def]})
		var fiche struct {
			Properties map[string]struct {
				Description string `json:"description"`
			} `json:"properties"`
		}
		if err := json.Unmarshal(doc.Defs[def], &fiche); err != nil {
			t.Fatal(err)
		}
		for name, p := range fiche.Properties {
			if looksLikeLink.MatchString(name) || looksLikeLink.MatchString(p.Description) {
				named = append(named, template+"."+name)
			}
		}
	}
	slices.Sort(found)
	slices.Sort(named)
	if want := []string{"place.website.url", "resource.url", "tech_article.links[].url"}; !slices.Equal(found, want) {
		t.Errorf("links of the fiches: %q, want %q; a new one needs its line here and in the test of the removal", found, want)
	}
	for _, name := range named {
		if !slices.ContainsFunc(found, func(path string) bool { return strings.HasPrefix(path, name) }) {
			t.Errorf("%s looks like a link and has not the pattern %s", name, linkPattern)
		}
	}
}

func TestRemoveLinks(t *testing.T) {
	v, err := Compile()
	if err != nil {
		t.Fatal(err)
	}
	known := func(address string) bool { return strings.Contains(address, "known") }
	for _, tc := range []struct {
		name, raw, want string
		removed         int
	}{
		{
			name: "the entries of a list, the others in their order and bytes",
			raw: `{"links":[{"label":"a","url":"https://x/1"},{"url":"https://known/<b>","label":"é"},{"label":"c","url":"https://x/2"}],` +
				`"template":"tech_article","tldr":"Voir https://x/1.","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[]}`,
			want: `{"links":[{"url":"https://known/<b>","label":"é"}],` +
				`"template":"tech_article","tldr":"Voir https://x/1.","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[]}`,
			removed: 2,
		},
		{
			name: "every entry of a list",
			raw: `{"template":"tech_article","tldr":"t","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[],` +
				`"links":[{"label":"a","url":"https://x/1"}]}`,
			want: `{"template":"tech_article","tldr":"t","key_changes":[],"details":[{"heading":"h","body":"b"}],"versions":[],"pitfalls":[],` +
				`"links":[]}`,
			removed: 1,
		},
		{
			name: "an address alone becomes null",
			raw: `{"template":"resource","name":"n","what_it_is":"w","use_cases":["u"],"when_to_use":null,"url":"https://x/1","pricing":null,` +
				`"alternatives":[]}`,
			want: `{"template":"resource","name":"n","what_it_is":"w","use_cases":["u"],"when_to_use":null,"url":null,"pricing":null,` +
				`"alternatives":[]}`,
			removed: 1,
		},
		{
			name: "a link alone becomes null",
			raw: `{"template":"place","name":"n","place_kind":"bar","city":null,"address":null,"what_to_do":"w","practical_info":[],` +
				`"best_time":null,"website":{"label":"a","url":"https://x/1"},"maps_query":"q"}`,
			want: `{"template":"place","name":"n","place_kind":"bar","city":null,"address":null,"what_to_do":"w","practical_info":[],` +
				`"best_time":null,"website":null,"maps_query":"q"}`,
			removed: 1,
		},
		{
			name: "nothing to remove leaves the bytes alone",
			raw: `{ "template":"resource","name":"https://x/1","what_it_is":"w","use_cases":["https://x/1"],"when_to_use":null,` +
				`"url":"https://known/","pricing":null,"alternatives":[]}`,
			want: `{ "template":"resource","name":"https://x/1","what_it_is":"w","use_cases":["https://x/1"],"when_to_use":null,` +
				`"url":"https://known/","pricing":null,"alternatives":[]}`,
		},
	} {
		t.Run(tc.name, func(t *testing.T) {
			got, removed, err := v.RemoveLinks(json.RawMessage(tc.raw), known)
			if err != nil || string(got) != tc.want || removed != tc.removed {
				t.Fatalf("RemoveLinks = %d removed, %v\n%s\nwant %d\n%s", removed, err, got, tc.removed, tc.want)
			}
			for _, fiche := range []string{tc.raw, string(got)} {
				if err := v.Validate(decodeAny(t, answerWith(fiche))); err != nil {
					t.Errorf("the fiche is not valid: %s", fiche)
				}
			}
		})
	}
}
