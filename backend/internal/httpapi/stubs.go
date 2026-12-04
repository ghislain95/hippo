package httpapi

import (
	"context"
	"errors"
)

// errNotImplemented is returned by the operations of the contract that no story has implemented
// yet; the server answers 501 with the problem type urn:hippo:problem:not-implemented
// (api-conventions spec, design D7 of api-contract-v1).
var errNotImplemented = errors.New("operation not implemented yet")

// notImplemented implements every operation of StrictServerInterface with errNotImplemented.
// handlers embeds it: a story implements an operation as a method of handlers, in its own file,
// which shadows the stub, and deletes the stub below in the same change. An operation implemented
// in part (a request format, a field) returns errNotImplemented for the rest.
type notImplemented struct{}

// ExportArchive is not implemented yet.
func (notImplemented) ExportArchive(context.Context, ExportArchiveRequestObject) (ExportArchiveResponseObject, error) {
	return nil, errNotImplemented
}

// GetStats is not implemented yet.
func (notImplemented) GetStats(context.Context, GetStatsRequestObject) (GetStatsResponseObject, error) {
	return nil, errNotImplemented
}
