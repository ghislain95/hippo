package extraction

import (
	"context"
	"errors"
	"log/slog"
	"net/url"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file gives their cover to the items extracted before the covers, and tries again those that the
// NAS, its network or Instagram refused (RG-147, item-covers design D7, image-covers design D5): some each
// night, in the goroutine of the worker, so that no second child of its own runs beside it, and behind the
// captures. The captured images go first, copied from their own files. The links follow, slowly: one page is
// asked per link, by the readers of the extraction, for its image alone. Nothing else of an item changes
// (RG-63).

const (
	// NightImages is how many captured images a night copies at most, all users together, apart from the
	// links. No site is asked: there is no pause between two.
	NightImages = 20
	// NightLinks is how many links a night looks at, NightInstagram how many of them are on Instagram,
	// all users together.
	NightLinks     = 20
	NightInstagram = 5
	// CoverPause is the pause between two links of a night.
	CoverPause = 10 * time.Second
	// nightFaults is how many failures of the NAS in a row end a night, images and links together: its
	// network, its disk or its store is down.
	nightFaults = 3
)

// CatchUp asks the worker for a night: a look at the images and the links already there without cover. It
// never blocks, and a night already waiting is not doubled.
func (w *Worker) CatchUp() {
	select {
	case w.night <- struct{}{}:
	default:
	}
}

// coverNight is a night under way.
type coverNight struct {
	start time.Time
	users []string
	// images counts the images copied, looked the links looked at, instagram those on Instagram,
	// faults the failures of the NAS in a row.
	images, looked, instagram, faults int
	refused                           bool // Instagram refused a link: not asked again tonight
	outage                            bool // a pass of the captures met an outage of the network
}

// count counts look among the failures of the NAS in a row.
func (n *coverNight) count(look coverLook) {
	switch {
	case look.nasFault:
		n.faults++
	case look.reason != reasonRedditPost: // which asks nothing, and says nothing of the NAS
		n.faults = 0
	}
}

// catchUp makes the covers of the images already there, captured or shared as a preview, until NightImages
// or the last one, then looks for those of the links, until NightLinks or the last one; nightFaults or a
// stop end both. It returns stepOutage when a pass made meanwhile asks for a pause, as pass does.
func (w *Worker) catchUp(ctx context.Context) step {
	defer w.afterNight()
	night := &coverNight{start: w.now()}
	if w.covers != nil {
		users, err := w.store.UserIDs(ctx)
		if err != nil && ctx.Err() == nil {
			w.logStoreError(ctx, "list users for covers", "", err)
		}
		night.users = users
		w.catchUpUsers(ctx, night)
	}
	switch {
	case ctx.Err() != nil:
		return stepStop
	case night.outage:
		return stepOutage
	}
	return stepNext
}

// catchUpUsers goes on with night for the images of every user, then for their links.
func (w *Worker) catchUpUsers(ctx context.Context, night *coverNight) {
	for _, userID := range night.users {
		if !w.catchUpImages(ctx, userID, night) {
			return
		}
	}
	for _, userID := range night.users {
		if !w.catchUpUser(ctx, userID, night) {
			return
		}
	}
}

// catchUpImages goes on with night for the images of userID, captured or shared as a preview (RG-90), one
// at a time and each once, even one whose look the store did not take. more is false when the night is
// over, links included.
func (w *Worker) catchUpImages(ctx context.Context, userID string, night *coverNight) (more bool) {
	var last *store.ImageWithoutCover
	for ; night.images < NightImages && night.faults < nightFaults; night.images++ {
		if !w.captures(ctx, night) {
			return false
		}
		image, err := w.store.NextImageWithoutCover(ctx, userID, night.start, last)
		switch {
		case ctx.Err() != nil:
			return false
		case err != nil:
			w.logStoreError(ctx, "next image without cover", "", err)
			return false
		case image == nil:
			return true
		}
		last = image
		start := w.now()
		look := w.copyImage(ctx, userID, image.ItemID, image.Path)
		if look.stopped {
			return false
		}
		if !w.settleCover(ctx, userID, image.ItemID, look, start) {
			look.nasFault = true
		}
		night.count(look)
	}
	return night.faults < nightFaults
}

// catchUpUser goes on with night for the links of userID (RG-90). more is false when the night is over.
func (w *Worker) catchUpUser(ctx context.Context, userID string, night *coverNight) (more bool) {
	var last *store.LinkWithoutCover
	rested := night.looked == 0
	for night.looked < NightLinks && night.faults < nightFaults {
		if !w.captures(ctx, night) {
			return false
		}
		// Read again after each pause: the link may be deleted since, and is then never asked.
		link, target, err := w.nextWithoutCover(ctx, userID, night, last)
		switch {
		case ctx.Err() != nil:
			return false
		case err != nil:
			w.logStoreError(ctx, "list links without cover", "", err)
			return false
		case link == nil:
			return true
		case !rested:
			if !w.rest(ctx, night) {
				return false
			}
			rested = true
			continue
		}
		last, rested = link, false
		night.looked++
		start := w.now()
		look := w.lookAgain(ctx, target)
		if look.found != "" {
			look.coverLook = w.takeCover(ctx, userID, link.ItemID, look.found, look.instagram)
		}
		if look.stopped {
			return false
		}
		if look.instagram {
			night.instagram++
		}
		night.refused = night.refused || look.refused
		if !w.settleCover(ctx, userID, link.ItemID, look.coverLook, start) {
			look.nasFault = true
		}
		night.count(look.coverLook)
	}
	return false
}

// captures extracts what was captured meanwhile, which goes before the items already there. ok is false
// when the worker is stopping.
func (w *Worker) captures(ctx context.Context, night *coverNight) (ok bool) {
	select {
	case <-w.wake:
		night.outage = w.pass(ctx) == stepOutage || night.outage
	default:
	}
	return ctx.Err() == nil
}

// rest waits CoverPause, and extracts at once what is captured meanwhile. ok is false when the worker is
// stopping.
func (w *Worker) rest(ctx context.Context, night *coverNight) (ok bool) {
	over := w.after(CoverPause)
	for {
		select {
		case <-ctx.Done():
			return false
		case <-over:
			return true
		case <-w.wake:
			night.outage = w.pass(ctx) == stepOutage || night.outage
		}
	}
}

// mayAskInstagram tells whether night may ask Instagram for a link more: not above NightInstagram, not
// once it refused one, and not while a reel or a post of any user waits for its extraction or for the
// batch. A refusal brought about here would cost it its caption, its voice or its screen (RG-104, RG-106,
// RG-107).
func (w *Worker) mayAskInstagram(ctx context.Context, night *coverNight) (bool, error) {
	if night.refused || night.instagram >= NightInstagram {
		return false, nil
	}
	for _, userID := range night.users {
		links, err := w.store.WaitingLinks(ctx, userID)
		if err != nil {
			return false, err
		}
		for _, link := range links {
			target, err := url.Parse(strings.TrimSpace(link))
			if err != nil {
				continue // asked nowhere
			}
			if _, waiting := capture.InstagramPostOf(target.Hostname(), target.Path); waiting {
				return false, nil
			}
		}
	}
	return true, nil
}

// nextWithoutCover is the link of userID to look at after last, and its address, nil without any: a link
// of Instagram is passed over when mayAskInstagram says no.
func (w *Worker) nextWithoutCover(ctx context.Context, userID string, night *coverNight, last *store.LinkWithoutCover) (*store.LinkWithoutCover, *url.URL, error) {
	instagram, err := w.mayAskInstagram(ctx, night)
	if err != nil {
		return nil, nil, err
	}
	for {
		links, err := w.store.LinksWithoutCover(ctx, userID, night.start, last, pageSize)
		if err != nil || len(links) == 0 {
			return nil, nil, err
		}
		for _, link := range links {
			target, err := url.Parse(strings.TrimSpace(link.URL))
			if err != nil {
				target = &url.URL{} // asked nowhere: settled without cover
			}
			if capture.IsInstagram(target.Hostname()) && !instagram {
				last = &link
				continue
			}
			return &link, target, nil
		}
	}
}

// pageLook is a look at the page of a link already there: the address of its image, found, or how the look
// ended without one.
type pageLook struct {
	coverLook
	found     string
	instagram bool // the link is on Instagram
}

// lookAgain asks the page of target, the address of a link already extracted, for its image: the embed page
// alone of a reel or a post, the canonical page alone of a video, HTML only. A PDF is not downloaded, and
// nothing is asked for a post of Reddit, which has no cover (RG-154).
func (w *Worker) lookAgain(ctx context.Context, target *url.URL) pageLook {
	look := pageLook{instagram: capture.IsInstagram(target.Hostname())}
	ended := func(l coverLook) pageLook {
		look.coverLook = l
		return look
	}
	if target.Hostname() == "" {
		return ended(noCover(reasonUnreachable, 0))
	}
	if _, isReddit := redditPostAt(target); isReddit {
		return ended(noCover(reasonRedditPost, 0))
	}
	page := target
	id, isVideo := videoID(target)
	post, isPost := capture.InstagramPostOf(target.Hostname(), target.Path)
	switch {
	case isVideo:
		page = canonicalPage(id)
	case isPost:
		page = embedPage(post)
	}
	answer, err := w.fetcher.fetch(ctx, page, fetchRequest{Timeout: w.timeout, Accept: acceptPage, Mode: modeHTML})
	if ctx.Err() != nil {
		return ended(coverLook{stopped: true})
	}
	if refusal := instagramRefusal(answer, isPost); refusal != "" {
		return ended(refusedBy(refusal, answer.Status))
	}
	if isLogin(answer) {
		return ended(noCover(reasonLogin, answer.Status)) // neither a reel nor a post: the others are asked
	}
	if err != nil {
		reason := classify(ctx, err)
		if reason == reasonNetwork {
			return ended(faultOfNAS(reason))
		}
		return ended(noCover(reason, answer.Status))
	}

	var out outcome
	reason := ""
	switch {
	case isVideo:
		if reason = sitePageReason(answer, isYouTube, reasonNoMetadata); reason == "" {
			out, err = w.reader.readYouTube(ctx, answer, id, link{})
		}
	case isPost:
		if reason = sitePageReason(answer, capture.IsInstagram, reasonNoCaption); reason == "" {
			out, err = w.reader.readInstagram(ctx, answer, post.ID, link{})
		}
	default:
		if read := readBody(answer, link{}); !read.needsPage {
			reason = firstOf(read.Reason, reasonNotHTML) // a PDF has no reason: it would be read
		} else {
			out, err = w.reader.read(ctx, answer, link{})
		}
	}
	switch {
	case reason != "":
		return ended(noCover(reason, answer.Status))
	case errors.Is(err, errReaderStopped):
		return ended(coverLook{stopped: true})
	case err != nil:
		// The error names the binary only, never the page.
		w.logger.ErrorContext(ctx, "page reader unavailable", slog.String("reason", reasonReaderUnavailable), slog.String("error", err.Error()))
		return ended(faultOfNAS(reasonReaderUnavailable))
	case out.Cover == "":
		return ended(noCover(reasonNoImage, answer.Status))
	}
	look.found = out.Cover
	return look
}
