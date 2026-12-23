package factcheck

import (
	"regexp"
	"strings"
)

// removed stands where an address was: a command cut of its address is not taken for a whole one.
const removed = "…"

// WithoutAddresses returns text with « … » in place of each address that HoldsAddress tells: a link,
// with or without its scheme, or an e-mail address. The sign that ends the sentence after it stays. A
// host alone is a name, such as Node.js.
func WithoutAddresses(text string) string {
	for _, pattern := range []*regexp.Regexp{linkPattern, bareAddress, email} {
		text = pattern.ReplaceAllStringFunc(text, func(address string) string {
			return removed + address[len(strings.TrimRight(address, ".,;:!?»")):]
		})
	}
	return text
}
