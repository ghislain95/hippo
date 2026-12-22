package pagestest

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
	"unicode/utf16"
)

// The embed pages below are fictional pages of Instagram built in code: their data (contextJSON, a
// JSON document held in a JSON string) have the shape of a real page, with made-up values. No real
// page of Instagram is in the repository (ADR-0027).

// Reel is the metadata of a fictional reel or post.
type Reel struct {
	ID, Caption string
	// Seconds is the duration of the video, any JSON value; nil leaves it out, as for a photo.
	Seconds any
	// VideoURL is the address of the video, "" for a made-up one.
	VideoURL string
	// Blocked tells that its video is blocked by copyright: none is given.
	Blocked bool
	// CoverURL is the address of its cover (display_url), "" for a made-up one; NoCover leaves it
	// out.
	CoverURL string
	NoCover  bool
}

// ReelMedia is the shortcode_media object of r, as a map, so that a test can give a field another
// type or remove it. An empty caption has no edge, as Instagram writes it.
func ReelMedia(r Reel) map[string]any {
	edges := []any{}
	if r.Caption != "" {
		edges = append(edges, map[string]any{"node": map[string]any{"text": r.Caption}})
	}
	media := map[string]any{
		"__typename":            "GraphVideo",
		"id":                    "1234567890123456789",
		"shortcode":             r.ID,
		"is_video":              r.Seconds != nil,
		"display_url":           "https://scontent.cdninstagram.example/v/" + r.ID + ".jpg?stp=dst-jpg&oh=00_example",
		"display_resources":     []map[string]any{{"src": "https://scontent.cdninstagram.example/640.jpg", "config_width": 640, "config_height": 1136}},
		"dimensions":            map[string]any{"height": 1920, "width": 1080},
		"accessibility_caption": nil,
		"edge_media_to_caption": map[string]any{"edges": edges},
		"edge_media_to_comment": map[string]any{"count": 12},
		"edge_liked_by":         map[string]any{"count": 345},
		"product_type":          "clips",
		"clips_music_attribution_info": map[string]any{
			"artist_name": "example.user", "song_name": "Original audio", "uses_original_audio": true, "should_mute_audio": false,
		},
		"owner": map[string]any{
			"id": "987654321", "username": "example.user", "is_verified": false,
			"profile_pic_url": "https://scontent.cdninstagram.example/profile.jpg", "edge_followed_by": map[string]any{"count": 6789},
		},
	}
	if r.CoverURL != "" {
		media["display_url"] = r.CoverURL
	}
	if r.NoCover {
		delete(media, "display_url")
	}
	if r.Seconds != nil {
		media["video_duration"] = r.Seconds
		media["video_url"] = "https://scontent.cdninstagram.example/v/" + r.ID + ".mp4?efg=" + strings.Repeat("eyJ2ZW5jb2RlX3RhZyI6", 20) + "&oe=6A000000"
		if r.VideoURL != "" {
			media["video_url"] = r.VideoURL
		}
		if r.Blocked {
			delete(media, "video_url")
		}
	}
	return media
}

// ReelContext is the document held by contextJSON, with media as its shortcode_media.
func ReelContext(media any) []byte { return reelContext(media, false) }

func reelContext(media any, blocked bool) []byte {
	id := ""
	if fields, ok := media.(map[string]any); ok {
		id, _ = fields["shortcode"].(string)
	}
	return asciiJSON(map[string]any{
		"context":  map[string]any{"type": "GraphVideo", "shortcode": id, "copyright_blocked": blocked},
		"gql_data": map[string]any{"shortcode_media": media},
	})
}

// EmbedScript is the script of an embed page that holds context as its contextJSON, in the middle
// of other members.
func EmbedScript(context []byte) string {
	return `requireLazy(["ServerJS"],function(s){s.handle({"require":[["PolarisEmbed","init",[],[{"isRichEmbed":true,"isSidecar":false,` +
		`"contextJSON":` + string(asciiJSON(string(context))) + `,"hostname":"www.instagram.example"}]]]});});`
}

// EmbedPage is an embed page whose scripts are scripts, in order. Its visible text also holds the
// caption on a real page, mixed with the user name; this one says something else, so that a test
// sees where a caption comes from.
func EmbedPage(scripts ...string) []byte {
	var b bytes.Buffer
	embedHead(&b)
	for _, script := range scripts {
		embedScript(&b, script)
	}
	b.WriteString("</body></html>")
	return b.Bytes()
}

// ReelPage is the embed page of r.
func ReelPage(r Reel) []byte { return EmbedPage(EmbedScript(reelContext(ReelMedia(r), r.Blocked))) }

// LargeReelPage is the embed page of r, of about size bytes: scripts of filler data come before its
// data (90 % of them) and after, as on a real page.
func LargeReelPage(r Reel, size int) []byte {
	var b bytes.Buffer
	b.Grow(size + 4096)
	embedHead(&b)
	script := EmbedScript(ReelContext(ReelMedia(r)))
	fillerScript(&b, "requireLazy", (size-b.Len()-len(script)-400)*9/10)
	embedScript(&b, script)
	fillerScript(&b, "requireLazy", size-b.Len()-200)
	b.WriteString("</body></html>")
	return b.Bytes()
}

func embedHead(b *bytes.Buffer) {
	b.WriteString(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Instagram</title>` +
		`<link rel="stylesheet" href="https://static.cdninstagram.example/embed.css"></head><body>` +
		`<div class="Caption"><a href="https://www.instagram.example/example.user/">example.user</a><br>The visible text of the page.</div>` + "\n")
}

func embedScript(b *bytes.Buffer, script string) {
	b.WriteString("<script nonce=\"n0nce\">")
	b.WriteString(script)
	b.WriteString("</script>\n")
}

// asciiJSON is the JSON of v in ASCII, as Instagram writes it: any other character is escaped, an
// emoji by its two surrogates.
func asciiJSON(v any) []byte {
	out, err := json.Marshal(v)
	if err != nil {
		panic(err)
	}
	var b bytes.Buffer
	b.Grow(len(out))
	for _, r := range string(out) {
		if r < 0x80 {
			b.WriteRune(r)
			continue
		}
		for _, unit := range utf16.Encode([]rune{r}) {
			fmt.Fprintf(&b, `\u%04x`, unit)
		}
	}
	return b.Bytes()
}
