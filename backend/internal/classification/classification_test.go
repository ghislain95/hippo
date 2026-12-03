package classification_test

import (
	"context"
	"errors"
	"log/slog"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// TestServiceLogs follows design D9 of manage-categories: the service logs ids and member names,
// never a name, a description nor a colour. The rules are tested by the scenarios of
// internal/httpapi.
func TestServiceLogs(t *testing.T) {
	ctx := context.Background()
	const marker = "zanzibar"
	st := storetest.Open(t)
	userID, err := st.CreateUser(ctx, "owner", "hash")
	if err != nil {
		t.Fatal(err)
	}
	logs := &strings.Builder{}
	svc := classification.NewService(st, slog.New(slog.NewJSONHandler(logs, &slog.HandlerOptions{Level: slog.LevelDebug})))

	text := marker
	created, err := svc.Create(ctx, userID, classification.Creation{Name: marker, Description: &text})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	renamed, color := marker+" encore", "#AABBCC"
	if _, err := svc.Edit(ctx, userID, created.ID, classification.Edit{
		Name: &renamed, Color: store.Change[string]{Set: true, Value: &color},
	}); err != nil {
		t.Fatalf("Edit: %v", err)
	}
	for range 2 { // the second, sent again, logs no info line
		if err := svc.Delete(ctx, userID, created.ID); err != nil {
			t.Fatalf("Delete: %v", err)
		}
	}
	if _, err := svc.Edit(ctx, userID, created.ID, classification.Edit{Name: &renamed}); !errors.Is(err, store.ErrNotFound) {
		t.Errorf("Edit of the deleted category: %v, want ErrNotFound", err)
	}
	if _, err := svc.Create(ctx, userID, classification.Creation{Name: marker + "\n" + marker}); err == nil || strings.Contains(err.Error(), marker) {
		t.Errorf("Create on two lines: %v, want a refusal that quotes nothing", err)
	}

	got := logs.String()
	for _, leak := range []string{marker, color} {
		if strings.Contains(got, leak) {
			t.Errorf("the logs hold %q:\n%s", leak, got)
		}
	}
	for _, want := range []string{
		`"level":"DEBUG","msg":"create category","category_id":`, `"level":"DEBUG","msg":"edit category","category_id":`,
		`"members":["name","color"]`, `"level":"INFO","msg":"delete category","category_id":`,
		`"level":"DEBUG","msg":"delete category: already deleted","category_id":`,
	} {
		if !strings.Contains(got, want) {
			t.Errorf("the logs do not hold %s:\n%s", want, got)
		}
	}
	if n := strings.Count(got, "\n"); n != 4 {
		t.Errorf("%d log lines, want 4: a refusal logs nothing here\n%s", n, got)
	}
}
