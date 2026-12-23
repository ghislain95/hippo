package schema

import (
	"strings"
	"testing"
	"unicode/utf8"
)

// TestSectionHeadings: each name that becomes a free section is a member of a fiche, whose value is a
// text, a list of texts or a list of sections (free-sections design D15).
func TestSectionHeadings(t *testing.T) {
	tree, err := readTree(ClassifyItem)
	if err != nil {
		t.Fatal(err)
	}
	for name, heading := range sectionHeadings {
		found := false
		for def, fiche := range tree.Defs {
			if !strings.HasPrefix(def, ficheDefPrefix) || fiche.Properties[name] == nil {
				continue
			}
			found = true
			for _, n := range tree.expand([]*node{fiche.Properties[name]}) {
				for _, kind := range n.Type {
					if kind != "string" && kind != "null" && kind != "array" {
						t.Errorf("%s of %s is of type %s", name, def, kind)
					}
				}
			}
		}
		if !found {
			t.Errorf("%s is a member of no fiche", name)
		}
		if own := name == "details" || name == "sections"; own != (heading == "") || utf8.RuneCountInString(heading) > maxHeading {
			t.Errorf("%s has the heading %q", name, heading)
		}
	}
}

// TestSectionLimits: the bound that a moved section keeps is that of the schema, which has no other.
func TestSectionLimits(t *testing.T) {
	if !strings.Contains(string(ClassifyItem), `"maxLength": 120`) || maxHeading != 120 {
		t.Errorf("a heading has %d characters at most here, 120 in the schema", maxHeading)
	}
	if strings.Contains(string(ClassifyItem), "sections au plus") {
		t.Error("the schema bounds the number of free sections: a moved one has no such bound")
	}
}
