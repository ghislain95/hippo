package extraction_test

import (
	"fmt"
	"math/rand/v2"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/extraction"
)

// claudeUser is the agent whose rules the watch follows.
const claudeUser = "Claude-User"

// TestRobots covers the reading of a robots.txt (RFC 9309; news-writing design D3).
func TestRobots(t *testing.T) {
	t.Parallel()
	const refuseAll = "User-agent: *\nDisallow: /\n"
	for _, c := range []struct {
		name, body string
		allowed    []string
		refused    []string
	}{
		// Groups, section 2.2.1.
		{"an empty file refuses nothing", "", []string{"/", "/a"}, nil},
		{"the rules of every agent hold when none names it", "User-agent: *\nDisallow: /prive/\n\nUser-agent: AutreBot\nDisallow: /\n", []string{"/", "/prive"}, []string{"/prive/", "/prive/a"}},
		{"the group that names the agent replaces the one of every agent", refuseAll + "User-agent: Claude-User\nDisallow: /prive/\n", []string{"/a"}, []string{"/prive/a"}},
		{"a group that names the agent without any rule allows everything", refuseAll + "User-agent: Claude-User\n", []string{"/a"}, nil},
		{"an empty disallow allows everything", refuseAll + "User-agent: Claude-User\nDisallow:\n", []string{"/a"}, nil},
		{"the groups of one agent are merged", "User-agent: Claude-User\nDisallow: /a\n\nUser-agent: AutreBot\nDisallow: /b\n\nUser-agent: Claude-User\nDisallow: /c\n", []string{"/b"}, []string{"/a", "/c"}},
		{"the groups of every agent are merged", "User-agent: *\nDisallow: /a\nUser-agent: AutreBot\nDisallow: /b\nUser-agent: *\nDisallow: /c\n", []string{"/b"}, []string{"/a", "/c"}},
		{"several agents share the rules that follow", "User-agent: AutreBot\n\n# commentaire\nUser-agent: Claude-User\nUser-agent: DernierBot\nDisallow: /a\n", []string{"/b"}, []string{"/a"}},
		{"an empty disallow ends the list of agents", "User-agent: Claude-User\nDisallow:\nUser-agent: AutreBot\nDisallow: /\n", []string{"/a"}, nil},
		{"the name of the agent has no case, nor the keys", "USER-AGENT: claude-USER\nDISALLOW: /a\naLLow: /a/b\n", []string{"/a/b", "/b"}, []string{"/a"}},
		{"a version after the name is ignored", refuseAll + "User-agent: Claude-User/1.0 (version)\nDisallow: /a\n", []string{"/b"}, []string{"/a"}},
		{"another name that starts the same is another agent", "User-agent: Claude-UserBot\nDisallow: /a\nUser-agent: Claude\nDisallow: /b\n", []string{"/a", "/b"}, nil},
		{"a star followed by anything but a letter is every agent", "User-agent: * Claude\nDisallow: /a\nUser-agent: */*\nDisallow: /b\nUser-agent: *, AutreBot\nDisallow: /c\n", []string{"/d"}, []string{"/a", "/b", "/c"}},
		{"a star followed by a letter is the name of no agent", "User-agent: *bot\nDisallow: /\n", []string{"/a"}, nil},
		{"the key of the agent has three spellings", "Useragent: *\nDisallow: /a\nUSER AGENT: AutreBot\nDisallow: /b\nuser agent: *\nDisallow: /c\n", []string{"/b"}, []string{"/a", "/c"}},
		{"a misspelt key still names the agent", refuseAll + "User agent: Claude-User\nDisallow: /a\n", []string{"/b"}, []string{"/a"}},
		{"a rule before any agent is ignored", "Disallow: /\nUser-agent: *\nDisallow: /a\n", []string{"/b"}, []string{"/a"}},
		// Other records, section 2.2.4.
		{"other lines do not cut a group", "User-agent: Claude-User\nCrawl-delay: 5\nUser-agent: AutreBot\nSitemap: https://example.com/plan.xml\nDisallow: /a\nune ligne sans sens\nContent-Signal: ai-input=no\nDisallow: /b\n", []string{"/c"}, []string{"/a", "/b"}},
		// Rules, section 2.2.2.
		{"the longest rule wins, whatever the order", "User-agent: *\nAllow: /a/b/\nDisallow: /a/\nDisallow: /a/b/c\n", []string{"/a", "/a/b/d"}, []string{"/a/x", "/a/b/c", "/a/b/cd"}},
		{"allow wins a tie, whatever the order", "User-agent: *\nDisallow: /a\nAllow: /a\nAllow: /b\nDisallow: /b\n", []string{"/a", "/b"}, nil},
		{"a path has a case", "User-agent: *\nDisallow: /A\n", []string{"/a"}, []string{"/A"}},
		{"a rule matches from the start of the path only", "User-agent: *\nDisallow: /a\nDisallow: b\n", []string{"/b/a", "/b"}, []string{"/a", "/ab"}},
		{"a rule matches the query too", "User-agent: *\nDisallow: /a?p=1\nDisallow: /*&tri=\n", []string{"/a", "/a?p=2", "/b?tri=1"}, []string{"/a?p=1", "/a?p=12", "/b?x=1&tri=2"}},
		// Special characters, section 2.2.3.
		{"a star stands for anything, nothing included", "User-agent: *\nDisallow: /*/prive\nDisallow: /a*b*c\n", []string{"/prive", "/ab", "/acb"}, []string{"/x/prive", "//prive/y", "/x/y/prive", "/abc", "/a1b2c3"}},
		{"a dollar ends the path", "User-agent: *\nDisallow: /a$\nDisallow: /*.pdf$\nDisallow: /b*$\n", []string{"/ab", "/a/", "/x.pdf?y", "/x.pdfs"}, []string{"/a", "/x.pdf", "/x.pdf.pdf", "/b", "/bcd"}},
		{"the end of a rule does not overlap what a star matched", "User-agent: *\nDisallow: /ab*ba$\n", []string{"/aba", "/ab"}, []string{"/abba", "/abxba", "/ababa"}},
		{"a dollar inside a rule is a dollar", "User-agent: *\nDisallow: /a$b\n", []string{"/a"}, []string{"/a$b", "/a%24b"}},
		{"a star alone refuses everything", "User-agent: *\nDisallow: *\n", nil, []string{"/", "/a"}},
		{"a comment ends a line", "User-agent: * # tous\nDisallow: /a # dossier\n# Disallow: /b\n", []string{"/b"}, []string{"/a", "/a/b"}},
		{"a special character is written with a percent", "User-agent: *\nDisallow: /a-%2A\nDisallow: /b-%24\n", []string{"/a-b", "/b-"}, []string{"/a-*", "/a-%2a", "/b-$", "/b-%24"}},
		// Percent-encoding, figure 4 of section 2.2.2.
		{"an encoded letter is the letter", "User-agent: *\nDisallow: /foo/bar/%62%61%7A\nDisallow: /%7euser\n", []string{"/foo/bar/"}, []string{"/foo/bar/baz", "/foo/bar/%62az", "/~user", "/%7Euser"}},
		{"a letter out of ASCII is its encoded octets", "User-agent: *\nDisallow: /bar/ツ\nDisallow: /%e3%81%82\n", []string{"/bar/"}, []string{"/bar/%E3%83%84", "/bar/%e3%83%84", "/bar/ツ", "/あ"}},
		{"an encoded slash is not a slash", "User-agent: *\nDisallow: /a/b\nDisallow: /c%2fd\n", []string{"/a%2Fb", "/c/d"}, []string{"/a/b", "/c%2Fd"}},
		{"an address inside a query is the same encoded or not", "User-agent: *\nDisallow: /bar?baz=https://foo.bar\nDisallow: /qux?u=https%3A%2F%2Ffoo\n", []string{"/bar?baz=http://foo.bar", "/bar?baz=https"}, []string{"/bar?baz=https%3A%2F%2Ffoo.bar", "/bar?baz=https://foo.bar/x", "/qux?u=https://foo"}},
		{"a percent that encodes nothing is a percent", "User-agent: *\nDisallow: /100%\nDisallow: /%zz\n", []string{"/100"}, []string{"/100%", "/100%25", "/%zz", "/%25zz"}},
		// What the files of real sites hold (section 2.3.1.5: every line that can be read counts).
		{"any end of line, spaces and a mark of order", "\xef\xbb\xbfUser-agent\t:  Claude-User  \r\n  Disallow :/a\rDisallow: /b \n\r\n\tAllow: /b/c", []string{"/b/c", "/c"}, []string{"/a", "/b"}},
	} {
		t.Run(c.name, func(t *testing.T) {
			check := func(paths []string, want bool) {
				for _, path := range paths {
					if got := extraction.RobotsAllow([]byte(c.body), claudeUser, path); got != want {
						t.Errorf("%s allowed = %t, want %t by:\n%s", path, got, want, c.body)
					}
				}
			}
			check(c.allowed, true)
			check(c.refused, false)
		})
	}

	t.Run("what comes after 512 KiB is not read, a rule cut there included", func(t *testing.T) {
		const head, cut = "User-agent: *\nDisallow: /a/\n", "Allow: /a/b/c\n"
		filler := func(size int) string { return strings.Repeat("#", size-1) + "\n" }
		// The allow rule ends with the file that is read: it counts whole.
		whole := head + filler(extraction.MaxRobotsSize-len(head)-len(cut)) + cut + "Disallow: /b/\n"
		if !extraction.RobotsAllow([]byte(whole), claudeUser, "/a/b/c") || !extraction.RobotsAllow([]byte(whole), claudeUser, "/b/") {
			t.Error("want the last whole line read, and none after")
		}
		// Cut to « Allow: /a/ », it would allow the whole folder by the tie.
		short := head + filler(extraction.MaxRobotsSize-len(head)-len("Allow: /a/")) + cut
		if extraction.RobotsAllow([]byte(short), claudeUser, "/a/x") || extraction.RobotsAllow([]byte(short), claudeUser, "/a/b/c") {
			t.Error("want the rule cut at the limit ignored")
		}
	})
}

// pick is a random element of list.
func pick[T any](r *rand.Rand, list ...T) T { return list[r.IntN(len(list))] }

// randomText is a text of at most size letters of alphabet.
func randomText(r *rand.Rand, alphabet string, size int) string {
	b := make([]byte, r.IntN(size+1))
	for i := range b {
		b[i] = alphabet[r.IntN(len(alphabet))]
	}
	return string(b)
}

// TestRobotsRandom compares the reading to a slow and plain one on random files, then feeds it
// with what is no robots.txt at all.
func TestRobotsRandom(t *testing.T) {
	t.Parallel()
	seed := uint64(time.Now().UnixNano())
	t.Logf("seed %d", seed)
	r := rand.New(rand.NewPCG(seed, 9309))

	t.Run("a file answers as its rules read one by one", func(t *testing.T) {
		for range 3000 {
			var (
				body    strings.Builder
				agents  = []string{"*", claudeUser, "AutreBot"}
				rules   = map[string][]string{} // of each agent, "+" or "-" then the pattern
				present = map[string]bool{}
			)
			for range 1 + r.IntN(4) {
				var group []string
				for range 1 + r.IntN(2) {
					agent := pick(r, agents...)
					group = append(group, agent)
					present[agent] = true
					fmt.Fprintf(&body, "User-agent: %s\n", agent)
				}
				for range 1 + r.IntN(4) {
					pattern := "/" + randomText(r, "ab/*$", 5)
					sign, key := "-", "Disallow"
					if r.IntN(2) == 0 {
						sign, key = "+", "Allow"
					}
					fmt.Fprintf(&body, "%s: %s\n", key, pattern)
					for i, agent := range group {
						if i == 0 || agent != group[0] {
							rules[agent] = append(rules[agent], sign+pattern)
						}
					}
				}
			}
			agent := "*"
			if present[claudeUser] {
				agent = claudeUser
			}
			for range 10 {
				path := "/" + randomText(r, "ab/", 8)
				want, longest := true, 0
				for _, rule := range rules[agent] {
					pattern, end := strings.CutSuffix(rule[1:], "$")
					expression := "^" + strings.ReplaceAll(regexp.QuoteMeta(pattern), `\*`, ".*")
					if end {
						expression += "$"
					}
					if !regexp.MustCompile(expression).MatchString(path) {
						continue
					}
					// A dollar inside the rule is written with three octets.
					size := len(rule) - 1 + 2*strings.Count(pattern, "$")
					if size > longest || size == longest && rule[0] == '+' {
						want, longest = rule[0] == '+', size
					}
				}
				if got := extraction.RobotsAllow([]byte(body.String()), claudeUser, path); got != want {
					t.Fatalf("seed %d: %s allowed = %t, want %t by:\n%s", seed, path, got, want, body.String())
				}
			}
		}
	})

	t.Run("no file makes it panic", func(t *testing.T) {
		pieces := []string{
			"User-agent", "user-agent: *", "Claude-User", "Allow", "Disallow", ":", " ", "\t", "\n", "\r", "\r\n", "#", "/", "*", "$", "%", "%2", "%2A", "%zz",
			"%E3%83", "\x00", "\xff", "\xef\xbb\xbf", "é", "?", "&", "<html>", "a", "0", "://", "[", "]",
		}
		for range 5000 {
			var body, path strings.Builder
			for range r.IntN(60) {
				body.WriteString(pick(r, pieces...))
			}
			for range r.IntN(10) {
				path.WriteString(pick(r, pieces...))
			}
			extraction.RobotsAllow([]byte(body.String()), claudeUser, path.String())
		}
		if !extraction.RobotsAllow(nil, "", "") {
			t.Error("no file refuses nothing")
		}
	})
}

// TestRobotsHostile measures a time: it is not parallel (docs/dev/testing.md).
func TestRobotsHostile(t *testing.T) {
	const limit = 5 * time.Second // a few hundredths without the race detector
	path := "/" + strings.Repeat("a", 8<<10-1)
	fill := func(head, line string) string {
		return head + strings.Repeat(line, (extraction.MaxRobotsSize-len(head))/len(line))
	}
	for name, body := range map[string]string{
		"one rule of stars":               fill("User-agent: *\nDisallow: /", "*a") + "b\n",
		"one rule of stars alone":         fill("User-agent: *\nDisallow: /", "*"),
		"many short rules with stars":     fill("User-agent: *\n", "Disallow:*a*b\n"),
		"many rules that fail at the end": fill("User-agent: *\n", "Disallow:/"+strings.Repeat("a", 50)+"*"+strings.Repeat("a", 50)+"b\n"),
		"many agents":                     fill("", "User-agent: *\n"),
		"many percents":                   fill("User-agent: *\nDisallow: /", "%"),
		"ends of line":                    fill("", "\n"),
		"colons":                          fill("", ":"),
	} {
		t.Run(name, func(t *testing.T) {
			begin := time.Now()
			extraction.RobotsAllow([]byte(body), claudeUser, path)
			if elapsed := time.Since(begin); elapsed > limit {
				t.Errorf("read in %v, want %v at most", elapsed, limit)
			} else {
				t.Logf("%d bytes read in %v", len(body), elapsed)
			}
		})
	}
}
