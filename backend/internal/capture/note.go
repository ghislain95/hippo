package capture

import (
	"fmt"
	"regexp"
	"slices"
	"strings"
	"time"
)

// ParisZone is the time zone of the dates RG-04 writes in a note.
const ParisZone = "Europe/Paris"

// noteSeparator starts each dated entry of a note: a blank line, a date, a space, an em dash
// and a space (RG-04). The text before the first separator is the first note, undated.
var noteSeparator = regexp.MustCompile(`\n\n[0-9]{4}-[0-9]{2}-[0-9]{2} — `)

// MergeNote returns the note of an item after a duplicate capture with the capture note note,
// received on day (YYYY-MM-DD in Paris time), and whether it changed (RG-04): an item without
// note takes it undated; otherwise it is appended after a blank line as "day — note", unless it
// is byte for byte equal to the first note or to the text of a dated entry, whatever its date.
func MergeNote(existing *string, note, day string) (*string, bool) {
	if existing == nil {
		return &note, true
	}
	for _, entry := range noteEntries(*existing) {
		if entry == note {
			return existing, false
		}
	}
	merged := *existing + "\n\n" + day + " — " + note
	return &merged, true
}

// RebaseNote returns the note of an item that its user changed to note, nil for none, when stored is the one
// it has now and bases are those the change may have started from (capture-note design D21): the client does
// not know which of its former changes arrived. What sharing the link again added since (RG-04) stays after
// the new note, dated day when it was the first one; a note changed otherwise since is replaced, but never
// erased, since the user did not see it. The same change made twice applies once.
func RebaseNote(stored *string, bases []*string, note *string, day string) *string {
	if stored == nil || note != nil && *stored == *note {
		return note
	}
	base := baseOf(*stored, bases)
	switch {
	case base != nil && *base == *stored:
		return note
	case base == nil && note == nil:
		return stored
	case base == nil && slices.Contains(bases, nil): // no note then: any one there now came since
		return firstNote(*note, *stored, day)
	case note == nil:
		since, _ := sharedSince(*base, *stored)
		first := strings.TrimPrefix(since, "\n\n")
		return &first
	}
	_, applied := sharedSince(*note, *stored)
	if base != nil {
		// When the user wrote a dated entry too, base would take it for one shared since.
		if _, grown := sharedSince(*base, *note); !grown || !applied {
			since, _ := sharedSince(*base, *stored)
			both := *note + since
			return &both
		}
	}
	if applied {
		return stored
	}
	return note
}

// baseOf returns the longest of bases that stored is, or that sharing the link again made longer, nil without
// any.
func baseOf(stored string, bases []*string) *string {
	var from *string
	for _, base := range bases {
		if base == nil || from != nil && len(*from) >= len(*base) {
			continue
		}
		if _, longer := sharedSince(*base, stored); longer || stored == *base {
			from = base
		}
	}
	return from
}

// firstNote returns note followed by stored, which was shared before note arrived: dated day, unless it is
// already, or follows note since the same change came before.
func firstNote(note, stored, day string) *string {
	since := "\n\n" + stored
	if strings.HasPrefix(stored, note+"\n\n") {
		return &stored
	}
	if _, dated := sharedSince("", since); !dated {
		since = "\n\n" + day + " — " + stored
	}
	both := note + since
	return &both
}

// sharedSince returns the dated entries that follow note in stored, and whether stored is note followed by
// such entries, one at least.
func sharedSince(note, stored string) (entries string, ok bool) {
	entries, ok = strings.CutPrefix(stored, note)
	at := noteSeparator.FindStringIndex(entries)
	return entries, ok && at != nil && at[0] == 0
}

// noteEntries splits a note into its first note and the texts of its dated entries. Erasing what came before
// leaves a dated entry first (RebaseNote): such a first note counts with its date, and without it.
func noteEntries(note string) []string {
	entries := noteSeparator.Split(note, -1)
	if dated := noteSeparator.Split("\n\n"+note, -1); dated[0] == "" {
		entries = append(entries, dated[1])
	}
	return entries
}

// LoadParis loads the Paris time zone. The binary embeds the time zone database (time/tzdata
// in cmd/hippo), so this does not depend on the files of the host or the image; the TZ variable
// is not used, since Go falls back to UTC in silence on an unknown TZ.
func LoadParis() (*time.Location, error) {
	loc, err := time.LoadLocation(ParisZone)
	if err != nil {
		return nil, fmt.Errorf("load time zone %s: %w", ParisZone, err)
	}
	return loc, nil
}

// DayIn is the calendar day of now in loc, as YYYY-MM-DD.
func DayIn(now time.Time, loc *time.Location) string {
	return now.In(loc).Format(time.DateOnly)
}
