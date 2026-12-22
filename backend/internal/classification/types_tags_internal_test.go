package classification

import (
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestTypeEditForm(t *testing.T) {
	forty := strings.Repeat("é", MaxTypeNameLength)
	t.Run("a name of 40 characters surrounded by spaces is trimmed and kept", func(t *testing.T) {
		edit, err := TypeEdit{Name: ptrTo("  " + forty + " ")}.check()
		if err != nil || edit.Name == nil || *edit.Name != forty || edit.Accept {
			t.Errorf("check = %+v, %v; want the 40 characters, no acceptance", edit, err)
		}
	})
	t.Run("a name of 41 characters is refused", func(t *testing.T) {
		_, err := TypeEdit{Name: ptrTo(forty + "é"), Status: ptrTo("active")}.check()
		wantRefused(t, err, "name", forty)
	})
	for _, name := range []string{"", "   ", "\u200b", "Astuce\nrapide", "Astuce\trapide", "Astuce\u2028rapide", "Astuce\x00"} {
		t.Run("a blank or multi-line name is refused", func(t *testing.T) {
			_, err := TypeEdit{Name: ptrTo(name)}.check()
			wantRefused(t, err, "name", name)
		})
	}
	t.Run("active accepts", func(t *testing.T) {
		edit, err := TypeEdit{Status: ptrTo("active")}.check()
		if err != nil || !edit.Accept || edit.Name != nil {
			t.Errorf("check = %+v, %v; want an acceptance alone", edit, err)
		}
	})
	t.Run("another status is refused", func(t *testing.T) {
		_, err := TypeEdit{Status: ptrTo("proposed")}.check()
		wantRefused(t, err, "status")
	})
	t.Run("a description is trimmed, a blank one clears it, neither accepts", func(t *testing.T) {
		for _, c := range []struct{ in, want store.Change[string] }{
			{set("  Un épisode\nà écouter. "), set("Un épisode\nà écouter.")}, {set("  "), cleared()}, {cleared(), cleared()},
		} {
			edit, err := TypeEdit{Description: c.in}.check()
			if err != nil || !reflect.DeepEqual(edit.Description, c.want) || edit.Accept || edit.Name != nil {
				t.Errorf("check = %+v, %v; want the description %+v alone", edit, err, c.want)
			}
		}
	})
	t.Run("a description of 201 characters or with a separator is refused", func(t *testing.T) {
		for _, description := range []string{strings.Repeat("é", MaxDescriptionLength+1), "Un épisode\u2028à écouter.", "Un épisode\x00"} {
			_, err := TypeEdit{Description: set(description), Status: ptrTo("active")}.check()
			wantRefused(t, err, "description", description)
		}
	})
	t.Run("an edit without member is refused", func(t *testing.T) {
		_, err := TypeEdit{}.check()
		wantRefused(t, err, "body")
	})
	t.Run("a malformed key is refused", func(t *testing.T) {
		for _, key := range []string{"Tip", "1podcast", "p", "tip-rapide", "", strings.Repeat("a", 32)} {
			wantRefused(t, checkTypeKey("type_key", key), "type_key")
		}
		for _, key := range []string{"tip", "tech_article", "p2", strings.Repeat("a", 31)} {
			if err := checkTypeKey("type_key", key); err != nil {
				t.Errorf("checkTypeKey(%q) = %v, want accepted", key, err)
			}
		}
	})
}

func TestTagForms(t *testing.T) {
	for _, c := range []struct{ in, want string }{
		{"Go Lang", "go-lang"},
		{"go", "go"},
		{"Électronique", "electronique"},
		{"machine_learning", "machine-learning"},
		{strings.Repeat("a", 45), strings.Repeat("a", 40)},
	} {
		t.Run("a name is normalised", func(t *testing.T) {
			if got, err := checkTagName(c.in); err != nil || got != c.want {
				t.Errorf("checkTagName(%q) = %q, %v; want %q", c.in, got, err, c.want)
			}
		})
	}
	for _, name := range []string{"c++", "cœur", "", "---", "  "} {
		t.Run("a name invalid once normalised is refused", func(t *testing.T) {
			if _, err := checkTagName(name); !errors.Is(err, ErrInvalidTag) || strings.Contains(err.Error(), "c++") {
				t.Errorf("checkTagName(%q) = %v, want ErrInvalidTag quoting nothing", name, err)
			}
		})
	}
	t.Run("a target below 1 is refused", func(t *testing.T) {
		for _, id := range []int64{0, -1} {
			wantRefused(t, checkMergeTarget(id), "target_id")
		}
	})
}
