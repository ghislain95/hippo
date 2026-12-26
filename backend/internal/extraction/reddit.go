package extraction

import (
	"context"
	"net/url"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// A post of Reddit is never opened (RG-154): Reddit answers a robot with a page that checks for robots.
// Its address gives its community and, when it is a long one, a short title: nothing is asked. A short
// address holds a code instead, and others the id of the post alone: one request, stopped at its first
// answer, gives the long address, which is read and never asked (reddit-posts design D3). Any other link
// is asked, and stops before a post it leads to (fetch).

// redditHost is the host every short address is asked from, whatever the one captured.
const redditHost = "www.reddit.com"

// Reason classes of a post of Reddit (docs/glossary.md).
const (
	// reasonRedditPost: the item was read in the address of the post, the one of its redirect included.
	reasonRedditPost = "reddit_post"
	// reasonNoRedirect: the address asked led to no post, or to one of another community.
	reasonNoRedirect = "no_redirect"
)

// shortPage is the address that post, which has a code, is asked from, without the query captured.
func shortPage(post capture.RedditPost) *url.URL {
	path := "/" + post.Place + "/s/" + post.Code
	if post.Place == "" {
		path = "/comments/" + post.Code
	}
	return &url.URL{Scheme: "https", Host: redditHost, Path: path}
}

// redditLink is what every outcome of post, captured at rawURL, keeps, a crash or an outage included: its
// community as site, and title unless Hippo wrote it, for a post captured before RG-154 waits with its host.
func redditLink(post capture.RedditPost, rawURL, title string) link {
	if capture.IsProvisionalTitle(rawURL, title) {
		title = post.Name()
	}
	return link{title: title, host: post.Site()}
}

// redditPostAt is the post that address names; a nil one names none.
func redditPostAt(address *url.URL) (capture.RedditPost, bool) {
	if address == nil {
		return capture.RedditPost{}, false
	}
	return capture.RedditPostOf(address.Hostname(), address.Path)
}

// redirectTo is the long address that answer, the one of the address of post, redirects to: of the same
// place as post, when that one says it.
func redirectTo(answer response, post capture.RedditPost) (capture.RedditPost, bool) {
	target, ok := redditPostAt(answer.Location)
	return target, ok && target.Code == "" && (post.Place == "" || strings.EqualFold(target.Place, post.Place))
}

// lastAddress is the last address that the download of answer led to: the post of Reddit it stopped before,
// else the last one asked.
func lastAddress(answer response) *url.URL {
	if _, ok := redditPostAt(answer.Location); ok {
		return answer.Location
	}
	return answer.URL
}

// stoppedAt is the outcome of the link l, captured at rawURL, whose download stopped before post: the short
// title of its address, if any, unless the item has the title of an edition (RG-125), and its place as site.
func stoppedAt(post capture.RedditPost, status int, rawURL string, l link) outcome {
	if post.Title != "" && capture.IsProvisionalTitle(rawURL, l.title) {
		l.title = post.Title
	}
	l.host = post.Site()
	out := fallback(reasonRedditPost, l)
	out.Status = status
	return out
}

// extractReddit extracts the post of item, whose attempt has started, without opening it: from its long
// address, or from the redirect of its short one. It is a fallback without content, and l gives its site.
// A stop or a network outage of the NAS leaves the item queued, as for a page. kept is nil unless the item
// is an article kept from an edition.
func (w *Worker) extractReddit(ctx context.Context, userID string, item store.QueuedItem, post capture.RedditPost, kept *keptLink, l link, start time.Time) step {
	if post.Code == "" {
		// Nothing was asked: it says nothing of the network of the NAS.
		w.write(ctx, userID, item, fallback(reasonRedditPost, l), start, false)
		return stepNext
	}
	answer, err := w.fetcher.fetch(ctx, shortPage(post), fetchRequest{Timeout: w.timeout, Accept: acceptHeader, Mode: modeRedirect})
	reason := reasonNoRedirect
	if err != nil {
		reason = classify(ctx, err)
	}
	switch reason {
	case reasonStopped:
		w.releaseAttempt(ctx, userID, item.ID)
		return stepStop
	case reasonNetwork:
		return w.networkOutage(ctx, userID, item, kept.orLinkOnly(fallback(reasonNetwork, l), l), start)
	}
	if answer.Location != nil {
		// Never asked, but the site it leads to may refuse a kept article to the AI (RG-125).
		if next, ok := w.mayRead(ctx, userID, item, kept, answer.Location, l, start); !ok {
			return next
		}
	}
	if target, ok := redirectTo(answer, post); ok {
		reason = reasonRedditPost
		if post.Place == "" {
			l.host = target.Site()
		}
		if target.Title != "" && l.title == post.Name() { // the title of an edition stays (RG-125)
			l.title = target.Title
		}
	}
	out := fallback(reason, l)
	out.Status = answer.Status
	w.write(ctx, userID, item, out, start, reason != reasonBlocked) // a refusal of the address policy never reached the site
	return stepNext
}
