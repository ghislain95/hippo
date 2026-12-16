package newswriting_test

import (
	"regexp"
	"strings"
)

// factcheck.Invented is not on this branch yet: invented stands for it, for the figures of the tests
// only. Task 3.3 of news-writing removes this file and gives the real one to the writer of the tests.

var (
	// sameFigures writes alike the figures that the tests write in two ways.
	sameFigures = strings.NewReplacer("2.5 billion", "2500M", "2,5 milliards", "2500M", "2,5 millions", "2,5M", "trois cents", "300", "quatre cents", "400")
	figure      = regexp.MustCompile(`[0-9]+(?:[.,][0-9]+)*M?`)
)

func invented(text string, sources ...string) (count int) {
	held := map[string]bool{}
	for _, source := range sources {
		for _, f := range figure.FindAllString(sameFigures.Replace(source), -1) {
			held[f] = true
		}
	}
	for _, f := range figure.FindAllString(sameFigures.Replace(text), -1) {
		if !held[f] {
			count++
		}
	}
	return count
}
