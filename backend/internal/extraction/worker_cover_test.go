package extraction_test

import (
	"bytes"
	"compress/zlib"
	"encoding/binary"
	"fmt"
	"hash/crc32"
	"image"
	"image/color"
	"image/png"
	"io/fs"
	"net"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/imagecopy"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The cover of a new link (RG-147): the scenarios of openspec/specs/item-covers/
// spec.md that the worker answers, one subtest each, named after it, grouped by requirement. The
// images are fictional and made here, the copier is the real child. The nights are in
// worker_night_test.go.

// coverFiles lists the files of the covers, relative to their folder.
func (h *harness) coverFiles() (files []string) {
	h.t.Helper()
	err := filepath.WalkDir(h.covers.Path, func(path string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		rel, err := filepath.Rel(h.covers.Path, path)
		files = append(files, filepath.ToSlash(rel))
		return err
	})
	if err != nil {
		h.t.Fatal(err)
	}
	return files
}

// wantCover checks that the item id of the owner has a cover of width × height, whose file is a JPEG of
// that size, and returns the file.
func (h *harness) wantCover(id string, width, height int) []byte {
	h.t.Helper()
	cover := h.item(h.owner, id).Cover
	if cover == nil {
		h.t.Fatalf("item %s has no cover: %+v\n%s", id, storetest.Cover(h.t, h.dbPath, h.owner, id), h.logs)
	}
	raw, err := os.ReadFile(filepath.Join(h.covers.Path, h.owner, cover.ID+".jpg"))
	if err != nil {
		h.t.Fatal(err)
	}
	config, format, err := image.DecodeConfig(bytes.NewReader(raw))
	if err != nil || format != "jpeg" || config.Width != width || config.Height != height || cover.Width != width || cover.Height != height {
		h.t.Fatalf("cover %d × %d, file %s %d × %d (%v); want a JPEG of %d × %d", cover.Width, cover.Height, format, config.Width, config.Height, err, width, height)
	}
	return raw
}

// wantNoCover checks that the item id of the owner has no cover, and how its look ended: outcome, or ""
// when it was never looked for.
func (h *harness) wantNoCover(id, outcome string) {
	h.t.Helper()
	if cover := h.item(h.owner, id).Cover; cover != nil {
		h.t.Errorf("item %s has the cover %+v, want none", id, cover)
	}
	got := ""
	if row := storetest.Cover(h.t, h.dbPath, h.owner, id); row != nil {
		got = row.Outcome
	}
	if got != outcome {
		h.t.Errorf("item %s: outcome %q, want %q\n%s", id, got, outcome, h.logs)
	}
}

// wantNoFile checks that no file of a cover nor of a download is left.
func (h *harness) wantNoFile() {
	h.t.Helper()
	if files := h.coverFiles(); len(files) != 0 {
		h.t.Errorf("covers left: %v", files)
	}
	h.wantEmptyTemp()
}

func (h *harness) wantEmptyTemp() {
	h.t.Helper()
	if entries, err := os.ReadDir(h.tmpPath); err != nil || len(entries) != 0 {
		h.t.Errorf("temporary folder: %v, %v; want it empty", entries, err)
	}
}

// image serves body at rawURL as contentType.
func (w *web) image(rawURL string, body []byte) { w.page(rawURL, "image/jpeg", body) }

// withImage serves, at rawURL, a page without main text whose og:image is cover.
func (w *web) withImage(rawURL, cover string) {
	w.page(rawURL, "text/html; charset=utf-8", metas("og:image", cover))
}

const (
	coverPage  = "https://blog.example.com/a"
	coverImage = "https://img.example.com/a.jpg"
)

func TestCoverOfANewLink(t *testing.T) {
	t.Parallel()
	photo := imagetest.JPEG(640, 480)

	t.Run("The cover of a link is the image its page gives", func(t *testing.T) {
		t.Run("The preview image of a page becomes the cover", func(t *testing.T) {
			h := newHarness(t)
			const other = "https://img.example.com/t.jpg"
			h.web.page(coverPage, "text/html", metas("twitter:image", other, "og:image", coverImage))
			h.web.image(coverImage, photo)
			h.web.image(other, photo)
			item := h.extractLink(coverPage)
			h.wantCover(item.ID, 640, 480)
			h.wantAsked("blog.example.com/a", "img.example.com/a.jpg")
		})

		t.Run("Verification page that passes on the image of the page", func(t *testing.T) {
			h := newHarness(t)
			passedOn := []byte(`<meta property="og:image" content="` + coverImage + `"></head>`)
			h.web.page(coverPage, "text/html", bytes.Replace(fixture(t, "verification-anubis.html"), []byte("</head>"), passedOn, 1))
			h.web.image(coverImage, photo)
			item := h.extractLink(coverPage)
			assertFallback(t, h, item, "blog.example.com")
			assertVerification(t, h)
			h.wantCover(item.ID, 640, 480)
		})

		t.Run("The Twitter image serves without og:image", func(t *testing.T) {
			h := newHarness(t)
			h.web.page(coverPage, "text/html", metas("twitter:image", coverImage))
			h.web.image(coverImage, photo)
			h.wantCover(h.extractLink(coverPage).ID, 640, 480)
		})

		t.Run("A relative image address follows the final page", func(t *testing.T) {
			h := newHarness(t)
			h.web.redirect(coverPage, "https://news.example.com/final/a")
			h.web.withImage("https://news.example.com/final/a", "/img/cover.jpg")
			h.web.image("https://news.example.com/img/cover.jpg", photo)
			h.wantCover(h.extractLink(coverPage).ID, 640, 480)
			h.wantAsked("blog.example.com/a", "news.example.com/final/a", "news.example.com/img/cover.jpg")
		})

		t.Run("A page without main text still gives its cover", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			h.web.image(coverImage, photo)
			item := h.extractLink(coverPage)
			assertExtracted(t, item, "fallback")
			h.wantCover(item.ID, 640, 480)
		})

		t.Run("A reel has the cover its page gives", func(t *testing.T) {
			h := newHarness(t)
			const video, cover = "https://scontent.example.com/v/1.mp4", "https://scontent.example.com/v/1.jpg"
			h.web.embed(pagestest.Reel{ID: "FAKEREEL001", Caption: "Une légende", Seconds: 12, VideoURL: video, CoverURL: cover})
			h.web.image(cover, imagetest.JPEG(450, 800))
			item := h.extractLink("https://www.instagram.com/reel/FAKEREEL001/")
			assertExtracted(t, item, "full")
			h.wantCover(item.ID, 450, 800)
			h.wantAsked("www.instagram.com/reel/FAKEREEL001/embed/captioned/", "scontent.example.com/v/1.jpg")
		})

		// The embed page gives its picture even when it gives no caption: a second page is read for the
		// text, not for the image (deviation of D2 written in design.md).
		t.Run("a reel without caption has the cover of its embed page", func(t *testing.T) {
			h := newHarness(t)
			const cover = "https://scontent.example.com/v/1.jpg"
			h.web.embed(pagestest.Reel{ID: "FAKEREEL001", CoverURL: cover})
			h.web.withImage("https://www.instagram.com/reel/FAKEREEL001/", "https://scontent.example.com/v/og.jpg")
			h.web.image(cover, photo)
			h.wantCover(h.extractLink("https://www.instagram.com/reel/FAKEREEL001/").ID, 640, 480)
		})

		t.Run("a reel whose embed page gives no picture has the one of its page", func(t *testing.T) {
			h := newHarness(t)
			const cover = "https://scontent.example.com/v/og.jpg"
			h.web.embed(pagestest.Reel{ID: "FAKEREEL001", NoCover: true})
			h.web.withImage("https://www.instagram.com/reel/FAKEREEL001/", cover)
			h.web.image(cover, photo)
			h.wantCover(h.extractLink("https://www.instagram.com/reel/FAKEREEL001/").ID, 640, 480)
		})

		t.Run("A video has its largest thumbnail", func(t *testing.T) {
			h := newHarness(t)
			details := pagestest.Details(tuningTalk("Une description"))
			var list []map[string]any
			for _, width := range []int{168, 196, 246, 336, 1280} {
				address := fmt.Sprintf("https://i.example.com/vi/%d.jpg", width)
				list = append(list, map[string]any{"url": address, "width": width, "height": width * 9 / 16})
				h.web.image(address, imagetest.JPEG(width, width*9/16))
			}
			details["thumbnail"] = map[string]any{"thumbnails": list}
			id := tuningTalk("").ID
			h.web.videoPage(id, videoPage(details))
			item := h.extractLink("https://youtu.be/" + id)
			h.wantCover(item.ID, 800, 450)
			h.wantAsked("www.youtube.com/watch", "i.example.com/vi/1280.jpg")
		})

		t.Run("What has no page image asks for none", func(t *testing.T) {
			h := newHarness(t)
			const pdf, linkOnly, bare, missing = "https://doc.example.com/a.pdf", "https://le-cap.example.com/a", "https://blog.example.com/bare", "https://blog.example.com/404"
			h.web.page(pdf, "application/pdf", articlePDF())
			h.web.withImage(linkOnly, coverImage)
			h.edition(h.owner, article(linkOnly, true))
			h.web.page(bare, "text/html", fixture(t, "article.html"))
			h.web.handle(missing, func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Type", "text/html")
				rw.WriteHeader(http.StatusNotFound)
				_, _ = rw.Write(metas("og:image", coverImage))
			})
			h.web.image(coverImage, photo)
			text := "Une note"
			noted, err := h.capture.Capture(t.Context(), h.owner, capture.Request{Note: &text})
			if err != nil {
				t.Fatal(err)
			}
			pictured := h.captureImage(imagetest.PNG(300, 200))
			unread := map[string]string{noted.Item.ID: "", h.keep(linkOnly).ID: ""}
			for _, address := range []string{pdf, bare, missing} {
				unread[h.captureLink(address, false).ID] = store.CoverNone // settled: the night leaves them alone
			}
			h.start()
			for id, outcome := range unread {
				if item := h.item(h.owner, id); item.Status != "extracted" {
					t.Errorf("item %s is %s, want extracted", id, item.Status)
				}
				h.wantNoCover(id, outcome)
			}
			h.wantCover(pictured.ID, 300, 200) // a copy of itself
			if n := h.web.requestsTo(coverImage); n != 0 {
				t.Errorf("an image was asked %d times, want never", n)
			}
			if files := h.coverFiles(); len(files) != 2 {
				t.Errorf("files %v, want the captured image and its copy alone", files)
			}
			h.wantEmptyTemp()
		})
	})

	t.Run("A cover never delays nor fails an extraction", func(t *testing.T) {
		t.Run("The item is extracted before its cover comes", func(t *testing.T) {
			h := newHarness(t)
			image := strings.Replace(string(fixture(t, "article.html")), "<head>", `<head><meta property="og:image" content="`+coverImage+`">`, 1)
			h.web.page(coverPage, "text/html", []byte(image))
			asked, answer := h.web.held(t, coverImage, photo)
			h.start()
			id := h.captureLink(coverPage, false).ID
			waitFor(t, asked, "the image was never asked")
			item := h.item(h.owner, id)
			assertExtracted(t, item, "full")
			if content := h.content(id); content == nil || *content == "" || item.Title == "" || item.Cover != nil {
				t.Errorf("item %+v while the image is awaited, want its title and content, and no cover yet", item)
			}
			close(answer)
			h.waitPass()
			h.wantCover(id, 640, 480)
		})

		t.Run("a cover advances the revision of its item once, no cover does not", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			h.web.image(coverImage, photo)
			h.web.withImage("https://blog.example.com/b", "https://img.example.com/404.jpg")
			h.start()
			for address, writes := range map[string]int64{coverPage: 2, "https://blog.example.com/b": 1} {
				before := h.captureLink(address, false)
				h.waitPass()
				if got := h.item(h.owner, before.ID).ChangeSeq; got != before.ChangeSeq+writes {
					t.Errorf("change_seq %d after %d, want %d writes", got, before.ChangeSeq, writes)
				}
			}
		})

		// Whoever refuses for good, or answers badly, gives none; the rest of « A cover that does not come
		// is not asked again » is in worker_night_test.go.
		for _, c := range []struct {
			name, outcome string
			prepare       func(h *harness)
		}{
			{"an outage of the network while the image is asked leaves it for later", store.CoverLater, func(h *harness) { h.web.failHost("img.example.com") }},
			{"a disk without room leaves it for later", store.CoverLater, func(h *harness) { h.covers.Full.Store(true) }},
			{"no room for the download leaves it for later", store.CoverLater, func(h *harness) {
				extraction.SetFreeSpace(h.tmp, func() (uint64, bool, error) { return 0, true, nil })
			}},
			{"a copier that cannot start leaves it for later", store.CoverLater, func(h *harness) {
				h.copier = imagecopy.NewCopier([]string{filepath.Join(h.tmpPath, "missing")}, extraction.CoverLimits())
			}},
			{"a copier that crashes gives none", store.CoverNone, func(h *harness) {
				h.copier = imagecopy.NewCopier(childArgv(crashChild), extraction.CoverLimits())
			}},
			{"a site that waits for a proof gives none", store.CoverNone, func(h *harness) { h.web.status(coverImage, http.StatusTooManyRequests) }},
		} {
			t.Run(c.name, func(t *testing.T) {
				h := newHarness(t)
				h.web.withImage(coverPage, coverImage)
				h.web.image(coverImage, photo)
				c.prepare(h)
				item := h.extractLink(coverPage)
				assertExtracted(t, item, "fallback")
				h.wantNoCover(item.ID, c.outcome)
				h.wantNoFile()
			})
		}
	})

	t.Run("A page that names itself as its image is asked once", func(t *testing.T) {
		for name, image := range map[string]string{"a fragment": "#", "a query": "?", "its address": coverPage} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				h.web.withImage(coverPage, image)
				h.wantNoCover(h.extractLink(coverPage).ID, store.CoverNone)
				h.wantAsked("blog.example.com/a")
			})
		}
	})

	// Neither a reel nor a post: Instagram shows a profile to nobody but its members.
	t.Run("a profile of Instagram behind the login page has none", func(t *testing.T) {
		h := newHarness(t)
		const login = "https://www.instagram.com/accounts/login/"
		h.web.withImage(login, coverImage) // its logo
		h.web.image(coverImage, photo)
		h.web.redirect("https://www.instagram.com/un.profil/", login)
		h.wantNoCover(h.extractLink("https://www.instagram.com/un.profil/").ID, store.CoverNone)
		if n := h.web.requestsTo(coverImage); n != 0 {
			t.Error("the image of the login page was asked")
		}
	})

	t.Run("a refusal of Instagram leaves the cover for later", func(t *testing.T) {
		const reel, embed = "https://www.instagram.com/reel/FAKEREEL001/", "https://www.instagram.com/reel/FAKEREEL001/embed/captioned/"
		login := func(h *harness) {
			h.web.withImage("https://www.instagram.com/accounts/login/", coverImage) // its logo
		}
		for name, prepare := range map[string]func(h *harness){
			"429": func(h *harness) {
				h.web.status(embed, http.StatusTooManyRequests)
				h.web.status(reel, http.StatusTooManyRequests)
			},
			"the login page": func(h *harness) {
				login(h)
				h.web.redirect(embed, "https://www.instagram.com/accounts/login/")
				h.web.redirect(reel, "https://www.instagram.com/accounts/login/")
			},
			"an embed page without data, then the login page": func(h *harness) {
				login(h)
				h.web.page(embed, "text/html", pagestest.EmbedPage())
				h.web.redirect(reel, "https://www.instagram.com/accounts/login/")
			},
			"429 for the image": func(h *harness) {
				h.web.embed(pagestest.Reel{ID: "FAKEREEL001", Caption: "Une légende", CoverURL: "https://scontent.example.com/1.jpg"})
				h.web.status("https://scontent.example.com/1.jpg", http.StatusTooManyRequests)
			},
		} {
			t.Run(name, func(t *testing.T) {
				h := newHarness(t)
				h.web.image(coverImage, photo)
				prepare(h)
				item := h.extractLink(reel)
				if item.Status != "extracted" {
					t.Fatalf("status %s, want extracted", item.Status)
				}
				h.wantNoCover(item.ID, store.CoverLater)
				if n := h.web.requestsTo(coverImage); n != 0 {
					t.Error("the image of the login page was asked")
				}
			})
		}
	})

	t.Run("The address of an image follows the network policy", func(t *testing.T) {
		t.Run("An image on the home network is never asked", func(t *testing.T) {
			h := newHarness(t)
			// The home network is another server of this machine, which the policy refuses.
			home, err := new(net.ListenConfig).Listen(t.Context(), "tcp", "127.0.0.1:0")
			if err != nil {
				t.Fatal(err)
			}
			var received atomic.Int64
			go func() {
				for {
					conn, err := home.Accept()
					if err != nil {
						return
					}
					received.Add(1)
					_ = conn.Close()
				}
			}()
			t.Cleanup(func() { _ = home.Close() })
			address := netip.MustParseAddrPort(home.Addr().String())
			h.policy.policy = func(a netip.AddrPort) bool { return a == h.web.addr }
			h.web.resolveTo("nas.example.com", address)
			h.web.withImage(coverPage, "https://nas.example.com/admin.jpg")
			h.web.withImage("https://blog.example.com/b", "https://img.example.com/moved.jpg")
			h.web.redirect("https://img.example.com/moved.jpg", "https://nas.example.com/admin.jpg")
			h.web.withImage("https://blog.example.com/c", "https://"+address.String()+"/admin.jpg")
			ids := []string{}
			for _, page := range []string{coverPage, "https://blog.example.com/b", "https://blog.example.com/c"} {
				ids = append(ids, h.captureLink(page, false).ID)
			}
			h.start()
			for _, id := range ids {
				h.wantNoCover(id, store.CoverNone)
			}
			if n := received.Load(); n != 0 {
				t.Errorf("the home network received %d connections, want none", n)
			}
			if n := h.web.requestsTo("https://img.example.com/moved.jpg"); n != 1 {
				t.Errorf("the image that redirects was asked %d times: the test proves nothing", n)
			}
			if asked := h.policy.addresses(); !slices.Contains(asked, address) {
				t.Errorf("the policy was never asked about the home network: %v", asked)
			}
		})

		t.Run("An image too heavy is not kept", func(t *testing.T) {
			h := newHarness(t)
			var sent atomic.Int64
			h.web.withImage(coverPage, coverImage)
			h.web.handle(coverImage, func(rw http.ResponseWriter, _ *http.Request) {
				chunk := make([]byte, 64<<10)
				for range 1024 { // 64 MiB, without Content-Length
					n, err := rw.Write(chunk)
					if err != nil {
						return
					}
					sent.Add(int64(n))
				}
			})
			h.wantNoCover(h.extractLink(coverPage).ID, store.CoverNone)
			if n := sent.Load(); n < extraction.MaxCoverSize || n > 3*extraction.MaxCoverSize {
				t.Errorf("the site sent %d bytes, want the download stopped just above %d", n, extraction.MaxCoverSize)
			}
			h.wantNoFile()
			h.wantLogged("too_large")
		})

		t.Run("The request of an image says nothing of the user", func(t *testing.T) {
			h := newHarness(t)
			h.web.handle(coverPage, func(rw http.ResponseWriter, _ *http.Request) {
				http.SetCookie(rw, &http.Cookie{Name: "visitor", Value: "42", Domain: "example.com", Path: "/", Secure: true})
				rw.Header().Set("Content-Type", "text/html")
				_, _ = rw.Write(metas("og:image", coverImage))
			})
			h.web.image(coverImage, photo)
			item := h.extractLink(coverPage + "?token=marqueur")
			h.wantCover(item.ID, 640, 480)
			headers := h.web.headersOf(coverImage)
			for _, name := range []string{"Cookie", "Referer", "Authorization", "Origin"} {
				if headers.Get(name) != "" {
					t.Errorf("%s = %q, want none", name, headers.Get(name))
				}
			}
			if accept := headers.Get("Accept"); accept != "image/jpeg,image/png,image/webp;q=0.9" {
				t.Errorf("Accept = %q", accept)
			}
			said := fmt.Sprint(headers, h.web.requested()[1:])
			for _, secret := range []string{"blog.example.com", "marqueur", item.ID, h.owner} {
				if strings.Contains(said, secret) {
					t.Errorf("the request of the image holds %q: %s", secret, said)
				}
			}
		})
	})

	t.Run("One small copy is kept and never the original", func(t *testing.T) {
		t.Run("A large photo is kept as a small copy", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			original := imagetest.WithEXIF(imagetest.JPEG(2400, 1600), imagetest.EXIF(binary.BigEndian, 0))
			camera, place := []byte(imagetest.FictionalModel), binary.BigEndian.AppendUint32(nil, imagetest.FictionalLatitude)
			if !bytes.Contains(original, camera) || !bytes.Contains(original, place) {
				t.Fatal("the photo holds no camera name nor place: the test proves nothing")
			}
			h.web.image(coverImage, original)
			item := h.extractLink(coverPage)
			raw := h.wantCover(item.ID, 800, 533)
			if len(raw) >= 300<<10 || bytes.Contains(raw, camera) || bytes.Contains(raw, place) || bytes.Contains(raw, []byte("Exif")) {
				t.Errorf("a cover of %d bytes, want less than 300 KiB without the metadata of the photo", len(raw))
			}
			if files := h.coverFiles(); len(files) != 1 {
				t.Errorf("files %v, want the copy alone", files)
			}
			h.wantEmptyTemp()
		})

		t.Run("A small image is not enlarged", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			h.web.page(coverImage, "image/png", imagetest.PNG(400, 300))
			h.wantCover(h.extractLink(coverPage).ID, 400, 300)
		})

		t.Run("A useless image is not kept", func(t *testing.T) {
			h := newHarness(t)
			ids := map[[2]int]string{}
			for _, size := range [][2]int{{1, 1}, {199, 400}, {1600, 300}, {200, 200}} {
				name := fmt.Sprintf("%dx%d", size[0], size[1])
				h.web.withImage("https://blog.example.com/"+name, "https://img.example.com/"+name)
				h.web.image("https://img.example.com/"+name, imagetest.JPEG(size[0], size[1]))
				ids[size] = h.captureLink("https://blog.example.com/"+name, false).ID
			}
			h.start()
			for size, id := range ids {
				if size != [2]int{200, 200} {
					h.wantNoCover(id, store.CoverNone)
				}
			}
			h.wantCover(ids[[2]int{200, 200}], 200, 200)
			if files := h.coverFiles(); len(files) != 1 {
				t.Errorf("files %v, want the one of 200 × 200", files)
			}
		})

		t.Run("A file that is not an image is not kept", func(t *testing.T) {
			h := newHarness(t)
			for name, body := range map[string][]byte{
				"svg":  []byte(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600"/></svg>`),
				"html": fixture(t, "article.html"),
				"cut":  imagetest.JPEGCut(800, 600),
			} {
				h.web.withImage("https://blog.example.com/"+name, "https://img.example.com/"+name)
				h.web.image("https://img.example.com/"+name, body)
				h.captureLink("https://blog.example.com/"+name, false)
			}
			ids := h.queued(h.owner)
			h.start()
			for _, item := range ids {
				h.wantNoCover(item.ID, store.CoverNone)
			}
			h.wantNoFile()
		})

		// D5: an image that needs more than the memory of the child gives none, and the next link has its
		// cover. The image holds 8 million pixels of 16 bits a channel, 64 MB once decoded.
		t.Run("an image too heavy for the memory of the copy gives none", func(t *testing.T) {
			h := newHarness(t)
			h.web.withImage(coverPage, coverImage)
			heavy := deepPNG(t, 3200, 2500)
			if config, err := png.DecodeConfig(bytes.NewReader(heavy)); err != nil || config.ColorModel != color.NRGBA64Model {
				t.Fatalf("the image is not a PNG of 16 bits: %v", err)
			}
			h.web.page(coverImage, "image/png", heavy)
			h.web.withImage("https://blog.example.com/b", "https://img.example.com/b.jpg")
			h.web.image("https://img.example.com/b.jpg", photo)
			first, second := h.captureLink(coverPage, false), h.captureLink("https://blog.example.com/b", false)
			h.start()
			h.wantNoCover(first.ID, store.CoverNone)
			h.wantCover(second.ID, 640, 480)
			h.wantLogged("too_large")
		})
	})

	t.Run("An item deleted during the download keeps no cover", func(t *testing.T) {
		h := newHarness(t)
		h.web.withImage(coverPage, coverImage)
		asked, answer := h.web.held(t, coverImage, photo)
		h.start()
		id := h.captureLink(coverPage, false).ID
		waitFor(t, asked, "the image was never asked")
		before, err := h.store.ReadSync(t.Context(), h.owner, store.SyncWindow{Full: true, Limit: 100})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := h.store.DeleteItem(t.Context(), h.owner, id); err != nil {
			t.Fatal(err)
		}
		close(answer)
		h.waitPass()
		h.wantNoFile()
		after, err := h.store.ReadSync(t.Context(), h.owner, store.SyncWindow{From: before.Bound, Limit: 100})
		if err != nil || len(after.Items) != 0 || len(after.Tombstones) != 1 || after.Tombstones[0].ID != id {
			t.Errorf("the next sync holds the items %v and the tombstones %+v, %v; want the tombstone alone", after.Items, after.Tombstones, err)
		}
		if row := storetest.Cover(t, h.dbPath, h.owner, id); row != nil {
			t.Errorf("row %+v left for a deleted item", row)
		}
		if strings.Contains(h.logs.String(), `"level":"ERROR"`) {
			t.Errorf("logs hold an error:\n%s", h.logs)
		}
	})
}

// held serves body at rawURL once answer is closed: asked is closed at the first request.
func (w *web) held(t *testing.T, rawURL string, body []byte) (asked <-chan struct{}, answer chan struct{}) {
	t.Helper()
	first, answer := make(chan struct{}), make(chan struct{})
	var once sync.Once
	w.handle(rawURL, func(rw http.ResponseWriter, r *http.Request) {
		once.Do(func() { close(first) })
		select {
		case <-answer:
			_, _ = rw.Write(body)
		case <-r.Context().Done():
		}
	})
	return first, answer
}

func waitFor[T any](t *testing.T, done <-chan T, failure string) {
	t.Helper()
	select {
	case <-done:
	case <-time.After(waitLimit):
		t.Fatal(failure)
	}
}

// wantLogged checks that a line « item cover » gives reason.
func (h *harness) wantLogged(reason string) {
	h.t.Helper()
	for line := range strings.Lines(h.logs.String()) {
		if strings.Contains(line, `"msg":"item cover"`) && strings.Contains(line, `"reason":"`+reason+`"`) {
			return
		}
	}
	h.t.Errorf("no line « item cover » with the reason %q:\n%s", reason, h.logs)
}

// deepPNG is a transparent PNG of 16 bits a channel, written by hand: png.Encode tries five filters on
// each of its rows, which takes half a minute under the race detector.
func deepPNG(t testing.TB, width, height int) []byte {
	t.Helper()
	var pixels bytes.Buffer
	compressed, err := zlib.NewWriterLevel(&pixels, zlib.BestSpeed)
	if err != nil {
		t.Fatal(err)
	}
	row := make([]byte, 1+8*width) // no filter, then four channels of two bytes
	for range height {
		if _, err := compressed.Write(row); err != nil {
			t.Fatal(err)
		}
	}
	if err := compressed.Close(); err != nil {
		t.Fatal(err)
	}
	header := binary.BigEndian.AppendUint32(binary.BigEndian.AppendUint32(nil, uint32(width)), uint32(height))
	header = append(header, 16, 6, 0, 0, 0) // 16 bits, red green blue alpha
	file := []byte("\x89PNG\r\n\x1a\n")
	for _, chunk := range []struct {
		name string
		data []byte
	}{{"IHDR", header}, {"IDAT", pixels.Bytes()}, {"IEND", nil}} {
		file = binary.BigEndian.AppendUint32(file, uint32(len(chunk.data)))
		named := append([]byte(chunk.name), chunk.data...)
		file = binary.BigEndian.AppendUint32(append(file, named...), crc32.ChecksumIEEE(named))
	}
	return file
}
