package promptev_test

import (
	"context"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/promptev"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestCommittedCases checks the fictional cases of the repository without any call: a case that
// cannot be played, or that expects what its own input does not hold, is found here, not during
// a paid run.
func TestCommittedCases(t *testing.T) {
	t.Parallel()
	cases := load(t, filepath.Join("..", "..", "testdata", "eval")) // fails when there is none

	ctx := context.Background()
	st := storetest.Open(t)
	userID, err := st.CreateUserWithTree(ctx, "owner", "hash", store.FormerStartingTree)
	if err != nil {
		t.Fatal(err)
	}
	types, err := st.ContentTypes(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var typeKeys []string
	for _, ct := range types {
		typeKeys = append(typeKeys, ct.Key)
	}
	categories, err := st.Categories(ctx, userID)
	if err != nil {
		t.Fatal(err)
	}
	paths := promptev.CategoryPaths(categories)

	for _, c := range cases {
		t.Run(c.Name, func(t *testing.T) {
			t.Parallel()
			for _, key := range c.Expected.Types {
				if !c.Expected.MayProposeType && !slices.Contains(typeKeys, key) {
					t.Errorf("types: %q is no starting type", key)
				}
			}
			for _, want := range c.Expected.Categories {
				known := false
				for _, path := range paths {
					known = known || path == want
				}
				if !known && !c.Expected.MayProposeCategory {
					t.Errorf("categories: %q is no starting category", want)
				}
			}
			if c.Input.Kind != "image" {
				source := strings.Join([]string{c.Input.URL, c.Input.SiteName, c.Input.Title, c.Input.Content, c.Input.UserNote}, "\n")
				for _, text := range c.Expected.MustContain {
					if !strings.Contains(strings.ToLower(source), strings.ToLower(text)) {
						t.Errorf("must_contain: %q is not in the input", text)
					}
				}
				for _, code := range c.Expected.CodeVerbatim {
					if !strings.Contains(source, code) {
						t.Errorf("code_verbatim: %q is not in the input", code)
					}
				}
			}
			run := play(t, nil, []promptev.Case{c}, func(cfg *promptev.Config) { cfg.DryRun, cfg.Analyzer = true, nil })
			if len(run.Results) != 1 || run.Results[0].Outcome != promptev.OutcomeEstimated {
				t.Errorf("the request of the case is not built: %+v", run)
			}
		})
	}
}
