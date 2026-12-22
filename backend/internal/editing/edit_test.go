package editing_test

import (
	"context"
	"errors"
	"log/slog"
	"slices"
	"strings"
	"testing"
	"time"
	_ "time/tzdata" // the Paris zone without the machine's time zone database

	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/editing"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

func paris(t *testing.T) *time.Location {
	t.Helper()
	loc, err := capture.LoadParis()
	if err != nil {
		t.Fatal(err)
	}
	return loc
}

func ptrTo[T any](v T) *T { return &v }

func TestNormalizeTags(t *testing.T) {
	t.Run("normalises, merges duplicates and keeps the first order", func(t *testing.T) {
		got, err := editing.NormalizeTags([]string{"Go", "Spring Boot", "spring_boot", " Éte ", "go"})
		if err != nil {
			t.Fatal(err)
		}
		if want := []string{"go", "spring-boot", "ete"}; !slices.Equal(got, want) {
			t.Errorf("NormalizeTags = %v, want %v", got, want)
		}
	})

	t.Run("an empty list removes every tag", func(t *testing.T) {
		got, err := editing.NormalizeTags([]string{})
		if err != nil || got == nil || len(got) != 0 {
			t.Errorf("NormalizeTags([]) = %v, %v; want an empty list", got, err)
		}
	})

	t.Run("a name that stays invalid or empty is refused", func(t *testing.T) {
		for _, name := range []string{"c++", "  ", "", "---", "a/b", "日本"} {
			if _, err := editing.NormalizeTags([]string{"go", name}); !errors.Is(err, editing.ErrInvalidTag) {
				t.Errorf("%q: err = %v, want ErrInvalidTag", name, err)
			}
		}
	})

	t.Run("more than five distinct tags are refused, five written twice are not", func(t *testing.T) {
		if _, err := editing.NormalizeTags([]string{"a", "b", "c", "d", "e", "f"}); !errors.Is(err, editing.ErrTooManyTags) {
			t.Errorf("six tags: err = %v, want ErrTooManyTags", err)
		}
		got, err := editing.NormalizeTags([]string{"a", "b", "c", "d", "e", "A", "B"})
		if err != nil || len(got) != editing.MaxManualTags {
			t.Errorf("five tags written twice = %v, %v; want five tags", got, err)
		}
	})

	t.Run("a name is cut to 40 characters", func(t *testing.T) {
		got, err := editing.NormalizeTags([]string{strings.Repeat("a", 45)})
		if err != nil || len(got) != 1 || len(got[0]) != 40 {
			t.Errorf("NormalizeTags = %v, %v; want one tag of 40 characters", got, err)
		}
	})
}

func TestProvisionalTitle(t *testing.T) {
	loc := paris(t)
	created := time.Date(2026, 10, 27, 23, 30, 0, 0, time.UTC) // 28 October in Paris
	cases := []struct {
		name, kind string
		note       *string
		want       string
		ok         bool
	}{
		{"a note takes its first line", "note", ptrTo("\n Idées cadeaux \n- livre"), "Idées cadeaux", true},
		{"an image takes its note", "image", ptrTo("Tarte\naux pommes"), "Tarte", true},
		{"an image without note takes its capture day in Paris", "image", nil, "Image du 28 octobre 2026", true},
		{"a link keeps its title", "link", ptrTo("Lire ce soir"), "", false},
		{"a note without text keeps its title", "note", nil, "", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			got, ok := editing.ProvisionalTitle(c.kind, c.note, created, loc)
			if got != c.want || ok != c.ok {
				t.Errorf("ProvisionalTitle = %q, %v; want %q, %v", got, ok, c.want, c.ok)
			}
		})
	}
}

// env is the editing service over a real store (docs/dev/testing.md).
type env struct {
	svc   *editing.Service
	st    *store.Store
	path  string
	user  string
	logs  *strings.Builder
	paris *time.Location
}

func newEnv(t *testing.T) env {
	t.Helper()
	st, path := storetest.OpenWithPath(t)
	user, err := st.CreateUser(context.Background(), "owner", "hash")
	if err != nil {
		t.Fatal(err)
	}
	logs := &strings.Builder{}
	loc := paris(t)
	logger := slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug}))
	return env{svc: editing.NewService(st, loc, logger), st: st, path: path, user: user, logs: logs, paris: loc}
}

func (e env) capture(t *testing.T, in store.NewItem) store.Item {
	t.Helper()
	item, _, err := e.st.CaptureItem(context.Background(), e.user, in, nil)
	if err != nil {
		t.Fatal(err)
	}
	return item
}

func linkItem() store.NewItem {
	url := "https://example.com/a"
	return store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &url, NormalizedURL: &url}
}

func noteItem(text string) store.NewItem {
	return store.NewItem{Kind: "note", Source: "share", Status: "queued", Title: text, UserNote: &text}
}

func set(value string) store.Change[string] { return store.Change[string]{Set: true, Value: &value} }

func TestEdit(t *testing.T) {
	ctx := context.Background()

	t.Run("an empty patch is a validation error", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		var validation *editing.ValidationError
		if _, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{}); !errors.As(err, &validation) {
			t.Errorf("err = %v, want a ValidationError", err)
		}
	})

	t.Run("a malformed content type key is a validation error", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		for _, key := range []string{"Not A Key", "a", "1abc", strings.Repeat("a", 32)} {
			var validation *editing.ValidationError
			_, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{ContentType: &key})
			if !errors.As(err, &validation) || validation.Field != "content_type" {
				t.Errorf("%q: err = %v, want a ValidationError of content_type", key, err)
			}
		}
	})

	t.Run("more than 50 other categories are a validation error, before the store", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		var validation *editing.ValidationError
		ids := slices.Repeat([]int64{999999}, 51) // an unknown one: the store would refuse it
		_, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{SecondaryCategoryIDs: &ids})
		if !errors.As(err, &validation) || validation.Field != "secondary_category_ids" {
			t.Errorf("err = %v, want a ValidationError of secondary_category_ids", err)
		}
		ids = ids[:50]
		if _, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{SecondaryCategoryIDs: &ids}); !errors.Is(err, store.ErrUnknownCategory) {
			t.Errorf("50 ids: err = %v, want the store to answer", err)
		}
	})

	t.Run("another category whose id is below 1 is a validation error, before the store", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		for _, id := range []int64{0, -1} {
			var validation *editing.ValidationError
			// The unknown one before it: the store would refuse it first.
			_, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{SecondaryCategoryIDs: &[]int64{999999, id}})
			if !errors.As(err, &validation) || validation.Field != "secondary_category_ids" {
				t.Errorf("id %d: err = %v, want a ValidationError of secondary_category_ids", id, err)
			}
		}
	})

	t.Run("annotations and note are trimmed, blank clears them", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		got, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{
			Annotations: set("  à relire\n avant  "), UserNote: set("  pour le projet X \n"),
		})
		if err != nil {
			t.Fatal(err)
		}
		if got.Annotations == nil || *got.Annotations != "à relire\n avant" || got.UserNote == nil || *got.UserNote != "pour le projet X" {
			t.Errorf("annotations %v, note %v; want both trimmed", got.Annotations, got.UserNote)
		}
		got, err = e.svc.Edit(ctx, e.user, item.ID, editing.Patch{Annotations: set(" \n "), UserNote: set("\t")})
		if err != nil {
			t.Fatal(err)
		}
		if got.Annotations != nil || got.UserNote != nil {
			t.Errorf("annotations %v, note %v; want both cleared", got.Annotations, got.UserNote)
		}
	})

	t.Run("the text of a note cannot be emptied", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, noteItem("Courses"))
		for _, note := range []store.Change[string]{set("  "), {Set: true}} {
			if _, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{UserNote: note}); !errors.Is(err, editing.ErrEmptyNote) {
				t.Errorf("err = %v, want ErrEmptyNote", err)
			}
		}
	})

	t.Run("the title of a note not analysed yet follows its text", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, noteItem("Courses"))
		got, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{UserNote: set("Idées cadeaux\n- livre")})
		if err != nil || got.Title != "Idées cadeaux" {
			t.Errorf("title = %q, %v; want Idées cadeaux", got.Title, err)
		}
	})

	t.Run("tags are normalised before the store and refused before it", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		got, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{Tags: &[]string{"Go", "Spring Boot", "spring_boot"}})
		if err != nil || len(got.TagIDs) != 2 {
			t.Fatalf("tags = %v, %v; want two", got.TagIDs, err)
		}
		names := storetest.TagIDs(t, e.path, e.user)
		if names["go"] == 0 || names["spring-boot"] == 0 {
			t.Errorf("tags of the user = %v, want go and spring-boot", names)
		}
		if _, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{Tags: &[]string{"c++"}}); !errors.Is(err, editing.ErrInvalidTag) {
			t.Errorf("err = %v, want ErrInvalidTag", err)
		}
	})

	t.Run("logs the item and the member names, never their values", func(t *testing.T) {
		e := newEnv(t)
		item := e.capture(t, linkItem())
		if _, err := e.svc.Edit(ctx, e.user, item.ID, editing.Patch{
			Annotations: set("zanzibar-annot"), UserNote: set("zanzibar-note"), Tags: &[]string{"zanzibar-tag"},
		}); err != nil {
			t.Fatal(err)
		}
		logs := e.logs.String()
		if strings.Contains(logs, "zanzibar") {
			t.Errorf("logs hold a value of the edit:\n%s", logs)
		}
		if !strings.Contains(logs, `"msg":"edit item"`) || !strings.Contains(logs, item.ID) || !strings.Contains(logs, "annotations") {
			t.Errorf("logs have no edit line with the item and the members:\n%s", logs)
		}
	})
}
