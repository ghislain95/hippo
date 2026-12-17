package httpapi

import (
	"context"
	"errors"
)

// errNotImplemented is returned by the operations of the contract that no story has implemented
// yet; the server answers 501 with the problem type urn:hippo:problem:not-implemented
// (api-conventions spec, design D7 of api-contract-v1).
var errNotImplemented = errors.New("operation not implemented yet")

// notImplemented holds a stub returning errNotImplemented for each operation of
// StrictServerInterface that no story has implemented yet. handlers embeds it: a story implements
// an operation as a method of handlers, in its own file, which shadows the stub, and deletes the
// stub in the same change. An operation implemented in part (a request format, a field) returns
// errNotImplemented for the rest. It stays without any stub for the next operation the contract
// declares (markdown-export design D12).
type notImplemented struct{}

// GetNewsChoices is not implemented yet (news-sources).
func (notImplemented) GetNewsChoices(context.Context, GetNewsChoicesRequestObject) (GetNewsChoicesResponseObject, error) {
	return nil, errNotImplemented
}

// FollowTopic is not implemented yet (news-sources).
func (notImplemented) FollowTopic(context.Context, FollowTopicRequestObject) (FollowTopicResponseObject, error) {
	return nil, errNotImplemented
}

// UpdateTopic is not implemented yet (news-sources).
func (notImplemented) UpdateTopic(context.Context, UpdateTopicRequestObject) (UpdateTopicResponseObject, error) {
	return nil, errNotImplemented
}

// UnfollowTopic is not implemented yet (news-sources).
func (notImplemented) UnfollowTopic(context.Context, UnfollowTopicRequestObject) (UnfollowTopicResponseObject, error) {
	return nil, errNotImplemented
}

// LinkFeed is not implemented yet (news-sources).
func (notImplemented) LinkFeed(context.Context, LinkFeedRequestObject) (LinkFeedResponseObject, error) {
	return nil, errNotImplemented
}

// UnlinkFeed is not implemented yet (news-sources).
func (notImplemented) UnlinkFeed(context.Context, UnlinkFeedRequestObject) (UnlinkFeedResponseObject, error) {
	return nil, errNotImplemented
}

// AddFeed is not implemented yet (news-sources).
func (notImplemented) AddFeed(context.Context, AddFeedRequestObject) (AddFeedResponseObject, error) {
	return nil, errNotImplemented
}

// LookupFeed is not implemented yet (news-sources).
func (notImplemented) LookupFeed(context.Context, LookupFeedRequestObject) (LookupFeedResponseObject, error) {
	return nil, errNotImplemented
}

// UpdateFeed is not implemented yet (news-sources).
func (notImplemented) UpdateFeed(context.Context, UpdateFeedRequestObject) (UpdateFeedResponseObject, error) {
	return nil, errNotImplemented
}

// RetryFeed is not implemented yet (news-sources).
func (notImplemented) RetryFeed(context.Context, RetryFeedRequestObject) (RetryFeedResponseObject, error) {
	return nil, errNotImplemented
}
