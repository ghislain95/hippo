package extraction

import (
	"bytes"
	"encoding/json"
	"net/url"
	"strings"

	"golang.org/x/net/html"
)

// This file finds the address of the cover of a link in the page already read (RG-147, item-covers
// design D2): the image a web page declares, the picture of a reel or a post, the largest thumbnail
// of a video. It runs in the reading process, but for the check of the address. coverlook.go asks it.

// maxCoverAddress is the longest address kept, in bytes.
const maxCoverAddress = 2048

// coverKeys are the metadata of a page that name its image, the preferred first.
var coverKeys = [...]string{"og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"}

// coverImages holds, for each of coverKeys, the first address of a page that can be asked.
type coverImages [len(coverKeys)]string

// add keeps content when key is one of coverKeys and content an address, resolved against page.
func (c *coverImages) add(key, content string, page *url.URL) {
	for i, known := range coverKeys {
		if key == known && c[i] == "" {
			c[i] = coverAddress(content, page)
		}
	}
}

// best is the preferred address, "" without any.
func (c *coverImages) best() string { return firstOf(c[:]...) }

// coverAddress is the address raw names, resolved against page unless it is nil: in https, even when
// raw is in http, without account nor fragment. It is "" for anything else, a data: image and page
// itself included, and above maxCoverAddress.
func coverAddress(raw string, page *url.URL) string {
	raw = strings.TrimSpace(raw)
	if raw == "" || len(raw) > maxCoverAddress {
		return ""
	}
	address, err := url.Parse(raw)
	if err != nil {
		return ""
	}
	if page != nil {
		address = page.ResolveReference(address)
	}
	if address.Scheme == "http" {
		address.Scheme, address.Host = "https", strings.TrimSuffix(address.Host, ":80")
	}
	if address.Scheme != "https" || address.Hostname() == "" {
		return ""
	}
	if page != nil && isPage(address, page) {
		return ""
	}
	address.User, address.Fragment, address.RawFragment = nil, "", ""
	if asked := address.String(); len(asked) <= maxCoverAddress {
		return asked
	}
	return ""
}

// isPage tells whether address leads to page: « # », « ? » or its own address, declared as the image of a
// page, would have it asked twice.
func isPage(address, page *url.URL) bool {
	place := func(u *url.URL) string {
		return strings.ToLower(u.Hostname()) + "/" + strings.TrimPrefix(u.EscapedPath(), "/")
	}
	return place(address) == place(page) && (address.RawQuery == "" || address.RawQuery == page.RawQuery)
}

// declaredCover is the image the HTML page body, served from page, declares: a watch page of YouTube
// without player data.
func declaredCover(body []byte, page *url.URL) string {
	doc, err := html.Parse(bytes.NewReader(body))
	if err != nil {
		return ""
	}
	meta := readMeta(doc, page)
	return meta.covers.best()
}

// widestThumbnail is the address of the widest thumbnail of raw, the thumbnail of the player data of a
// video, the last one among equals: YouTube lists them from the smallest. An entry of an unexpected
// type is skipped.
func widestThumbnail(raw json.RawMessage) string {
	var list struct {
		Thumbnails []json.RawMessage `json:"thumbnails"`
	}
	if raw == nil || json.Unmarshal(raw, &list) != nil {
		return ""
	}
	widest, address := 0.0, ""
	for _, entry := range list.Thumbnails {
		var thumbnail struct {
			URL   string  `json:"url"`
			Width float64 `json:"width"`
		}
		if json.Unmarshal(entry, &thumbnail) != nil || thumbnail.Width < widest {
			continue
		}
		if usable := coverAddress(thumbnail.URL, nil); usable != "" {
			widest, address = thumbnail.Width, usable
		}
	}
	return address
}
