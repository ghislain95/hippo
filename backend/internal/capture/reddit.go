package capture

import (
	"cmp"
	"strings"
	"unicode"
)

// RedditPost is what the address of a post of Reddit says of it, without any request (RG-154).
type RedditPost struct {
	// Place is where it was posted: a community, « r/example », or a profile, « u/example ». "" when the
	// address does not say it.
	Place string
	// Title is the short title a long address may hold: no accents nor punctuation, sometimes cut. "" for
	// none.
	Title string
	// Code is what an address without a short title is asked with, for its redirect: the one of a short
	// address, or the id of a post without a place. "" for an address that is read alone.
	Code string
}

const (
	// maxRedditTitle is where a short title is cut, in Unicode code points: anyone can write an address.
	maxRedditTitle = 200
	// maxRedditPlace bounds the name of a community or of a user, well above the longest of Reddit.
	maxRedditPlace = 50
)

// redditPlaces are the first segments of the address of a post, by the one Hippo writes.
var redditPlaces = map[string]string{"r": "r/", "u": "u/", "user": "u/"}

// RedditPostOf returns the post that the address of host and path names. On reddit.com or a subdomain:
//   - /r/<community>/comments/<id>, alone or before a short title and what follows it; the address of a
//     comment names its post;
//   - /r/<community>/s/<code>, the short address;
//   - both under /u/<name> or /user/<name>, for a post of a profile;
//   - /comments/<id> and /gallery/<id>, which do not say their place, nor does redd.it/<id>.
//
// host and path are those of url.URL (Hostname, Path). It is the only judge of such an address: the title
// of a capture (RG-26), its extraction, a redirect and a cover (RG-154) all ask it.
func RedditPostOf(host, path string) (RedditPost, bool) {
	host = strings.TrimSuffix(strings.ToLower(host), ".")
	segments := strings.Split(strings.TrimSuffix(strings.TrimPrefix(path, "/"), "/"), "/")
	var post RedditPost
	switch {
	case host == "redd.it" && len(segments) == 1:
		segments = []string{"comments", segments[0]}
	case host != "reddit.com" && !strings.HasSuffix(host, ".reddit.com"):
		return RedditPost{}, false
	case len(segments) >= 4 && redditPlaces[segments[0]] != "":
		name := segments[1]
		if name == "" || len(name) > maxRedditPlace || !madeOf(name, "-_") {
			return RedditPost{}, false
		}
		post.Place, segments = redditPlaces[segments[0]]+name, segments[2:]
	}
	if len(segments) < 2 || segments[1] == "" || !madeOf(segments[1], "") {
		return RedditPost{}, false
	}
	kind, id, rest := segments[0], segments[1], segments[2:]
	switch {
	case kind == "comments", kind == "gallery" && post.Place == "":
		// /comments/<id>/comment/<comment> has no short title; a post may be titled « comment ».
		if len(rest) == 1 || len(rest) > 1 && rest[0] != "comment" {
			post.Title = redditTitle(rest[0])
		}
		if post.Place == "" && post.Title == "" {
			post.Code = id // the address says nothing else
		}
		return post, true
	case kind == "s" && post.Place != "" && len(rest) == 0:
		post.Code = id
		return post, true
	}
	return RedditPost{}, false
}

// Name is the title of the item of post until its analysis (RG-26): its short title, else its place.
func (p RedditPost) Name() string {
	in := "dans "
	switch {
	case p.Title != "":
		return p.Title
	case p.Place == "":
		return "Publication Reddit"
	case strings.HasPrefix(p.Place, "u/"):
		in = "de "
	}
	return "Publication " + in + p.Place
}

// Site is the site name of the item of post. The app knows by it that nothing but an address was read
// (RG-145, RG-154).
func (p RedditPost) Site() string { return "Reddit · " + cmp.Or(p.Place, "publication") }

// redditTitle is the title that segment, a decoded segment of an address, holds: on one line, with spaces
// for underscores and a capital first letter, without the characters that hide or turn a text. "" when no
// letter nor digit is left.
func redditTitle(segment string) string {
	spaced := strings.Map(func(r rune) rune {
		switch {
		case r == '_' || unicode.IsSpace(r):
			return ' '
		case unicode.IsControl(r), unicode.Is(unicode.Cf, r):
			return -1
		}
		return r
	}, strings.ToValidUTF8(segment, ""))
	title := []rune(strings.Join(strings.Fields(spaced), " "))
	title = title[:min(len(title), maxRedditTitle)]
	if !strings.ContainsFunc(string(title), func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) {
		return ""
	}
	title[0] = unicode.ToUpper(title[0])
	return strings.TrimSpace(string(title))
}
