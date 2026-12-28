// Package httpapi is the HTTP transport of Hippo: the server generated from api/openapi.yaml,
// its handlers and middlewares. Handlers decode, call the domain and encode: no business rule
// lives here (docs/dev/conventions-backend.md).
package httpapi

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/export"
	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/news"
	"github.com/ghislain95/hippo/backend/internal/review"
	"github.com/ghislain95/hippo/backend/internal/stats"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// Pinger reports whether the database answers.
type Pinger interface {
	Ping(ctx context.Context) error
}

// Authenticator resolves a bearer token to its user (ADR-0016).
type Authenticator interface {
	Authenticate(token string) (userID string, ok bool)
}

// Capturer captures items (internal/capture).
type Capturer interface {
	Capture(ctx context.Context, userID string, req capture.Request) (capture.Result, error)
	CaptureImage(ctx context.Context, userID string, req capture.ImageRequest) (capture.Result, error)
	AddSharePreview(ctx context.Context, userID, itemID string, image capture.Image) error
}

// AssetStore finds the image files of a user, the covers included (internal/store).
type AssetStore interface {
	ServedImage(ctx context.Context, userID, id string) (store.ServedImage, error)
}

// ItemEditor changes the items of a user (internal/editing, *editing.Service): the handlers map
// its refusals to problems, no rule lives here (edit-and-delete design D1).
type ItemEditor interface {
	Edit(ctx context.Context, userID, itemID string, patch editing.Patch) (store.Item, error)
	UpdateReading(ctx context.Context, userID, itemID string, progress editing.Progress) (store.Item, error)
	Delete(ctx context.Context, userID, itemID string, files editing.AssetRemover) error
	RemoveRelation(ctx context.Context, userID, itemID, otherID string) error
	RemoveWebSupplement(ctx context.Context, userID, itemID string) error
	RemoveRequestAnswer(ctx context.Context, userID, itemID, kind string, answeredAt time.Time) error
}

// Library reads the library of a user: the list, the search, the detail of an item and the
// offline sync (internal/library).
type Library interface {
	List(ctx context.Context, userID string, req library.ListRequest) (library.ListPage, error)
	Item(ctx context.Context, userID, id string) (store.Item, error)
	Sync(ctx context.Context, userID string, req library.SyncRequest) (library.SyncResult, error)
}

// Analyses runs the immediate analysis and « Relancer » of the items of a user
// (internal/analysis, *analysis.Pass): the handlers map its refusals to problems, no rule
// lives here (analyze-and-retry design D1).
type Analyses interface {
	Analyze(ctx context.Context, userID, itemID string) (store.Item, error)
	Retry(ctx context.Context, userID, itemID string) (store.Item, error)
}

// Reviews reads and completes the reviews of a user (internal/review, *review.Service): the
// handlers map its rows and refusals, no rule lives here (morning-review design D5).
type Reviews interface {
	Read(ctx context.Context, userID string) (review.Review, error)
	Complete(ctx context.Context, userID string, until time.Time, name string) (review.Completion, error)
}

// Editions reads the morning editions of a user, marks them and their events read, and reads and
// changes the swipe setting of the editions (internal/edition, *edition.Reader): the handlers check
// the form of a gesture and map them, no rule lives here (news-today design D3, edition-redesign
// design D1 to D5). Read, MarkRead and MarkStory return store.ErrNotFound for a day without edition.
type Editions interface {
	Recent(ctx context.Context, userID string) ([]store.EditionHead, error)
	// LessProposals are computed at each call (dismiss-learns design D7).
	LessProposals(ctx context.Context, userID string) ([]store.LessProposal, error)
	Read(ctx context.Context, userID, date string) (edition.Reading, error)
	MarkRead(ctx context.Context, userID, date string) (store.EditionHead, error)
	MarkStory(ctx context.Context, userID, date string, storyID int64, change store.StoryChange) (store.StoryState, error)
	Gestures(ctx context.Context, userID string) (store.EditionGestures, error)
	SetGestures(ctx context.Context, userID string, g store.EditionGestures) (store.EditionGestures, error)
}

// ItemGestureSettings reads and changes the swipe setting of « À lire » of a user (internal/store,
// *store.Store): the handlers check the form of a gesture and map it, no rule lives here
// (reading-gestures design D2, D3).
type ItemGestureSettings interface {
	ItemGestures(ctx context.Context, userID string) (store.ItemGestures, error)
	SetItemGestures(ctx context.Context, userID string, g store.ItemGestures) (store.ItemGestures, error)
}

// Watch reads and changes the topics and the sources a user follows (internal/news, *news.Choices):
// the handlers map its rows and refusals, no rule lives here (news-sources design D6). Not
// NewsChoices, the name of the contract's schema.
type Watch interface {
	Read(ctx context.Context, userID string) (news.Overview, error)
	Follow(ctx context.Context, userID string, topic news.NewTopic) (store.FollowedTopic, error)
	UpdateTopic(ctx context.Context, userID string, id int64, change news.TopicChange) (store.FollowedTopic, error)
	Unfollow(ctx context.Context, userID string, id int64) error
	Link(ctx context.Context, userID string, topicID, feedID int64) error
	Unlink(ctx context.Context, userID string, topicID, feedID int64) error
	Lookup(ctx context.Context, userID, address string) (news.Found, error)
	Add(ctx context.Context, userID string, added news.NewSource) (news.Source, error)
	Change(ctx context.Context, userID string, id int64, active *bool, address *string) (news.Source, error)
	Retry(ctx context.Context, userID string, id int64) (news.Source, error)
}

// ShoppingLists reads and changes the shopping list of a user (internal/store, *store.Store): the
// handlers check the form of a change and map the lines, no rule lives here (shopping-list design D2).
type ShoppingLists interface {
	ShoppingList(ctx context.Context, userID string) ([]store.ShoppingLine, error)
	ChangeShoppingList(ctx context.Context, userID string, changes []store.ShoppingChange) ([]store.ShoppingLine, error)
}

// Follows reads and changes the followed events of a user and their threads (internal/store,
// *store.Store): the handlers check the form of a gesture and map the follows, no rule lives here
// (news-follow design D3 to D5).
type Follows interface {
	Follows(ctx context.Context, userID string) ([]store.FollowHead, error)
	Follow(ctx context.Context, userID, id string) (store.Follow, error)
	FollowEvent(ctx context.Context, userID, id string, origin store.FollowOrigin) (store.FollowHead, bool, error)
	ChangeFollow(ctx context.Context, userID, id string, stopped bool) (store.FollowHead, error)
}

// Categories manages the categories, the content types and the tags of a user
// (internal/classification, *classification.Service): the handlers map its rows and refusals, no
// rule lives here (manage-categories design D3, manage-types-and-tags design D3).
type Categories interface {
	List(ctx context.Context, userID string) ([]store.SyncCategory, error)
	Create(ctx context.Context, userID string, c classification.Creation) (store.SyncCategory, error)
	Edit(ctx context.Context, userID string, id int64, e classification.Edit) (store.SyncCategory, error)
	Delete(ctx context.Context, userID string, id int64) error
	Merge(ctx context.Context, userID string, id, targetID int64) (store.SyncCategory, error)
	Arrange(ctx context.Context, userID string, a store.CategoryArrangement) error
	ListContentTypes(ctx context.Context, userID string) ([]store.SyncContentType, error)
	CreateContentType(ctx context.Context, userID string, c classification.TypeCreation) (store.SyncContentType, error)
	EditContentType(ctx context.Context, userID, key string, e classification.TypeEdit) (store.SyncContentType, error)
	MergeContentType(ctx context.Context, userID, key, targetKey string) (store.SyncContentType, error)
	DeleteContentType(ctx context.Context, key string) error
	ListTags(ctx context.Context, userID string) ([]store.SyncTag, error)
	RenameTag(ctx context.Context, userID string, id int64, name string) (store.SyncTag, error)
	MergeTag(ctx context.Context, userID string, id, targetID int64) (store.SyncTag, error)
}

// Statistics reads the statistics of a user (internal/stats, *stats.Service): the handler maps
// them, no rule lives here (stats design D1). Not Stats, the name of the contract's schema.
type Statistics interface {
	Read(ctx context.Context, userID string) (stats.Stats, error)
}

// Exporter prepares the Markdown exports of a user (internal/export, *export.Service): the
// handler streams the archive it writes, no rule lives here (markdown-export design D1, D8).
type Exporter interface {
	Prepare(ctx context.Context, userID string) (*export.Run, error)
	ArchiveName() string
}

// Options are the dependencies of the HTTP server.
type Options struct {
	Store      Pinger
	Auth       Authenticator
	Capture    Capturer
	Assets     AssetStore
	Items      ItemEditor
	Library    Library
	Reviews    Reviews
	Editions   Editions // given with the watch on or off: what is kept stays readable
	Watch      Watch    // given with the watch on or off too
	Shopping   ShoppingLists
	Follows    Follows // given with the watch on or off: what is followed stays readable
	Categories Categories
	Stats      Statistics
	Export     Exporter
	// ItemGestures is the swipe setting of « À lire » (reading-gestures).
	ItemGestures ItemGestureSettings
	// ExportIdleTimeout aborts an export after this long without a byte accepted by the client,
	// and ExportMaxDuration at this long after its start (markdown-export design D9); zero means
	// 2 minutes and 2 hours.
	ExportIdleTimeout time.Duration
	ExportMaxDuration time.Duration
	// Analyses is nil when no analysis is wired: analyze answers 503 analysis-unavailable.
	Analyses   Analyses
	AssetFiles *assetfs.Dir // the image files: uploads are written there, assets read from there
	Logger     *slog.Logger
	Version    string
}

// NewServer returns the HTTP handler of the whole API: /healthz is public, everything under
// /api/ requires a valid bearer token.
func NewServer(opts Options) http.Handler {
	return newServer(opts, func(h *handlers) StrictServerInterface { return h })
}

// newServer is NewServer, the operations answered by serve(handlers): handlers itself, or, in a
// test, handlers with an operation stubbed as not implemented, since every operation of the
// contract is implemented (markdown-export design D12).
func newServer(opts Options, serve func(*handlers) StrictServerInterface) http.Handler {
	limits := newExportLimits(opts.ExportIdleTimeout, opts.ExportMaxDuration)
	handlers := &handlers{
		store: opts.Store, capture: opts.Capture, assets: opts.Assets, items: opts.Items, library: opts.Library,
		reviews: opts.Reviews, editions: opts.Editions, shopping: opts.Shopping, follows: opts.Follows, watch: opts.Watch,
		categories: opts.Categories, stats: opts.Stats, export: opts.Export, exportLimits: limits, itemGestures: opts.ItemGestures,
		analyses: opts.Analyses, assetFiles: opts.AssetFiles, logger: opts.Logger, version: opts.Version,
	}
	strict := NewStrictHandlerWithOptions(serve(handlers), nil, StrictHTTPServerOptions{
		// A body the generated decoder cannot read: 413 over the JSON limit, 400 otherwise.
		RequestErrorHandlerFunc: writeBodyError,
		ResponseErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			if errors.Is(err, errNotImplemented) {
				opts.Logger.DebugContext(r.Context(), "operation not implemented", slog.String("route", routeOf(r.Context())))
				writeProblem(w, r, http.StatusNotImplemented, problemTypeNotImplemented, "Not implemented", "Cette fonction n'est pas encore disponible.")
				return
			}
			if errors.Is(err, context.Canceled) {
				// The client left, or the service is stopping: nothing failed, and nobody may be there to
				// read the answer.
				opts.Logger.InfoContext(r.Context(), "request cancelled", slog.String("route", r.Pattern))
				writeProblem(w, r, http.StatusServiceUnavailable, problemTypeBlank, "Service unavailable", "La demande a été interrompue.")
				return
			}
			opts.Logger.ErrorContext(r.Context(), "handler failed", slog.String("error", err.Error()))
			writeProblem(w, r, http.StatusInternalServerError, problemTypeBlank, "Internal server error", "Erreur interne du serveur.")
		},
	})

	mux := http.NewServeMux()
	// The last middleware runs first: a HEAD of the export is answered before the others.
	HandlerWithOptions(strict, StdHTTPServerOptions{
		BaseRouter:  mux,
		Middlewares: []MiddlewareFunc{strictJSONBodies, boundTransfers(opts.Logger, limits), headExport(opts.Export)},
		ErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, _ error) {
			writeProblem(w, r, http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.")
		},
	})
	// Unknown routes answer problem+json too. Under /api/, authentication runs first, so an
	// unauthenticated client cannot probe which routes exist.
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		writeProblem(w, r, http.StatusNotFound, problemTypeBlank, "Not found", "Cette ressource n'existe pas.")
	})

	handler := recordRoute(mux)
	handler = requireAuth(opts.Auth, "/api/", handler)
	handler = recoverPanics(opts.Logger, handler)
	handler = noSniff(handler)
	handler = logRequests(opts.Logger, handler)
	return handler
}

// handlers implements StrictServerInterface. Operations no story has implemented yet come from
// the embedded notImplemented stubs (stubs.go).
type handlers struct {
	// No stub is left since capture-note (E7-06); the embedding stays for the next operation.
	//nolint:unused // see above
	notImplemented

	store      Pinger
	capture    Capturer
	assets     AssetStore
	items      ItemEditor
	library    Library
	reviews    Reviews
	editions   Editions
	watch      Watch
	shopping   ShoppingLists
	follows    Follows
	categories Categories
	stats      Statistics
	export     Exporter
	// itemGestures is the swipe setting of « À lire » (reading-gestures).
	itemGestures ItemGestureSettings
	// exportLimits are the deadlines of an export (markdown-export design D9).
	exportLimits exportLimits
	analyses     Analyses
	assetFiles   *assetfs.Dir
	logger       *slog.Logger
	version      string
}

// healthTimeout bounds the database check of /healthz.
const healthTimeout = 2 * time.Second

// GetHealth reports the service up when the database answers (GET /healthz).
func (h *handlers) GetHealth(ctx context.Context, _ GetHealthRequestObject) (GetHealthResponseObject, error) {
	ctx, cancel := context.WithTimeout(ctx, healthTimeout)
	defer cancel()
	if err := h.store.Ping(ctx); err != nil {
		detail := "La base de données ne répond pas."
		return GetHealth503ApplicationProblemPlusJSONResponse{
			Type:   problemTypeBlank,
			Title:  "Service unavailable",
			Status: http.StatusServiceUnavailable,
			Detail: &detail,
		}, nil
	}
	return GetHealth200JSONResponse{Status: Ok, Version: h.version}, nil
}
