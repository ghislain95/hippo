// Package classification holds the rules of the tree of categories a user keeps in order:
// listing, creating, editing, deleting and merging a category (E4-07, RG-51, RG-59, RG-72, RG-74;
// manage-categories design D3), arranging several at once (RG-132, category-order design D3); and
// of the content types and the tags: listing, accepting, renaming and merging them (E4-08, RG-57,
// RG-58, RG-72, RG-74; manage-types-and-tags design D3), creating, describing and deleting a type
// (E9-08, content-type-create design D2, D4). The forms that
// need no database are here; the store checks the rest inside the transaction that writes. It knows
// neither HTTP nor the AI (depguard rule classification-knows-no-http), and the analysis may
// not import it: the AI never renames, moves, merges nor deletes a category (RG-56, ADR-0009).
//
// No error and no log line of this package holds a name, a description, a colour, a reason or a
// content type key.
package classification

import (
	"context"
	"fmt"
	"log/slog"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// Store is what the classification reads and writes (internal/store).
type Store interface {
	ListCategories(ctx context.Context, userID string) ([]store.SyncCategory, error)
	CreateCategory(ctx context.Context, userID string, c store.NewCategory) (store.SyncCategory, error)
	UpdateCategory(ctx context.Context, userID string, id int64, edit store.CategoryEdit) (store.SyncCategory, error)
	DeleteCategory(ctx context.Context, userID string, id int64) (deleted bool, err error)
	MergeCategory(ctx context.Context, userID string, id, targetID int64) (store.CategoryMerge, error)
	ArrangeCategories(ctx context.Context, userID string, a store.CategoryArrangement) (store.CategoryArranged, error)
	ListContentTypes(ctx context.Context, userID string) ([]store.SyncContentType, error)
	CreateContentType(ctx context.Context, userID string, c store.ContentTypeCreate) (store.SyncContentType, error)
	UpdateContentType(ctx context.Context, userID, key string, edit store.ContentTypeEdit) (store.SyncContentType, error)
	MergeContentType(ctx context.Context, userID, key, targetKey string) (store.ContentTypeMerge, error)
	DeleteContentType(ctx context.Context, key string) (deleted bool, id int64, err error)
	ListTags(ctx context.Context, userID string) ([]store.SyncTag, error)
	RenameTag(ctx context.Context, userID string, id int64, name string) (store.SyncTag, error)
	MergeTag(ctx context.Context, userID string, id, targetID int64) (store.TagMerge, error)
}

// Service manages the categories, the content types and the tags of a user.
type Service struct {
	store  Store
	logger *slog.Logger
}

// NewService returns the classification service over st. logger receives ids and member names,
// never a value.
func NewService(st Store, logger *slog.Logger) *Service {
	return &Service{store: st, logger: logger}
}

// ValidationError is a request outside the contract beyond what the generated decoder checks
// (→ 400). It names the member and the rule, never the value.
type ValidationError struct {
	Field  string
	Reason string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("invalid %s: %s", e.Field, e.Reason)
}

// Creation is a category as the user creates it (CategoryCreate): a nil pointer is an absent or
// null member.
type Creation struct {
	Name        string
	ParentID    *int64
	Description *string
	Color       *string
	Icon        *string // a key of the contract's list, checked by the caller (category-icons design D2)
}

// Edit is the edit of a category as the user sent it (CategoryPatch): a nil pointer, or a Change
// not Set, is an absent member; a Change Set with a nil Value is an explicit null.
type Edit struct {
	Name        *string
	ParentID    store.Change[int64]
	Description store.Change[string]
	Color       store.Change[string]
	Icon        store.Change[string] // a key of the contract's list, checked by the caller
	Status      *string
}

// members are the names of the members the edit carries, in the order of the contract.
func (e Edit) members() []string {
	var names []string
	for _, m := range []struct {
		name    string
		present bool
	}{
		{"name", e.Name != nil},
		{"parent_id", e.ParentID.Set},
		{"description", e.Description.Set},
		{"color", e.Color.Set},
		{"icon", e.Icon.Set},
		{"status", e.Status != nil},
	} {
		if m.present {
			names = append(names, m.name)
		}
	}
	return names
}

// check returns the edit for the store, its members in their form, or a *ValidationError.
func (e Edit) check() (store.CategoryEdit, error) {
	if len(e.members()) == 0 {
		return store.CategoryEdit{}, &ValidationError{Field: "body", Reason: "no member"}
	}
	edit := store.CategoryEdit{ParentID: e.ParentID, Icon: e.Icon}
	if e.Name != nil {
		name, err := checkName(*e.Name, MaxNameLength)
		if err != nil {
			return store.CategoryEdit{}, err
		}
		edit.Name = &name
	}
	if e.Status != nil {
		if *e.Status != statusActive {
			return store.CategoryEdit{}, &ValidationError{Field: "status", Reason: "not active"}
		}
		edit.Accept = true
	}
	var err error
	if edit.Description, err = checkDescription(e.Description); err != nil {
		return store.CategoryEdit{}, err
	}
	if edit.Color, err = checkColor(e.Color); err != nil {
		return store.CategoryEdit{}, err
	}
	return edit, nil
}

// List returns the live categories of userID, active and proposed, in creation order.
func (s *Service) List(ctx context.Context, userID string) ([]store.SyncCategory, error) {
	return s.store.ListCategories(ctx, userID)
}

// Create creates an active category of userID and returns it as the sync answers it. A malformed
// member is a *ValidationError; the store refuses the parent (store.ErrUnknownCategory) and the
// name (store.ErrNameTaken).
func (s *Service) Create(ctx context.Context, userID string, c Creation) (store.SyncCategory, error) {
	name, err := checkName(c.Name, MaxNameLength)
	if err != nil {
		return store.SyncCategory{}, err
	}
	description, err := checkDescription(changeOf(c.Description))
	if err != nil {
		return store.SyncCategory{}, err
	}
	color, err := checkColor(changeOf(c.Color))
	if err != nil {
		return store.SyncCategory{}, err
	}
	created, err := s.store.CreateCategory(ctx, userID, store.NewCategory{
		Name: name, ParentID: c.ParentID, Description: description.Value, Color: color.Value, Icon: c.Icon,
	})
	if err != nil {
		return store.SyncCategory{}, err
	}
	s.logger.DebugContext(ctx, "create category", slog.Int64("category_id", created.ID))
	return created, nil
}

// changeOf is the change of a creation: set to the value, absent without one.
func changeOf(value *string) store.Change[string] {
	return store.Change[string]{Set: value != nil, Value: value}
}

// Edit applies e to the category id of userID, all or nothing, and returns it as the sync answers
// it. A malformed member, or none, is a *ValidationError; the store refuses the category
// (store.ErrNotFound), the parent (store.ErrUnknownCategory, store.ErrCategoryLoop) and the name
// (store.ErrNameTaken).
func (s *Service) Edit(ctx context.Context, userID string, id int64, e Edit) (store.SyncCategory, error) {
	edit, err := e.check()
	if err != nil {
		return store.SyncCategory{}, err
	}
	updated, err := s.store.UpdateCategory(ctx, userID, id, edit)
	if err != nil {
		return store.SyncCategory{}, err
	}
	s.logger.DebugContext(ctx, "edit category", slog.Int64("category_id", id), slog.Any("members", e.members()))
	return updated, nil
}

// Delete deletes the empty category id of userID for good (RG-74). A category already deleted or
// merged and not purged yet is no error; the store refuses an unknown one (store.ErrNotFound) and
// one that holds an item or a subcategory (store.ErrCategoryNotEmpty).
func (s *Service) Delete(ctx context.Context, userID string, id int64) error {
	deleted, err := s.store.DeleteCategory(ctx, userID, id)
	if err != nil {
		return err
	}
	if !deleted {
		s.logger.DebugContext(ctx, "delete category: already deleted", slog.Int64("category_id", id))
		return nil
	}
	s.logger.InfoContext(ctx, "delete category", slog.Int64("category_id", id))
	return nil
}

// Merge merges the category id of userID into targetID, and returns the target as the sync answers
// it (RG-72, RG-74). A malformed target is a *ValidationError; the store refuses the category
// (store.ErrNotFound) and the target (store.ErrInvalidMergeTarget, store.ErrUnknownCategory). A
// merge already done is no error and writes nothing.
func (s *Service) Merge(ctx context.Context, userID string, id, targetID int64) (store.SyncCategory, error) {
	if err := checkMergeTarget(targetID); err != nil {
		return store.SyncCategory{}, err
	}
	merged, err := s.store.MergeCategory(ctx, userID, id, targetID)
	if err != nil {
		return store.SyncCategory{}, err
	}
	if merged.AlreadyMerged {
		s.logger.DebugContext(ctx, "merge category: already merged", slog.Int64("category_id", id), slog.Int64("target_id", targetID))
		return merged.Target, nil
	}
	s.logger.InfoContext(ctx, "merge category", slog.Int64("category_id", id), slog.Int64("target_id", targetID),
		slog.Int("moved_items", merged.MovedItems), slog.Int("moved_subcategories", merged.MovedSubcategories),
		slog.Int("merged_subcategories", merged.MergedSubcategories))
	return merged.Target, nil
}

// Arrange moves and orders categories of userID at once, all or nothing (RG-132). An arrangement out
// of its form is a *ValidationError; the store refuses a category or a parent
// (store.ErrUnknownCategory), a loop (store.ErrCategoryLoop) and a name (store.ErrNameTaken). An
// arrangement already made is no error and writes nothing.
func (s *Service) Arrange(ctx context.Context, userID string, a store.CategoryArrangement) error {
	if err := checkArrangement(a); err != nil {
		return err
	}
	arranged, err := s.store.ArrangeCategories(ctx, userID, a)
	if err != nil {
		return err
	}
	if arranged.Written == 0 {
		s.logger.DebugContext(ctx, "arrange categories: nothing written", slog.Int("moved", arranged.Moved), slog.Int("ordered", arranged.Ordered))
		return nil
	}
	s.logger.InfoContext(ctx, "arrange categories", slog.Int("moved", arranged.Moved), slog.Int("ordered", arranged.Ordered),
		slog.Int("written", arranged.Written))
	return nil
}
