package extraction

import (
	"context"
	"crypto/x509"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"time"
)

const (
	// acceptFeed asks for a feed, and accepts any type: some sites declare theirs as plain XML,
	// or as a web page.
	acceptFeed = "application/rss+xml,application/atom+xml,application/rdf+xml;q=0.9,application/xml;q=0.8,text/xml;q=0.8,*/*;q=0.5"
	// reasonNotFeed: the site answered with something that is not a readable feed.
	reasonNotFeed = "not_feed"
)

// FeedReaderOptions configures a FeedReader.
type FeedReaderOptions struct {
	// Policy tells whether an address may be dialled (RG-27): PublicAddress in production.
	Policy func(netip.AddrPort) bool
	// Resolver resolves host names; nil uses the resolver of the system.
	Resolver Resolver
	// RootCAs are the certificate authorities trusted; nil uses those of the system.
	RootCAs *x509.CertPool
	// Version is the version of the backend, sent in the User-Agent.
	Version string
	// Timeout bounds a whole download; 0 means DownloadTimeout.
	Timeout time.Duration
}

// FeedReader downloads the feeds of the watch, with the address policy, the limits and the user
// agent of the extraction (news-collect design D7). It sends a site nothing but the request for
// its feed and the validators that site gave (RG-92).
type FeedReader struct {
	fetcher *fetcher
	timeout time.Duration
}

// NewFeedReader returns a reader configured by opts. Opts.Policy is required.
func NewFeedReader(opts FeedReaderOptions) *FeedReader {
	resolver := opts.Resolver
	if resolver == nil {
		resolver = systemResolver{resolver: &net.Resolver{}}
	}
	timeout := opts.Timeout
	if timeout == 0 {
		timeout = DownloadTimeout
	}
	// No temporary directory: modeFeed never streams a PDF.
	return &FeedReader{fetcher: newFetcher(opts.Policy, resolver, opts.RootCAs, opts.Version, nil), timeout: timeout}
}

// FeedRequest is the feed to read, with the validators of its last complete reading, "" for none.
type FeedRequest struct{ URL, ETag, LastModified string }

// Feed is what a site answered.
type Feed struct {
	// NotModified: nothing changed since the validators sent; there is no entry.
	NotModified bool
	// Partial: the feed was damaged or longer than 2 MiB; Entries are those that end before.
	Partial bool
	// ETag and LastModified are the validators the site gave with this answer.
	ETag, LastModified string
	Entries            []FeedEntry
}

// FeedError is a failed reading. Its message holds the class and the status only, never an
// address, a host nor the text of a network error.
type FeedError struct {
	Reason   string // status, timeout, not_feed, unreachable, network or blocked
	Status   int    // 0 without answer
	Answered bool   // the site sent a status
}

func (e *FeedError) Error() string {
	return fmt.Sprintf("read feed: %s (status %d)", e.Reason, e.Status)
}

// Read downloads and parses the feed of req. A failure is a *FeedError; once ctx is done, it is
// the error of ctx instead: a stop says nothing of the site.
func (r *FeedReader) Read(ctx context.Context, req FeedRequest) (Feed, error) {
	target, err := url.Parse(req.URL)
	if err != nil {
		return Feed{}, &FeedError{Reason: reasonUnreachable} // the error of url.Parse prints the address
	}
	resp, err := r.fetcher.fetch(ctx, target, fetchRequest{
		Timeout: r.timeout, Accept: acceptFeed, Mode: modeFeed, ETag: req.ETag, LastModified: req.LastModified,
	})
	failure := func(reason string) error {
		return &FeedError{Reason: reason, Status: resp.Status, Answered: resp.Status != 0}
	}
	conditional := req.ETag != "" || req.LastModified != ""
	switch {
	case err != nil && ctx.Err() != nil:
		return Feed{}, fmt.Errorf("read feed: %w", ctx.Err())
	case err != nil:
		return Feed{}, failure(classify(ctx, err))
	case resp.Status == http.StatusNotModified && conditional:
		return Feed{NotModified: true}, nil
	case resp.Status < 200 || resp.Status > 299:
		return Feed{}, failure(reasonStatus)
	}
	_, entries, complete, err := parseFeed(resp.Body)
	if err != nil {
		return Feed{}, failure(reasonNotFeed)
	}
	return Feed{Partial: resp.TooLarge || !complete, ETag: resp.ETag, LastModified: resp.LastModified, Entries: entries}, nil
}
