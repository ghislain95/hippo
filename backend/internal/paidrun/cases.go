package paidrun

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
)

// DecodeCase decodes the case raw into the value that into points to. A member that into does not know is an
// error, and so is one that raw lacks, unless its tag says omitempty: a misspelt expectation would expect
// nothing.
func DecodeCase(raw []byte, into any) error {
	decoder := json.NewDecoder(bytes.NewReader(raw))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(into); err != nil {
		return err
	}
	if _, err := decoder.Token(); !errors.Is(err, io.EOF) {
		return errors.New("something follows the case")
	}
	known, err := json.Marshal(into)
	if err != nil {
		return err
	}
	return lacks("", known, raw)
}

// lacks returns an error that names the first member of known that raw does not have, or has as null, in the
// objects that known holds.
func lacks(path string, known, raw []byte) error {
	var want, got map[string]json.RawMessage
	if json.Unmarshal(known, &want) != nil || want == nil {
		return nil //nolint:nilerr // no object: a value, which was decoded
	}
	if err := json.Unmarshal(raw, &got); err != nil {
		return err
	}
	for name := range want {
		if value, ok := got[name]; !ok || string(value) == "null" {
			return fmt.Errorf("no member %q", path+name)
		}
		if err := lacks(path+name+".", want[name], got[name]); err != nil {
			return err
		}
	}
	return nil
}
