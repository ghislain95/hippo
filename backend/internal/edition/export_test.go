package edition

// The grouping and its words, exposed to the tests of edition_test.
var (
	Compose    = compose
	CommonList = commonList
	Words      = words
)

// Places is the number of separate places two titles share.
func Places(a, b string) int { return places(readTitle(a), readTitle(b)) }
