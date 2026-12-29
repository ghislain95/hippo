package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"mime/multipart"
	"net/http"
	"time"

	"github.com/oapi-codegen/nullable"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// itemsPath is the instance of the problems of POST /api/items.
const itemsPath = "/api/items"

// CreateItem captures a link or a note (JSON body) or an image (multipart body), POST
// /api/items (E2-01 to E2-04).
func (h *handlers) CreateItem(ctx context.Context, request CreateItemRequestObject) (CreateItemResponseObject, error) {
	if request.MultipartBody != nil {
		return h.createImageItem(ctx, request.MultipartBody)
	}
	if request.JSONBody == nil {
		return CreateItem415ApplicationProblemPlusJSONResponse(newProblem(http.StatusUnsupportedMediaType, problemTypeBlank,
			"Unsupported media type", "Le corps doit être en application/json ou en multipart/form-data.", itemsPath)), nil
	}
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("create item: no authenticated user")
	}
	body := request.JSONBody
	var source *string
	if body.Source != nil {
		value := string(*body.Source)
		source = &value
	}
	result, err := h.capture.Capture(ctx, userID, capture.Request{
		URL:       body.Url,
		Note:      body.Note,
		UserNote:  body.UserNote,
		IsPrivate: body.IsPrivate,
		Source:    source,
		ClientID:  body.ClientId,
	})
	if err != nil {
		return createItemError(err)
	}
	return createItemResult(result)
}

func createItemResult(result capture.Result) (CreateItemResponseObject, error) {
	item, err := itemFromStore(result.Item)
	if err != nil {
		return nil, fmt.Errorf("create item: %w", err)
	}
	if result.Created {
		return CreateItem201JSONResponse(item), nil
	}
	return CreateItem200JSONResponse(item), nil
}

// createImageItem reads a multipart image capture and hands it to the domain. Until then, the
// uploaded file is removed here on every path; once handed over, the domain owns it (kept for
// a new asset, removed otherwise).
func (h *handlers) createImageItem(ctx context.Context, reader *multipart.Reader) (CreateItemResponseObject, error) {
	userID, ok := auth.UserID(ctx)
	if !ok {
		return nil, errors.New("create item: no authenticated user")
	}
	form, err := readImageForm(reader, h.assetFiles)
	handedOver := false
	defer func() {
		if form.image == nil || handedOver {
			return
		}
		// assetfs errors carry no file name.
		if err := form.image.Remove(); err != nil {
			h.logger.ErrorContext(ctx, "remove uploaded image", slog.String("error", err.Error()))
		}
	}()
	var refused *formError
	switch {
	case errors.As(err, &refused):
		return h.formRefusal(ctx, refused), nil
	case err != nil:
		return nil, fmt.Errorf("create item: %w", err)
	}

	var isPrivate *bool
	if raw, present := form.fields["is_private"]; present {
		// Exactly true or false: strconv.ParseBool would accept 1, t or TRUE.
		switch raw {
		case "true", "false":
			value := raw == "true"
			isPrivate = &value
		default:
			return h.formRefusal(ctx, &formError{fault: faultStructure}), nil
		}
	}
	field := func(name string) *string {
		if value, present := form.fields[name]; present {
			return &value
		}
		return nil
	}
	handedOver = true
	result, err := h.capture.CaptureImage(ctx, userID, capture.ImageRequest{
		Image:     form.image,
		UserNote:  field("user_note"),
		IsPrivate: isPrivate,
		Source:    field("source"),
		ClientID:  field("client_id"),
	})
	if err != nil {
		return createItemError(err)
	}
	return createItemResult(result)
}

// formRefusal is the problem of a refused multipart body. A read failure is logged by its
// kind only: its error may quote a part.
func (h *handlers) formRefusal(ctx context.Context, refused *formError) CreateItemResponseObject {
	if refused.kind != "" {
		h.logger.InfoContext(ctx, "multipart capture body refused", slog.String("kind", refused.kind))
	}
	switch refused.fault {
	case faultBodyTooLarge:
		return CreateItem413ApplicationProblemPlusJSONResponse(newProblem(http.StatusRequestEntityTooLarge, problemTypeBlank,
			"Payload too large", multipartTooLargeDetail, itemsPath))
	case faultImageTooLarge:
		return imageTooLarge()
	default:
		return CreateItem400ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse(newProblem(http.StatusBadRequest, problemTypeBlank, "Bad request", "La requête est invalide.", itemsPath)),
		}
	}
}

// French details of a picture refused, captured or shared as a preview.
const (
	detailUnsupportedImage = "L'image doit être au format JPEG, PNG, HEIC ou WebP."
	detailImageTooLarge    = "L'image dépasse 20 Mo."
)

func imageTooLarge() CreateItemResponseObject {
	return CreateItem413ApplicationProblemPlusJSONResponse(newProblem(http.StatusRequestEntityTooLarge, problemTypeImageTooLarge,
		"Image too large", detailImageTooLarge, itemsPath))
}

// createItemError translates a refused capture into its problem; any other error is a 500.
func createItemError(err error) (CreateItemResponseObject, error) {
	badRequest := func(problemType, title, detail string) CreateItemResponseObject {
		return CreateItem400ApplicationProblemPlusJSONResponse{
			ProblemApplicationProblemPlusJSONResponse(newProblem(http.StatusBadRequest, problemType, title, detail, itemsPath)),
		}
	}
	var validation *capture.ValidationError
	switch {
	case errors.Is(err, capture.ErrEmptyCapture):
		return badRequest(problemTypeEmptyCapture, "Empty capture", "La capture ne contient ni lien ni note."), nil
	case errors.Is(err, capture.ErrEmptyNote):
		return badRequest(problemTypeEmptyNote, "Empty note", "La note est vide."), nil
	case errors.Is(err, capture.ErrAmbiguousCapture):
		return badRequest(problemTypeAmbiguousCapture, "Ambiguous capture",
			"La capture contient à la fois un lien et une note, ou une note et une note de capture."), nil
	case errors.Is(err, capture.ErrInvalidURL):
		return badRequest(problemTypeInvalidURL, "Invalid URL", "Le lien doit être une adresse http ou https valide."), nil
	case errors.Is(err, capture.ErrUnsupportedImage):
		return badRequest(problemTypeUnsupportedImage, "Unsupported image", detailUnsupportedImage), nil
	case errors.Is(err, capture.ErrImageTooLarge):
		return imageTooLarge(), nil
	case errors.As(err, &validation):
		return badRequest(problemTypeBlank, "Bad request", "La requête est invalide."), nil
	default:
		return nil, fmt.Errorf("create item: %w", err)
	}
}

// errStoredItem is a stored value the contract cannot answer: a fiche that does not decode
// into the Fiche union, or a code of last_error outside AnalysisError. Every stored fiche was
// validated against the same schemas, and only the analysis writes last_error: a broken
// invariant, answered as an internal error (apply-batch-results design D13).
var errStoredItem = errors.New("stored item does not match the contract")

// itemFromStore maps a stored item to the Item of the contract. Every nullable member is set
// explicitly: an unset nullable.Nullable would encode as its zero value, not as null. Arrays
// are empty, never null; the fiche member is absent until the item is analysed. The error,
// errStoredItem, names the item and the member, never its value.
func itemFromStore(item store.Item) (Item, error) {
	userEdited := make([]CorrectedField, 0, len(item.UserEdited))
	for _, field := range item.UserEdited {
		userEdited = append(userEdited, CorrectedField(field))
	}
	written, err := ficheOf(item.FicheJSON)
	if err != nil {
		return Item{}, fmt.Errorf("item %s: fiche: %w", item.ID, err)
	}
	lastError := enumOf[AnalysisError](item.LastError)
	if lastError != nil && !lastError.Valid() {
		return Item{}, fmt.Errorf("item %s: last_error: %w", item.ID, errStoredItem)
	}
	return Item{
		Id:                   item.ID,
		Kind:                 ItemKind(item.Kind),
		Source:               CaptureSource(item.Source),
		Title:                item.Title,
		GivenTitle:           nullableOf(item.GivenTitle),
		Url:                  nullableOf(item.URL),
		SiteName:             nullableOf(item.SiteName),
		UserNote:             nullableOf(item.UserNote),
		NoteLeftOut:          nullableOf(item.NoteLeftOut),
		NoteAdded:            nullableOf(item.NoteAdded),
		IsPrivate:            item.IsPrivate,
		LinkOnly:             item.LinkOnly,
		Status:               ProcessingStatus(item.Status),
		ExtractionMode:       nullableOf(enumOf[ExtractionMode](item.ExtractionMode)),
		ContentTruncated:     item.ContentTruncated,
		ReadingMinutes:       nullableOf(intOf(item.ReadingMinutes)),
		ContentType:          nullableOf(item.TypeKey),
		CategoryId:           nullableOf(item.CategoryID),
		SecondaryCategoryIds: idsOf(item.SecondaryCategoryIDs),
		TagIds:               idsOf(item.TagIDs),
		Fiche:                written,
		ContentOk:            nullableOf(item.ContentOK),
		ContentIssue:         nullableOf(item.ContentIssue),
		Language:             nullableOf(item.Language),
		Freshness:            nullableOf(enumOf[Freshness](item.Freshness)),
		Model:                nullableOf(item.Model),
		PromptVersion:        nullableOf(intOf(item.PromptVersion)),
		SchemaVersion:        nullableOf(intOf(item.SchemaVersion)),
		UserEdited:           userEdited,
		Annotations:          nullableOf(item.Annotations),
		IsPinned:             item.IsPinned,
		ReadStatus:           ReadStatus(item.ReadStatus),
		ReadProgress:         item.ReadProgress,
		Attempts:             int(item.Attempts),
		LastError:            nullableOf(lastError),
		AnalysisCostMicroUsd: nullableOf(item.AnalysisCostMicroUSD),
		ReelSources:          nullableOf(reelSourcesOf(item)),
		Assets:               assetsFromStore(item.Assets),
		Cover:                nullableOf(coverFromStore(item.Cover)),
		Related:              relatedFromStore(item.Related),
		WebSupplement:        nullableOf(supplementFromStore(item.WebSupplement)),
		Requests:             requestsFromStore(item.Requests),
		Passages:             passagesFromStore(item.Passages),
		CreatedAt:            item.CreatedAt,
		UpdatedAt:            item.UpdatedAt,
		ExtractedAt:          nullableOf(item.ExtractedAt),
		AnalyzedAt:           nullableOf(item.AnalyzedAt),
		ReadAt:               nullableOf(item.ReadAt),
		ReadProgressAt:       nullableOf(item.ReadProgressAt),
	}, nil
}

// ficheOf decodes a stored fiche into the Fiche union: nil when the item has none, errStoredItem
// when it is not a fiche of a known template.
func ficheOf(raw json.RawMessage) (*Fiche, error) {
	if len(raw) == 0 {
		return nil, nil
	}
	var fiche Fiche
	if err := json.Unmarshal(raw, &fiche); err != nil {
		return nil, errStoredItem // the decoder's error may quote the fiche
	}
	if _, err := fiche.ValueByDiscriminator(); err != nil {
		return nil, errStoredItem
	}
	return &fiche, nil
}

// passagesFromStore maps what the user did to the passages of a fiche; an item without any has an empty array.
func passagesFromStore(passages []fiche.Passage) []Passage {
	mapped := make([]Passage, 0, len(passages))
	for _, p := range passages {
		mapped = append(mapped, Passage{
			Id: p.ID, Change: PassageChangeKind(p.Change), AnalyzedAt: p.AnalyzedAt, Path: p.Path,
			HippoText: p.HippoText, HippoQuantity: nullableOf(p.HippoQuantity),
			Text: nullableOf(p.Text), Quantity: nullableOf(p.Quantity),
		})
	}
	return mapped
}

// assetsFromStore maps the assets of an item; an item without asset has an empty array.
func assetsFromStore(assets []store.Asset) []Asset {
	mapped := make([]Asset, 0, len(assets))
	for _, asset := range assets {
		mapped = append(mapped, Asset{
			Id:        asset.ID,
			MimeType:  AssetMimeType(asset.MimeType),
			Width:     nullableOf(intOf(asset.Width)),
			Height:    nullableOf(intOf(asset.Height)),
			SizeBytes: asset.SizeBytes,
			CreatedAt: asset.CreatedAt,
		})
	}
	return mapped
}

// coverFromStore maps the cover of an item, nil without one.
func coverFromStore(cover *store.Cover) *Cover {
	if cover == nil {
		return nil
	}
	return &Cover{Id: cover.ID, Width: cover.Width, Height: cover.Height}
}

// relatedFromStore maps the links of an item; an item without link has an empty array.
func relatedFromStore(related []store.RelatedItem) []RelatedItem {
	mapped := make([]RelatedItem, 0, len(related))
	for _, r := range related {
		mapped = append(mapped, RelatedItem{ItemId: r.ItemID, Relation: ItemRelation(r.Relation), Adds: r.Adds})
	}
	return mapped
}

// reelSourcesOf says what the fiche of a reel was written from, nil when it was neither listened to
// nor looked at. The voice and the screen are in the fiche when they were read before it: an item is
// listened to and looked at only at the start of an analysis, never while a batch carries it, so
// that any fiche written later was asked with them (reel-voice design D6, reel-images design D6).
func reelSourcesOf(item store.Item) *ReelSources {
	if item.VoiceOutcome == nil && item.ScreenOutcome == nil {
		return nil
	}
	fiche := func(at *time.Time) bool {
		return item.FicheJSON != nil && item.AnalyzedAt != nil && at != nil && !at.After(*item.AnalyzedAt)
	}
	sources := &ReelSources{
		Caption:     item.ExtractionMode != nil && *item.ExtractionMode == string(ExtractionModeFull),
		Voice:       nullable.NewNullNullable[VoiceOutcome](),
		InFiche:     item.VoiceOutcome != nil && *item.VoiceOutcome == store.VoiceRead && fiche(item.VoiceAt),
		Transcript:  nullableOf(item.Transcript),
		Screen:      nullable.NewNullNullable[ScreenOutcome](),
		ScreenText:  nullableOf(item.ScreenText),
		ScreenShown: nullableOf(item.ScreenShown),
	}
	if item.VoiceOutcome != nil {
		sources.Voice.Set(VoiceOutcome(*item.VoiceOutcome))
	}
	if item.ScreenOutcome != nil {
		sources.Screen.Set(ScreenOutcome(*item.ScreenOutcome))
		reading := *item.ScreenOutcome == store.ScreenRead || *item.ScreenOutcome == store.ScreenCover
		sources.ScreenInFiche = reading && fiche(item.ScreenAt)
	}
	return sources
}

// nullableOf is null for a nil pointer, the value otherwise.
func nullableOf[T any](value *T) nullable.Nullable[T] {
	if value == nil {
		return nullable.NewNullNullable[T]()
	}
	return nullable.NewNullableWithValue(*value)
}

func enumOf[E ~string](value *string) *E {
	if value == nil {
		return nil
	}
	converted := E(*value)
	return &converted
}

func intOf(value *int64) *int {
	if value == nil {
		return nil
	}
	converted := int(*value)
	return &converted
}
