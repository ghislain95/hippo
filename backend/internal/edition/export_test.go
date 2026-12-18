package edition

import (
	"context"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The grouping and its words, exposed to the tests of edition_test.
var (
	CommonList = commonList
	Words      = words
)

// Compose makes the events of an edition without the AI, the general news then the tech watch, each
// section in its order, as the maker does for a user who follows nothing.
func Compose(ctx context.Context, candidates []store.EditionCandidate) ([]store.EditionStory, error) {
	general, tech, err := groupBoth(ctx, candidates)
	if err != nil {
		return nil, err
	}
	return withoutAny(general, tech, nil).stories, nil
}

// Places is the number of separate places two titles share.
func Places(a, b string) int { return places(readTitle(a), readTitle(b)) }
