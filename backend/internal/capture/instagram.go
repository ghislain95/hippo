package capture

import "strings"

// InstagramPost names a reel (Kind "reel") or a post (Kind "p") of Instagram by its id (RG-104).
type InstagramPost struct{ Kind, ID string }

const (
	// minInstagramID and maxInstagramID bound an id, in characters. Those of public reels have 11;
	// the lower bound keeps /reels/audio/… out, the upper one takes the longer ids of private
	// accounts (reel-caption design D1).
	minInstagramID = 10
	maxInstagramID = 40
	// maxInstagramUser is the longest user name of Instagram.
	maxInstagramUser = 30
)

// instagramKinds are the kinds of the path segments that come before an id.
var instagramKinds = map[string]string{"reel": "reel", "reels": "reel", "p": "p"}

// InstagramPostOf returns the reel or the post that the address of host and path names: /reel/<id>,
// /reels/<id> or /p/<id> on a host of Instagram, alone or after one user name; what follows the id
// is ignored. host and path are those of url.URL (Hostname, Path). It is the only judge of such an
// address: the normalisation of a link (RG-05) and its extraction (RG-104) both ask it.
func InstagramPostOf(host, path string) (InstagramPost, bool) {
	if !IsInstagram(host) {
		return InstagramPost{}, false
	}
	segments := strings.Split(strings.TrimPrefix(path, "/"), "/")
	// What follows /share/ is a token, not an id, and would pass for one: share is no user name.
	if instagramKinds[segments[0]] == "" && isInstagramUser(segments[0]) && !strings.EqualFold(segments[0], "share") {
		segments = segments[1:]
	}
	if len(segments) < 2 {
		return InstagramPost{}, false
	}
	kind, id := instagramKinds[segments[0]], segments[1]
	if kind == "" || !isInstagramID(id) {
		return InstagramPost{}, false
	}
	return InstagramPost{Kind: kind, ID: id}, true
}

// IsInstagram tells whether host, without port, serves the reels and the posts of Instagram.
func IsInstagram(host string) bool {
	switch strings.TrimSuffix(strings.ToLower(host), ".") {
	case "instagram.com", "www.instagram.com", "m.instagram.com":
		return true
	default:
		return false
	}
}

func isInstagramID(id string) bool {
	return len(id) >= minInstagramID && len(id) <= maxInstagramID && madeOf(id, "-_")
}

func isInstagramUser(name string) bool {
	return name != "" && len(name) <= maxInstagramUser && madeOf(name, "._")
}

// madeOf tells whether s holds only ASCII letters, digits and characters of others.
func madeOf(s, others string) bool {
	for _, c := range []byte(s) {
		switch {
		case 'a' <= c && c <= 'z', 'A' <= c && c <= 'Z', '0' <= c && c <= '9', strings.IndexByte(others, c) >= 0:
		default:
			return false
		}
	}
	return true
}
