package edition

import (
	"cmp"
	"slices"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// byTurns returns the places, among those of groups that hold an article to send, of the groups of
// the followed topics to keep first when a request cannot hold them all (RG-121, news-sources design
// D5): those that hold a new article, the most media, then each source in its turn from its latest
// article. A source that publishes little is not left out because others publish all night.
// groups are in the order of the edition, which breaks the ties: the latest first.
func byTurns(groups []*group) []int {
	type rank struct {
		old, media int
		source     string
	}
	type candidate struct {
		rank
		place, turn int
	}
	var candidates []candidate
	turns := map[rank]int{} // the groups seen of each source, among those of one rank
	for _, g := range groups {
		if !slices.ContainsFunc(g.articles, func(a store.EditionCandidate) bool { return !a.LinkOnly }) {
			continue // numbered sends nothing of it
		}
		r := rank{media: g.media(), source: g.articles[len(g.articles)-1].Source}
		if !g.hasNews() {
			r.old = 1
		}
		turns[r]++
		candidates = append(candidates, candidate{rank: r, place: len(candidates), turn: turns[r]})
	}
	slices.SortStableFunc(candidates, func(a, b candidate) int {
		return cmp.Or(cmp.Compare(a.old, b.old), cmp.Compare(b.media, a.media), cmp.Compare(a.turn, b.turn))
	})
	places := make([]int, 0, len(candidates))
	for _, c := range candidates {
		places = append(places, c.place)
	}
	return places
}
