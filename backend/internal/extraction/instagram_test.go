package extraction_test

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/extraction"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
)

const (
	// reelA is the fictional reel of the scenarios; reelC another one.
	reelA = "AAAAAAAAAA1"
	reelC = "CCCCCCCCCC3"
)

func TestInstagramAddresses(t *testing.T) {
	t.Parallel()
	for _, kind := range []string{"reel", "p"} {
		post := capture.InstagramPost{Kind: kind, ID: reelA}
		if got, want := extraction.EmbedPageOf(post).String(), "https://www.instagram.com/"+kind+"/"+reelA+"/embed/captioned/"; got != want {
			t.Errorf("embed page = %s, want %s", got, want)
		}
		if got, want := extraction.PostPageOf(post).String(), "https://www.instagram.com/"+kind+"/"+reelA+"/"; got != want {
			t.Errorf("page = %s, want %s", got, want)
		}
	}
}

// grivelle is the fictional reel of the reader's tests, with the caption of two lines caption.
func grivelle() pagestest.Reel {
	return pagestest.Reel{ID: reelA, Caption: "Three settings of Grivelle 👇\n\n1️⃣ The offline mode #dev", Seconds: 64.2}
}

// mediaWith is the data of the fictional reel with field set to value, or removed when value is nil.
func mediaWith(field string, value any) map[string]any {
	media := pagestest.ReelMedia(grivelle())
	if value == nil {
		delete(media, field)
	} else {
		media[field] = value
	}
	return media
}

func mediaPage(media any) []byte {
	return pagestest.EmbedPage(pagestest.EmbedScript(pagestest.ReelContext(media)))
}

func captionPage(caption string) []byte {
	return mediaPage(pagestest.ReelMedia(pagestest.Reel{ID: reelA, Caption: caption, Seconds: 64.2}))
}

func TestReadInstagram(t *testing.T) {
	t.Parallel()
	const provisional = "www.instagram.com"
	const title = "Three settings of Grivelle 👇"
	valid := pagestest.ReelContext(pagestest.ReelMedia(grivelle()))
	script := pagestest.EmbedScript(valid)
	other := pagestest.EmbedScript(pagestest.ReelContext(pagestest.ReelMedia(pagestest.Reel{ID: reelC, Caption: "Another reel", Seconds: 30})))
	empty := `s.handle({"contextJSON":null});`
	nested := strings.Repeat(`{"a":`, 10_001) + "1" + strings.Repeat("}", 10_001)
	deep := strings.TrimSuffix(string(valid), "}") + `,"deep":` + nested + "}"
	edges := func(edges any) map[string]any {
		return mediaWith("edge_media_to_caption", map[string]any{"edges": edges})
	}

	type want struct {
		title, content string // content "" means that no caption was read
		minutes        int64
	}
	read := want{title: title, content: grivelle().Caption, minutes: 2}
	none := want{}
	lasting := func(minutes int64) want { w := read; w.minutes = minutes; return w }
	cases := []struct {
		name string
		page []byte
		want want
	}{
		{"fields read", pagestest.ReelPage(grivelle()), read},
		{"token absent", pagestest.EmbedPage(`s.handle({"require":[]});`), none},
		{"no page at all", nil, none},
		{"token at the end of the page", []byte(`<script>{"contextJSON"`), none},
		{"spaces around the colon", pagestest.EmbedPage(strings.Replace(script, `"contextJSON":`, "\"contextJSON\" :\n\t ", 1)), read},
		{"token without value before the data", pagestest.EmbedPage(`if(x["contextJSON"]){}`, script), read},
		{"null before the data", pagestest.EmbedPage(empty, script), read},
		{"an object instead of a string", pagestest.EmbedPage(strings.Replace(script, `"contextJSON":`, `"contextJSON":{},"x":`, 1)), none},
		{"three occurrences without data before the data", pagestest.EmbedPage(empty, empty, empty, script), none},
		{"string never closed", []byte(string(pagestest.EmbedPage())[:60] + script[:strings.Index(script, "gql_data")]), none},
		{"broken JSON inside", pagestest.EmbedPage(pagestest.EmbedScript(valid[:len(valid)/2])), none},
		{"broken JSON inside, then the data", pagestest.EmbedPage(pagestest.EmbedScript(valid[:len(valid)/2]), script), read},
		{"10 001 levels of nesting", pagestest.EmbedPage(pagestest.EmbedScript([]byte(deep))), none},
		{"another id only", pagestest.EmbedPage(other), none},
		{"another id then the right one", pagestest.EmbedPage(other, script), read},
		{"id of another type", mediaPage(mediaWith("shortcode", 42)), none},
		{"id absent", mediaPage(mediaWith("shortcode", nil)), none},
		{"data without reel", mediaPage(nil), none},
		{"reel of another type", mediaPage("x"), none},
		{"document of another type", pagestest.EmbedPage(pagestest.EmbedScript([]byte(`[1]`))), none},

		{"no edge", mediaPage(edges([]any{})), none},
		{"edges of another type", mediaPage(edges("x")), none},
		{"edge of another type", mediaPage(edges([]any{42})), none},
		{"edge without node", mediaPage(edges([]any{map[string]any{}})), none},
		{"text of another type", mediaPage(edges([]any{map[string]any{"node": map[string]any{"text": []string{"x"}}}})), none},
		{"caption of another type", mediaPage(mediaWith("edge_media_to_caption", "x")), none},
		{"caption absent", mediaPage(mediaWith("edge_media_to_caption", nil)), none},
		{"empty caption", mediaPage(edges([]any{map[string]any{"node": map[string]any{"text": ""}}})), none},
		{"blank caption", captionPage(" \r\n\t\x00 "), none},
		{"the first edge is the caption", mediaPage(edges([]any{
			map[string]any{"node": map[string]any{"text": grivelle().Caption}}, map[string]any{"node": map[string]any{"text": "second"}},
		})), read},

		// The duration, else the reading time of the caption.
		{"duration 0", mediaPage(mediaWith("video_duration", 0)), lasting(1)},
		{"duration -1", mediaPage(mediaWith("video_duration", -1)), lasting(1)},
		{"duration 64 as a string", mediaPage(mediaWith("video_duration", "64")), lasting(1)},
		{"duration of another type", mediaPage(mediaWith("video_duration", true)), lasting(1)},
		{"duration absent", mediaPage(mediaWith("video_duration", nil)), lasting(1)},
		{"duration 0.4", mediaPage(mediaWith("video_duration", 0.4)), lasting(1)},
		{"duration 60", mediaPage(mediaWith("video_duration", 60)), lasting(1)},
		{"duration 60.5", mediaPage(mediaWith("video_duration", 60.5)), lasting(2)},
		{"duration 1000000", mediaPage(mediaWith("video_duration", 1_000_000)), lasting(16_667)},
		{"duration 1000001", mediaPage(mediaWith("video_duration", 1_000_001)), lasting(1)},
		{"duration beyond any number", pagestest.EmbedPage(strings.Replace(script, "64.2", "1e999", 1)), lasting(1)},

		{
			"carriage returns, NUL and tabs", captionPage(" Line  one\r\nLine\x00 two\tend\r\n\u0085 "),
			want{title: "Line one", content: "Line  one\nLine two\tend", minutes: 2},
		},
		{
			"caption of emojis and hashtags only", captionPage("🍪👇\n#"),
			want{title: provisional, content: "🍪👇\n#", minutes: 2},
		},
		{
			"title after lines without letter nor digit", captionPage("🍪\n\n…\n• 2 eggs\nthe rest"),
			want{title: "• 2 eggs", content: "🍪\n\n…\n• 2 eggs\nthe rest", minutes: 2},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got := extraction.ReadInstagram(tc.page, reelA, provisional)
			if tc.want == none {
				assertNoCaption(t, got, "no_caption", provisional)
				return
			}
			assertCaption(t, got, tc.want.title, tc.want.content, tc.want.minutes)
		})
	}

	t.Run("a caption in invalid UTF-8 stays readable", func(t *testing.T) {
		page := strings.Replace(string(captionPage("Grivelle relit")), "Grivelle relit", "Grivelle\xffrelit", 1)
		assertCaption(t, extraction.ReadInstagram([]byte(page), reelA, provisional), "Grivelle�relit", "Grivelle�relit", 2)
	})

	t.Run("the reading time of a long caption counts its whole text", func(t *testing.T) {
		caption, words := pagestest.Words(130_000)
		got := extraction.ReadInstagram(mediaPage(pagestest.ReelMedia(pagestest.Reel{ID: reelA, Caption: caption})), reelA, provisional)
		if e := got.Extraction; !e.ContentTruncated || e.ReadingMinutes == nil || *e.ReadingMinutes != int64((words+229)/230) {
			t.Errorf("truncated %v, reading %v; want truncated and the time of %d words", e.ContentTruncated, deref(e.ReadingMinutes), words)
		}
	})

	t.Run("an empty id matches no data", func(t *testing.T) {
		assertNoCaption(t, extraction.ReadInstagram(mediaPage(mediaWith("shortcode", "")), "", provisional), "no_caption", provisional)
	})
}

// assertCaption checks the outcome of a reel whose caption was read.
func assertCaption(t *testing.T, got extraction.Outcome, title, content string, minutes int64) {
	t.Helper()
	e := got.Extraction
	if got.Reason != "ok" || e.Mode != "full" || e.ContentTruncated {
		t.Errorf("reason %q mode %q truncated %v, want ok, full, not truncated", got.Reason, e.Mode, e.ContentTruncated)
	}
	if e.Title == nil || *e.Title != title || e.SiteName == nil || *e.SiteName != "Instagram" {
		t.Errorf("title %v site %v, want %q and Instagram", deref(e.Title), deref(e.SiteName), title)
	}
	if e.ContentText == nil || *e.ContentText != content {
		t.Errorf("content %q, want %q", deref(e.ContentText), content)
	}
	if e.ReadingMinutes == nil || *e.ReadingMinutes != minutes {
		t.Errorf("reading %v, want %d", deref(e.ReadingMinutes), minutes)
	}
}

// assertNoCaption checks the outcome of a reel whose caption was not read.
func assertNoCaption(t *testing.T, got extraction.Outcome, reason, provisional string) {
	t.Helper()
	e := got.Extraction
	if got.Reason != reason || e.Mode != "fallback" {
		t.Errorf("reason %q mode %q, want %s, fallback", got.Reason, e.Mode, reason)
	}
	if e.Title == nil || *e.Title != provisional || e.ContentText != nil || e.ReadingMinutes != nil {
		t.Errorf("title %v content %v reading %v, want the provisional title only", deref(e.Title), deref(e.ContentText), deref(e.ReadingMinutes))
	}
}

func TestReadInstagramInChild(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	const provisional = "www.instagram.com"
	page := pagestest.ReelPage(grivelle())

	t.Run("the caption is read in the child", func(t *testing.T) {
		got, err := extraction.ReadReelInChild(ctx, childArgv(extraction.ChildCommand), page, reelA, provisional)
		if err != nil {
			t.Fatal(err)
		}
		assertCaption(t, got, "Three settings of Grivelle 👇", grivelle().Caption, 2)
	})

	t.Run("a page without data answers no_caption", func(t *testing.T) {
		got, err := extraction.ReadReelInChild(ctx, childArgv(extraction.ChildCommand), pagestest.EmbedPage(), reelA, provisional)
		if err != nil {
			t.Fatal(err)
		}
		assertNoCaption(t, got, "no_caption", provisional)
	})

	t.Run("a caption that fills the page stays under the output bound", func(t *testing.T) {
		body := fullReelPage(`"`)
		got, err := extraction.ReadReelInChild(ctx, childArgv(extraction.ChildCommand), body, reelA, provisional)
		if err != nil || got.Reason != "ok" || got.Extraction.ContentText == nil {
			t.Fatalf("outcome %q, %v; want ok with content", got.Reason, err)
		}
		if *got.Extraction.ContentText != strings.Repeat(`"`, extraction.MaxContentLength) || !got.Extraction.ContentTruncated {
			t.Errorf("content of %d bytes, truncated %v; want %d quotes, truncated",
				len(*got.Extraction.ContentText), got.Extraction.ContentTruncated, extraction.MaxContentLength)
		}
	})

	for mode, reason := range map[string]string{
		memoryChild: "too_large", floodChild: "reading_failed", pdfReasonChild: "reading_failed", crashChild: "reading_failed", garbageChild: "reading_failed",
	} {
		t.Run("a child that fails gives no caption: "+mode, func(t *testing.T) {
			got, err := extraction.ReadReelInChild(ctx, childArgv(mode), page, reelA, provisional)
			if err != nil {
				t.Fatal(err)
			}
			assertNoCaption(t, got, reason, provisional)
		})
	}

	t.Run("a stop of the worker during the reading leaves the item to retry", func(t *testing.T) {
		fifo, started := startedFIFO(t)
		stopCtx, stop := context.WithCancel(ctx)
		go func() {
			<-started
			stop()
		}()
		_, err := extraction.ReadReelInChild(stopCtx, childArgv(hangChild, fifo), page, reelA, provisional)
		if !errors.Is(err, extraction.ErrReaderStopped) {
			t.Errorf("error = %v, want the reading stopped", err)
		}
	})
}

// fullReelPage is an embed page of 1.9 MiB that the caption of reelA, made of char, fills.
func fullReelPage(char string) []byte {
	const size = 1900 << 10
	reel := pagestest.Reel{ID: reelA, Seconds: 64.2}
	room := size - len(pagestest.ReelPage(reel)) - 1024
	perChar := len(captionPage(strings.Repeat(char, 2))) - len(captionPage(char))
	reel.Caption = strings.Repeat(char, room/perChar)
	page := pagestest.ReelPage(reel)
	if len(page) > size || len(page) < size-8<<10 {
		panic(fmt.Sprintf("page of %d bytes, want about 1.9 MiB", len(page)))
	}
	return page
}
