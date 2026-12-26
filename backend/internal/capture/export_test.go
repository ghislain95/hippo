package capture

import "io"

// DetectImage exposes detectImage to the tests of capture_test.
func DetectImage(r io.ReaderAt, size int64) (mimeType string, width, height *int64, err error) {
	format, err := detectImage(r, size)
	return format.mimeType, format.width, format.height, err
}
