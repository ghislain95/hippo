package analysis

import (
	"log/slog"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file keeps, of an answer, the two texts that the capture note of its item gives: what the note
// made the AI leave out of the fiche, and what it adds to the content (RG-155, capture-note design D2).
// What does not suit is left out: it never rejects an answer that was paid for.

// Bounds of the two texts, in characters: the schema gives none, since a length would reject the answer.
const (
	maxLeftOut = 200
	maxAdded   = 300
)

// written is text, a text of an answer, nil when it names nothing.
func written(text *string) *string {
	if text == nil || factcheck.SaysNothing(*text) {
		return nil
	}
	return text
}

// withNoteTexts returns a with its two texts as item allows them. What was left out becomes one line
// without its final full stop, whatever it says: something is missing from the fiche, and the user must
// know it. What the note adds is kept only as far as the note of item says it, the words of what was left out
// aside, so that nothing is told as theirs that they did not write; the check comes before the cut. The
// write drops it when the note is no longer that one, and tells of what was left out whether the request
// held a note.
func withNoteTexts(a store.Analysis, item store.AnalysisQueueItem) store.Analysis {
	var leftOut string
	if a.NoteLeftOut != nil {
		leftOut = *a.NoteLeftOut
		line := factcheck.ShortLine(strings.TrimRight(strings.TrimSpace(*a.NoteLeftOut), "."), maxLeftOut)
		a.NoteLeftOut = &line
	}
	a.CheckedNote = item.UserNote
	if a.NoteAdded == nil {
		return a
	}
	if item.Kind == capture.KindNote || item.UserNote == nil {
		a.NoteAdded = nil
		return a
	}
	said := factcheck.SaidPart(*a.NoteAdded, *item.UserNote, leftOut)
	if said == "" {
		a.NoteAdded = nil
		return a
	}
	line := factcheck.ShortLine(said, maxAdded)
	a.NoteAdded = &line
	return a
}

// emptiedTexts tells which of the two texts an answer gave and its item did not keep, for the logs, which
// never hold what they say.
type emptiedTexts struct{ leftOut, added bool }

// emptiedBy compares a, an answer as the AI gave it, with what its write kept.
func emptiedBy(a store.Analysis, kept store.AnalysisWrite) emptiedTexts {
	return emptiedTexts{leftOut: a.NoteLeftOut != nil && !kept.NoteLeftOut, added: a.NoteAdded != nil && !kept.NoteAdded}
}

// attrs are the attributes of the log line of one answer: none when nothing was emptied.
func (e emptiedTexts) attrs() []slog.Attr {
	var attrs []slog.Attr
	if e.leftOut {
		attrs = append(attrs, slog.Int("emptied_note_left_out", 1))
	}
	if e.added {
		attrs = append(attrs, slog.Int("emptied_note_added", 1))
	}
	return attrs
}
