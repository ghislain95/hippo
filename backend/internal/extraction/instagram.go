package extraction

import (
	"bytes"
	"encoding/json"
	"iter"
	"math"
	"net/url"
	"strings"
	"unicode"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// An Instagram reel or post is extracted from its public embed page, the one other sites show,
// without any account: its whole caption is the content (RG-104, ADR-0045). The addresses asked are
// built from the id alone: the tracking parameter and the user name captured do not leave the NAS.
// The page is read in the child for its data (readInstagram); when it gives no caption, the page of
// the reel is read as any web page (RG-23, design.md of reel-caption).

const (
	// instagramHost is the host every reel and post is asked from, whatever the form captured.
	instagramHost = "www.instagram.com"
	// instagramSite is the site name of a reel or post whose caption was read.
	instagramSite = "Instagram"
	// contextMember names, in the scripts of an embed page, the JSON string that holds its data.
	contextMember = `"contextJSON"`
	// maxContextMembers is the number of occurrences of contextMember tried, in order.
	maxContextMembers = 3
)

// reasonNoCaption: the embed page answered without a usable caption of the reel asked, or from
// elsewhere than Instagram (docs/glossary.md).
const reasonNoCaption = "no_caption"

// formatInstagram is the format of an embed page, read for its data by the child.
const formatInstagram = "instagram"

// embedPage is the public embed page of post, with its caption.
func embedPage(post capture.InstagramPost) *url.URL {
	return &url.URL{Scheme: "https", Host: instagramHost, Path: "/" + post.Kind + "/" + post.ID + "/embed/captioned/"}
}

// postPage is the page of post, without the query nor the user name captured.
func postPage(post capture.InstagramPost) *url.URL {
	return &url.URL{Scheme: "https", Host: instagramHost, Path: "/" + post.Kind + "/" + post.ID + "/"}
}

// instagramMedia are the fields read of the data of a reel or post, each decoded on its own: a field
// of an unexpected type counts as absent without losing the others.
type instagramMedia struct {
	Shortcode     json.RawMessage `json:"shortcode"`
	Caption       json.RawMessage `json:"edge_media_to_caption"`
	VideoDuration json.RawMessage `json:"video_duration"`
	VideoURL      json.RawMessage `json:"video_url"`
	IsVideo       json.RawMessage `json:"is_video"`
	DisplayURL    json.RawMessage `json:"display_url"` // the picture of a post, the cover of a reel
}

// readInstagram reads the caption of the reel or post id in the data of its embed page, the duration of
// its video (RG-25, RG-104) and the address of its picture (RG-147). The first data that name id with a
// caption win; none gives the fallback of l, reason no_caption, with the picture if there is one. Its
// memory follows the page: it runs only in the reading process (RunChild), never in the service.
func readInstagram(body []byte, id string, l link) outcome {
	out, cover := fallback(reasonNoCaption, l), ""
	for document := range contextDocuments(body) {
		media, ok := mediaOf(document, id)
		if !ok {
			continue
		}
		cover = firstOf(cover, coverAddress(jsonString(media.DisplayURL), nil))
		if captioned, ok := captionOutcome(media, l); ok {
			out = captioned
			break
		}
	}
	out.Cover = cover
	return out
}

// contextDocuments gives the documents of an embed page, the first maxContextMembers.
func contextDocuments(body []byte) iter.Seq[[]byte] {
	return func(yield func([]byte) bool) {
		rest := body
		for range maxContextMembers {
			at := bytes.Index(rest, []byte(contextMember))
			if at < 0 {
				return
			}
			rest = rest[at+len(contextMember):]
			if document, ok := contextDocument(rest); ok && !yield(document) {
				return
			}
		}
	}
}

// contextDocument returns the document held by the JSON string that follows ":" after contextMember,
// when one does. The script goes on after the string.
func contextDocument(rest []byte) ([]byte, bool) {
	rest, ok := bytes.CutPrefix(bytes.TrimLeft(rest, " \t\r\n"), []byte(":"))
	rest = bytes.TrimLeft(rest, " \t\r\n")
	if !ok || len(rest) == 0 || rest[0] != '"' {
		return nil, false
	}
	var document string
	if err := json.NewDecoder(bytes.NewReader(rest)).Decode(&document); err != nil {
		return nil, false
	}
	return []byte(document), true
}

// captionOutcome builds the outcome of the reel or post media, if it has a caption.
func captionOutcome(media instagramMedia, l link) (outcome, bool) {
	caption := cleanDescription(captionText(media.Caption))
	if caption == "" {
		return outcome{}, false
	}
	minutes := durationMinutes(media.VideoDuration)
	if minutes == nil {
		reading := readingMinutes(caption) // RG-25: the original, before truncation
		minutes = &reading
	}
	title, site := firstOf(captionTitle(caption), l.title), instagramSite
	content, truncated := truncate(caption)
	return outcome{Reason: reasonOK, Extraction: store.Extraction{
		Mode: ModeFull, Title: optional(title), SiteName: &site,
		ContentText: &content, ContentTruncated: truncated, ReadingMinutes: minutes,
	}}, true
}

// mediaOf returns the data of the reel or post id in the document of its embed page, if it names id.
func mediaOf(document []byte, id string) (instagramMedia, bool) {
	var page struct {
		Data json.RawMessage `json:"gql_data"`
	}
	var data struct {
		Media json.RawMessage `json:"shortcode_media"`
	}
	var media instagramMedia
	if json.Unmarshal(document, &page) != nil || json.Unmarshal(page.Data, &data) != nil || json.Unmarshal(data.Media, &media) != nil {
		return instagramMedia{}, false
	}
	return media, id != "" && jsonString(media.Shortcode) == id
}

// captionText is the text of the first edge of raw, "" when there is none.
func captionText(raw json.RawMessage) string {
	var caption struct {
		Edges []json.RawMessage `json:"edges"`
	}
	var edge struct {
		Node json.RawMessage `json:"node"`
	}
	var node struct {
		Text json.RawMessage `json:"text"`
	}
	if json.Unmarshal(raw, &caption) != nil || len(caption.Edges) == 0 ||
		json.Unmarshal(caption.Edges[0], &edge) != nil || json.Unmarshal(edge.Node, &node) != nil {
		return ""
	}
	return jsonString(node.Text)
}

// captionTitle is the first line of caption that holds a letter or a digit, cut as the title of a
// note (RG-26, RG-104); "" when there is none.
func captionTitle(caption string) string {
	for line := range strings.SplitSeq(caption, "\n") {
		if strings.ContainsFunc(line, func(r rune) bool { return unicode.IsLetter(r) || unicode.IsDigit(r) }) {
			return capture.NoteTitle(clean(line))
		}
	}
	return ""
}

// durationMinutes is the duration of raw, a number of seconds, in minutes rounded up (RG-25); nil
// when it is not a number above 0 and up to maxVideoSeconds.
func durationMinutes(raw json.RawMessage) *int64 {
	var seconds float64
	if json.Unmarshal(raw, &seconds) != nil || seconds <= 0 || seconds > maxVideoSeconds {
		return nil
	}
	minutes := int64(math.Ceil(seconds / 60))
	return &minutes
}
