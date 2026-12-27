// Package extraction is the domain of the extraction: what happens to a captured item between
// queued and extracted, in the background and without any AI call (RG-20 to RG-28). A link is
// downloaded once, through a client of its own that never reaches a local or private address;
// its page is read locally with Readability, or its PDF, streamed to a temporary file without
// name, with github.com/ledongthuc/pdf and a layout layer of its own; both are read in a child
// process bounded in memory and time. A YouTube video is read from its canonical page, for its
// title, channel, description and duration, in the same child, else from its oEmbed answer;
// it has no transcript in V1 (RG-22, ADR-0037). An Instagram reel or post is read for the caption
// its public embed page gives, else as a page (RG-104, ADR-0045). A post of Reddit is never opened: its
// address, or the redirect of its short one, gives its title (RG-154). A note or an image has nothing
// to extract. It is the only domain that imports net/http, and the only package that imports
// Readability, golang.org/x/net/html and the PDF reader (docs/dev/conventions-backend.md).
//
// Once a link is extracted, the worker keeps a small copy of the image its page gives, its cover, under
// the same address policy; once a captured image is, a small copy of itself, without any request (RG-147),
// and so for the preview of a post of Reddit that the iPhone made, once it is received (RG-154). At each
// CatchUp, once a night, it does so for some of the items already there, behind the captures. No cover ever
// goes to an AI.
//
// Before it loads the page of an article kept from an edition, the worker finds out whether its site
// lets the AI read it, and keeps the link alone when it does not (RG-112, RG-125).
//
// Private items are extracted like the others: the extraction asks the captured URL from its
// own site, with its robots.txt for a kept article, and sends nothing else; for a video, the
// canonical page and oEmbed of YouTube, for a reel or a post, its embed page and its page, which
// carry its id only, and for a post of Reddit, its short address alone, without its query (RG-92
// exception). Nothing here talks to the AI (RG-12).
package extraction

import (
	"context"
	"crypto/x509"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

const (
	// SafetyInterval is how often the worker looks for queued items without being woken.
	SafetyInterval = 5 * time.Minute
	// OutagePause is how long the worker waits after a network outage of the NAS before it
	// resumes.
	OutagePause = 5 * time.Minute
	// outageProbes is the number of links of other hosts a pass still tries after a network
	// outage: enough to tell an outage of the NAS from a site that fails alone.
	outageProbes = 2
	// pageSize is the number of queued items read at a time.
	pageSize = 50
	// MaxNetworkRetries is the number of counted network outages after which a link falls back,
	// reason network: an error read as an outage of the NAS but due to the site cannot hold the
	// link queued forever. An outage counts only when another link reached its site since the
	// previous one, so that a real outage of the NAS never makes a link fall back.
	MaxNetworkRetries = 3
	// writeTimeout bounds the writes that must happen even when the worker is stopping.
	writeTimeout = 10 * time.Second
	// reasonStopped: the backend is stopping; the item stays queued. Logged for the cover of a kept
	// article only.
	reasonStopped = "stopped"
)

// Options configures a Worker.
type Options struct {
	Store *store.Store
	// Policy tells whether an address may be dialled (RG-27): PublicAddress in production.
	Policy func(netip.AddrPort) bool
	// Resolver resolves host names; nil uses the resolver of the system.
	Resolver Resolver
	// RootCAs are the certificate authorities trusted; nil uses those of the system.
	RootCAs *x509.CertPool
	// Logger receives one line per extraction, with identifiers, mode, reason and duration
	// only: never a URL, a host, a title, a content nor a download error.
	Logger *slog.Logger
	// Version is the version of the backend, sent in the User-Agent.
	Version string
	// Timeout bounds a whole download; 0 means DownloadTimeout.
	Timeout time.Duration
	// ReaderCommand runs the child process that reads a page: the binary of the service and
	// ChildCommand in production; in tests, the test binary. Required.
	ReaderCommand []string
	// ReadTimeout bounds the reading of a page in the child; 0 means ReadTimeout.
	ReadTimeout time.Duration
	// TempDir is where PDFs are downloaded, DATA_DIR/tmp in production. Required.
	TempDir *TempDir
	// After is time.After when nil; tests control the safety net and the outage pause with it.
	After func(time.Duration) <-chan time.Time
	// Now is time.Now when nil; it measures the durations logged, and dates the nights of CatchUp.
	Now func() time.Time
	// Covers keeps the cover of each link, captured image and shared preview (RG-147); nil keeps none.
	Covers *CoverOptions

	afterPass  func() // called after each pass; tests wait on it instead of sleeping
	afterNight func() // called after each night of CatchUp, as afterPass
}

// Worker extracts queued items, one at a time, oldest first, in a single goroutine (Run).
type Worker struct {
	store                 *store.Store
	fetcher               *fetcher
	reader                *pageReader
	timeout               time.Duration // a whole download, the two requests of a video or a reel together (RG-23)
	logger                *slog.Logger
	after                 func(time.Duration) <-chan time.Time
	now                   func() time.Time
	wake                  chan struct{}
	covers                *CoverOptions // nil: no cover is looked for
	night                 chan struct{} // CatchUp was called
	afterPass, afterNight func()

	// Owned by the goroutine of Run. siteAnswers counts the links whose download reached their
	// site since start-up; postponedAt holds its value at the last outage of each link.
	siteAnswers uint64
	postponedAt map[string]uint64
}

// NewWorker returns a worker configured by opts. Opts.Store, Policy and Logger are required.
func NewWorker(opts Options) *Worker {
	resolver := opts.Resolver
	if resolver == nil {
		resolver = systemResolver{resolver: &net.Resolver{}}
	}
	timeout := opts.Timeout
	if timeout == 0 {
		timeout = DownloadTimeout
	}
	after := opts.After
	if after == nil {
		after = time.After
	}
	now := opts.Now
	if now == nil {
		now = time.Now
	}
	readTimeout := opts.ReadTimeout
	if readTimeout == 0 {
		readTimeout = ReadTimeout
	}
	afterPass, afterNight := opts.afterPass, opts.afterNight
	if afterPass == nil {
		afterPass = func() {}
	}
	if afterNight == nil {
		afterNight = func() {}
	}
	var covers *CoverOptions
	if opts.Covers != nil {
		kept := *opts.Covers
		if kept.Timeout == 0 {
			kept.Timeout = CoverTimeout
		}
		covers = &kept
	}
	return &Worker{
		store:       opts.Store,
		fetcher:     newFetcher(opts.Policy, resolver, opts.RootCAs, opts.Version, opts.TempDir),
		reader:      &pageReader{argv: opts.ReaderCommand, timeout: readTimeout},
		timeout:     timeout,
		logger:      opts.Logger,
		after:       after,
		now:         now,
		wake:        make(chan struct{}, 1),
		covers:      covers,
		night:       make(chan struct{}, 1),
		afterPass:   afterPass,
		afterNight:  afterNight,
		postponedAt: map[string]uint64{},
	}
}

// Wake asks the worker for a pass; it never blocks. A capture calls it after creating an item,
// and the backend at start-up.
func (w *Worker) Wake() {
	select {
	case w.wake <- struct{}{}:
	default: // a pass is already pending
	}
}

// Run extracts queued items each time the worker is woken, and every SafetyInterval, and looks for the
// covers of the items already there at each CatchUp, until ctx is done. A download under way when ctx
// is done is abandoned and its item stays queued. Run returns once nothing is being written any more,
// so that the store can be closed.
func (w *Worker) Run(ctx context.Context) {
	for {
		var result step
		select {
		case <-ctx.Done():
			return
		case <-w.wake:
			result = w.pass(ctx)
		case <-w.after(SafetyInterval):
			result = w.pass(ctx)
		case <-w.night:
			result = w.catchUp(ctx)
		}
		for result == stepOutage {
			if !w.outagePause(ctx) {
				return
			}
			result = w.pass(ctx)
		}
	}
}

// outagePause waits OutagePause. A night that comes meanwhile runs at once, not hours later, and tells
// by itself whether the network is back. ok is false when the worker is stopping.
func (w *Worker) outagePause(ctx context.Context) (ok bool) {
	over := w.after(OutagePause)
	for {
		select {
		case <-ctx.Done():
			return false
		case <-over:
			return true
		case <-w.night:
			w.catchUp(ctx)
		}
	}
}

// step is what the extraction of one item tells the pass.
type step int

const (
	stepNext    step = iota // go on with the next item
	stepOutage              // the link met a network outage of the NAS: pause after the pass
	stepStop                // the worker is stopping
	stepPause               // the NAS cannot read pages: end the pass and pause
	stepStorage             // the NAS cannot store a PDF: go on with the items that need no file, pause after the pass
)

// pass extracts the queued items of every user, then makes the covers of the shared previews that wait
// for one, whatever the extraction met: they ask nothing of the network (link-preview design D5).
func (w *Worker) pass(ctx context.Context) step {
	defer w.afterPass()
	users, err := w.store.UserIDs(ctx)
	if err != nil {
		if ctx.Err() != nil {
			return stepStop
		}
		w.logStoreError(ctx, "list users for extraction", "", err)
		return stepNext
	}
	result := w.extractQueued(ctx, users)
	if w.covers != nil {
		for _, userID := range users {
			w.coverPreviews(ctx, userID)
		}
	}
	return result
}

// extractQueued extracts the queued items of users, each user's on their own (RG-90). A network
// outage does not stop it at once: it still tries outageProbes links of other hosts, which tell
// an outage of the NAS (they fail too) from a site that fails alone (they succeed), skipping
// the links of the hosts that failed; then it returns stepOutage, so that the worker pauses.
func (w *Worker) extractQueued(ctx context.Context, users []string) step {
	outage := false
	// storageFull: a PDF could not be stored. The pass goes on, notes, images and pages need no
	// file, and a later PDF is refused by the free space check after its headers; the worker
	// pauses after the pass.
	storageFull := false
	failedHosts := map[string]bool{}
	probes := 0
	for _, userID := range users {
		after := ""
		for {
			items, err := w.store.QueuedItems(ctx, userID, after, pageSize)
			if err != nil {
				if ctx.Err() != nil {
					return stepStop
				}
				w.logStoreError(ctx, "list queued items", "", err)
				return stepNext
			}
			if len(items) == 0 {
				break
			}
			for _, item := range items {
				after = item.ID
				if ctx.Err() != nil {
					return stepStop
				}
				host := downloadHost(item)
				if outage && host != "" {
					if failedHosts[host] {
						continue // its host just failed: left queued for the next pass
					}
					if probes == outageProbes {
						return stepOutage
					}
					probes++
				}
				switch w.extract(ctx, userID, item) {
				case stepStop:
					return stepStop
				case stepPause:
					return stepOutage
				case stepStorage:
					storageFull = true
				case stepOutage:
					outage = true
					failedHosts[host] = true
				case stepNext:
				}
			}
		}
	}
	if outage || storageFull {
		return stepOutage
	}
	return stepNext
}

// extract extracts one queued item of userID.
func (w *Worker) extract(ctx context.Context, userID string, item store.QueuedItem) step {
	start := w.now()
	if item.Kind != "link" {
		// A note or an image has nothing to extract.
		w.write(ctx, userID, item, outcome{Reason: reasonOK, Extraction: store.Extraction{Mode: ModeNone}}, start, false)
		return stepNext
	}

	var rawURL string
	if item.URL != nil {
		rawURL = strings.TrimSpace(*item.URL)
	}
	target, err := url.Parse(rawURL)
	if err != nil || target.Hostname() == "" {
		w.write(ctx, userID, item, fallback(reasonUnreachable, link{title: item.Title}), start, false)
		return stepNext
	}
	// The host in the form of the provisional title (RG-26): the site name of a fallback.
	l := link{title: item.Title, host: strings.ToLower(target.Hostname())}
	reddit, isReddit := redditPostAt(target)
	if isReddit {
		l = redditLink(reddit, rawURL, item.Title)
	}
	var kept *keptLink
	if item.Source == capture.SourceRSS {
		known, err := w.store.KeptArticle(ctx, userID, item.NormalizedURL)
		if err != nil {
			if ctx.Err() != nil {
				return stepStop
			}
			w.logStoreError(ctx, "read kept article", item.ID, err)
			return stepNext // no attempt started: the next pass takes it
		}
		// After a crash, where the page led is unknown: its site may refuse the AI, and a fallback would
		// be sent to it (news-keep design D3).
		if known.LinkOnly || item.AttemptStarted {
			w.write(ctx, userID, item, linkOnly(known.Media, l), start, false)
			return stepNext
		}
		kept = &keptLink{media: known.Media, sites: newSiteReader(w.fetcher, w.now)}
	}
	if item.AttemptStarted {
		// The previous attempt never finished: the page may have crashed the backend. It is not
		// downloaded again.
		w.write(ctx, userID, item, fallback(reasonCrashedBefore, l), start, false)
		return stepNext
	}

	if err := w.store.StartExtractionAttempt(ctx, userID, item.ID); err != nil {
		if ctx.Err() != nil {
			return stepStop
		}
		if errors.Is(err, store.ErrNotFound) {
			// Deleted since the pass selected it (edit-and-delete design D7): nothing to do.
			w.logger.DebugContext(ctx, "extraction skipped: item deleted", slog.String("item_id", item.ID))
			return stepNext
		}
		w.logStoreError(ctx, "start extraction attempt", item.ID, err)
		return stepNext
	}
	id, isVideo := videoID(target)
	post, isPost := capture.InstagramPostOf(target.Hostname(), target.Path)
	// The pages asked, whatever the form captured. The one of a long address of Reddit is not, but a kept
	// article follows the rules of its site all the same.
	pages := []*url.URL{target}
	switch {
	case isVideo:
		pages = []*url.URL{canonicalPage(id)}
	case isPost:
		pages = []*url.URL{embedPage(post), postPage(post)}
	case isReddit && reddit.Code != "":
		pages = []*url.URL{shortPage(reddit)}
	}
	// Once the attempt has started: its row counts the network outages.
	for _, page := range pages {
		if next, ok := w.mayRead(ctx, userID, item, kept, page, l, start); !ok {
			return next
		}
	}
	if isVideo {
		return w.extractVideo(ctx, userID, item, id, kept, l, start)
	}
	if isReddit {
		return w.extractReddit(ctx, userID, item, reddit, kept, l, start)
	}
	timeout := w.timeout
	var embed embedAttempt
	if isPost {
		var next step
		var done bool
		if embed, next, done = w.extractCaption(ctx, userID, item, post, kept, l, start); done {
			return next
		}
		// No caption: the page of the reel, read as any page, in the last third of the time.
		target, timeout = postPage(post), w.timeout/3
	}
	resp, err := w.fetcher.fetch(ctx, target, pageRequest(timeout))
	embed.refusedBy(resp)
	if resp.PDF != nil {
		// Both descriptors of the file are closed on every path; its data goes with them.
		defer func() { _ = resp.PDF.Close() }() // no name, nothing to flush: a failure loses nothing
	}
	if next, ok := w.mayRead(ctx, userID, item, kept, lastAddress(resp), l, start); !ok {
		return next
	}
	if err != nil {
		switch reason := classify(ctx, err); reason {
		case reasonStopped:
			w.releaseAttempt(ctx, userID, item.ID)
			return stepStop
		case reasonStorageUnavailable:
			// The NAS cannot store the PDF (no room, read-only volume): the item waits, the pass
			// goes on with the others, then pauses. The error names no file nor URL.
			w.releaseAttempt(ctx, userID, item.ID)
			w.logger.ErrorContext(ctx, "temporary file unavailable", slog.String("item_id", item.ID),
				slog.String("reason", reason), slog.String("format", formatPDF), slog.String("error", err.Error()),
				w.duration(start))
			return stepStorage
		case reasonNetwork:
			return w.networkOutage(ctx, userID, item, kept.orLinkOnly(embed.mark(fallback(reasonNetwork, l)), l), start)
		default:
			out := fallback(reason, l)
			if resp.Format == formatPDF {
				// The body of a PDF failed after its headers: its file name is its title (RG-28).
				out = pdfFallback(reason, resp.URL, l)
			}
			// A refusal of the address policy never reached the site.
			w.write(ctx, userID, item, embed.mark(out), start, embed.reachedSite || reason != reasonBlocked)
			return stepNext
		}
	}

	if post, ok := redditPostAt(resp.Location); ok {
		w.write(ctx, userID, item, embed.mark(stoppedAt(post, resp.Status, rawURL, l)), start, true)
		return stepNext
	}
	out := readBody(resp, l)
	if out.needsPage || out.needsPDF {
		if out.needsPDF {
			out, err = w.reader.readPDF(ctx, resp.PDF.r, resp.URL, l)
			_ = resp.PDF.Close() // read: the disk space is released before the write
		} else {
			out, err = w.reader.read(ctx, resp, l)
		}
		switch {
		case errors.Is(err, errReaderStopped):
			w.releaseAttempt(ctx, userID, item.ID)
			return stepStop
		case errors.Is(err, errReaderUnavailable):
			// The NAS is at fault (binary missing, fork refused): the item waits, and the pass
			// pauses rather than downloading every page for nothing. The error names the binary
			// only, never the page.
			w.releaseAttempt(ctx, userID, item.ID)
			w.logger.ErrorContext(ctx, "page reader unavailable", slog.String("item_id", item.ID),
				slog.String("reason", reasonReaderUnavailable), slog.String("error", err.Error()), w.duration(start))
			return stepPause
		}
	}
	out.Status = resp.Status
	if isLogin(resp) {
		out.Cover = "" // the image of a login page is the one of the site
	}
	w.write(ctx, userID, item, embed.mark(out), start, true)
	return stepNext
}

// embedAttempt tells why the embed page of a reel or post gave no caption, and what is known of its
// cover before the page read instead; its zero value is a link that is neither.
type embedAttempt struct {
	reason string
	status int // the HTTP status of the embed page, 0 when there was no answer
	// reachedSite tells that the request got as far as Instagram.
	reachedSite bool
	// cover is the picture the embed page gives, refusal why Instagram gives none for now, "" else.
	cover, refusal string
}

// mark returns out, the outcome of the page read instead, with why the caption was not read. The cover
// of the embed page goes before the one of out.
func (e embedAttempt) mark(out outcome) outcome {
	if e.reason != "" {
		out.Format, out.EmbedReason, out.EmbedStatus = formatInstagram, e.reason, e.status
	}
	out.Cover, out.CoverRefusal = firstOf(e.cover, out.Cover), e.refusal
	return out
}

// refusedBy records that Instagram asks, by answer, to wait or to log in.
func (e *embedAttempt) refusedBy(answer response) {
	e.refusal = firstOf(e.refusal, instagramRefusal(answer, e.reason != ""))
}

// extractCaption extracts the reel or post of item, whose attempt has started, from its embed page:
// its caption, read in the child (RG-104). done is false when the page gave no caption: the caller
// reads the page of the reel and logs attempt with it (RG-23). A stop, a network outage of the NAS
// or a reader that cannot start leaves the item queued, as for a page. kept is nil unless the item is
// an article kept from an edition.
func (w *Worker) extractCaption(ctx context.Context, userID string, item store.QueuedItem, post capture.InstagramPost, kept *keptLink, l link, start time.Time) (attempt embedAttempt, next step, done bool) {
	page, err := w.fetcher.fetch(ctx, embedPage(post), fetchRequest{Timeout: w.timeout * 2 / 3, Accept: acceptHeader, Mode: modeHTML})
	if next, ok := w.mayRead(ctx, userID, item, kept, page.URL, l, start); !ok {
		return attempt, next, true
	}
	attempt.refusal = instagramRefusal(page, true)
	if err != nil {
		attempt.reason = classify(ctx, err)
		switch attempt.reason {
		case reasonStopped:
			w.releaseAttempt(ctx, userID, item.ID)
			return attempt, stepStop, true
		case reasonNetwork:
			// The page is not asked: it is the same site, behind the same network.
			return attempt, w.networkOutage(ctx, userID, item, kept.orLinkOnly(attempt.mark(fallback(reasonNetwork, l)), l), start), true
		}
		attempt.reachedSite = attempt.reason != reasonBlocked // a refusal of the address policy never reached the site
		return attempt, stepNext, false
	}
	attempt.status, attempt.reachedSite = page.Status, true
	if attempt.reason = sitePageReason(page, capture.IsInstagram, reasonNoCaption); attempt.reason != "" {
		return attempt, stepNext, false
	}
	out, err := w.reader.readInstagram(ctx, page, post.ID, l)
	switch {
	case errors.Is(err, errReaderStopped):
		w.releaseAttempt(ctx, userID, item.ID)
		return attempt, stepStop, true
	case errors.Is(err, errReaderUnavailable):
		w.releaseAttempt(ctx, userID, item.ID)
		w.logger.ErrorContext(ctx, "page reader unavailable", slog.String("item_id", item.ID),
			slog.String("reason", reasonReaderUnavailable), slog.String("error", err.Error()), w.duration(start))
		return attempt, stepPause, true
	case out.Reason != reasonOK:
		attempt.reason, attempt.cover = out.Reason, out.Cover
		return attempt, stepNext, false
	}
	out.Format, out.Status = formatInstagram, page.Status
	w.write(ctx, userID, item, out, start, true)
	return embedAttempt{}, stepNext, true
}

// extractVideo extracts the YouTube video id of item, whose attempt has started: its
// canonical page, read in the child for its player data, else its oEmbed answer, else the
// fallback of l (RG-22, RG-23, RG-26). The two requests share the timeout of a download, 2/3
// for the page and 1/3 for oEmbed. A stop or a network outage of the NAS on either request
// leaves the item queued, as for a page. kept is nil unless the item is an article kept from an
// edition.
func (w *Worker) extractVideo(ctx context.Context, userID string, item store.QueuedItem, id string, kept *keptLink, l link, start time.Time) step {
	itemID := item.ID
	reachedSite := false
	var out outcome
	page, err := w.fetcher.fetch(ctx, canonicalPage(id), fetchRequest{Timeout: w.timeout * 2 / 3, Accept: acceptHeader, Mode: modeHTML})
	if next, ok := w.mayRead(ctx, userID, item, kept, page.URL, l, start); !ok {
		return next
	}
	reason := ""
	if err != nil {
		reason = classify(ctx, err)
		switch reason {
		case reasonStopped:
			w.releaseAttempt(ctx, userID, itemID)
			return stepStop
		case reasonNetwork:
			// oEmbed is not asked: it is the same site, behind the same network.
			return w.networkOutage(ctx, userID, item, kept.orLinkOnly(fallback(reasonNetwork, l), l), start)
		}
		reachedSite = reason != reasonBlocked // a refusal of the address policy never reached the site
	} else {
		reachedSite = true
		reason = sitePageReason(page, isYouTube, reasonNoMetadata)
		if reason == "" {
			out, err = w.reader.readYouTube(ctx, page, id, l)
			switch {
			case errors.Is(err, errReaderStopped):
				w.releaseAttempt(ctx, userID, itemID)
				return stepStop
			case errors.Is(err, errReaderUnavailable):
				w.releaseAttempt(ctx, userID, itemID)
				w.logger.ErrorContext(ctx, "page reader unavailable", slog.String("item_id", itemID),
					slog.String("reason", reasonReaderUnavailable), slog.String("error", err.Error()), w.duration(start))
				return stepPause
			}
			reason = out.Reason
		}
	}

	oembedStatus := 0
	if reason != reasonOK {
		answer, err := w.fetcher.fetch(ctx, oembedURL(id), fetchRequest{Timeout: w.timeout / 3, Accept: jsonAccept, Mode: modeJSON})
		if err != nil {
			switch oembedReason := classify(ctx, err); oembedReason {
			case reasonStopped:
				w.releaseAttempt(ctx, userID, itemID)
				return stepStop
			case reasonNetwork:
				return w.networkOutage(ctx, userID, item, kept.orLinkOnly(fallback(reasonNetwork, l), l), start)
			default:
				reachedSite = reachedSite || oembedReason != reasonBlocked
			}
		} else {
			reachedSite = true
			oembedStatus = answer.Status
		}
		cover, ok := out.Cover, false // of the page: oEmbed is not asked for an image
		if err == nil && isSuccess(answer.Status) && isYouTube(answer.URL.Hostname()) && !answer.TooLarge {
			out, ok = oembedOutcome(answer.Body, l)
		}
		if !ok {
			out = fallback(reason, l)
		}
		out.Cover = cover
	}
	out.Format = formatYouTube
	out.Status = page.Status
	out.OEmbedStatus = oembedStatus
	w.write(ctx, userID, item, out, start, reachedSite)
	return stepNext
}

// keptLink is an article kept from an edition, while its extraction runs (RG-125).
type keptLink struct {
	media string // its medium in the edition, "" when none holds the page
	// sites tells whether its sites let the AI read it: one reader per item, so that nothing a site
	// answered is remembered for the next one.
	sites *SiteReader
}

// orLinkOnly is what becomes of a link that stays out of reach: out, which the AI gets, or for a kept
// article the link alone, since where its page leads could not be checked. A nil k is any other link.
func (k *keptLink) orLinkOnly(out outcome, l link) outcome {
	if k == nil {
		return out
	}
	return linkOnly(k.media, l)
}

// mayRead asks the site of page whether the AI may read it, for an article kept from an edition; a nil
// kept is any other link, which may be read. It is called before the first request, then on the last
// address asked, or the post of Reddit it stopped before, whatever it answered and even when it did not:
// the fallback of a page is sent to the AI too (news-keep design D3). When the site refuses, the item is written as a link alone; when the
// network of the NAS is down or the worker stops, nothing is decided and the item waits. ok is false
// then, and its extraction ends with next.
func (w *Worker) mayRead(ctx context.Context, userID string, item store.QueuedItem, kept *keptLink, page *url.URL, l link, start time.Time) (next step, ok bool) {
	if kept == nil {
		return stepNext, true
	}
	allowed, err := kept.sites.verdict(ctx, page)
	switch {
	case err != nil && ctx.Err() != nil:
		w.releaseAttempt(ctx, userID, item.ID)
		return stepStop, false
	case err != nil:
		return w.networkOutage(ctx, userID, item, linkOnly(kept.media, l), start), false
	case !allowed:
		sites, unreadable := kept.sites.Counts()
		w.write(ctx, userID, item, linkOnly(kept.media, l), start, unreadable < sites)
		return stepNext, false
	}
	return stepNext, true
}

// sitePageReason tells why the answer to the page of a video, a reel or a post cannot hold its data,
// "" when it can: a success status, a final URL on its site, an HTML body within MaxBodySize. A
// redirect off the site (a check for robots) is the reason elsewhere: its body is not the site's.
func sitePageReason(page response, isSite func(host string) bool, elsewhere string) string {
	switch {
	case !isSuccess(page.Status):
		return reasonStatus
	case page.URL == nil || !isSite(page.URL.Hostname()):
		return elsewhere
	case page.TooLarge:
		return reasonTooLarge
	case page.Format != formatHTML:
		return reasonNotHTML
	case mediaTypeOf(page.ContentType) == "" && !strings.HasPrefix(http.DetectContentType(page.Body), "text/html"):
		return reasonNotHTML
	}
	return ""
}

// isSuccess tells whether status is 2xx.
func isSuccess(status int) bool {
	return status >= 200 && status <= 299
}

// networkOutage handles a link whose download met a network outage of the NAS. The outage
// counts only when another link reached its site since this link's previous outage (since
// start-up for its first one): during a real outage of the NAS, nothing reaches a site and the
// link waits, queued; a site that fails alone while the others answer falls back at its
// MaxNetworkRetries-th counted outage, written as out.
func (w *Worker) networkOutage(ctx context.Context, userID string, item store.QueuedItem, out outcome, start time.Time) step {
	counted := w.siteAnswers > w.postponedAt[item.ID]
	retries := item.NetworkRetries
	if counted {
		retries++
	}
	if retries >= MaxNetworkRetries {
		w.write(ctx, userID, item, out, start, false)
		return stepOutage
	}
	w.postponedAt[item.ID] = w.siteAnswers
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	if err := w.store.PostponeExtraction(writeCtx, userID, item.ID, counted); err != nil {
		w.logStoreError(ctx, "postpone extraction", item.ID, err)
	}
	w.logger.WarnContext(ctx, "item extraction postponed", slog.String("item_id", item.ID),
		slog.String("reason", reasonNetwork), slog.Int("network_retries", retries), w.duration(start))
	return stepOutage
}

// write stores the outcome of item and logs it, then looks for its cover (RG-147). The write happens
// even when the worker is stopping: a page already read is not lost, and its attempt row does not
// survive to make it fall back at the next start. reachedSite tells that the download got as far as
// the site (an answer, or a failure of the site itself): the network of the NAS works.
func (w *Worker) write(ctx context.Context, userID string, item store.QueuedItem, out outcome, start time.Time, reachedSite bool) {
	itemID := item.ID
	delete(w.postponedAt, itemID)
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	written, err := w.store.WriteExtraction(writeCtx, userID, itemID, out.Extraction)
	if err != nil {
		w.logStoreError(ctx, "write extraction", itemID, err)
		// With its attempt released, the item is extracted again rather than falling back.
		w.releaseAttempt(ctx, userID, itemID)
		return
	}
	if !written {
		return // deleted or changed meanwhile
	}
	if reachedSite {
		w.siteAnswers++
	}
	attrs := []slog.Attr{
		slog.String("item_id", itemID), slog.String("mode", out.Extraction.Mode), slog.String("reason", out.Reason),
	}
	if out.Format != "" {
		attrs = append(attrs, slog.String("format", out.Format))
	}
	if out.Status != 0 {
		attrs = append(attrs, slog.Int("http_status", out.Status))
	}
	if out.OEmbedStatus != 0 {
		attrs = append(attrs, slog.Int("oembed_status", out.OEmbedStatus))
	}
	if out.EmbedReason != "" {
		attrs = append(attrs, slog.String("embed_reason", out.EmbedReason))
	}
	if out.EmbedStatus != 0 {
		attrs = append(attrs, slog.Int("embed_status", out.EmbedStatus))
	}
	attrs = append(attrs, w.duration(start))
	w.logger.LogAttrs(ctx, slog.LevelInfo, "item extracted", attrs...)
	w.coverOf(ctx, userID, item, out)
}

// releaseAttempt marks the attempt of an item left queued on purpose (stop, failed write) as no
// longer under way, so that it is not taken for a crash at the next start.
func (w *Worker) releaseAttempt(ctx context.Context, userID, itemID string) {
	writeCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), writeTimeout)
	defer cancel()
	if err := w.store.ReleaseExtractionAttempt(writeCtx, userID, itemID); err != nil {
		w.logStoreError(ctx, "release extraction attempt", itemID, err)
	}
}

func (w *Worker) duration(start time.Time) slog.Attr {
	return slog.Int64("duration_ms", w.now().Sub(start).Milliseconds())
}

// logStoreError logs a failure of the database; its message holds no URL nor content.
func (w *Worker) logStoreError(ctx context.Context, msg, itemID string, err error) {
	attrs := []slog.Attr{slog.String("error", err.Error())}
	if itemID != "" {
		attrs = append(attrs, slog.String("item_id", itemID))
	}
	w.logger.LogAttrs(context.WithoutCancel(ctx), slog.LevelError, msg, attrs...)
}

// downloadHost is the host a queued item would be downloaded from, in lower case, "" when its
// extraction makes no request: a note, an image, a URL without host, a link whose previous
// attempt never finished, the long address of a post of Reddit, for which a kept article alone has a
// robots.txt asked. A YouTube video is asked from www.youtube.com whatever its form, an Instagram reel or
// post from www.instagram.com, and the short address of a post of Reddit from www.reddit.com.
func downloadHost(item store.QueuedItem) string {
	if item.Kind != "link" || item.URL == nil || item.AttemptStarted {
		return ""
	}
	target, err := url.Parse(strings.TrimSpace(*item.URL))
	if err != nil {
		return ""
	}
	if _, ok := videoID(target); ok {
		return youtubeHost
	}
	if _, ok := capture.InstagramPostOf(target.Hostname(), target.Path); ok {
		return instagramHost
	}
	if post, ok := redditPostAt(target); ok {
		if post.Code == "" {
			return ""
		}
		return redditHost
	}
	return strings.ToLower(target.Hostname())
}
