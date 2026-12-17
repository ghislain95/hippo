package extraction

import (
	"context"
	"crypto/x509"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"
)

const (
	// RobotsTimeout bounds the reading of one robots.txt.
	RobotsTimeout = 5 * time.Second
	// RobotsTotalTimeout bounds the reading of every robots.txt by one SiteReader, together.
	RobotsTotalTimeout = 2 * time.Minute
	// MaxSiteText is the longest text SiteReader.Text gives, in Unicode code points.
	MaxSiteText = 10_000
	// maxPageAddress is the longest path and query of a page that are compared to the rules of its
	// site, in bytes: the time of a comparison follows it, and a feed may give 128 KiB.
	maxPageAddress = 8 << 10
	// robotsAgent is the agent whose rules a page follows: the one of the AI that reads for its
	// user. Hippo asks the site as itself.
	robotsAgent = "Claude-User"
	// acceptRobots and acceptPage ask for the only formats that are read.
	acceptRobots = "text/plain,*/*;q=0.5"
	acceptPage   = "text/html,application/xhtml+xml"
)

// SiteReaderOptions configures a SiteReader.
type SiteReaderOptions struct {
	// Policy tells whether an address may be dialled (RG-27): PublicAddress in production.
	Policy func(netip.AddrPort) bool
	// Resolver resolves host names; nil uses the resolver of the system.
	Resolver Resolver
	// RootCAs are the certificate authorities trusted; nil uses those of the system.
	RootCAs *x509.CertPool
	// Version is the version of the backend, sent in the User-Agent.
	Version string
	// ReaderCommand runs the child process that reads a page, as for a Worker. Required by Text.
	ReaderCommand []string
	// RobotsTimeout and RobotsTotalTimeout bound the files of rules, PageTimeout the download of a
	// page and ReadTimeout its reading in the child; 0 means the constant of the same name,
	// DownloadTimeout for a page.
	RobotsTimeout, RobotsTotalTimeout, PageTimeout, ReadTimeout time.Duration
	// Now is time.Now when nil; it measures the time the files of rules take.
	Now func() time.Time
}

// SiteReader tells which pages of the watch their own sites let an AI read, and reads the text of
// some (RG-92, RG-121, news-writing design D3). It has the address policy, the limits and the user
// agent of the extraction, and sends a site nothing but the request for its robots.txt or its page.
//
// A value serves one making of an edition, or one article kept from it (RG-125): it keeps what each
// site answered, and the time spent asking. It is not safe for concurrent use. It logs nothing.
type SiteReader struct {
	fetcher                              *fetcher
	reader                               *pageReader
	robotsTimeout, robotsLeft, pageLimit time.Duration
	now                                  func() time.Time
	// sites holds what each site answered, by the address of its robots.txt.
	sites map[string]siteRules
}

// siteRules is what a site answered when its rules were asked.
type siteRules struct {
	rules *robotsRules // nil when they could not be read: it refuses everything
	// outage is the error of the download when the network of the NAS is at fault, not the site.
	outage error
}

// NewSiteReader returns a reader configured by opts. Opts.Policy is required.
func NewSiteReader(opts SiteReaderOptions) *SiteReader {
	orDefault := func(d, byDefault time.Duration) time.Duration {
		if d == 0 {
			return byDefault
		}
		return d
	}
	resolver := opts.Resolver
	if resolver == nil {
		resolver = systemResolver{resolver: &net.Resolver{}}
	}
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	// No temporary directory: neither modeFeed nor modeHTML streams a PDF.
	r := newSiteReader(newFetcher(opts.Policy, resolver, opts.RootCAs, opts.Version, nil), now)
	r.reader = &pageReader{argv: opts.ReaderCommand, timeout: orDefault(opts.ReadTimeout, ReadTimeout)}
	r.robotsTimeout = orDefault(opts.RobotsTimeout, RobotsTimeout)
	r.robotsLeft = orDefault(opts.RobotsTotalTimeout, RobotsTotalTimeout)
	r.pageLimit = orDefault(opts.PageTimeout, DownloadTimeout)
	return r
}

// newSiteReader returns a reader that asks through f, for the rules of the sites only: its Text
// needs a pageReader.
func newSiteReader(f *fetcher, now func() time.Time) *SiteReader {
	return &SiteReader{
		fetcher: f, robotsTimeout: RobotsTimeout, robotsLeft: RobotsTotalTimeout, pageLimit: DownloadTimeout,
		now: now, sites: map[string]siteRules{},
	}
}

// Allowed tells whether the robots.txt of the site of pageURL lets Claude-User read that page. A
// site that has none (404, 410) allows everything; a file that cannot be read, or not in time,
// refuses everything, as does an address that is not one of a page.
func (r *SiteReader) Allowed(ctx context.Context, pageURL string) bool {
	page, err := url.Parse(pageURL)
	return err == nil && r.allowed(ctx, page)
}

func (r *SiteReader) allowed(ctx context.Context, page *url.URL) bool {
	allowed, _ := r.verdict(ctx, page) // an outage refuses, as any file that cannot be read
	return allowed
}

// verdict is Allowed for a caller that can wait: err is set, and nothing is decided, only when the
// backend is stopping or when the network of the NAS is at fault, as classify tells them (news-keep
// design D3). Anything else that keeps the rules from being read is a refusal.
func (r *SiteReader) verdict(ctx context.Context, page *url.URL) (allowed bool, err error) {
	if (page.Scheme != "http" && page.Scheme != "https") || page.Hostname() == "" {
		return false, nil
	}
	target := page.RequestURI() // what the site receives
	if len(target) > maxPageAddress || hasDotSegment(page) {
		return false, nil
	}
	file := robotsFile(page)
	site, known := r.sites[file.String()]
	if !known {
		site = r.readRobots(ctx, file)
		if ctx.Err() != nil {
			return false, ctx.Err() // a stop says nothing of the site
		}
		r.sites[file.String()] = site
	}
	if site.outage != nil {
		return false, site.outage
	}
	return site.rules != nil && site.rules.allows(target), nil
}

// refuses tells whether a rule of the site of page forbids it: unlike a file that cannot be read, which
// is the trouble of a day, a rule says what the publisher wants.
func (r *SiteReader) refuses(ctx context.Context, page *url.URL) bool {
	if r.allowed(ctx, page) {
		return false
	}
	rules := r.sites[robotsFile(page).String()].rules
	return rules != nil && !rules.allows(page.RequestURI())
}

func robotsFile(page *url.URL) *url.URL {
	return &url.URL{Scheme: page.Scheme, Host: strings.ToLower(page.Host), Path: "/robots.txt"}
}

// hasDotSegment tells whether the path of page holds a « . » or « .. » segment, encoded or not: the
// site may serve « /a/../prive/b » from a folder whose rule the path as written does not match.
func hasDotSegment(page *url.URL) bool {
	for segment := range strings.SplitSeq(page.Path, "/") { // Path is decoded, « %2F » included
		if segment == "." || segment == ".." {
			return true
		}
	}
	return false
}

// readRobots asks a site for its rules, nil when they cannot be read, which refuses everything:
// only 404 and 410 say that there is no file, hence no rule. This is stricter than RFC 9309, whose
// section 2.3.1.3 allows everything on any 4xx: a 403 looks more like a publisher that refuses than
// like a missing file. A page answered in place of the file is no file either, and a site not
// asked because the time is over refuses too.
func (r *SiteReader) readRobots(ctx context.Context, file *url.URL) siteRules {
	if r.robotsLeft <= 0 {
		return siteRules{}
	}
	start := r.now()
	// modeFeed reads a body in memory whatever its type, and keeps the start of a long one.
	resp, err := r.fetcher.fetch(ctx, file, fetchRequest{
		Timeout: min(r.robotsTimeout, r.robotsLeft), Accept: acceptRobots, Mode: modeFeed,
	})
	r.robotsLeft -= r.now().Sub(start)
	switch {
	case err != nil && classify(ctx, err) == reasonNetwork:
		return siteRules{outage: err}
	case err != nil:
		return siteRules{}
	case resp.Status == http.StatusNotFound || resp.Status == http.StatusGone:
		return siteRules{rules: &robotsRules{}}
	case !isSuccess(resp.Status) || !isRobotsFile(resp.Body):
		return siteRules{}
	}
	rules := parseRobots(resp.Body, robotsAgent)
	return siteRules{rules: &rules}
}

// Text returns the beginning of the main text of the page at pageURL, MaxSiteText at most, cut
// after a word. It is false when the site of the page, or the one it redirects to, refuses it, and
// when the page is not one whose whole text can be read.
func (r *SiteReader) Text(ctx context.Context, pageURL string) (string, bool) {
	page, err := url.Parse(pageURL)
	if err != nil || !r.allowed(ctx, page) {
		return "", false
	}
	resp, err := r.fetcher.fetch(ctx, page, fetchRequest{Timeout: r.pageLimit, Accept: acceptPage, Mode: modeHTML})
	if err != nil || !r.allowed(ctx, resp.URL) {
		return "", false
	}
	l := link{host: strings.ToLower(resp.URL.Hostname())}
	if !readBody(resp, l).needsPage {
		return "", false
	}
	out, err := r.reader.read(ctx, resp, l)
	if err != nil || out.Extraction.Mode != ModeFull || out.Extraction.ContentText == nil {
		return "", false
	}
	text, _ := cutAtWord(*out.Extraction.ContentText, MaxSiteText)
	return text, text != ""
}

// Counts returns the number of sites whose rules were needed so far, and of those whose rules could
// not be read, not in time included: what the log of an edition tells of them.
func (r *SiteReader) Counts() (hosts, unreadable int) {
	for _, site := range r.sites {
		if site.rules == nil {
			unreadable++
		}
	}
	return len(r.sites), unreadable
}
