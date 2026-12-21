//go:build !noasm

package framegrab

// The binary is built with the tag noasm (reel-images, design D1, D15): the decoders of a hostile
// video and of a HEIC then run Go only, whose every read is bounds-checked, instead of their
// assembly. A build without the tag stops here, on a name that exists nowhere, rather than slip
// the assembly in: run the Go commands through make, which adds -tags=noasm, or add it yourself.
var _ = buildWithTagNoasm
