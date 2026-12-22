package classification

import (
	"context"
	"errors"
	"log/slog"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The content types and the tags a user keeps in order (E4-08, E9-08, RG-57, RG-58, RG-72, RG-74;
// manage-types-and-tags design D3, content-type-create design D2, D4). As for the categories, the
// forms are here and the store checks the rest inside the transaction that writes. No error and no
// log line holds a key, a name, a description nor a reason: a type key is the AI's word for the
// user's item.

// ErrInvalidTag is returned for a tag name empty, or keeping another character than lower-case
// letters, digits and dashes, once normalised (RG-58).
var ErrInvalidTag = errors.New("invalid tag")

// TypeCreation is a content type as the user creates it (ContentTypeCreate): a nil description is
// an absent or null member.
type TypeCreation struct {
	Name        string
	Description *string
}

// TypeEdit is the edit of a content type as the user sent it (ContentTypePatch): a nil pointer, or
// a Change not Set, is an absent member; a Change Set with a nil Value is an explicit null.
type TypeEdit struct {
	Name        *string
	Description store.Change[string]
	Status      *string
}

// members are the names of the members the edit carries, in the order of the contract.
func (e TypeEdit) members() []string {
	var names []string
	if e.Name != nil {
		names = append(names, "name")
	}
	if e.Description.Set {
		names = append(names, "description")
	}
	if e.Status != nil {
		names = append(names, "status")
	}
	return names
}

// check returns the edit for the store, or a *ValidationError: no member, a name or a description
// outside its form, another status than active.
func (e TypeEdit) check() (store.ContentTypeEdit, error) {
	if len(e.members()) == 0 {
		return store.ContentTypeEdit{}, &ValidationError{Field: "body", Reason: "no member"}
	}
	var edit store.ContentTypeEdit
	if e.Name != nil {
		name, err := checkName(*e.Name, MaxTypeNameLength)
		if err != nil {
			return store.ContentTypeEdit{}, err
		}
		edit.Name = &name
	}
	var err error
	if edit.Description, err = checkDescription(e.Description); err != nil {
		return store.ContentTypeEdit{}, err
	}
	if e.Status != nil {
		if *e.Status != statusActive {
			return store.ContentTypeEdit{}, &ValidationError{Field: "status", Reason: "not active"}
		}
		edit.Accept = true
	}
	return edit, nil
}

// ListContentTypes returns every live content type, active and proposed, by id, with the count of
// userID's live items of each (RG-57, ADR-0022).
func (s *Service) ListContentTypes(ctx context.Context, userID string) ([]store.SyncContentType, error) {
	return s.store.ListContentTypes(ctx, userID)
}

// CreateContentType creates an active content type, for every user (ADR-0022), and returns it as the
// sync answers it (RG-57, RG-72). Its key is made from its name (naming.TypeKey), never sent by the
// user. A malformed member is a *ValidationError; the store refuses the name (store.ErrNameTaken).
// Nothing is queued.
func (s *Service) CreateContentType(ctx context.Context, userID string, c TypeCreation) (store.SyncContentType, error) {
	name, err := checkName(c.Name, MaxTypeNameLength)
	if err != nil {
		return store.SyncContentType{}, err
	}
	description, err := checkDescription(changeOf(c.Description))
	if err != nil {
		return store.SyncContentType{}, err
	}
	created, err := s.store.CreateContentType(ctx, userID, store.ContentTypeCreate{
		Name: name, Description: description.Value, Key: naming.TypeKey(name),
	})
	if err != nil {
		return store.SyncContentType{}, err
	}
	s.logger.DebugContext(ctx, "create content type", slog.Int64("type_id", created.ID))
	return created, nil
}

// EditContentType applies e to the content type key, all or nothing, and returns it as the sync
// answers it, with userID's count (RG-72). A malformed key or member, or none, is a
// *ValidationError; the store refuses the type (store.ErrNotFound) and the name
// (store.ErrNameTaken). Types are shared (ADR-0022): the edit holds for every user.
func (s *Service) EditContentType(ctx context.Context, userID, key string, e TypeEdit) (store.SyncContentType, error) {
	if err := checkTypeKey("type_key", key); err != nil {
		return store.SyncContentType{}, err
	}
	edit, err := e.check()
	if err != nil {
		return store.SyncContentType{}, err
	}
	updated, err := s.store.UpdateContentType(ctx, userID, key, edit)
	if err != nil {
		return store.SyncContentType{}, err
	}
	s.logger.DebugContext(ctx, "edit content type", slog.Int64("type_id", updated.ID), slog.Any("members", e.members()))
	return updated, nil
}

// MergeContentType merges the content type key, active or proposed, into targetKey, and returns the
// target as the sync answers it, with userID's count (RG-57, RG-72). A malformed key is a
// *ValidationError; the store refuses the type (store.ErrNotFound) and the target
// (store.ErrInvalidMergeTarget, store.ErrUnknownContentType, store.ErrTypeHasTemplate). A merge
// already done is no error and writes nothing. Nothing is queued.
func (s *Service) MergeContentType(ctx context.Context, userID, key, targetKey string) (store.SyncContentType, error) {
	if err := checkTypeKey("type_key", key); err != nil {
		return store.SyncContentType{}, err
	}
	if err := checkTypeKey("target_key", targetKey); err != nil {
		return store.SyncContentType{}, err
	}
	merged, err := s.store.MergeContentType(ctx, userID, key, targetKey)
	if err != nil {
		return store.SyncContentType{}, err
	}
	if merged.AlreadyMerged {
		s.logger.DebugContext(ctx, "merge content type: already merged", slog.Int64("type_id", merged.SourceID),
			slog.Int64("target_id", merged.Target.ID))
		return merged.Target, nil
	}
	s.logger.InfoContext(ctx, "merge content type", slog.Int64("type_id", merged.SourceID), slog.Int64("target_id", merged.Target.ID),
		slog.Int("moved_items", merged.MovedItems), slog.Int("users", merged.Users))
	return merged.Target, nil
}

// DeleteContentType deletes the empty content type key for good, for every user (RG-57, RG-72,
// ADR-0022). A malformed key is a *ValidationError; the store refuses an unknown type
// (store.ErrNotFound), one with its own template (store.ErrTypeHasTemplate) and one that an item of
// any user has (store.ErrTypeNotEmpty). A type already deleted or merged and not purged yet is no
// error and writes nothing. Nothing is queued.
func (s *Service) DeleteContentType(ctx context.Context, key string) error {
	if err := checkTypeKey("type_key", key); err != nil {
		return err
	}
	deleted, id, err := s.store.DeleteContentType(ctx, key)
	if err != nil {
		return err
	}
	if !deleted {
		s.logger.DebugContext(ctx, "delete content type: already deleted", slog.Int64("type_id", id))
		return nil
	}
	s.logger.InfoContext(ctx, "delete content type", slog.Int64("type_id", id))
	return nil
}

// ListTags returns userID's live tags by name, with the count of userID's live items carrying
// each (RG-58, RG-74).
func (s *Service) ListTags(ctx context.Context, userID string) ([]store.SyncTag, error) {
	return s.store.ListTags(ctx, userID)
}

// RenameTag renames userID's tag id to name normalised, and returns it as the sync answers it
// (RG-58, RG-74). A name invalid once normalised is ErrInvalidTag; the store refuses the tag
// (store.ErrNotFound) and the name (store.ErrNameTaken). The same normalised name writes
// nothing.
func (s *Service) RenameTag(ctx context.Context, userID string, id int64, name string) (store.SyncTag, error) {
	tag, err := checkTagName(name)
	if err != nil {
		return store.SyncTag{}, err
	}
	renamed, err := s.store.RenameTag(ctx, userID, id, tag)
	if err != nil {
		return store.SyncTag{}, err
	}
	s.logger.DebugContext(ctx, "rename tag", slog.Int64("tag_id", id))
	return renamed, nil
}

// MergeTag merges userID's tag id into targetID, and returns the target as the sync answers it
// (RG-58, RG-74). A malformed target is a *ValidationError; the store refuses the tag
// (store.ErrNotFound) and the target (store.ErrInvalidMergeTarget, store.ErrUnknownTag). A merge
// already done is no error and writes nothing.
func (s *Service) MergeTag(ctx context.Context, userID string, id, targetID int64) (store.SyncTag, error) {
	if err := checkMergeTarget(targetID); err != nil {
		return store.SyncTag{}, err
	}
	merged, err := s.store.MergeTag(ctx, userID, id, targetID)
	if err != nil {
		return store.SyncTag{}, err
	}
	if merged.AlreadyMerged {
		s.logger.DebugContext(ctx, "merge tag: already merged", slog.Int64("tag_id", id), slog.Int64("target_id", merged.Target.ID))
		return merged.Target, nil
	}
	s.logger.InfoContext(ctx, "merge tag", slog.Int64("tag_id", id), slog.Int64("target_id", targetID),
		slog.Int("moved_items", merged.MovedItems), slog.Int("reunited", merged.Reunited))
	return merged.Target, nil
}
