package extraction_test

import (
	"context"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

// The tests of this file check which address the reading child gives for the cover of a link (RG-147,
// item-covers design D2), on fictional pages. What becomes of it is in worker_cover_test.go.

// metas is an HTML page whose head holds the given pairs, a property or a name then its content.
func metas(pairs ...string) []byte {
	page := `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Une page</title>`
	for i := 0; i < len(pairs); i += 2 {
		attribute := "property"
		if strings.HasPrefix(pairs[i], "twitter:") {
			attribute = "name"
		}
		page += `<meta ` + attribute + `="` + pairs[i] + `" content="` + pairs[i+1] + `">`
	}
	return []byte(page + `</head><body><p>Un texte court.</p></body></html>`)
}

func TestPageCoverAddress(t *testing.T) {
	t.Parallel()
	const page = "https://blog.example.com/posts/a"
	long := "https://img.example.com/" + strings.Repeat("a", 2048)
	for _, c := range []struct {
		name string
		body []byte
		want string
	}{
		{"og:image goes before the others", metas("twitter:image", "https://img.example.com/t.jpg", "og:image", "https://img.example.com/o.jpg"), "https://img.example.com/o.jpg"},
		{"og:image:url", metas("twitter:image", "https://img.example.com/t.jpg", "og:image:url", "https://img.example.com/u.jpg"), "https://img.example.com/u.jpg"},
		{"og:image:secure_url", metas("twitter:image", "https://img.example.com/t.jpg", "og:image:secure_url", "https://img.example.com/s.jpg"), "https://img.example.com/s.jpg"},
		{"twitter:image", metas("twitter:image:src", "https://img.example.com/r.jpg", "twitter:image", "https://img.example.com/t.jpg"), "https://img.example.com/t.jpg"},
		{"twitter:image:src", metas("twitter:image:src", "https://img.example.com/r.jpg"), "https://img.example.com/r.jpg"},
		{"the first of several og:image", metas("og:image", "https://img.example.com/1.jpg", "og:image", "https://img.example.com/2.jpg"), "https://img.example.com/1.jpg"},
		{"the size of an image is not an image", metas("og:image:width", "1200", "og:image:alt", "Une image"), ""},
		{"from the root of the site", metas("og:image", "/img/cover.jpg"), "https://blog.example.com/img/cover.jpg"},
		{"from the page", metas("og:image", "cover.jpg?v=2"), "https://blog.example.com/posts/cover.jpg?v=2"},
		{"without scheme", metas("og:image", "//img.example.com/c.jpg"), "https://img.example.com/c.jpg"},
		{"http is asked in https", metas("og:image", "http://img.example.com/c.jpg"), "https://img.example.com/c.jpg"},
		{"http on its own port", metas("og:image", "http://img.example.com:80/c.jpg"), "https://img.example.com/c.jpg"},
		{"spaces around, a fragment and an account are left out", metas("og:image", "  https://me:secret@img.example.com/c.jpg#top "), "https://img.example.com/c.jpg"},
		{"data: gives way to the next", metas("og:image", "data:image/png;base64,iVBORw0KGgo=", "twitter:image", "https://img.example.com/t.jpg"), "https://img.example.com/t.jpg"},
		{"an unusable og:image gives way to the next one", metas("og:image", "blob:https://blog.example.com/1", "og:image", "https://img.example.com/2.jpg"), "https://img.example.com/2.jpg"},
		{"another scheme is ignored", metas("og:image", "ftp://img.example.com/c.jpg", "og:image:url", "file:///etc/hosts", "twitter:image", "javascript:alert(1)"), ""},
		{"no host", metas("og:image", "https:///c.jpg"), ""},
		{"empty", metas("og:image", " "), ""},
		{"not an address", metas("og:image", "https://img.example.com/%zz"), ""},
		{"above 2048 characters", metas("og:image", long, "twitter:image", "https://img.example.com/t.jpg"), "https://img.example.com/t.jpg"},
		{"the page itself gives way to the next", metas("og:image", "#", "og:image:url", "?", "og:image:secure_url", page, "twitter:image", "https://img.example.com/t.jpg"), "https://img.example.com/t.jpg"},
		{"the page itself in http, with a fragment", metas("og:image", "http://BLOG.example.com:80/posts/a#top", "twitter:image", "a"), ""},
		{"beside the page", metas("og:image", "/posts/a.jpg"), "https://blog.example.com/posts/a.jpg"},
		{"the page with a query of its own", metas("og:image", "?image=1"), "https://blog.example.com/posts/a?image=1"},
		{"a page without image", pagestest.MetaOnly("Un titre", "Une description"), ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			resp := extraction.Response{Status: 200, ContentType: "text/html; charset=utf-8", Body: c.body, URL: mustURL(t, page)}
			if got := extraction.ReadResponse(resp, "blog.example.com").Cover; got != c.want {
				t.Errorf("cover = %q, want %q", got, c.want)
			}
		})
	}

	t.Run("the page itself is not its image, whatever its address", func(t *testing.T) {
		for _, address := range []string{"https://blog.example.com", "https://blog.example.com/", "https://blog.example.com/a?id=3", "http://blog.example.com/a?id=3"} {
			for _, image := range []string{"#", "?", "?#top", address, address + "#top"} {
				resp := extraction.Response{Status: 200, ContentType: "text/html; charset=utf-8", Body: metas("og:image", image), URL: mustURL(t, address)}
				if got := extraction.ReadResponse(resp, "blog.example.com").Cover; got != "" {
					t.Errorf("%s with the image %q: cover = %q, want none", address, image, got)
				}
			}
		}
	})

	t.Run("a page read whole and one with a paywall give it through the child", func(t *testing.T) {
		const image = `<meta property="og:image" content="/img/cover.jpg">`
		full := strings.Replace(string(fixture(t, "article.html")), "<head>", "<head>"+image, 1)
		for mode, body := range map[string][]byte{"full": []byte(full), "fallback": metas("og:image", "/img/cover.jpg")} {
			resp := extraction.Response{Status: 200, ContentType: "text/html; charset=utf-8", Body: body, URL: mustURL(t, page)}
			out, err := extraction.ReadInChild(context.Background(), childArgv(extraction.ChildCommand), extraction.ReadTimeout, resp, "blog.example.com")
			if err != nil || out.Extraction.Mode != mode || out.Cover != "https://blog.example.com/img/cover.jpg" {
				t.Errorf("outcome %s with the cover %q, %v; want %s and /img/cover.jpg of the site", out.Extraction.Mode, out.Cover, err, mode)
			}
		}
	})

	t.Run("an error page gives none", func(t *testing.T) {
		resp := extraction.Response{Status: 404, ContentType: "text/html", Body: metas("og:image", "/img/404.jpg"), URL: mustURL(t, page)}
		if got := extraction.ReadResponse(resp, "blog.example.com").Cover; got != "" {
			t.Errorf("cover = %q, want none", got)
		}
	})
}

func TestReelCoverAddress(t *testing.T) {
	t.Parallel()
	const id, cover = "FAKEREEL001", "https://scontent.example.com/v/c.jpg?oh=1"
	for _, c := range []struct {
		name string
		body []byte
		want string
	}{
		{"the picture of the embed page", pagestest.ReelPage(pagestest.Reel{ID: id, Caption: "Une légende", Seconds: 12, CoverURL: cover}), cover},
		{"without caption too", pagestest.ReelPage(pagestest.Reel{ID: id, Seconds: 12, CoverURL: cover}), cover},
		{"none given", pagestest.ReelPage(pagestest.Reel{ID: id, Caption: "Une légende", NoCover: true}), ""},
		{"another reel's", pagestest.ReelPage(pagestest.Reel{ID: "FAKEREEL002", Caption: "Une légende", CoverURL: cover}), ""},
		{"an address that is not one", pagestest.ReelPage(pagestest.Reel{ID: id, Caption: "Une légende", CoverURL: "data:image/png;base64,AA"}), ""},
		{"a relative one", pagestest.ReelPage(pagestest.Reel{ID: id, Caption: "Une légende", CoverURL: "/v/c.jpg"}), ""},
	} {
		t.Run(c.name, func(t *testing.T) {
			out, err := extraction.ReadReelInChild(context.Background(), childArgv(extraction.ChildCommand), c.body, id, "instagram.com")
			if err != nil || out.Cover != c.want {
				t.Errorf("cover = %q, %v; want %q", out.Cover, err, c.want)
			}
		})
	}
}

func TestVideoCoverAddress(t *testing.T) {
	t.Parallel()
	const id = "FAKEvideo01"
	video := func(thumbnails any) []byte {
		details := pagestest.Details(pagestest.Video{ID: id, Title: "Une vidéo", Author: "Une chaîne"})
		details["thumbnail"] = thumbnails
		return videoPage(details)
	}
	list := func(entries ...any) map[string]any { return map[string]any{"thumbnails": entries} }
	size := func(url string, width any) map[string]any {
		return map[string]any{"url": url, "width": width, "height": 90}
	}
	for _, c := range []struct {
		name string
		body []byte
		want string
	}{
		{"the widest", video(list(size("https://i.example.com/1.jpg", 168), size("https://i.example.com/3.jpg", 1920), size("https://i.example.com/2.jpg", 336))), "https://i.example.com/3.jpg"},
		{"the widest that is an address", video(list(size("https://i.example.com/1.jpg", 168), size("data:image/png;base64,AA", 1920))), "https://i.example.com/1.jpg"},
		{"sizes left out", video(list(map[string]any{"url": "https://i.example.com/1.jpg"}, map[string]any{"url": "https://i.example.com/2.jpg"})), "https://i.example.com/2.jpg"},
		{"an entry of another type is skipped", video(list("x", 3, size("https://i.example.com/1.jpg", "wide"), size("https://i.example.com/2.jpg", 168))), "https://i.example.com/2.jpg"},
		{"an empty list", video(list()), ""},
		{"of another type", video("none"), ""},
		{"a page without player data gives its og:image", metas("og:image", "https://i.example.com/og.jpg"), "https://i.example.com/og.jpg"},
	} {
		t.Run(c.name, func(t *testing.T) {
			out, err := extraction.ReadVideoInChild(context.Background(), childArgv(extraction.ChildCommand), extraction.ReadTimeout, c.body, id, "youtube.com")
			if err != nil || out.Cover != c.want {
				t.Errorf("cover = %q, %v; want %q", out.Cover, err, c.want)
			}
		})
	}
}
