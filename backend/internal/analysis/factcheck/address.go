package factcheck

import (
	"cmp"
	"regexp"
	"slices"
	"strings"
)

// This file makes a fact of an address that only the screen of a reel writes (Item.Screen): its link is
// always removed from the fiche (Links), so the address itself has to stand in a text or a block of
// code, or it is lost (RG-37, RG-39, RG-107; reel-images design D9).

const (
	// addressKey starts the key of an address, sameLink of it: no number nor word starts so.
	addressKey = "//"
	// maxAddress is the length in bytes over which an address is no fact: nobody would type it, and it
	// has to fit in a passage.
	maxAddress = MaxPassageLength / 2
)

// webHost is the host of an address of the web, its port aside: neither localhost nor an IP address,
// whose port is a fact already.
var webHost = regexp.MustCompile(`^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?$`)

// readFacts returns the text of i whose facts a fiche is to hold, its facts in their order and every
// key it holds, the addresses that only its screen writes included.
func (i Item) readFacts() (text string, facts []fact, held keys) {
	text = i.facts()
	facts, held = scan(text)
	addresses := i.screenAddresses(len(text) - len(i.Screen))
	if len(addresses) == 0 {
		return text, facts, held
	}
	for _, f := range addresses {
		held.add(f.any[0])
		// Written back without « www. », its host is no invention.
		link := strings.TrimPrefix(f.any[0], addressKey)
		held.add(link[:hostEnd(link)])
	}
	facts = append(facts, addresses...)
	slices.SortStableFunc(facts, func(a, b fact) int { return cmp.Compare(a.start, b.start) })
	return text, facts, held
}

// screenAddresses returns the addresses that the screen of i writes and that its fiche may not link,
// each once, with or without their scheme. offset is where the screen starts in the text of the facts.
func (i Item) screenAddresses(offset int) []fact {
	if i.Screen == "" {
		return nil
	}
	allowed := LinksOf(i)
	var found []fact
	seen := keys{}
	add := func(start int, written string) {
		written = trimLink(written)
		link := sameLink(written)
		host := link[:hostEnd(link)]
		if len(written) > maxAddress || !webHost.MatchString(host) || seen.has(link) || allowed.Has(written) {
			return
		}
		seen.add(link)
		found = append(found, fact{start: offset + start, end: offset + start + len(written), any: []string{addressKey + link}})
	}
	links := linkSpans(i.Screen)
	for _, at := range links {
		add(at[0], i.Screen[at[0]:at[1]])
	}
	for _, at := range bareAddress.FindAllStringIndex(i.Screen, -1) {
		// Inside a link, a path or a mail address, it is no address of its own.
		if links.at(at[0]) != nil || at[0] > 0 && strings.IndexByte(`/\~@.-_`, i.Screen[at[0]-1]) >= 0 {
			continue
		}
		add(at[0], i.Screen[at[0]:at[1]])
	}
	return found
}

// holdAddresses adds to k, the keys of a fiche, those of the addresses among facts that text, the fiche
// without its links, writes with or without their scheme. An address without path is held by the name
// of its site, wherever it stands.
func (k keys) holdAddresses(text string, facts []fact) {
	var in linkText
	var names keys
	for _, f := range facts {
		link, ok := strings.CutPrefix(f.any[0], addressKey)
		if !ok {
			continue
		}
		if in.decoded == "" {
			in.decoded = decode(text)
			in.lower = asciiLower(in.decoded)
			_, names = scan(text)
		}
		if in.holds(link) || names.has(link) || names.has("www."+link) {
			k.add(f.any[0])
		}
	}
}
