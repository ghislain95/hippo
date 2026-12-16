package extraction

import (
	"bufio"
	"bytes"
	"errors"
	"io"

	"golang.org/x/net/html/charset"
)

// maxFeedTag is the longest tag read, in bytes: the decoder holds the attributes of a whole tag
// at once, up to 60 times their size in the feed. It leaves room for an image embedded in an
// attribute (data:), which some feeds hold.
const maxFeedTag = 256 << 10

var (
	errFeedTag     = errors.New("tag too long")
	errFeedCharset = errors.New("character set declared twice")
)

// feedGuard gives the decoder of a feed its bytes one by one, and stops it in a tag longer than
// maxFeedTag, before it has built it. A text, a CDATA section or a comment has no limit but the
// one of the body. parseFeed calls next after each token, so that the guard follows the
// decoder's own reading of the document, never a second one of its own.
type feedGuard struct {
	feedBytes
	size     int  // bytes of the token under way
	free     bool // it is not a tag
	last     byte
	switched bool // a character set was declared
}

// feedBytes is what the decoder wants of a reader, to read it without a buffer of its own.
type feedBytes interface {
	io.Reader
	io.ByteReader
}

func newFeedGuard(body []byte) *feedGuard { return &feedGuard{feedBytes: bytes.NewReader(body)} }

// next starts another token. The decoder reads the < that ends a text ahead.
func (g *feedGuard) next() {
	g.size, g.free = 0, false
	if g.last == '<' {
		g.size = 1
	}
}

// ReadByte gives the next byte of the token under way.
func (g *feedGuard) ReadByte() (byte, error) {
	if g.size >= maxFeedTag && !g.free {
		return 0, errFeedTag
	}
	b, err := g.feedBytes.ReadByte()
	if err != nil {
		return 0, err // io.EOF itself: the decoder compares it
	}
	g.size++
	switch {
	case g.size == 1:
		g.free = b != '<'
	case g.size == 3 && g.last == '!':
		g.free = b == '[' || b == '-' // <![CDATA[ and <!--
	}
	g.last = b
	return b, nil
}

// decode is the CharsetReader of the decoder: the rest of the body, in the character set label,
// still read through the guard. Each set would add its buffers to those of the one before, and
// 2 MiB of declarations over 500 MB: a document declares one.
func (g *feedGuard) decode(label string, _ io.Reader) (io.Reader, error) {
	if g.switched {
		return nil, errFeedCharset
	}
	g.switched = true
	decoded, err := charset.NewReaderLabel(label, g.feedBytes)
	if err != nil {
		return nil, err
	}
	g.feedBytes = bufio.NewReader(decoded)
	return g, nil
}
