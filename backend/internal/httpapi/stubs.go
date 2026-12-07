package httpapi

import "errors"

// errNotImplemented is returned by the operations of the contract that no story has implemented
// yet; the server answers 501 with the problem type urn:hippo:problem:not-implemented
// (api-conventions spec, design D7 of api-contract-v1).
var errNotImplemented = errors.New("operation not implemented yet")

// notImplemented holds a stub returning errNotImplemented for each operation of
// StrictServerInterface that no story has implemented yet. handlers embeds it: a story implements
// an operation as a method of handlers, in its own file, which shadows the stub, and deletes the
// stub in the same change. An operation implemented in part (a request format, a field) returns
// errNotImplemented for the rest. Since markdown-export (E4-10) every operation of the contract
// is implemented and it holds no stub; it stays for the next operation the contract declares
// (markdown-export design D12).
type notImplemented struct{} //nolint:unused // no stub left; kept for the next operation (design D12)
