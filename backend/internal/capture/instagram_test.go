package capture_test

import (
	"net/url"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

func TestInstagramPostOf(t *testing.T) {
	const id = "AAAAAAAAAA1"
	reel, post := capture.InstagramPost{Kind: "reel", ID: id}, capture.InstagramPost{Kind: "p", ID: id}
	none := capture.InstagramPost{}
	withID := func(id string) capture.InstagramPost { return capture.InstagramPost{Kind: "reel", ID: id} }
	cases := []struct {
		name, url string
		want      capture.InstagramPost // none when the address names no reel nor post
	}{
		// Each form of the address.
		{"reel", "https://www.instagram.com/reel/" + id + "/", reel},
		{"reel without trailing slash", "https://www.instagram.com/reel/" + id, reel},
		{"reel with a query and a fragment", "https://www.instagram.com/reel/" + id + "/?abcd=x1#top", reel},
		{"reels", "https://www.instagram.com/reels/" + id + "/", reel},
		{"post", "https://www.instagram.com/p/" + id + "/?img_index=2", post},
		{"reel of a user", "https://www.instagram.com/example.user/reel/" + id + "/", reel},
		{"reels of a user", "https://www.instagram.com/example_user/reels/" + id, reel},
		{"post of a user", "https://www.instagram.com/Example.User_9/p/" + id, post},
		{"user name of 30 characters", "https://www.instagram.com/" + strings.Repeat("u", 30) + "/reel/" + id, reel},
		{"segments after the id", "https://www.instagram.com/reel/" + id + "/embed/captioned/", reel},
		{"escaped id", "https://www.instagram.com/reel/AAAAAAAAAA%31/", reel},
		{"over http", "http://www.instagram.com/reel/" + id, reel},

		// Hosts.
		{"without www", "https://instagram.com/reel/" + id, reel},
		{"mobile site", "https://m.instagram.com/reel/" + id, reel},
		{"host in capitals", "https://WWW.Instagram.COM/reel/" + id, reel},
		{"host with a final dot", "https://www.instagram.com./reel/" + id, reel},
		{"host with a port", "https://www.instagram.com:8443/reel/" + id, reel},
		{"another subdomain", "https://business.instagram.com/reel/" + id, none},
		{"Instagram under another domain", "https://www.instagram.com.example.com/reel/" + id, none},
		{"a domain ending like Instagram", "https://notinstagram.com/reel/" + id, none},
		{"user info naming Instagram", "https://www.instagram.com@example.com/reel/" + id, none},
		{"another top-level domain", "https://www.instagram.example/reel/" + id, none},

		// Ids.
		{"id of 9 characters", "https://www.instagram.com/reel/" + strings.Repeat("A", 9), none},
		{"id of 10 characters", "https://www.instagram.com/reel/" + strings.Repeat("A", 10), withID(strings.Repeat("A", 10))},
		{"id of 40 characters", "https://www.instagram.com/reel/" + strings.Repeat("A", 40), withID(strings.Repeat("A", 40))},
		{"id of 41 characters", "https://www.instagram.com/reel/" + strings.Repeat("A", 41), none},
		{"id with a dash and an underscore", "https://www.instagram.com/reel/a-b_c-D_E-9", withID("a-b_c-D_E-9")},
		{"id with a dot", "https://www.instagram.com/reel/AAAAAAAAA.1", none},
		{"id with an accent", "https://www.instagram.com/reel/AAAAAAAAAAé", none},
		{"id with an escaped slash", "https://www.instagram.com/reel/AAAAA%2FAAAAA1", none},

		// Addresses that name neither.
		{"home page", "https://www.instagram.com/", none},
		{"profile", "https://www.instagram.com/example.user/", none},
		{"profile whose name looks like an id", "https://www.instagram.com/AAAAAAAAAA1/", none},
		{"reels of a profile", "https://www.instagram.com/example.user/reels/", none},
		{"reel without id", "https://www.instagram.com/reel/", none},
		{"shared reel", "https://www.instagram.com/share/reel/BBBBBBBBB2", none},
		{"shared post", "https://www.instagram.com/share/p/BBBBBBBBB2/", none},
		{"shared, in capitals", "https://www.instagram.com/Share/reel/BBBBBBBBB2", none},
		{"audio of reels", "https://www.instagram.com/reels/audio/1234567890123/", none},
		{"story", "https://www.instagram.com/stories/example.user/1234567890123/", none},
		{"another kind", "https://www.instagram.com/tv/" + id, none},
		{"two segments before the kind", "https://www.instagram.com/a/b/reel/" + id, none},
		{"user name of 31 characters", "https://www.instagram.com/" + strings.Repeat("u", 31) + "/reel/" + id, none},
		{"user name with another character", "https://www.instagram.com/example-user/reel/" + id, none},
		{"empty first segment", "https://www.instagram.com//reel/" + id, none},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			u, err := url.Parse(tc.url)
			if err != nil {
				t.Fatal(err)
			}
			got, ok := capture.InstagramPostOf(u.Hostname(), u.Path)
			if ok != (tc.want != none) || got != tc.want {
				t.Errorf("InstagramPostOf(%s) = %+v, %v; want %+v", tc.url, got, ok, tc.want)
			}
		})
	}
}
