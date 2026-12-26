package paidrun

import (
	"strings"
	"testing"
)

func TestDecodeCase(t *testing.T) {
	t.Parallel()
	type expectation struct {
		Answer bool     `json:"answer"`
		Never  []string `json:"never"`
	}
	type example struct {
		What     string      `json:"what"`
		Kind     string      `json:"kind,omitempty"`
		Expected expectation `json:"expected"`
	}
	for name, tt := range map[string]struct {
		raw  string
		says string // "" for a case that is read
	}{
		"every member":        {`{"what":"un cas","expected":{"answer":false,"never":[]}}`, ""},
		"an optional one too": {`{"what":"un cas","kind":"link","expected":{"answer":true,"never":["x"]}}`, ""},
		"an unknown member":   {`{"what":"un cas","expected":{"answer":false,"never":[],"nevre":[]}}`, "nevre"},
		"a missing member":    {`{"expected":{"answer":false,"never":[]}}`, `"what"`},
		"a missing answer":    {`{"what":"un cas","expected":{"never":[]}}`, `"expected.answer"`},
		"a list that is null": {`{"what":"un cas","expected":{"answer":false,"never":null}}`, `"expected.never"`},
		"a missing object":    {`{"what":"un cas"}`, `"expected"`},
		"something after":     {`{"what":"un cas","expected":{"answer":false,"never":[]}} {}`, "follows"},
		"what is no object":   {`[]`, "array"},
	} {
		t.Run(name, func(t *testing.T) {
			t.Parallel()
			var got example
			err := DecodeCase([]byte(tt.raw), &got)
			if tt.says == "" {
				if err != nil || got.What != "un cas" {
					t.Errorf("DecodeCase = %+v, %v", got, err)
				}
				return
			}
			if err == nil || !strings.Contains(err.Error(), tt.says) {
				t.Errorf("err = %v, want one that says %s", err, tt.says)
			}
		})
	}
}
