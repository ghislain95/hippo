package library

import (
	"encoding/base64"
	"errors"
	"reflect"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestSearchWords(t *testing.T) {
	t.Run("q is split on white space, words without letter nor digit dropped", func(t *testing.T) {
		for q, want := range map[string][]string{
			"kubernetes docker":       {"kubernetes", "docker"},
			"  tarte\t tatin\n":       {"tarte", "tatin"},
			" ":                       {},
			"--":                      {},
			`"*"`:                     {},
			`-- c++ "moderne (x)`:     {"c++", `"moderne`, "(x)"},
			"citron OR orange":        {"citron", "OR", "orange"},
			"title:citron 42 « » 2,5": {"title:citron", "42", "2,5"},
			"spring-boot":             {"spring-boot"},
			"Détartrer":               {"Détartrer"},
			// A letter for Go that unicode61 keeps nothing of: kept here, an empty phrase for
			// FTS5, which ignores it (store TestSearchWordWithoutToken, design D4).
			"ᦰ citron": {"ᦰ", "citron"},
		} {
			if got := searchWords(q); !slices.Equal(got, want) {
				t.Errorf("searchWords(%q) = %q, want %q", q, got, want)
			}
		}
	})
}

func TestFingerprint(t *testing.T) {
	pinned, notPinned, unsorted := true, false, true
	q, otherQ := "kubernetes", "docker"
	recipe := "recipe"
	category := int64(4)
	read := "read"

	t.Run("the same filters written differently have the same fingerprint", func(t *testing.T) {
		a := fingerprint(ListRequest{TagIDs: []int64{3, 5}, Pinned: &notPinned})
		b := fingerprint(ListRequest{TagIDs: []int64{5, 3}})
		c := fingerprint(ListRequest{TagIDs: []int64{5, 3, 5}, Unsorted: new(false)})
		if a != b || b != c {
			t.Errorf("fingerprints %s, %s, %s; want equal", a, b, c)
		}
	})

	t.Run("limit and cursor are not part of the fingerprint", func(t *testing.T) {
		cursor := "l1.abc"
		if fingerprint(ListRequest{Q: &q}) != fingerprint(ListRequest{Q: &q, Limit: new(3), Cursor: &cursor}) {
			t.Error("limit or cursor changed the fingerprint")
		}
	})

	t.Run("another filter or another query has another fingerprint", func(t *testing.T) {
		base := ListRequest{Q: &q, TagIDs: []int64{3, 5}}
		seen := map[string]string{"base": fingerprint(base)}
		for name, req := range map[string]ListRequest{
			"other q":     {Q: &otherQ, TagIDs: []int64{3, 5}},
			"no q":        {TagIDs: []int64{3, 5}},
			"other tags":  {Q: &q, TagIDs: []int64{3}},
			"type":        {Q: &q, TagIDs: []int64{3, 5}, TypeKey: &recipe},
			"category":    {Q: &q, TagIDs: []int64{3, 5}, CategoryID: &category},
			"status":      {Q: &q, TagIDs: []int64{3, 5}, Status: &read},
			"read status": {Q: &q, TagIDs: []int64{3, 5}, ReadStatus: &read},
			"pinned":      {Q: &q, TagIDs: []int64{3, 5}, Pinned: &pinned},
			"unsorted":    {Q: &q, TagIDs: []int64{3, 5}, Unsorted: &unsorted},
		} {
			got := fingerprint(req)
			for other, value := range seen {
				if value == got {
					t.Errorf("%s has the fingerprint of %s", name, other)
				}
			}
			seen[name] = got
		}
	})

	t.Run("the fingerprint does not carry the query in clear", func(t *testing.T) {
		if got := fingerprint(ListRequest{Q: &q}); strings.Contains(got, q) {
			t.Errorf("fingerprint %s holds the query", got)
		}
	})
}

func TestListCursor(t *testing.T) {
	position := store.ListPosition{Pinned: true, CreatedAt: "2026-11-02T10:00:00.000Z", ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}

	t.Run("a keyset cursor and an offset cursor read back as written", func(t *testing.T) {
		for _, c := range []listCursor{
			{fingerprint: "abc", after: &position},
			{fingerprint: "abc", offset: 40},
		} {
			raw, err := encodeListCursor(c)
			if err != nil {
				t.Fatalf("encode: %v", err)
			}
			if !strings.HasPrefix(raw, "l1.") {
				t.Errorf("cursor %s, want the prefix l1.", raw)
			}
			got, err := decodeListCursor(raw)
			if err != nil || !reflect.DeepEqual(got, c) {
				t.Errorf("decode = %+v, %v; want %+v", got, err, c)
			}
		}
	})

	t.Run("a cursor that is not a list cursor is refused", func(t *testing.T) {
		encode := func(prefix, body string) string { return prefix + base64.RawURLEncoding.EncodeToString([]byte(body)) }
		for name, raw := range map[string]string{
			"empty":                "",
			"not a cursor":         "not-a-cursor",
			"no body":              "l1.",
			"not base64":           "l1.!!!",
			"padded base64":        "l1." + base64.URLEncoding.EncodeToString([]byte(`{"f":"abc","o":1}`)),
			"not JSON":             encode("l1.", "nope"),
			"no position":          encode("l1.", `{"f":"abc"}`),
			"both positions":       encode("l1.", `{"f":"abc","o":1,"k":[false,"2026-11-02T10:00:00.000Z","x"]}`),
			"no fingerprint":       encode("l1.", `{"o":1}`),
			"unknown member":       encode("l1.", `{"f":"abc","o":1,"u":"x"}`),
			"trailing data":        encode("l1.", `{"f":"abc","o":1} {}`),
			"negative offset":      encode("l1.", `{"f":"abc","o":-1}`),
			"short keyset":         encode("l1.", `{"f":"abc","k":[false,"2026-11-02T10:00:00.000Z"]}`),
			"keyset of bad types":  encode("l1.", `{"f":"abc","k":["no","2026-11-02T10:00:00.000Z","x"]}`),
			"keyset with bad date": encode("l1.", `{"f":"abc","k":[false,"yesterday","x"]}`),
			"keyset without id":    encode("l1.", `{"f":"abc","k":[false,"2026-11-02T10:00:00.000Z",""]}`),
			"another version":      encode("l2.", `{"f":"abc","o":1}`),
			"a sync cursor":        encode("s1.", `{"e":"x","f":0,"full":true,"s":3,"t":1,"p":[1,0,"x"]}`),
			"a sync token":         encode("t1.", `{"e":"x","s":3,"t":1}`),
		} {
			if _, err := decodeListCursor(raw); !errors.Is(err, ErrBadCursor) {
				t.Errorf("%s: err = %v, want ErrBadCursor", name, err)
			}
		}
	})
}
