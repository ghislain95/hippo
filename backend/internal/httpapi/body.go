package httpapi

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"mime/multipart"
	"net/http"
	"os"
	"reflect"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/capture"
)

// maxJSONBody bounds every application/json request body (ADR-0019). Multipart bodies are
// bounded by boundTransfers.
const maxJSONBody = 1 << 20

// strictBodies maps each operation pattern (http.Request.Pattern) that has a strict body to a
// constructor of an empty value of its JSON body. Each story that implements an operation with
// a JSON body adds it here: the generated decoder alone ignores undeclared members and data
// after the value.
var strictBodies = map[string]func() any{
	createItemPattern:            func() any { return &CaptureRequest{} },
	updateItemPattern:            func() any { return &ItemPatch{} },
	updateReadingProgressPattern: func() any { return &ReadingProgress{} },
	completeReviewPattern:        func() any { return &ReviewDoneRequest{} },
	createCategoryPattern:        func() any { return &CategoryCreate{} },
	arrangeCategoriesPattern:     func() any { return &CategoryArrangement{} },
	updateCategoryPattern:        func() any { return &CategoryPatch{} },
	mergeCategoryPattern:         func() any { return &CategoryMerge{} },
	createContentTypePattern:     func() any { return &ContentTypeCreate{} },
	updateContentTypePattern:     func() any { return &ContentTypePatch{} },
	mergeContentTypePattern:      func() any { return &ContentTypeMerge{} },
	updateTagPattern:             func() any { return &TagPatch{} },
	mergeTagPattern:              func() any { return &TagMerge{} },
	followTopicPattern:           func() any { return &TopicFollow{} },
	updateTopicPattern:           func() any { return &TopicPatch{} },
	lookupFeedPattern:            func() any { return &FeedLookup{} },
	addFeedPattern:               func() any { return &FeedAdd{} },
	updateFeedPattern:            func() any { return &FeedPatch{} },
	changeShoppingListPattern:    func() any { return &ShoppingChanges{} },
	followEventPattern:           func() any { return &NewFollow{} },
	changeFollowPattern:          func() any { return &FollowChange{} },
	markEditionStoryPattern:      func() any { return &EditionStoryChange{} },
	setEditionGesturesPattern:    func() any { return &EditionGestures{} },
	setItemGesturesPattern:       func() any { return &ItemGestures{} },
}

// strictBody returns an empty value of the JSON body declared for the operation pattern, or
// false when the operation has no strict body yet.
func strictBody(pattern string) (any, bool) {
	newBody, ok := strictBodies[pattern]
	if !ok {
		return nil, false
	}
	return newBody(), true
}

// nonNullMembers lists the members of the strict body of the operation pattern that the
// contract does not declare nullable; those of the objects nested in it, at any depth, are known by
// their type (checkNested). encoding/json decodes null into a nil pointer, as if the
// member were absent, so a null there is refused explicitly. The nullable members of a PATCH
// (nullable.Nullable) tell null from absent themselves.
func nonNullMembers(pattern string) []string {
	switch pattern {
	case updateItemPattern:
		return []string{"content_type", "secondary_category_ids", "tags", "is_pinned", "user_note_bases", "is_private", "passage", "removed_passage"}
	case updateReadingProgressPattern:
		return []string{"read_progress", "read_status"}
	case completeReviewPattern:
		// A null date decodes to the zero date without error.
		return []string{"reviewed_until"}
	case createCategoryPattern, createContentTypePattern:
		return []string{"name"}
	case arrangeCategoriesPattern:
		return []string{"moves", "orders"}
	case updateCategoryPattern:
		return []string{"name", "status"}
	case mergeCategoryPattern, mergeTagPattern:
		return []string{"target_id"}
	case updateContentTypePattern:
		return []string{"name", "status"}
	case mergeContentTypePattern:
		return []string{"target_key"}
	case updateTagPattern:
		return []string{"name"}
	case followTopicPattern:
		return []string{"key", "name", "text", "feed_ids", "catalogue_feeds"}
	case updateTopicPattern:
		// weight and decline_less too (dismiss-learns): a null beside another member would change it
		// alone.
		return []string{"name", "text", "weight", "decline_less"}
	case lookupFeedPattern:
		return []string{"address"}
	case addFeedPattern:
		return []string{"url", "catalogue_feed", "section", "topic_ids"}
	case updateFeedPattern:
		return []string{"active", "address"}
	case changeShoppingListPattern:
		return []string{"changes"}
	case followEventPattern:
		return []string{"id", "date", "made_at", "section", "position"}
	case changeFollowPattern:
		return []string{"stopped"}
	case markEditionStoryPattern:
		return []string{"made_at", "read", "dismissed"}
	case setEditionGesturesPattern, setItemGesturesPattern:
		return []string{"right", "left"}
	default:
		return nil
	}
}

// requiredMembers lists the members of the strict body of the operation pattern that the contract
// requires, the strings with minLength 1, when the domain cannot tell them missing or empty from the
// zero value: a missing or empty tag name decodes to "", which the domain would refuse as an
// invalid tag rather than a body outside the contract, and a missing list to an empty one, which the
// choices of the watch accept. The other required members are refused by
// their form.
func requiredMembers(pattern string) []string {
	switch pattern {
	case updateTagPattern:
		return []string{"name"}
	case followTopicPattern:
		return []string{"feed_ids", "catalogue_feeds"}
	case addFeedPattern:
		return []string{"topic_ids"}
	case followEventPattern:
		// A missing date or made_at decodes to the zero value, a missing position to 0.
		return []string{"id", "date", "made_at", "section", "position"}
	case changeFollowPattern:
		// A missing stopped decodes to false, which takes the follow up again.
		return []string{"stopped"}
	case markEditionStoryPattern:
		// A missing made_at decodes to the zero date, which names no edition.
		return []string{"made_at"}
	case setEditionGesturesPattern, setItemGesturesPattern:
		// A missing side decodes to "", refused by its form too.
		return []string{"right", "left"}
	}
	return nil
}

// nullRefused tells whether a null body of the operation pattern breaks the contract, when the
// generated decoder would make of it a zero value the operation accepts: a change of a follow would
// take it up again (news-follow).
func nullRefused(pattern string) bool {
	return pattern == followEventPattern || pattern == changeFollowPattern ||
		pattern == markEditionStoryPattern || pattern == setEditionGesturesPattern || pattern == setItemGesturesPattern
}

// errMissingMember reports a required member that is absent or the empty string.
var errMissingMember = errors.New("a required member is missing or empty")

// refuseMissing fails when raw, a JSON object already decoded strictly, lacks one of members or
// holds the empty string for it (minLength 1 in the contract).
func refuseMissing(raw []byte, members []string) error {
	if len(members) == 0 {
		return nil
	}
	var object map[string]json.RawMessage
	if err := json.Unmarshal(raw, &object); err != nil {
		return err
	}
	if object == nil {
		return nil // a null body has no member; each operation answers it as the contract says
	}
	for _, member := range members {
		if value, present := object[member]; !present || string(value) == `""` {
			return errMissingMember
		}
	}
	return nil
}

// Refusals of checkMembers. encoding/json matches a member name to a field without regard to
// case and keeps the last of two members of the same name, so the strict decoding alone lets
// both through.
var (
	errNotObject        = errors.New("the body is not a JSON object")
	errUndeclaredMember = errors.New("a member the contract does not declare")
	errDuplicateMember  = errors.New("a member given twice")
	errNullMember       = errors.New("null for a member that is not nullable")
)

// checkMembers fails when raw, already decoded strictly into target (a pointer to a struct), is
// neither a JSON object nor null, holds a member whose name is not exactly the name of a field
// of target (case included), holds a member twice, or holds null for one of nonNull. The objects
// nested in it are checked by checkNested.
func checkMembers(raw []byte, target any, nonNull []string) error {
	if isNull(raw) {
		return nil // a null body has no member; each operation answers it as the contract says
	}
	_, err := checkObject(raw, reflect.TypeOf(target).Elem(), func(name string, _ member) bool { return slices.Contains(nonNull, name) })
	return err
}

// checkObject fails when raw is no JSON object, or holds a member whose name is not exactly the
// name of a field of typ, a member twice, null for a member refuseNull tells, or a nested object
// checkNested refuses. It returns the names it read.
func checkObject(raw []byte, typ reflect.Type, refuseNull func(name string, m member) bool) (map[string]bool, error) {
	declared := declaredMembers(typ)
	decoder := json.NewDecoder(bytes.NewReader(raw))
	token, err := decoder.Token()
	switch {
	case err != nil:
		return nil, err // defensive: the strict decoding already refused it
	case token != json.Delim('{'):
		return nil, errNotObject
	}
	seen := make(map[string]bool, len(declared))
	for decoder.More() {
		token, err = decoder.Token()
		if err != nil {
			return nil, err
		}
		name, _ := token.(string)
		var value json.RawMessage
		if err := decoder.Decode(&value); err != nil {
			return nil, err
		}
		m, ok := declared[name]
		switch {
		case !ok:
			return nil, errUndeclaredMember
		case seen[name]:
			return nil, errDuplicateMember
		case isNull(value) && refuseNull(name, m):
			return nil, errNullMember
		}
		if err := checkNested(value, m.typ); err != nil {
			return nil, err
		}
		seen[name] = true
	}
	return seen, nil
}

// checkNested checks value, a member of type typ, when it is an object the contract declares (the
// put_recipe of a ShoppingChange) or a list of them (the moves and the orders of a
// CategoryArrangement): each is an object held to the rules of checkObject, so at any depth, with
// every member it requires, and null only for a nullable one. Their generated type says both, unlike
// that of a body whose members are all optional: the tag of a required member has no omitempty, and
// a nullable one is a nullable.Nullable, a map. Any other value is not checked here: a null, which
// the object that holds it refuses or not, and a nullable object, which no strict body has
// (TestStrictBodiesAreWalkedWhole).
func checkNested(value []byte, typ reflect.Type) error {
	if typ.Kind() == reflect.Pointer {
		typ = typ.Elem()
	}
	if isNull(value) {
		return nil
	}
	if isObject(typ) {
		return checkDeclared(value, typ)
	}
	if typ.Kind() != reflect.Slice || !isObject(typ.Elem()) {
		return nil
	}
	var objects []json.RawMessage
	if err := json.Unmarshal(value, &objects); err != nil {
		return err // defensive: the strict decoding already refused it
	}
	for _, object := range objects {
		if err := checkDeclared(object, typ.Elem()); err != nil {
			return err
		}
	}
	return nil
}

// checkDeclared fails when raw is no object of typ as checkNested requires it.
func checkDeclared(raw []byte, typ reflect.Type) error {
	seen, err := checkObject(raw, typ, func(_ string, m member) bool { return m.typ.Kind() != reflect.Map })
	if err != nil {
		return err
	}
	for name, m := range declaredMembers(typ) {
		if m.required && !seen[name] {
			return errMissingMember
		}
	}
	return nil
}

// isObject tells whether a value of typ is written as a JSON object whose members are the fields of
// typ: a struct, but not one that reads its own JSON, as time.Time does from a string.
func isObject(typ reflect.Type) bool {
	return typ.Kind() == reflect.Struct && !reflect.PointerTo(typ).Implements(reflect.TypeFor[json.Unmarshaler]())
}

// isNull tells whether raw is the JSON null.
func isNull(raw []byte) bool { return bytes.Equal(bytes.TrimSpace(raw), []byte("null")) }

// member is a field of a generated body: its type, and whether the contract requires it.
type member struct {
	typ      reflect.Type
	required bool
}

// declaredMembers returns the fields of typ, a struct, by their JSON name.
func declaredMembers(typ reflect.Type) map[string]member {
	members := make(map[string]member, typ.NumField())
	for i := range typ.NumField() {
		field := typ.Field(i)
		name, options, _ := strings.Cut(field.Tag.Get("json"), ",")
		if name == "-" || !field.IsExported() {
			continue
		}
		if name == "" {
			name = field.Name
		}
		members[name] = member{typ: field.Type, required: !slices.Contains(strings.Split(options, ","), "omitempty")}
	}
	return members
}

// isJSON tells whether the Content-Type of the request is JSON (same test as api.gen.go).
func isJSON(r *http.Request) bool {
	return strings.HasPrefix(r.Header.Get("Content-Type"), "application/json")
}

// readsJSON tells whether the generated decoder reads the body as JSON. Only POST /api/items
// declares two media types, and chooses by the Content-Type. The body of a share preview is a
// picture whatever the header says. Every other operation declares application/json alone, and its
// generated code decodes the body as JSON whatever the header says too, so the bound and the strict
// decoding must not depend on it either.
func readsJSON(r *http.Request) bool {
	switch r.Pattern {
	case createItemPattern:
		return isJSON(r)
	case putSharePreviewPattern:
		return false
	default:
		return true
	}
}

// strictJSONBodies bounds every body read as JSON (readsJSON) to maxJSONBody and, for the
// operations of strictBody, refuses a body that holds a member it does not declare with this
// exact name, a member twice, or data after the value. A member of nonNullMembers set to null,
// or one of requiredMembers absent or empty, is refused too. It runs inside the router, where
// r.Pattern is the matched operation; the body is then restored for the generated decoder. A
// body over the limit answers 413, here or in the generated decoder (RequestErrorHandlerFunc).
func strictJSONBodies(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !readsJSON(r) {
			next.ServeHTTP(w, r)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, maxJSONBody)
		target, ok := strictBody(r.Pattern)
		if !ok {
			next.ServeHTTP(w, r)
			return
		}
		raw, err := io.ReadAll(r.Body)
		if err != nil {
			writeBodyError(w, r, err)
			return
		}
		if err := decodeStrict(raw, target); err != nil {
			writeBodyError(w, r, err)
			return
		}
		if err := checkMembers(raw, target, nonNullMembers(r.Pattern)); err != nil {
			writeBodyError(w, r, err)
			return
		}
		if err := refuseMissing(raw, requiredMembers(r.Pattern)); err != nil {
			writeBodyError(w, r, err)
			return
		}
		if isNull(raw) && nullRefused(r.Pattern) {
			writeBodyError(w, r, errMissingMember)
			return
		}
		r.Body = io.NopCloser(bytes.NewReader(raw))
		next.ServeHTTP(w, r)
	})
}

// errTrailingData reports data after the JSON value of a body.
var errTrailingData = errors.New("data after the JSON value")

// decodeStrict decodes raw into target, refusing undeclared members and anything but
// whitespace after the value. An empty body fails (io.EOF).
func decodeStrict(raw []byte, target any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(target); err != nil {
		return err
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return errTrailingData
	}
	return nil
}

// writeBodyError answers 413 for a body over the limit, 400 otherwise. The error itself is
// never written nor logged: it may quote the body.
func writeBodyError(w http.ResponseWriter, r *http.Request, err error) {
	var tooLarge *http.MaxBytesError
	if errors.As(err, &tooLarge) {
		writeProblem(w, r, http.StatusRequestEntityTooLarge, problemTypeBlank, "Payload too large", "Le corps de la requête dépasse 1 Mio.")
		return
	}
	writeProblem(w, r, http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.")
}

// Bounds of a multipart image capture (RG-02). The body allows the 20 MB image, its text
// fields and the part headers; each text field is read up to maxFormField.
const (
	maxMultipartBody = 21 << 20
	maxFormField     = 1 << 20
)

// transferTimeout is the time an image upload or download has, beyond the server's global
// timeouts of 60 s: a 20 MB image on a slow mobile link.
const transferTimeout = 5 * time.Minute

// analysisTimeout is the time an immediate analysis has to be answered, beyond the server's
// 60 s: the analysis itself is bounded at 6 min 15 s, the step of a reel, its margin and the call
// (analysis.DirectAnalysisTimeout, analyze-and-retry design D9, reel-images design D8).
const analysisTimeout = 7 * time.Minute

// Route patterns (http.Request.Pattern) of the operations that move image files or have a
// strict JSON body.
const (
	createItemPattern = "POST /api/items"
	getAssetPattern   = "GET /api/assets/{asset_id}"
	updateItemPattern = "PATCH /api/items/{item_id}"
	// putSharePreviewPattern has a picture as its body (link-preview, E7-07).
	putSharePreviewPattern = "PUT /api/items/{item_id}/share-preview"
	// updateReadingProgressPattern is PUT /progress (edit-and-delete, E4-04).
	updateReadingProgressPattern = "PUT /api/items/{item_id}/progress"
	// completeReviewPattern is POST /done (morning-review, E4-06).
	completeReviewPattern = "POST /api/review/done"
	// The writes of the tree that have a body (manage-categories, E4-07).
	createCategoryPattern = "POST /api/categories"
	updateCategoryPattern = "PATCH /api/categories/{category_id}"
	mergeCategoryPattern  = "POST /api/categories/{category_id}/merge"
	// arrangeCategoriesPattern writes several categories at once (category-order).
	arrangeCategoriesPattern = "PATCH /api/categories"
	// The writes of the content types and the tags that have a body (manage-types-and-tags, E4-08;
	// content-type-create, E9-08).
	createContentTypePattern = "POST " + contentTypesPath
	updateContentTypePattern = "PATCH /api/content-types/{type_key}"
	mergeContentTypePattern  = "POST /api/content-types/{type_key}/merge"
	updateTagPattern         = "PATCH /api/tags/{tag_id}"
	mergeTagPattern          = "POST /api/tags/{tag_id}/merge"
	// The writes of the choices of the watch that have a body (news-sources, E8-05).
	followTopicPattern = "POST /api/news/topics"
	updateTopicPattern = "PATCH /api/news/topics/{topic_id}"
	lookupFeedPattern  = "POST /api/news/feeds/lookup"
	addFeedPattern     = "POST /api/news/feeds"
	updateFeedPattern  = "PATCH /api/news/feeds/{feed_id}"
	// changeShoppingListPattern is POST /changes (shopping-list, E7-05).
	changeShoppingListPattern = "POST " + shoppingChangesPath
	// The gestures on the followed events (news-follow, E8-06).
	followEventPattern  = "POST " + followsPath
	changeFollowPattern = "PATCH " + followsPath + "/{follow_id}"
	// The marks of the events and the swipe setting (edition-redesign, E8-07).
	markEditionStoryPattern   = "PATCH " + editionsPath + "/{date}/stories/{story_id}"
	setEditionGesturesPattern = "PUT " + gesturesPath
	// The swipe setting of « À lire » (reading-gestures, E9-07).
	setItemGesturesPattern = "PUT " + itemGesturesPath
	// analyzeItemPattern waits for a direct call to the AI service: up to a few minutes.
	analyzeItemPattern = "POST /api/items/{item_id}/analyze"
	// exportPattern streams an archive for as long as bytes flow (markdown-export, E4-10). It
	// matches HEAD too (headExport).
	exportPattern = "GET /api/export"
)

// isMultipart tells whether the generated code reads the body as multipart (same test as
// api.gen.go).
func isMultipart(r *http.Request) bool {
	return strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data")
}

// boundTransfers bounds the multipart body of POST /api/items to maxMultipartBody (a declared
// Content-Length over it answers 413 at once) and gives the upload transferTimeout to be read
// and answered, and gives GET /api/assets/{asset_id} transferTimeout to be written. net/http
// sets the write deadline when the request headers are read, so an upload needs both. It gives
// POST /api/items/{item_id}/analyze analysisTimeout for both deadlines, and GET /api/export the
// deadlines of limits (startExport). It runs inside the router, where r.Pattern is the matched
// operation.
func boundTransfers(logger *slog.Logger, limits exportLimits) MiddlewareFunc {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch {
			case r.Pattern == createItemPattern && isMultipart(r):
				if r.ContentLength > maxMultipartBody {
					writeMultipartTooLarge(w, r)
					return
				}
				r.Body = http.MaxBytesReader(w, r.Body, maxMultipartBody)
				extendDeadlines(w, r, logger, transferTimeout, true)
			case r.Pattern == putSharePreviewPattern:
				extendDeadlines(w, r, logger, transferTimeout, true) // readImage bounds its body
			case r.Pattern == getAssetPattern:
				extendDeadlines(w, r, logger, transferTimeout, false)
			case r.Pattern == analyzeItemPattern:
				// The read deadline too: once it passes, net/http cancels the request's context.
				// The analysis does not depend on it (context.WithoutCancel), but its answer is
				// then written to a client the server already gave up on.
				extendDeadlines(w, r, logger, analysisTimeout, true)
			case r.Pattern == exportPattern && r.Method == http.MethodGet:
				r = startExport(w, r, logger, limits)
			}
			next.ServeHTTP(w, r)
		})
	}
}

// extendDeadlines moves the write deadline, and the read deadline when read is true, to
// timeout from now. A writer that cannot (http.ErrNotSupported) keeps the server's timeouts;
// this is logged, not refused.
func extendDeadlines(w http.ResponseWriter, r *http.Request, logger *slog.Logger, timeout time.Duration, read bool) {
	controller := http.NewResponseController(w)
	deadline := time.Now().Add(timeout)
	if read {
		if err := controller.SetReadDeadline(deadline); err != nil {
			logger.WarnContext(r.Context(), "extend read deadline", slog.String("error", err.Error()))
		}
	}
	if err := controller.SetWriteDeadline(deadline); err != nil {
		logger.WarnContext(r.Context(), "extend write deadline", slog.String("error", err.Error()))
	}
}

func writeMultipartTooLarge(w http.ResponseWriter, r *http.Request) {
	writeProblem(w, r, http.StatusRequestEntityTooLarge, problemTypeBlank, "Payload too large", multipartTooLargeDetail)
}

const multipartTooLargeDetail = "Le corps de la requête dépasse 21 Mio."

// formFault is why a multipart image capture is refused before the domain sees it, in the
// order of precedence of the contract.
type formFault int

const (
	faultBodyTooLarge  formFault = iota + 1 // 413 about:blank
	faultImageTooLarge                      // 413 image-too-large
	faultStructure                          // 400 about:blank
)

// formError is a refused multipart body. kind names a read failure for the logs ("" when the
// body was read to its end); it never holds the error text, which may quote a part.
type formError struct {
	fault formFault
	kind  string
}

func (e *formError) Error() string {
	return fmt.Sprintf("multipart capture refused (fault %d, %s)", e.fault, e.kind)
}

// imageForm is a multipart image capture read to its end: the image file, written to a
// temporary file of the assets directory, and the declared text fields.
type imageForm struct {
	image  *assetfs.Upload
	fields map[string]string
}

// formFields are the text fields an image capture may hold (CaptureImageRequest).
var formFields = map[string]bool{"user_note": true, "is_private": true, "client_id": true, "source": true}

// readImageForm reads every part of an image capture, whatever their order, then tells the
// first fault in the order of the contract: body over the limit, image over 20 MB, structure
// (undeclared or repeated field, second file, missing image, text field over 1 MiB or not
// UTF-8). The image is copied to a temporary file as it arrives, never more than 20 MB + 1
// bytes; the caller removes it (form.image.Remove) on every path. A *formError is a refusal;
// any other error is a failure of the server (the disk).
func readImageForm(reader *multipart.Reader, assets *assetfs.Dir) (imageForm, error) {
	form := imageForm{fields: map[string]string{}}
	imageSeen, imageTooLarge, structure := false, false, false
	for {
		part, err := reader.NextPart()
		if errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return form, readFault(err)
		}
		name := part.FormName()
		switch {
		case name == "image":
			if imageSeen {
				structure = true // a second file is not stored; NextPart skips it
				continue
			}
			imageSeen = true
			if form.image, err = readImage(part, assets); err != nil {
				return form, err
			}
			if form.image.Size() > capture.MaxImageSize {
				// The rest of the part is skipped by NextPart, within the body limit.
				imageTooLarge = true
				if err := form.image.Remove(); err != nil {
					return form, fmt.Errorf("read image capture: %w", err)
				}
			}
		case formFields[name] && part.FileName() == "":
			value, err := io.ReadAll(io.LimitReader(part, maxFormField+1))
			if err != nil {
				return form, readFault(err)
			}
			_, repeated := form.fields[name]
			if repeated || len(value) > maxFormField || !utf8.Valid(value) {
				structure = true
				continue
			}
			form.fields[name] = string(value)
		default:
			structure = true // undeclared field (url and note included), or a file in a text field
		}
	}
	switch {
	case imageTooLarge:
		return form, &formError{fault: faultImageTooLarge}
	case structure || !imageSeen:
		return form, &formError{fault: faultStructure}
	}
	return form, nil
}

// readImage copies body, an image, to a temporary file of assets as it arrives, never more than 20 MB + 1
// bytes: the domain refuses one over 20 MB by its size. The caller removes the file (Remove), given with
// an error too unless it is nil. A *formError is a body that could not be read; any other error is a
// failure of the server (the disk).
func readImage(body io.Reader, assets *assetfs.Dir) (*assetfs.Upload, error) {
	image, err := assets.CreateTemp()
	if err != nil {
		return nil, fmt.Errorf("read image: %w", err)
	}
	source := &trackedReader{reader: io.LimitReader(body, capture.MaxImageSize+1)}
	if _, err := io.Copy(image, source); err != nil {
		if source.err != nil {
			return image, readFault(source.err)
		}
		return image, fmt.Errorf("read image: %w", err)
	}
	return image, nil
}

// readFault is the refusal of a body whose reading failed: over the limit, or else malformed,
// cut by the client or by the read deadline.
func readFault(err error) *formError {
	var tooLarge *http.MaxBytesError
	switch {
	case errors.As(err, &tooLarge):
		return &formError{fault: faultBodyTooLarge, kind: "body too large"}
	case errors.Is(err, os.ErrDeadlineExceeded):
		return &formError{fault: faultStructure, kind: "deadline exceeded"}
	case errors.Is(err, io.ErrUnexpectedEOF):
		return &formError{fault: faultStructure, kind: "truncated"}
	default:
		return &formError{fault: faultStructure, kind: "malformed"}
	}
}

// trackedReader remembers the error of its reader, so that a failed copy tells a read failure
// (the client) from a write failure (the disk).
type trackedReader struct {
	reader io.Reader
	err    error
}

func (r *trackedReader) Read(p []byte) (int, error) {
	n, err := r.reader.Read(p)
	if err != nil && !errors.Is(err, io.EOF) {
		r.err = err
	}
	return n, err // unwrapped: io.Copy tests for io.EOF itself
}
