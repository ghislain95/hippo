package classification

import (
	"errors"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func ptrTo[T any](v T) *T { return &v }

// set is a Change that sets value; cleared, one that clears the member.
func set(value string) store.Change[string] { return store.Change[string]{Set: true, Value: &value} }

func cleared() store.Change[string] { return store.Change[string]{Set: true} }

// wantRefused fails unless err is a *ValidationError of field that quotes none of values.
func wantRefused(t *testing.T, err error, field string, values ...string) {
	t.Helper()
	var validation *ValidationError
	if !errors.As(err, &validation) || validation.Field != field {
		t.Fatalf("err = %v, want a ValidationError of %s", err, field)
	}
	for _, value := range values {
		if value = strings.TrimSpace(value); len(value) > 3 && strings.Contains(err.Error(), value) {
			t.Errorf("err = %v, quotes the value received", err)
		}
	}
}

func TestNameForm(t *testing.T) {
	fifty := strings.Repeat("é", 50)
	for _, c := range []struct{ name, value, want string }{
		{"kept as it is", "Photo", "Photo"},
		{"trimmed, inner spaces kept", "  Jeux  de société \n", "Jeux  de société"},
		{"trimmed of no-break spaces and separators", "\u00a0\u2028Photo\u2029\u0085", "Photo"},
		{"50 characters", fifty, fifty},
		{"50 characters surrounded by spaces", "  " + fifty + "\t", fifty},
		{"a single letter", "C", "C"},
		{"a number", "3", "3"},
		{"punctuation", "?", "?"},
		{"a symbol", "+", "+"},
		{"an emoji of several code points", "👩\u200d🍳", "👩\u200d🍳"},
		{"a name of another script", "料理", "料理"},
		{"an inner zero-width joiner", "a\u200db", "a\u200db"},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, err := checkName(c.value, MaxNameLength)
			if err != nil || got != c.want {
				t.Errorf("checkName = %q, %v; want %q", got, err, c.want)
			}
		})
	}
	for _, c := range []struct{ name, value string }{
		{"empty", ""},
		{"spaces", "   "},
		{"no-break space", "\u00a0"},
		{"zero-width space alone", "\u200b"},
		{"byte order mark alone", "\ufeff"},
		{"lone accent", "\u0301"},
		{"51 characters", fifty + "a"},
		{"51 code points in one glyph each", strings.Repeat("e\u0301", 25) + "x"},
		{"line feed", "a\nb"},
		{"carriage return", "a\rb"},
		{"tab", "a\tb"},
		{"next line U+0085", "a\u0085b"},
		{"line separator U+2028", "a\u2028b"},
		{"paragraph separator U+2029", "a\u2029b"},
		{"NUL", "a\x00b"},
		{"delete", "a\x7fb"},
	} {
		t.Run("refuses "+c.name, func(t *testing.T) {
			_, err := checkName(c.value, MaxNameLength)
			wantRefused(t, err, "name", c.value)
		})
	}
}

func TestDescriptionForm(t *testing.T) {
	long := strings.Repeat("ç", 200)
	for _, c := range []struct {
		name     string
		in, want store.Change[string]
	}{
		{"absent stays absent", store.Change[string]{}, store.Change[string]{}},
		{"null clears", cleared(), cleared()},
		{"empty clears", set(""), cleared()},
		{"blank clears", set(" \n\t\u00a0"), cleared()},
		{"trimmed", set("  Recettes d'ici. "), set("Recettes d'ici.")},
		{"200 characters surrounded by spaces", set(" " + long + " "), set(long)},
		{"line breaks and tabs kept", set("a\nb\r\nc\td"), set("a\nb\r\nc\td")},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, err := checkDescription(c.in)
			if err != nil || got.Set != c.want.Set || (got.Value == nil) != (c.want.Value == nil) ||
				(got.Value != nil && *got.Value != *c.want.Value) {
				t.Errorf("checkDescription = %+v, %v; want %+v", got, err, c.want)
			}
		})
	}
	for _, c := range []struct{ name, value string }{
		{"201 characters", long + "a"},
		{"NUL", "a\x00b"},
		{"next line U+0085", "a\u0085b"},
		{"vertical tab", "a\vb"},
		{"line separator U+2028", "a\u2028b"},
		{"paragraph separator U+2029", "a\u2029b"},
	} {
		t.Run("refuses "+c.name, func(t *testing.T) {
			_, err := checkDescription(set(c.value))
			wantRefused(t, err, "description", c.value)
		})
	}
}

func TestColorForm(t *testing.T) {
	for _, c := range []struct {
		name     string
		in, want store.Change[string]
	}{
		{"absent stays absent", store.Change[string]{}, store.Change[string]{}},
		{"null clears", cleared(), cleared()},
		{"upper-cased", set("#3a7d4f"), set("#3A7D4F")},
		{"already upper case", set("#3A7D4F"), set("#3A7D4F")},
	} {
		t.Run(c.name, func(t *testing.T) {
			got, err := checkColor(c.in)
			if err != nil || got.Set != c.want.Set || (got.Value == nil) != (c.want.Value == nil) ||
				(got.Value != nil && *got.Value != *c.want.Value) {
				t.Errorf("checkColor = %+v, %v; want %+v", got, err, c.want)
			}
		})
	}
	for _, value := range []string{"", "red", "#FFF", "#GGGGGG", "3A7D44", "#3A7D44FF", " #3A7D44", "#3A7D44\n", "#３A7D44"} {
		t.Run("refuses "+value, func(t *testing.T) {
			_, err := checkColor(set(value))
			wantRefused(t, err, "color", value)
		})
	}
}

func TestEditForm(t *testing.T) {
	t.Run("refuses an edit without member", func(t *testing.T) {
		_, err := Edit{}.check()
		wantRefused(t, err, "body")
	})
	t.Run("refuses another status than active", func(t *testing.T) {
		for _, status := range []string{"proposed", "", "ACTIVE", "deleted"} {
			_, err := Edit{Status: &status}.check()
			wantRefused(t, err, "status")
		}
	})
	t.Run("active accepts", func(t *testing.T) {
		edit, err := Edit{Status: ptrTo("active")}.check()
		if err != nil || !edit.Accept || edit.Name != nil || edit.ParentID.Set || edit.Description.Set || edit.Color.Set {
			t.Errorf("check = %+v, %v; want an acceptance only", edit, err)
		}
	})
	t.Run("every member is checked and kept", func(t *testing.T) {
		parent := int64(3)
		edit, err := Edit{
			Name: ptrTo(" Photo "), ParentID: store.Change[int64]{Set: true, Value: &parent}, Description: set(" Des images. "),
			Color: set("#aa0000"),
		}.check()
		if err != nil || edit.Name == nil || *edit.Name != "Photo" || !edit.ParentID.Set || *edit.ParentID.Value != 3 ||
			*edit.Description.Value != "Des images." || *edit.Color.Value != "#AA0000" || edit.Accept {
			t.Errorf("check = %+v, %v; want the four members in their form", edit, err)
		}
	})
	t.Run("a null parent is a member", func(t *testing.T) {
		edit, err := Edit{ParentID: store.Change[int64]{Set: true}}.check()
		if err != nil || !edit.ParentID.Set || edit.ParentID.Value != nil {
			t.Errorf("check = %+v, %v; want a null parent", edit, err)
		}
	})
	t.Run("one malformed member refuses the edit", func(t *testing.T) {
		_, err := Edit{Name: ptrTo("Photo"), Color: set("red")}.check()
		wantRefused(t, err, "color")
	})
}

func TestMergeTargetForm(t *testing.T) {
	for _, id := range []int64{0, -1} {
		wantRefused(t, checkMergeTarget(id), "target_id")
	}
	if err := checkMergeTarget(1); err != nil {
		t.Errorf("checkMergeTarget(1) = %v, want nil", err)
	}
}

// The refusals of an arrangement through the API are the scenario « An arrangement outside the
// contract is refused » (internal/httpapi); these are the forms alone, and what they accept.
func TestArrangementForm(t *testing.T) {
	move := func(id int64, parent *int64) store.CategoryMove { return store.CategoryMove{ID: id, ParentID: parent} }
	order := func(parent *int64, ids ...int64) store.CategoryOrder {
		return store.CategoryOrder{ParentID: parent, IDs: ids}
	}
	one, two, zero := ptrTo(int64(1)), ptrTo(int64(2)), ptrTo(int64(0))
	for _, c := range []struct {
		name  string
		a     store.CategoryArrangement
		field string // "" for an arrangement in its form
	}{
		{"moves alone", store.CategoryArrangement{Moves: []store.CategoryMove{move(3, nil), move(4, one)}}, ""},
		{"orders alone", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil, 3), order(one, 5, 4), order(two, 6)}}, ""},
		{"an empty list", store.CategoryArrangement{Moves: []store.CategoryMove{}}, ""},
		{"a category in two orders", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil, 3), order(one, 3)}}, ""},
		{"no list", store.CategoryArrangement{}, "body"},
		{"a move of 0", store.CategoryArrangement{Moves: []store.CategoryMove{move(0, nil)}}, "category_id"},
		{"a move under 0", store.CategoryArrangement{Moves: []store.CategoryMove{move(3, zero)}}, "parent_id"},
		{"a category moved twice", store.CategoryArrangement{Moves: []store.CategoryMove{move(3, one), move(4, one), move(3, nil)}}, "moves"},
		{"an order under 0", store.CategoryArrangement{Orders: []store.CategoryOrder{order(zero, 3)}}, "parent_id"},
		{"the roots ordered twice", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil, 3), order(nil, 4)}}, "orders"},
		{"siblings ordered twice", store.CategoryArrangement{Orders: []store.CategoryOrder{order(one, 3), order(ptrTo(int64(1)), 4)}}, "orders"},
		{"an order without category", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil)}}, "category_ids"},
		{"an id below 1 in an order", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil, 3, -1)}}, "category_ids"},
		{"a category twice in an order", store.CategoryArrangement{Orders: []store.CategoryOrder{order(nil, 3, 4, 3)}}, "category_ids"},
	} {
		t.Run(c.name, func(t *testing.T) {
			err := checkArrangement(c.a)
			if c.field == "" {
				if err != nil {
					t.Errorf("refused: %v", err)
				}
				return
			}
			wantRefused(t, err, c.field)
		})
	}
}
