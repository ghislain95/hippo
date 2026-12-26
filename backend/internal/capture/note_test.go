package capture_test

import (
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/capture"
)

func TestMergeNote(t *testing.T) {
	const day = "2026-10-27"
	cases := []struct {
		name        string
		existing    *string
		note        string
		want        *string
		wantChanged bool
	}{
		{
			name: "no existing note: the note is taken undated", existing: nil, note: "to test",
			want: ptr("to test"), wantChanged: true,
		},
		{
			name: "first note kept undated, further note dated", existing: ptr("for the trip"), note: "to test",
			want: ptr("for the trip\n\n2026-10-27 — to test"), wantChanged: true,
		},
		{
			name: "dated append after a dated entry", existing: ptr("for the trip\n\n2026-10-20 — to test"), note: "again",
			want: ptr("for the trip\n\n2026-10-20 — to test\n\n2026-10-27 — again"), wantChanged: true,
		},
		{
			name: "identical to the first note", existing: ptr("for the trip\n\n2026-10-20 — to test"), note: "for the trip",
			want: ptr("for the trip\n\n2026-10-20 — to test"), wantChanged: false,
		},
		{
			name: "identical to a dated entry of another day", existing: ptr("for the trip\n\n2026-10-20 — to test\n\n2026-10-21 — other"), note: "to test",
			want: ptr("for the trip\n\n2026-10-20 — to test\n\n2026-10-21 — other"), wantChanged: false,
		},
		{
			name: "identical to the last dated entry", existing: ptr("for the trip\n\n2026-10-20 — to test\n\n2026-10-21 — other"), note: "other",
			want: ptr("for the trip\n\n2026-10-20 — to test\n\n2026-10-21 — other"), wantChanged: false,
		},
		{
			name: "note contained in another one is appended", existing: ptr("buy milk and bread"), note: "buy milk",
			want: ptr("buy milk and bread\n\n2026-10-27 — buy milk"), wantChanged: true,
		},
		{
			name: "multi-paragraph first note is one entry", existing: ptr("line one\n\nline two"), note: "line two",
			want: ptr("line one\n\nline two\n\n2026-10-27 — line two"), wantChanged: true,
		},
		{
			name: "multi-paragraph note equal to the first note", existing: ptr("line one\n\nline two"), note: "line one\n\nline two",
			want: ptr("line one\n\nline two"), wantChanged: false,
		},
		{
			name: "a date without a blank line is not a separator", existing: ptr("for the trip\n2026-10-20 — to test"), note: "to test",
			want: ptr("for the trip\n2026-10-20 — to test\n\n2026-10-27 — to test"), wantChanged: true,
		},
		{
			name: "identical to the text of a dated entry left first by an erasure", existing: ptr("2026-10-20 — to test"), note: "to test",
			want: ptr("2026-10-20 — to test"), wantChanged: false,
		},
		{
			name: "the same, before another entry", existing: ptr("2026-10-20 — to test\n\n2026-10-21 — other"), note: "to test",
			want: ptr("2026-10-20 — to test\n\n2026-10-21 — other"), wantChanged: false,
		},
		{
			name: "identical to a first note that starts with a date", existing: ptr("2026-10-20 — to test\n\n2026-10-21 — other"), note: "2026-10-20 — to test",
			want: ptr("2026-10-20 — to test\n\n2026-10-21 — other"), wantChanged: false,
		},
		{
			name: "another note after a dated entry left first", existing: ptr("2026-10-20 — to test"), note: "again",
			want: ptr("2026-10-20 — to test\n\n2026-10-27 — again"), wantChanged: true,
		},
		{
			name: "a date in the middle of the first note is not a separator", existing: ptr("the 2026-10-20 — to test"), note: "to test",
			want: ptr("the 2026-10-20 — to test\n\n2026-10-27 — to test"), wantChanged: true,
		},
		{
			name: "comparison is byte for byte", existing: ptr("To test"), note: "to test",
			want: ptr("To test\n\n2026-10-27 — to test"), wantChanged: true,
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, changed := capture.MergeNote(tc.existing, tc.note, day)
			if changed != tc.wantChanged {
				t.Errorf("changed = %v, want %v", changed, tc.wantChanged)
			}
			if got == nil || *got != *tc.want {
				t.Errorf("MergeNote = %v, want %q", deref(got), *tc.want)
			}
		})
	}
}

// The merge of a note changed in the app with what sharing the link again added meanwhile (capture-note
// design D21). A change may come twice: each case is applied twice, and once is enough.
func TestRebaseNote(t *testing.T) {
	const shared, today = "\n\n2026-10-27 — cherche le prix", "\n\n2026-10-30 — cherche le prix"
	for _, tc := range []struct {
		name               string
		stored, base, note *string
		want               *string
	}{
		{"nothing changed since", ptr("X"), ptr("X"), ptr("Y"), ptr("Y")},
		{"the same note", ptr("X"), ptr("X"), ptr("X"), ptr("X")},
		{"already stored", ptr("Y"), ptr("X"), ptr("Y"), ptr("Y")},
		{"shared meanwhile", ptr("X" + shared), ptr("X"), ptr("Y"), ptr("Y" + shared)},
		{"shared twice meanwhile", ptr("X" + shared + "\n\n2026-10-28 — en noir"), ptr("X"), ptr("Y"), ptr("Y" + shared + "\n\n2026-10-28 — en noir")},
		{"the note grew by hand", ptr("A"), ptr("A"), ptr("A\n\nB"), ptr("A\n\nB")},
		{"it grew, and was shared meanwhile", ptr("A" + shared), ptr("A"), ptr("A\n\nB"), ptr("A\n\nB" + shared)},
		{"it grew by a date written by hand", ptr("A" + shared), ptr("A"), ptr("A\n\n2026-10-01 — vu"), ptr("A\n\n2026-10-01 — vu" + shared)},
		{"a dated part erased", ptr("A" + shared), ptr("A" + shared), ptr("A"), ptr("A")},
		{"a dated part erased, another one shared meanwhile", ptr("A" + shared + "\n\n2026-10-28 — en noir"), ptr("A" + shared), ptr("A"), ptr("A\n\n2026-10-28 — en noir")},
		{"a dated part changed, another one shared meanwhile", ptr("A" + shared + "\n\n2026-10-28 — en noir"), ptr("A" + shared), ptr("A\n\n2026-10-27 — cherche la taille"), ptr("A\n\n2026-10-27 — cherche la taille\n\n2026-10-28 — en noir")},
		{"cleared", ptr("X"), ptr("X"), nil, nil},
		{"cleared, shared meanwhile", ptr("X" + shared), ptr("X"), nil, ptr("2026-10-27 — cherche le prix")},
		{"cleared, shared twice meanwhile", ptr("X" + shared + "\n\n2026-10-28 — en noir"), ptr("X"), nil, ptr("2026-10-27 — cherche le prix\n\n2026-10-28 — en noir")},
		{"changed elsewhere", ptr("C"), ptr("A"), ptr("B"), ptr("B")},
		{"changed elsewhere, then shared", ptr("C" + shared), ptr("A"), ptr("B"), ptr("B")},
		{"changed elsewhere, then cleared here: what the user never saw stays", ptr("C"), ptr("A"), nil, ptr("C")},
		{"cleared elsewhere", nil, ptr("A"), ptr("B"), ptr("B")},
		{"cleared elsewhere and here", nil, ptr("A"), nil, nil},
		{"longer elsewhere without a date", ptr("A et plus"), ptr("A"), ptr("B"), ptr("B")},
		{"longer elsewhere by a paragraph", ptr("A\n\nsuite"), ptr("A"), ptr("B"), ptr("B")},
		{"the first note", nil, nil, ptr("X"), ptr("X")},
		{"the first note, one shared meanwhile", ptr("cherche le prix"), nil, ptr("X"), ptr("X" + today)},
		{"the first note, a dated one there", ptr("2026-10-27 — cherche le prix"), nil, ptr("X"), ptr("X" + shared)},
		{"the first note, two shared meanwhile", ptr("cherche le prix" + shared), nil, ptr("X"), ptr("X" + today + shared)},
		{"the first note, the same shared meanwhile", ptr("X"), nil, ptr("X"), ptr("X")},
		{"no note, cleared, one shared meanwhile", ptr("cherche le prix"), nil, nil, ptr("cherche le prix")},
		{"no note at all", nil, nil, nil, nil},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stored := tc.stored
			for _, time := range []string{"once", "twice"} {
				if stored = capture.RebaseNote(stored, []*string{tc.base}, tc.note, "2026-10-30"); deref(stored) != deref(tc.want) {
					t.Fatalf("%s: %q, want %q", time, deref(stored), deref(tc.want))
				}
			}
		})
	}
}

// TestRebaseNoteOfSeveralBases follows the changes of a note whose answers were lost: each is sent with every
// note it may have started from, twice.
func TestRebaseNoteOfSeveralBases(t *testing.T) {
	const shared, dated = "\n\n2026-10-27 — cherche le prix", "2026-10-27 — cherche le prix"
	null := (*string)(nil)
	for _, tc := range []struct {
		name   string
		stored *string
		bases  []*string
		note   *string
		want   *string
	}{
		{"no note then, the former change arrived", ptr("B"), []*string{null, ptr("B")}, ptr("C"), ptr("C")},
		{"no note then, the former change did not arrive", nil, []*string{null, ptr("B")}, ptr("C"), ptr("C")},
		{"no note then, one shared meanwhile", ptr("cherche le prix"), []*string{null, ptr("B")}, ptr("C"), ptr("C\n\n2026-10-30 — cherche le prix")},
		{"no note then, the former change arrived, one shared meanwhile", ptr("B" + shared), []*string{null, ptr("B")}, ptr("C"), ptr("C" + shared)},
		{"cleared, the former change arrived", ptr("B"), []*string{null, ptr("B")}, nil, nil},
		{"cleared, the former change arrived, one shared meanwhile", ptr("B" + shared), []*string{null, ptr("B")}, nil, ptr(dated)},
		{"cleared, the former change did not arrive", nil, []*string{null, ptr("B")}, nil, nil},
		{"the former change arrived, one shared meanwhile", ptr("B" + shared), []*string{ptr("A"), ptr("B")}, ptr("C"), ptr("C" + shared)},
		{"the former change did not arrive, one shared meanwhile", ptr("A" + shared), []*string{ptr("A"), ptr("B")}, ptr("C"), ptr("C" + shared)},
		{"cleared then written, the clearing did not arrive", ptr("A"), []*string{ptr("A"), null}, ptr("C"), ptr("C")},
		{"cleared then written, the clearing kept what was shared", ptr(dated), []*string{ptr("A"), null}, ptr("C"), ptr("C" + shared)},
		{"a dated part erased by hand, not arrived", ptr("A" + shared), []*string{ptr("A" + shared), ptr("A")}, ptr("C"), ptr("C")},
		{"the same in the other order", ptr("A" + shared), []*string{ptr("A"), ptr("A" + shared)}, ptr("C"), ptr("C")},
		{"a dated part erased by hand, another one shared meanwhile", ptr("A" + shared + "\n\n2026-10-28 — en noir"), []*string{ptr("A" + shared), ptr("A")}, ptr("C"), ptr("C\n\n2026-10-28 — en noir")},
		{"written back as it was", ptr("B" + shared), []*string{ptr("A"), ptr("B")}, ptr("A"), ptr("A" + shared)},
		{"changed elsewhere", ptr("D"), []*string{ptr("A"), ptr("B")}, ptr("C"), ptr("C")},
		{"changed elsewhere, then shared", ptr("D" + shared), []*string{ptr("A"), ptr("B")}, ptr("C"), ptr("C")},
		{"changed elsewhere, then cleared here", ptr("D"), []*string{ptr("A"), ptr("B")}, nil, ptr("D")},
		{"changed elsewhere, or a first note", ptr("D"), []*string{ptr("A"), null}, ptr("C"), ptr("C\n\n2026-10-30 — D")},
		{"longer elsewhere without a date", ptr("A et plus"), []*string{ptr("A"), ptr("B")}, ptr("C"), ptr("C")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			stored := tc.stored
			for _, time := range []string{"once", "twice"} {
				if stored = capture.RebaseNote(stored, tc.bases, tc.note, "2026-10-30"); deref(stored) != deref(tc.want) {
					t.Fatalf("%s: %q, want %q", time, deref(stored), deref(tc.want))
				}
			}
		})
	}
}

func TestDayInParis(t *testing.T) {
	paris, err := capture.LoadParis()
	if err != nil {
		t.Fatalf("LoadParis: %v", err)
	}
	cases := []struct {
		at, want string
	}{
		{"2026-10-27T22:30:00Z", "2026-10-27"}, // 23:30 in Paris
		{"2026-10-27T23:30:00Z", "2026-10-28"}, // 00:30 the next day in Paris
		{"2026-10-24T22:30:00Z", "2026-10-25"}, // summer time, the night before the change
		{"2026-10-25T23:30:00Z", "2026-10-26"}, // winter time, the night after the change
		{"2026-07-01T21:59:59Z", "2026-07-01"},
		{"2026-07-01T22:00:00Z", "2026-07-02"},
	}
	for _, tc := range cases {
		t.Run(tc.at, func(t *testing.T) {
			at, err := time.Parse(time.RFC3339, tc.at)
			if err != nil {
				t.Fatalf("parse: %v", err)
			}
			if got := capture.DayIn(at, paris); got != tc.want {
				t.Errorf("DayIn(%s) = %s, want %s", tc.at, got, tc.want)
			}
		})
	}
}

func deref(value *string) any {
	if value == nil {
		return nil
	}
	return *value
}
