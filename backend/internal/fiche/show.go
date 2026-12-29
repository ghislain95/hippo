package fiche

import (
	"bytes"
	"cmp"
	"encoding/json"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"
)

// This file lays the passages of a user on the fiche of Hippo (fiche-passages design D3). The app does the
// same in TypeScript, on the same cases: testdata/passages.json. A rule changes there first, then in both.

// Shown is a fiche as its user reads it.
type Shown struct {
	// Fiche is in the format of the one of Hippo, its members in the same order, nil without any. It holds no
	// annotation.
	Fiche json.RawMessage
	// Places are the paths, in the fiche of Hippo, of the passages that have a place there, by id: a passage
	// changed then removed keeps both.
	Places map[string]string
	// Annotations are those that have a place, in the order of the fiche.
	Annotations []Passage
	// Left are the passages without a place, but the removals, by id: what is read under « Noté par toi ».
	Left []Passage
}

// Marks are what ShowMarked writes around the words of the user, in the texts themselves.
type Marks struct {
	Changed, Added string // after a changed text, an added one
	Annotated      string // between a passage and its annotation; empty, the annotations are left out
}

// Show lays passages, in the order of their last write, on raw, the fiche of Hippo analysed at analyzedAt.
//
// A passage has a place when it was written on this analysis, on what its template calls a passage, and the
// words of Hippo are still there, or else at the first entry of the same list that holds exactly them. Of two
// changes, or two annotations, of one place, the last written has it. An annotation of a removed passage has
// none.
func Show(raw json.RawMessage, analyzedAt time.Time, passages []Passage) (Shown, error) {
	return ShowMarked(raw, analyzedAt, passages, Marks{})
}

// ShowMarked is Show with marks written in the texts of the user: for the export, which renders a fiche and
// must say who wrote what (RG-145).
func ShowMarked(raw json.RawMessage, analyzedAt time.Time, passages []Passage, marks Marks) (Shown, error) {
	shown := Shown{Fiche: raw, Places: map[string]string{}}
	var (
		members []Member
		boards  []*board
	)
	if len(raw) > 0 {
		var head struct {
			Template string `json:"template"`
		}
		err := json.Unmarshal(raw, &head)
		if err == nil {
			members, err = ReadMembers(raw)
		}
		if err != nil {
			return Shown{}, fmt.Errorf("read the fiche: %w", err)
		}
		fields := passagesOf(head.Template)
		for i := range members {
			if at := slices.IndexFunc(fields, func(f field) bool { return f.named(members[i].Key) }); at >= 0 {
				boards = append(boards, newBoard(fields[at], &members[i].Value))
			}
		}
	}
	leave := func(p *Passage) {
		delete(shown.Places, p.ID)
		shown.Left = append(shown.Left, *p)
	}
	for _, p := range passages {
		var s *slot
		if p.AnalyzedAt.Equal(analyzedAt) {
			s = find(boards, p)
		}
		if s == nil {
			if p.Change != Removed {
				leave(&p)
			}
			continue
		}
		shown.Places[p.ID] = s.path
		if before := s.take(p); before != nil {
			leave(before)
		}
	}
	touched := false
	for _, b := range boards {
		for _, s := range b.slots {
			if s.removed && s.annotated != nil {
				leave(s.annotated)
				s.annotated = nil
			}
			if s.annotated != nil {
				shown.Annotations = append(shown.Annotations, *s.annotated)
			}
			slices.SortFunc(s.added, func(a, b Passage) int { return cmp.Compare(a.ID, b.ID) })
		}
		written, err := b.write(marks)
		if err != nil {
			return Shown{}, fmt.Errorf("write the fiche shown: %w", err)
		}
		touched = touched || written
	}
	if touched {
		var err error
		if shown.Fiche, err = JoinObject(members); err != nil {
			return Shown{}, fmt.Errorf("write the fiche shown: %w", err)
		}
	}
	slices.SortFunc(shown.Left, func(a, b Passage) int { return cmp.Compare(a.ID, b.ID) })
	return shown, nil
}

// SearchText is what the search finds of s (RG-95, design D5): the flat text of the fiche shown, then the
// annotations, then the words of the user that have no place. The words of Hippo that these replaced or are
// about are not in it.
func (s Shown) SearchText() (string, error) {
	var lines []string
	if len(s.Fiche) > 0 {
		text, err := SearchText(s.Fiche)
		if err != nil {
			return "", err
		}
		lines = append(lines, text)
	}
	for _, p := range slices.Concat(s.Annotations, s.Left) {
		lines = append(lines, value(p.Quantity), value(p.Text))
	}
	return strings.Join(slices.DeleteFunc(lines, func(line string) bool { return line == "" }), "\n"), nil
}

// slot is a passage of the fiche of Hippo, with what the user did to it.
type slot struct {
	path               string
	entry              int // its index in a list
	words              words
	changed, annotated *Passage
	removed            bool
	added              []Passage
}

// take gives p to s, and returns the passage that loses this place to it, nil for none.
func (s *slot) take(p Passage) *Passage {
	var before *Passage
	switch p.Change {
	case Changed:
		before, s.changed = s.changed, &p
	case Annotated:
		before, s.annotated = s.annotated, &p
	case Added:
		s.added = append(s.added, p)
	case Removed:
		s.removed = true
	}
	return before
}

func (s *slot) isTouched(marks Marks) bool {
	return s.changed != nil || s.removed || len(s.added) > 0 || (s.annotated != nil && marks.Annotated != "")
}

// board is a member of the fiche with its passages. A value of another shape than its template says has none.
type board struct {
	field field
	value *json.RawMessage
	raws  []json.RawMessage // the entries of a list
	slots []*slot
}

func newBoard(f field, raw *json.RawMessage) *board {
	b := &board{field: f, value: raw}
	if f.kind == single {
		if text, ok := textOf(*raw); ok {
			b.slots = []*slot{{path: f.member, words: words{text: text}}}
		}
		return b
	}
	if json.Unmarshal(*raw, &b.raws) != nil {
		return b
	}
	for i, entry := range b.raws {
		s := &slot{path: f.member + "/" + strconv.Itoa(i), entry: i}
		text, ok := "", false
		switch f.kind {
		case within:
			text, ok = textOf(memberOf(entry, f.inner))
			s.path += "/" + f.inner
		case ingredients:
			text, ok = textOf(memberOf(entry, "name"))
			s.words.quantity, _ = textOf(memberOf(entry, "quantity"))
		default:
			text, ok = textOf(entry)
		}
		if s.words.text = text; ok {
			b.slots = append(b.slots, s)
		}
	}
	return b
}

// textOf is the text raw, false when it is none.
func textOf(raw json.RawMessage) (string, bool) {
	var text string
	if !bytes.HasPrefix(bytes.TrimSpace(raw), []byte(`"`)) || json.Unmarshal(raw, &text) != nil {
		return "", false
	}
	return text, true
}

// memberOf is the member key of the object raw, nil without it.
func memberOf(raw json.RawMessage, key string) json.RawMessage {
	var object map[string]json.RawMessage
	if json.Unmarshal(raw, &object) != nil {
		return nil
	}
	return object[key]
}

// find returns the place of p among boards, nil without any.
func find(boards []*board, p Passage) *slot {
	at := slices.IndexFunc(boards, func(b *board) bool { return b.field.holds(p.Path) })
	if at < 0 {
		return nil
	}
	var found *slot
	for _, s := range boards[at].slots {
		switch {
		case s.words != p.hippo():
		case s.path == p.Path:
			return s
		case found == nil:
			found = s
		}
	}
	return found
}

// write writes the version of the user in the value of b, and tells whether it differs from the one of Hippo.
func (b *board) write(marks Marks) (bool, error) {
	if !slices.ContainsFunc(b.slots, func(s *slot) bool { return s.isTouched(marks) }) {
		return false, nil
	}
	if b.field.kind == single {
		text, err := b.field.text(b.slots[0], marks)
		*b.value = text
		return true, err
	}
	next := 0 // the first slot not written yet
	var out []json.RawMessage
	for i, entry := range b.raws {
		if next == len(b.slots) || b.slots[next].entry != i {
			out = append(out, entry)
			continue
		}
		s := b.slots[next]
		next++
		if !s.isTouched(marks) {
			out = append(out, entry)
			continue
		}
		written, err := b.field.entries(entry, s, marks)
		if err != nil {
			return false, err
		}
		out = append(out, written...)
	}
	*b.value = JoinArray(out)
	return true, nil
}

// base is what s shows of the passage itself, false once it is removed.
func (s *slot) base(marks Marks) (words, bool) {
	shown, after := s.words, ""
	if s.changed != nil {
		shown, after = words{value(s.changed.Text), value(s.changed.Quantity)}, marks.Changed
	}
	if s.annotated != nil && marks.Annotated != "" {
		after += marks.Annotated + value(s.annotated.Text)
	}
	shown.text += after
	return shown, !s.removed
}

// text is the single text of s, what was added being a paragraph more. Without anything left, it is null when
// its schema lets it be, or else empty.
func (f field) text(s *slot, marks Marks) (json.RawMessage, error) {
	var paragraphs []string
	if shown, ok := s.base(marks); ok && shown.text != "" {
		paragraphs = append(paragraphs, shown.text)
	}
	for _, p := range s.added {
		paragraphs = append(paragraphs, value(p.Text)+marks.Added)
	}
	if len(paragraphs) == 0 && f.nullable {
		return json.RawMessage("null"), nil
	}
	return encode(strings.Join(paragraphs, "\n\n"))
}

// entries are what s shows in place of entry, the one of Hippo: itself with a text of its own, or itself
// unless it is removed, then one for each passage added.
func (f field) entries(entry json.RawMessage, s *slot, marks Marks) ([]json.RawMessage, error) {
	if f.kind == within {
		text, err := f.text(s, marks)
		if err != nil {
			return nil, err
		}
		entry, err = withMembers(entry, Member{f.inner, text})
		return []json.RawMessage{entry}, err
	}
	var out []json.RawMessage
	if shown, ok := s.base(marks); ok {
		written, err := encode(shown.text)
		if err == nil && f.kind == ingredients {
			written, err = shownIngredient(entry, s, shown, marks)
		}
		if err != nil {
			return nil, err
		}
		out = append(out, written)
	}
	for _, p := range s.added {
		written, err := encode(value(p.Text) + marks.Added)
		if err == nil && f.kind == ingredients {
			written, err = addedIngredient(entry, written, p.Quantity)
		}
		if err != nil {
			return nil, err
		}
		out = append(out, written)
	}
	return out, nil
}

// shownIngredient is entry with the name and the quantity shown. Its note, which is read after its name, goes
// before the marks: after them, it would read as words of the user.
func shownIngredient(entry json.RawMessage, s *slot, shown words, marks Marks) (json.RawMessage, error) {
	var changes []Member
	if note, _ := textOf(memberOf(entry, "note")); marks != (Marks{}) && strings.TrimSpace(note) != "" {
		name := s.words.text
		if s.changed != nil {
			name = value(s.changed.Text)
		}
		shown.text = name + " (" + note + ")" + strings.TrimPrefix(shown.text, name)
		changes = append(changes, Member{"note", json.RawMessage("null")})
	}
	name, err := encode(shown.text)
	if err != nil {
		return nil, err
	}
	changes = append(changes, Member{"name", name})
	if s.changed != nil {
		quantity, err := encode(s.changed.Quantity)
		if err != nil {
			return nil, err
		}
		changes = append(changes, Member{"quantity", quantity})
	}
	return withMembers(entry, changes...)
}

// addedIngredient is an ingredient of the user, in the group of the one above it.
func addedIngredient(above, name json.RawMessage, quantity *string) (json.RawMessage, error) {
	group := memberOf(above, "group")
	if group == nil {
		group = json.RawMessage("null")
	}
	raw, err := encode(quantity)
	if err != nil {
		return nil, err
	}
	return JoinObject([]Member{{"name", name}, {"quantity", raw}, {"group", group}, {"note", json.RawMessage("null")}})
}

// withMembers is the object raw with changes, each at the place of the member of its name, or last.
func withMembers(raw json.RawMessage, changes ...Member) (json.RawMessage, error) {
	members, err := ReadMembers(raw)
	if err != nil {
		return nil, err
	}
	for _, change := range changes {
		if at := slices.IndexFunc(members, func(m Member) bool { return m.Key == change.Key }); at >= 0 {
			members[at].Value = change.Value
		} else {
			members = append(members, change)
		}
	}
	return JoinObject(members)
}

// encode writes v as the model does, < > and & as they are.
func encode(v any) (json.RawMessage, error) {
	var b bytes.Buffer
	enc := json.NewEncoder(&b)
	enc.SetEscapeHTML(false)
	if err := enc.Encode(v); err != nil {
		return nil, err
	}
	return bytes.TrimSuffix(b.Bytes(), []byte("\n")), nil
}
