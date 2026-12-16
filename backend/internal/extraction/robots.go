package extraction

import (
	"bytes"
	"cmp"
	"slices"
	"strings"
)

// The reading of a robots.txt, as RFC 9309 says (news-writing design D3). The file comes from any
// site: what is read of it is bounded, and no line can make the reading fail.

// maxRobotsSize is what is read of a robots.txt, in bytes: 500 KiB at least (RFC 9309, 2.5).
const maxRobotsSize = 512 << 10

// robotsRules are the rules a robots.txt gives to one agent, the most specific first. Without any,
// every page is allowed.
type robotsRules []robotsRule

// robotsRule allows or refuses the paths that start as its pattern says.
type robotsRule struct {
	allow bool
	// pattern is in the form of canonicalPath; a « * » stands for any octets.
	pattern string
	// end: the path stops where the pattern does, which was written with a final « $ ».
	end bool
}

// isRobotsFile tells whether the body of an answer is a text that could be a robots.txt, and not
// the page of a site that answers one for any address, nor a file in another encoding. An empty
// file is one.
func isRobotsFile(body []byte) bool {
	body = body[:min(len(body), maxRobotsSize)]
	return !bytes.HasPrefix(bytes.TrimSpace(bytes.TrimPrefix(body, []byte(byteOrderMark))), []byte("<")) && bytes.IndexByte(body, 0) < 0
}

// byteOrderMark may start a text in UTF-8.
const byteOrderMark = "\xef\xbb\xbf"

// parseRobots returns the rules that the robots.txt body gives to agent: those of every group that
// names it, else those of every group for « * » (RFC 9309, 2.2.1). A line that is not a rule nor
// an agent is skipped, and cuts no group (2.2.4).
func parseRobots(body []byte, agent string) robotsRules {
	text := string(bytes.TrimPrefix(body[:min(len(body), maxRobotsSize)], []byte(byteOrderMark)))
	if len(body) > maxRobotsSize {
		// The last line is cut: « Allow: /a/b » read as « Allow: / » would allow a whole site.
		text = text[:strings.LastIndexAny(text, "\r\n")+1]
	}
	var (
		named, others    robotsRules
		isNamed          bool // a group names the agent, even without any rule
		inNamed, inOther bool // whom the current group is for
		ruled            bool // the current group has a rule: the next agent starts another one
	)
	for text != "" {
		line := text
		if i := strings.IndexAny(text, "\r\n"); i >= 0 {
			line, text = text[:i], text[i+1:]
		} else {
			text = ""
		}
		line, _, _ = strings.Cut(line, "#")
		key, value, found := strings.Cut(line, ":")
		if !found {
			continue
		}
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		allow := strings.EqualFold(key, "allow")
		switch {
		case isAgentKey(key):
			if ruled {
				inNamed, inOther, ruled = false, false, false
			}
			if isEveryAgent(value) {
				inOther = true
			} else if strings.EqualFold(productToken(value), agent) {
				inNamed, isNamed = true, true
			}
		case allow || strings.EqualFold(key, "disallow"):
			ruled = true
			if value == "" || !inNamed && !inOther {
				continue // an empty pattern matches nothing
			}
			rule := newRobotsRule(allow, value)
			if inNamed {
				named = append(named, rule)
			}
			if inOther {
				others = append(others, rule)
			}
		}
	}
	rules := others
	if isNamed {
		rules = named
	}
	// The match of the most octets wins, then allow (2.2.2): the first one that matches decides.
	slices.SortStableFunc(rules, func(a, b robotsRule) int {
		if c := cmp.Compare(b.octets(), a.octets()); c != 0 {
			return c
		}
		if a.allow == b.allow {
			return 0
		}
		if a.allow {
			return -1
		}
		return 1
	})
	return rules
}

// isAgentKey tells whether key starts an agent line, in the spelling of the RFC or in one of the two
// that files often have: a refusal written with them is still one.
func isAgentKey(key string) bool {
	return strings.EqualFold(key, "user-agent") || strings.EqualFold(key, "useragent") || strings.EqualFold(key, "user agent")
}

// isEveryAgent tells whether the value of an agent line stands for every agent: a star, whatever
// follows it but a letter (« */* », « * Claude »), which would make it a name.
func isEveryAgent(value string) bool {
	return strings.HasPrefix(value, "*") && (len(value) == 1 || !isLetter(value[1]))
}

// productToken is the name an agent line starts with: some files add a version after it.
func productToken(value string) string {
	for i := range len(value) {
		if c := value[i]; !isLetter(c) && c != '-' && c != '_' {
			return value[:i]
		}
	}
	return value
}

func newRobotsRule(allow bool, pattern string) robotsRule {
	pattern, end := strings.CutSuffix(pattern, "$")
	return robotsRule{allow: allow, pattern: canonicalPath(pattern, true), end: end}
}

// octets is the length of the rule as it is compared to another one.
func (r robotsRule) octets() int {
	if r.end {
		return len(r.pattern) + 1
	}
	return len(r.pattern)
}

// allows tells whether target, the path and the query of a page, may be read.
func (r robotsRules) allows(target string) bool {
	target = canonicalPath(target, false)
	for _, rule := range r {
		if rule.matches(target) {
			return rule.allow
		}
	}
	return true
}

// matches tells whether target, in the form of canonicalPath, starts as the pattern says. Each
// part between two stars is searched once, after the one before: the time follows the length of
// the target and of the pattern, however many stars it has.
func (r robotsRule) matches(target string) bool {
	part, rest, star := strings.Cut(r.pattern, "*")
	target, ok := strings.CutPrefix(target, part)
	if !ok {
		return false
	}
	for star {
		part, rest, star = strings.Cut(rest, "*")
		if !star && r.end {
			return strings.HasSuffix(target, part)
		}
		i := strings.Index(target, part)
		if i < 0 {
			return false
		}
		target = target[i+len(part):]
	}
	return !r.end || target == ""
}

// canonicalPath is the one form in which the path of a page and the pattern of a rule are compared
// (RFC 9309, 2.2.2 and 2.2.3): an encoded letter is the letter, an octet that an address cannot
// hold is encoded, and the special characters « * » and « $ » are encoded but for the stars of a
// pattern. An encoded delimiter is not the delimiter (« %2F » is no folder), except inside a query,
// where an address is written both ways.
func canonicalPath(raw string, pattern bool) string {
	const digits = "0123456789ABCDEF"
	var b strings.Builder
	b.Grow(len(raw))
	query := false
	for i := 0; i < len(raw); i++ {
		c, encoded := raw[i], false
		if c == '%' && i+2 < len(raw) {
			high, isHigh := hexDigit(raw[i+1])
			low, isLow := hexDigit(raw[i+2])
			if isHigh && isLow {
				c, encoded = high<<4|low, true
				i += 2
			}
		}
		var plain bool
		switch {
		case isLetter(c), c >= '0' && c <= '9', strings.IndexByte("-._~", c) >= 0:
			plain = true
		case strings.IndexByte(":/?#[]@", c) >= 0:
			plain = !encoded || query
		case c == '*':
			plain = !encoded && pattern
		case strings.IndexByte("!&'()+,;=", c) >= 0: // and « $ », special above
			plain = !encoded
		}
		if plain {
			b.WriteByte(c)
		} else {
			b.WriteByte('%')
			b.WriteByte(digits[c>>4])
			b.WriteByte(digits[c&15])
		}
		query = query || c == '?' && !encoded
	}
	return b.String()
}

func isLetter(c byte) bool {
	return c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z'
}

// hexDigit is the value of the hexadecimal digit c; ok is false for another octet.
func hexDigit(c byte) (value byte, ok bool) {
	switch {
	case c >= '0' && c <= '9':
		return c - '0', true
	case c >= 'a' && c <= 'f':
		return c - 'a' + 10, true
	case c >= 'A' && c <= 'F':
		return c - 'A' + 10, true
	}
	return 0, false
}
