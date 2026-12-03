package httpapi

import (
	"encoding/json"
	"net/http"
)

// Problem types (RFC 9457). Business errors use urn:hippo:problem:<slug> (api/openapi.yaml).
const (
	problemTypeBlank            = "about:blank"
	problemTypeNotImplemented   = "urn:hippo:problem:not-implemented"
	problemTypeInvalidURL       = "urn:hippo:problem:invalid-url"
	problemTypeEmptyCapture     = "urn:hippo:problem:empty-capture"
	problemTypeAmbiguousCapture = "urn:hippo:problem:ambiguous-capture"
	problemTypeEmptyNote        = "urn:hippo:problem:empty-note"
	problemTypeUnsupportedImage = "urn:hippo:problem:unsupported-image"
	problemTypeImageTooLarge    = "urn:hippo:problem:image-too-large"
	problemTypePrivateItem      = "urn:hippo:problem:private-item"
	problemTypeBudgetExceeded   = "urn:hippo:problem:budget-exceeded"
	problemTypeNotReady         = "urn:hippo:problem:not-ready"
	problemTypeAlreadySubmitted = "urn:hippo:problem:already-submitted"
	problemTypeAnalysisBusy     = "urn:hippo:problem:analysis-busy"
	problemTypeAnalysisDown     = "urn:hippo:problem:analysis-unavailable"
	problemTypeNotRetryable     = "urn:hippo:problem:not-retryable"

	problemTypeInvalidTag         = "urn:hippo:problem:invalid-tag"
	problemTypeTooManyTags        = "urn:hippo:problem:too-many-tags"
	problemTypeUnknownCategory    = "urn:hippo:problem:unknown-category"
	problemTypeUnknownContentType = "urn:hippo:problem:unknown-content-type"

	problemTypeNameTaken          = "urn:hippo:problem:name-taken"
	problemTypeCategoryTooDeep    = "urn:hippo:problem:category-too-deep"
	problemTypeCategoryNotEmpty   = "urn:hippo:problem:category-not-empty"
	problemTypeInvalidMergeTarget = "urn:hippo:problem:invalid-merge-target"
)

// newProblem returns a problem document for a typed response of the strict server.
func newProblem(status int, problemType, title, detail, instance string) Problem {
	return Problem{Type: problemType, Title: title, Status: status, Detail: &detail, Instance: &instance}
}

// writeProblem writes an application/problem+json response. detail is in French and can be
// shown as is by the app; it never carries an internal error message.
func writeProblem(w http.ResponseWriter, r *http.Request, status int, problemType, title, detail string) {
	body := Problem{
		Type:   problemType,
		Title:  title,
		Status: status,
	}
	if detail != "" {
		body.Detail = &detail
	}
	if r != nil {
		instance := r.URL.Path
		body.Instance = &instance
	}
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body) // the status is sent: nothing left to report
}
