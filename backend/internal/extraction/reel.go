package extraction

import (
	"context"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The video of a public reel or post, asked for its voice and its screen just before its analysis
// (RG-106, RG-107, reel-voice design D3, reel-images design D3): its embed page again, built from the
// id alone, for a fresh address, then the video, streamed to a file without name; without video, its
// cover the same way. Its privacy is the caller's to check, before each of them.

const (
	// ReelPageTimeout bounds the embed page, its reading in the child included; ReelVideoTimeout the
	// download of the video.
	ReelPageTimeout  = 5 * time.Second
	ReelVideoTimeout = 20 * time.Second
	// MaxVideoSize is the largest video downloaded, in bytes (RG-106).
	MaxVideoSize = 80 << 20
	// ReelCoverTimeout bounds the download of the cover of a reel without video, MaxCoverSize its
	// size (RG-107).
	ReelCoverTimeout = 5 * time.Second
	MaxCoverSize     = 8 << 20

	acceptVideo = "video/mp4,video/*;q=0.9"
	acceptCover = "image/jpeg,image/*;q=0.9"
	// loginPath is where Instagram sends who it wants to know.
	loginPath = "/accounts/login"

	// formatInstagramVideo is the format of an embed page read by the child for its video.
	formatInstagramVideo = "instagram_video"
	// reasonNoReel: the embed page does not name the reel asked, or comes from elsewhere.
	reasonNoReel = "no_reel"
)

// Classes of a page that gives no video, for the logs.
const (
	reasonNotVideo  = "page_not_video"
	reasonCopyright = "page_copyright"
	reasonNoAddress = "page_no_video_address"
	reasonNoCover   = "page_no_cover_address"
)

// reelMedia is what an embed page says of the video of a reel.
type reelMedia struct {
	Address  string  `json:"address,omitempty"`
	Cover    string  `json:"cover,omitempty"`   // the address of its picture
	Seconds  float64 `json:"seconds,omitempty"` // 0 when the page does not say
	NotVideo bool    `json:"not_video,omitempty"`
	Blocked  bool    `json:"blocked,omitempty"` // by copyright
}

// readInstagramVideo reads what the embed page of the reel or post id says of its video. It runs in
// the reading process only, as readInstagram.
func readInstagramVideo(body []byte, id string) outcome {
	var found *reelMedia
	for document := range contextDocuments(body) {
		media, ok := reelMediaOf(document, id)
		if !ok {
			continue
		}
		if found == nil || media.Address != "" {
			found = &media
		}
		if media.Address != "" {
			break
		}
	}
	if found == nil {
		return outcome{Reason: reasonNoReel, Extraction: store.Extraction{Mode: ModeFallback}}
	}
	return outcome{Reason: reasonOK, Extraction: store.Extraction{Mode: ModeFallback}, Video: found}
}

// reelMediaOf reads the document of an embed page, if it names id: in the data of the reel, or, when
// they are not given, beside them, where a block by copyright is said.
func reelMediaOf(document []byte, id string) (reelMedia, bool) {
	var page struct {
		Context json.RawMessage `json:"context"`
	}
	var beside struct {
		Shortcode json.RawMessage `json:"shortcode"`
		Blocked   json.RawMessage `json:"copyright_blocked"`
	}
	if json.Unmarshal(document, &page) == nil {
		_ = json.Unmarshal(page.Context, &beside) // absent or of another type: it says nothing
	}
	media, named := mediaOf(document, id)
	if !named && (id == "" || jsonString(beside.Shortcode) != id) {
		return reelMedia{}, false
	}
	said := func(raw json.RawMessage, value bool) bool {
		var b *bool
		return json.Unmarshal(raw, &b) == nil && b != nil && *b == value
	}
	out := reelMedia{NotVideo: named && said(media.IsVideo, false), Blocked: said(beside.Blocked, true)}
	if named {
		out.Address, out.Cover = jsonString(media.VideoURL), jsonString(media.DisplayURL)
		if json.Unmarshal(media.VideoDuration, &out.Seconds) != nil || out.Seconds < 0 {
			out.Seconds = 0
		}
	}
	return out, true
}

// ReelVideo is the video of a reel, as its page gives it, or the cover of a reel without video. Its
// addresses are used once: they are neither stored nor logged, and cannot be read from here.
type ReelVideo struct {
	address, cover *url.URL
	// Seconds is the duration the page announces, 0 when it does not.
	Seconds float64
}

// HasCover tells that the page gives no video but a picture of the reel, which Cover downloads.
func (v ReelVideo) HasCover() bool { return v.cover != nil }

// ReelError is a reel without video.
type ReelError struct {
	// Outcome is the voice outcome it gives its item: store.VoiceNoVideo, VoiceTooLarge or
	// VoiceUnavailable.
	Outcome string
	Reason  string // its class, for the logs
	Status  int    // the HTTP status of the answer, 0 without one
	// LeftAlone tells that Instagram asks to wait or to log in: it is not asked again for now.
	LeftAlone bool
}

func (e *ReelError) Error() string {
	return fmt.Sprintf("no video of the reel: %s, status %d", e.Reason, e.Status)
}

// ReelReaderOptions configures a ReelReader.
type ReelReaderOptions struct {
	// Policy, Resolver, RootCAs, Version and ReaderCommand are those of a SiteReader.
	Policy        func(netip.AddrPort) bool
	Resolver      Resolver
	RootCAs       *x509.CertPool
	Version       string
	ReaderCommand []string
	// TempDir holds the videos, without name. Required.
	TempDir *TempDir
	// PageTimeout, VideoTimeout and CoverTimeout are ReelPageTimeout, ReelVideoTimeout and
	// ReelCoverTimeout when 0.
	PageTimeout, VideoTimeout, CoverTimeout time.Duration
}

// ReelReader asks Instagram for the video of a public reel, or its cover, with the address policy and
// the user agent of the extraction (RG-27). It sends nothing but the id of the reel, then the address
// Instagram gave, and logs nothing.
type ReelReader struct {
	fetcher                                 *fetcher
	reader                                  *pageReader
	pageTimeout, videoTimeout, coverTimeout time.Duration
}

// NewReelReader returns a reader configured by opts.
func NewReelReader(opts ReelReaderOptions) *ReelReader {
	resolver := opts.Resolver
	if resolver == nil {
		resolver = systemResolver{resolver: &net.Resolver{}}
	}
	r := &ReelReader{
		fetcher:     newFetcher(opts.Policy, resolver, opts.RootCAs, opts.Version, opts.TempDir),
		pageTimeout: opts.PageTimeout, videoTimeout: opts.VideoTimeout, coverTimeout: opts.CoverTimeout,
	}
	if r.pageTimeout <= 0 {
		r.pageTimeout = ReelPageTimeout
	}
	if r.videoTimeout <= 0 {
		r.videoTimeout = ReelVideoTimeout
	}
	if r.coverTimeout <= 0 {
		r.coverTimeout = ReelCoverTimeout
	}
	r.reader = &pageReader{argv: opts.ReaderCommand, timeout: r.pageTimeout}
	return r
}

// Page asks the embed page of post for its video. The error is a *ReelError, or the one of ctx when
// the backend is stopping. A reel whose page says that it has no video, a photo or a video blocked
// by copyright, has the error store.VoiceNoVideo and, when the page gives its picture in https, a
// ReelVideo beside it that HasCover.
func (r *ReelReader) Page(ctx context.Context, post capture.InstagramPost) (ReelVideo, error) {
	bounded, cancel := context.WithTimeout(ctx, r.pageTimeout)
	defer cancel()
	page, err := r.fetcher.fetch(bounded, embedPage(post), fetchRequest{Timeout: r.pageTimeout, Accept: acceptPage, Mode: modeHTML})
	if err := r.refusal(ctx, "page_", page, err); err != nil {
		return ReelVideo{}, err
	}
	if reason := sitePageReason(page, capture.IsInstagram, reasonNoReel); reason != "" {
		return ReelVideo{}, &ReelError{Outcome: store.VoiceUnavailable, Reason: "page_" + reason, Status: page.Status}
	}
	out, err := r.reader.readInstagramVideo(bounded, page, post.ID)
	switch {
	case ctx.Err() != nil:
		return ReelVideo{}, fmt.Errorf("page of the reel: %w", ctx.Err())
	case errors.Is(err, errReaderStopped): // the page alone is out of time
		out.Reason = reasonTimeout
	case err != nil:
		out.Reason = reasonReaderUnavailable
	}
	none := func(outcome, reason string) (ReelVideo, error) {
		return ReelVideo{}, &ReelError{Outcome: outcome, Reason: reason, Status: page.Status}
	}
	if out.Reason != reasonOK || out.Video == nil {
		return none(store.VoiceUnavailable, "page_"+out.Reason)
	}
	video := out.Video
	address, err := url.Parse(video.Address)
	switch {
	case video.Blocked:
		_, failure := none(store.VoiceNoVideo, reasonCopyright)
		return ReelVideo{cover: httpsAddress(video.Cover)}, failure
	case video.Address == "" && video.NotVideo:
		_, failure := none(store.VoiceNoVideo, reasonNotVideo)
		return ReelVideo{cover: httpsAddress(video.Cover)}, failure
	case err != nil || address.Scheme != "https" || address.Hostname() == "":
		return none(store.VoiceUnavailable, reasonNoAddress)
	}
	return ReelVideo{address: address, Seconds: video.Seconds}, nil
}

// httpsAddress is raw when it is an address in https, nil else.
func httpsAddress(raw string) *url.URL {
	address, err := url.Parse(raw)
	if raw == "" || err != nil || address.Scheme != "https" || address.Hostname() == "" {
		return nil
	}
	return address
}

// Cover downloads the cover of v, 8 MiB at most, to a file without name, which the caller closes:
// nothing is left of it then. It follows redirects to https only, as the video. Its errors are those
// of Page, the reasons named cover_.
func (r *ReelReader) Cover(ctx context.Context, v ReelVideo) (*os.File, error) {
	if v.cover == nil {
		return nil, &ReelError{Outcome: store.VoiceUnavailable, Reason: reasonNoCover}
	}
	answer, err := r.fetcher.fetch(ctx, v.cover, fetchRequest{Timeout: r.coverTimeout, Accept: acceptCover, Mode: modeCover})
	if err = r.mediaRefusal(ctx, "cover_", answer, err); err != nil {
		if answer.Video != nil {
			_ = answer.Video.Close()
		}
		return nil, err
	}
	_ = answer.Video.w.Close() // written: the data stays while the other end is open
	return answer.Video.r, nil
}

// Video downloads v to a file without name, which the caller closes: nothing is left of it then. Its
// errors are those of Page.
func (r *ReelReader) Video(ctx context.Context, v ReelVideo) (*os.File, error) {
	if v.address == nil {
		return nil, &ReelError{Outcome: store.VoiceUnavailable, Reason: reasonNoAddress}
	}
	answer, err := r.fetcher.fetch(ctx, v.address, fetchRequest{Timeout: r.videoTimeout, Accept: acceptVideo, Mode: modeVideo})
	if err = r.mediaRefusal(ctx, "video_", answer, err); err != nil {
		if answer.Video != nil {
			_ = answer.Video.Close() // downloaded, then refused: closing both ends frees it
		}
		return nil, err
	}
	_ = answer.Video.w.Close() // written: the data stays while the other end is open
	return answer.Video.r, nil
}

// mediaRefusal tells why the answer to a video or a cover, step, gives none, nil when it does.
func (r *ReelReader) mediaRefusal(ctx context.Context, step string, answer response, err error) error {
	err = r.refusal(ctx, step, answer, err)
	switch {
	case err != nil:
		return err
	case answer.TooLarge:
		return &ReelError{Outcome: store.VoiceTooLarge, Reason: step + reasonTooLarge, Status: answer.Status}
	case !isSuccess(answer.Status) || answer.Video == nil:
		return &ReelError{Outcome: store.VoiceUnavailable, Reason: step + reasonStatus, Status: answer.Status}
	}
	return nil
}

// refusal turns into an error a download that failed, or an answer that asks to wait or to log in.
func (r *ReelReader) refusal(ctx context.Context, step string, answer response, err error) error {
	if ctx.Err() != nil {
		return fmt.Errorf("video of the reel: %w", ctx.Err())
	}
	failure := &ReelError{Outcome: store.VoiceUnavailable, Status: answer.Status, LeftAlone: true}
	if failure.Reason = instagramRefusal(answer, true); failure.Reason != "" {
		return failure
	}
	if err != nil {
		failure.Reason, failure.LeftAlone = step+classify(ctx, err), false
		return failure
	}
	return nil
}

// instagramRefusal tells why Instagram asks, by answer, to wait or to log in, "" when it does not.
// asked tells that answer is about a reel or a post, whoever gives it: its images have another host.
// The login page refuses them only: Instagram shows the rest, a profile for one, to its members alone.
func instagramRefusal(answer response, asked bool) string {
	switch {
	case asked && isLogin(answer):
		return reasonLogin
	case answer.Status == http.StatusTooManyRequests && (asked || answer.URL != nil && capture.IsInstagram(answer.URL.Hostname())):
		return "instagram_wait"
	}
	return ""
}

// isLogin tells whether answer comes from the page where Instagram sends who it wants to know.
func isLogin(answer response) bool {
	return answer.URL != nil && capture.IsInstagram(answer.URL.Hostname()) && strings.HasPrefix(answer.URL.Path, loginPath)
}
