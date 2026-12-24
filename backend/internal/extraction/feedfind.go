package extraction

import (
	"bytes"
	"cmp"
	"context"
	"crypto/x509"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"golang.org/x/net/html"
	"golang.org/x/net/html/charset"
	"golang.org/x/net/idna"
	"golang.org/x/net/publicsuffix"

	"github.com/ghislain95/hippo/backend/internal/capture"
)

// The search of the feed of a site, from an address the user gave (RG-127, news-sources design D7).
// The address, the pages and the feeds may be hostile: what is asked, read and waited for is bounded,
// and only public addresses are dialled (RG-27).

const (
	// FindTimeout bounds a whole search, its wait for the one before included.
	FindTimeout = 30 * time.Second
	// FindRequestTimeout bounds each of its downloads.
	FindRequestTimeout = 10 * time.Second
	// maxAddress is the longest address taken, in characters, as it is typed and as it is asked.
	maxAddress = 2_000
	// maxDeclaredFeeds is the number of feeds asked of those a page declares.
	maxDeclaredFeeds = 5
	// maxPageToken is the longest tag or text read of a page, in bytes: the tokenizer holds the
	// attributes of a whole tag, up to 64 times their size. A page with a longer script is read up to
	// there.
	maxPageToken = 512 << 10
	// robotsPages is the number of articles whose pages tell whether the AI may read a feed.
	robotsPages = 3
	// acceptSite asks for a page or a feed: the address may be one of either.
	acceptSite = "text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/rdf+xml;q=0.9,application/xml;q=0.8,*/*;q=0.5"
)

// usualFeeds are the paths asked of a site whose page declares no feed.
var usualFeeds = []string{"/feed", "/rss.xml", "/feed.xml", "/atom.xml"}

// feedTypes are the types of the feeds a page declares.
var feedTypes = map[string]bool{
	"application/rss+xml": true, "application/atom+xml": true, "application/rdf+xml": true, "application/xml": true, "text/xml": true,
}

// Why a search gave no feed.
const (
	FindInvalid     = "invalid"     // the address is not one of a site
	FindNotPublic   = "not_public"  // it is local or private, or leads to one that is (RG-27)
	FindUnreachable = "unreachable" // the site gave no usable answer in time
	FindNoFeed      = "no_feed"     // the site answered, without any feed
)

// FindError is a search without a feed. It never holds an address, a host nor the text of a network
// error.
type FindError struct {
	Reason string // FindInvalid, FindNotPublic, FindUnreachable or FindNoFeed
}

func (e *FindError) Error() string { return "find feed: " + e.Reason }

// FoundFeed is a feed as its site gave it. What the site wrote is plain text, cut.
type FoundFeed struct {
	URL      string // the address that was asked
	FinalURL string // the one it led to, the same without any redirect
	Name     string // the one of its site when the feed gives none
	Site     string // a host, without its « www. »
	Language string // « fr », « en »; "" when not said
	// LinkOnly: the rules of the site refuse the AI the pages of its latest articles (RG-112).
	LinkOnly bool
	// RulesUnread: none of these pages is allowed, and the rules of one at least could not be read.
	// LinkOnly is then false for want of an answer.
	RulesUnread bool
	Entries     []FeedEntry
}

// FeedFinderOptions configures a FeedFinder.
type FeedFinderOptions struct {
	// Policy tells whether an address may be dialled (RG-27): PublicAddress in production.
	Policy func(netip.AddrPort) bool
	// Resolver resolves host names; nil uses the resolver of the system.
	Resolver Resolver
	// RootCAs are the certificate authorities trusted; nil uses those of the system.
	RootCAs *x509.CertPool
	// Version is the version of the backend, sent in the User-Agent.
	Version string
	// Timeout bounds a whole search and RequestTimeout each download; 0 means FindTimeout and
	// FindRequestTimeout.
	Timeout, RequestTimeout time.Duration
}

// FeedFinder finds and reads the feeds of the sites the user gives. It sends a site nothing but the
// requests for its page, its feeds and its robots.txt (RG-92), stores nothing and logs nothing. It
// does one search at a time: another one waits. It is safe for concurrent use.
type FeedFinder struct {
	fetcher                 *fetcher
	timeout, requestTimeout time.Duration
	busy                    chan struct{} // holds a value while a search runs
	stopped                 context.Context
	abort                   context.CancelFunc // ends stopped
}

// NewFeedFinder returns a finder configured by opts. Opts.Policy is required.
func NewFeedFinder(opts FeedFinderOptions) *FeedFinder {
	resolver := opts.Resolver
	if resolver == nil {
		resolver = systemResolver{resolver: &net.Resolver{}}
	}
	stopped, abort := context.WithCancel(context.Background())
	return &FeedFinder{
		// No temporary directory: modeFeed never streams a PDF.
		fetcher: newFetcher(opts.Policy, resolver, opts.RootCAs, opts.Version, nil),
		timeout: cmp.Or(opts.Timeout, FindTimeout), requestTimeout: cmp.Or(opts.RequestTimeout, FindRequestTimeout),
		busy: make(chan struct{}, 1), stopped: stopped, abort: abort,
	}
}

// Abort ends the search under way and refuses every later one, with context.Canceled: the HTTP server
// runs it when its shutdown starts, which then waits for no site. It may run more than once.
func (f *FeedFinder) Abort() { f.abort() }

// Find looks for a feed at address, the one of a site or of a feed, with or without « https:// »: there,
// then at the first feeds the page declares, or at the usual addresses when it declares none. The
// first one found is returned. A failure is a *FindError, or the error of ctx once it is done.
func (f *FeedFinder) Find(ctx context.Context, address string) (FoundFeed, error) {
	return f.search(ctx, address, func(ctx context.Context, target *url.URL) (FoundFeed, error) {
		page, failure := f.ask(ctx, target)
		switch {
		case failure == nil:
			return f.found(ctx, target, page, page.url), nil
		case page.url == nil: // no page to look into
			return FoundFeed{}, failure
		}
		candidates := declaredFeeds(ctx, page)
		if len(candidates) == 0 {
			for _, path := range usualFeeds {
				candidates = append(candidates, &url.URL{Scheme: page.url.Scheme, Host: page.url.Host, Path: path})
			}
		}
		reason := FindUnreachable
		for _, candidate := range candidates {
			feed, failure := f.ask(ctx, candidate)
			if failure == nil {
				return f.found(ctx, candidate, feed, page.url), nil
			}
			// A local address is told first, then that a site answered.
			if failure.Reason == FindNotPublic || reason == FindUnreachable {
				reason = failure.Reason
			}
		}
		return FoundFeed{}, &FindError{Reason: reason}
	})
}

// Read reads the feed at address, and nothing else of its site but its robots.txt. It fails as Find.
func (f *FeedFinder) Read(ctx context.Context, address string) (FoundFeed, error) {
	return f.search(ctx, address, func(ctx context.Context, target *url.URL) (FoundFeed, error) {
		feed, failure := f.ask(ctx, target)
		if failure != nil {
			return FoundFeed{}, failure
		}
		return f.found(ctx, target, feed, feed.url), nil
	})
}

// Ask tells whether a feed answers at address, nil then. It asks nothing else, and fails as Find.
func (f *FeedFinder) Ask(ctx context.Context, address string) error {
	_, err := f.search(ctx, address, func(ctx context.Context, target *url.URL) (FoundFeed, error) {
		if _, failure := f.ask(ctx, target); failure != nil {
			return FoundFeed{}, failure
		}
		return FoundFeed{}, nil
	})
	return err
}

// search runs find on address, alone and within the time of a search.
func (f *FeedFinder) search(caller context.Context, address string, find func(context.Context, *url.URL) (FoundFeed, error)) (FoundFeed, error) {
	target, ok := siteAddress(address)
	if !ok {
		return FoundFeed{}, &FindError{Reason: FindInvalid}
	}
	ctx, cancel := context.WithTimeout(caller, f.timeout)
	defer cancel()
	defer context.AfterFunc(f.stopped, cancel)()
	found, err := f.alone(ctx, func() (FoundFeed, error) { return find(ctx, target) })
	switch {
	case caller.Err() != nil: // a stop says nothing of the site
		return FoundFeed{}, fmt.Errorf("find feed: %w", caller.Err())
	case f.stopped.Err() != nil:
		return FoundFeed{}, fmt.Errorf("find feed: %w", f.stopped.Err())
	case err != nil && ctx.Err() != nil:
		return FoundFeed{}, &FindError{Reason: FindUnreachable}
	}
	return found, err
}

// alone runs find once no other search runs.
func (f *FeedFinder) alone(ctx context.Context, find func() (FoundFeed, error)) (FoundFeed, error) {
	select {
	case f.busy <- struct{}{}:
		defer func() { <-f.busy }() // even after a panic, which the server survives
		return find()
	case <-ctx.Done():
		return FoundFeed{}, &FindError{Reason: FindUnreachable}
	}
}

// siteAddress reads the address of a site or of a feed as the user gave it: http or https, the second
// by default, a host with a dot or an IP address, and no user name nor password.
func siteAddress(address string) (*url.URL, bool) {
	address = strings.TrimSpace(address)
	if utf8.RuneCountInString(address) > maxAddress {
		return nil, false
	}
	if scheme, _, found := strings.Cut(address, "://"); !found || strings.ContainsAny(scheme, "/?#") {
		address = "https://" + address
	}
	target, err := url.Parse(address)
	if err != nil || target.User != nil {
		return nil, false
	}
	target = oneForm(target)
	return target, isSite(target) && len(target.String()) <= maxAddress
}

// ASCIIHost is host in lower case, without its final dot, in its ASCII form (RFC 5891), « xn--… » for a name
// with other letters: one that imitates another then shows. ok is false for a host that has no such form,
// given in lower case.
func ASCIIHost(host string) (ascii string, ok bool) {
	host = strings.ToLower(strings.TrimSuffix(host, "."))
	if ascii, err := idna.Lookup.ToASCII(host); err == nil {
		return ascii, true
	}
	return host, false
}

// oneForm is u as it is asked, kept and compared: without user, password nor fragment, its host in
// lower case, in ASCII (RFC 5891) and without its final dot, its port only when it is not the one of
// its scheme. Two ways to write one address are then one source (RG-127).
func oneForm(u *url.URL) *url.URL {
	one := *u
	one.User, one.Fragment, one.RawFragment = nil, "", ""
	host, _ := ASCIIHost(u.Hostname())
	port := u.Port()
	if n, err := strconv.ParseUint(port, 10, 16); err == nil {
		port = strconv.FormatUint(n, 10)
	}
	if strings.Contains(host, ":") { // IPv6
		host = "[" + host + "]"
	}
	one.Host = host
	if port != "" && (one.Scheme != "http" || port != "80") && (one.Scheme != "https" || port != "443") {
		one.Host += ":" + port
	}
	return &one
}

// isSite tells whether u may be asked: http or https, a name with a dot or an IP address, which the
// address policy then judges, and a port that is one.
func isSite(u *url.URL) bool {
	if u.Scheme != "http" && u.Scheme != "https" {
		return false
	}
	if port := u.Port(); port != "" {
		if n, err := strconv.ParseUint(port, 10, 16); err != nil || n == 0 {
			return false
		}
	}
	_, err := netip.ParseAddr(u.Hostname())
	return err == nil || isSiteName(u.Hostname())
}

// isSiteName tells whether host can be the name of a site: labels of letters, digits and dashes, two
// at least, the last one not a number.
func isSiteName(host string) bool {
	labels := strings.Split(strings.TrimSuffix(host, "."), ".")
	if len(labels) < 2 || len(host) > 253 || strings.Trim(labels[len(labels)-1], "0123456789") == "" {
		return false
	}
	for _, label := range labels {
		if label == "" || strings.ContainsFunc(label, func(r rune) bool {
			return r != '-' && r != '_' && !unicode.IsLetter(r) && !unicode.IsMark(r) && !unicode.IsDigit(r)
		}) {
			return false
		}
	}
	return true
}

// siteAnswer is what a site answered to one request: a feed, or a page when its url is set beside a
// failure.
type siteAnswer struct {
	url         *url.URL // where the request led, in one form
	contentType string
	body        []byte // its beginning, MaxFeedSize at most
	channel     feedChannel
	entries     []FeedEntry
}

// ask asks target once. Without a failure, the answer is a feed.
func (f *FeedFinder) ask(ctx context.Context, target *url.URL) (siteAnswer, *FindError) {
	// modeFeed reads a body in memory whatever its type, and keeps the start of a long one.
	resp, err := f.fetcher.fetch(ctx, target, fetchRequest{Timeout: f.requestTimeout, Accept: acceptSite, Mode: modeFeed})
	switch {
	case err != nil && classify(ctx, err) == reasonBlocked:
		return siteAnswer{}, &FindError{Reason: FindNotPublic}
	case err != nil:
		return siteAnswer{}, &FindError{Reason: FindUnreachable}
	case resp.Status == http.StatusNotFound || resp.Status == http.StatusGone:
		return siteAnswer{}, &FindError{Reason: FindNoFeed}
	case !isSuccess(resp.Status):
		return siteAnswer{}, &FindError{Reason: FindUnreachable}
	}
	answer := siteAnswer{url: oneForm(resp.URL), contentType: resp.ContentType, body: resp.Body}
	if answer.channel, answer.entries, _, err = parseFeed(resp.Body); err != nil {
		return answer, &FindError{Reason: FindNoFeed}
	}
	return answer, nil
}

// found describes the feed that target gave, page being the page that led to it, or the feed itself.
func (f *FeedFinder) found(ctx context.Context, target *url.URL, feed siteAnswer, page *url.URL) FoundFeed {
	site, host := *page, page.Hostname()
	if link, err := url.Parse(strings.TrimSpace(feed.channel.Link)); err == nil && isSite(link) && isSiteName(link.Hostname()) {
		site, host = *link, link.Hostname()
	}
	host = strings.TrimPrefix(strings.ToLower(strings.TrimSuffix(host, ".")), "www.")
	if read, err := idna.Display.ToUnicode(host); err == nil {
		host = read // as a reader writes it
	}
	refused, unread := f.refusesAI(ctx, feed.entries, &site)
	return FoundFeed{
		URL: target.String(), FinalURL: feed.url.String(),
		Name: firstOf(feed.channel.Name, host), Site: host, Language: feed.channel.Language,
		LinkOnly: refused, RulesUnread: unread, Entries: feed.entries,
	}
}

// refusesAI tells whether the rules of their sites refuse the AI the pages of the latest articles, all
// of them, or the first page of site without any. Rules that cannot be read refuse nothing here, the
// article of each morning being checked again, strictly (RG-121): unread tells it, unless another of
// the pages is allowed.
func (f *FeedFinder) refusesAI(ctx context.Context, entries []FeedEntry, site *url.URL) (refused, unread bool) {
	// Its own reader for each search: what a site answers is not kept for the next.
	reader := &SiteReader{
		fetcher: f.fetcher, robotsTimeout: RobotsTimeout, robotsLeft: f.timeout, now: time.Now, sites: map[string]siteRules{},
	}
	var pages []*url.URL
	for _, e := range LatestArticles(entries, robotsPages) {
		if page, err := url.Parse(e.URL); err == nil {
			pages = append(pages, page)
		}
	}
	if len(pages) == 0 {
		pages = []*url.URL{{Scheme: site.Scheme, Host: site.Host, Path: "/"}}
	}
	for _, page := range pages {
		if reader.allowed(ctx, page) {
			return false, false
		}
		unread = unread || !reader.refuses(ctx, page)
	}
	return !unread, unread
}

// IsArticle tells whether an entry has a title and a web link.
func (e FeedEntry) IsArticle() bool {
	_, web := capture.ProvisionalTitle(e.URL)
	return web && e.Title != ""
}

// LatestArticles are the n articles of a feed published last, the latest first; those without a date
// come after the others, in the order of the feed.
func LatestArticles(entries []FeedEntry, n int) []FeedEntry {
	latest := slices.DeleteFunc(slices.Clone(entries), func(e FeedEntry) bool { return !e.IsArticle() })
	slices.SortStableFunc(latest, func(a, b FeedEntry) int { return b.PublishedAt.Compare(a.PublishedAt) })
	return latest[:min(n, len(latest))]
}

// declaredFeeds are the first addresses of feeds that the head of a page declares, in its order, each
// once and other than its own, until ctx is done. It reads tags one by one, without building a tree.
func declaredFeeds(ctx context.Context, page siteAnswer) (feeds []*url.URL) {
	decoded, err := charset.NewReader(bytes.NewReader(page.body), page.contentType)
	if err != nil {
		return nil
	}
	tokens := html.NewTokenizer(decoded)
	tokens.SetMaxBuf(maxPageToken)
	base, based := page.url, false
	seen := map[string]bool{page.url.String(): true}
	for len(feeds) < maxDeclaredFeeds && ctx.Err() == nil {
		kind := tokens.Next()
		if kind == html.ErrorToken { // the end, or a token too long
			break
		}
		if kind != html.StartTagToken && kind != html.SelfClosingTagToken {
			continue
		}
		name, more := tokens.TagName()
		// The first base that has an address counts alone, as HTML says: each one read after the one
		// before would also make it longer.
		isBase := string(name) == "base" && !based
		if !isBase && string(name) != "link" {
			continue
		}
		var rel, mediaType, href string
		for more {
			var key, value []byte
			key, value, more = tokens.TagAttr()
			switch string(key) {
			case "rel":
				rel = string(value)
			case "type":
				mediaType = mediaTypeOf(string(value))
			case "href":
				href = strings.TrimSpace(string(value))
			}
		}
		rels := strings.Fields(strings.ToLower(rel))
		isFeed := feedTypes[mediaType] && slices.Contains(rels, "alternate") && !slices.Contains(rels, "stylesheet")
		if href == "" || !isBase && !isFeed {
			continue
		}
		based = based || isBase
		target, err := base.Parse(href)
		if err != nil {
			continue
		}
		if target = oneForm(target); !isSite(target) || len(target.String()) > maxAddress {
			continue
		}
		if isBase {
			base = target
			continue
		}
		if address := target.String(); !seen[address] {
			seen[address] = true
			feeds = append(feeds, target)
		}
	}
	return feeds
}

// SiteDomain is the domain under which the site of host was registered: « example.co.uk » for
// « feeds.example.co.uk ». Two hosts of one domain have one publisher (RG-115).
func SiteDomain(host string) string {
	host = strings.ToLower(host)
	if domain, err := publicsuffix.EffectiveTLDPlusOne(host); err == nil {
		return domain
	}
	return host
}
