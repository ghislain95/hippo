package edition

// The grouping, its words and the followed topics, exposed to the tests of edition_test.
var (
	Compose    = compose
	CommonList = commonList
	Words      = words
	Topics     = startingTopics
)

// Places is the number of separate places two titles share.
func Places(a, b string) int { return places(readTitle(a), readTitle(b)) }
