package store_test

import (
	"context"
	"errors"
	"slices"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/store"
)

func TestSubjectsAndQuestion(t *testing.T) {
	t.Parallel()
	ctx, e := context.Background(), newResultsEnv(t)
	owner, other := e.users[0], e.users[1]
	question := "Quel dosage de vinaigre ?"
	write := func(userID string, subjects []string, question *string) string {
		t.Helper()
		id := e.extractedLink(t, userID)
		a := validTip(e.categoryID(t, userID, "Dev"))
		a.Subjects, a.WebQuestion = subjects, question
		if written := e.writeCall(t, userID, id, a); written.Settlement != store.SettledAnalyzed {
			t.Fatalf("WriteCallAnalysis = %+v, want analyzed", written)
		}
		return id
	}
	full, empty := write(owner, []string{"Vinaigre", "Douche"}, &question), write(owner, nil, nil)
	foreign := write(other, []string{"Secret"}, &question)

	if subjects, got, err := e.st.SubjectsAndQuestion(ctx, owner, full); err != nil ||
		!slices.Equal(subjects, []string{"Vinaigre", "Douche"}) || got == nil || *got != question {
		t.Errorf("SubjectsAndQuestion = %q, %v, %v; want both subjects in their order and the question", subjects, got, err)
	}
	if subjects, got, err := e.st.SubjectsAndQuestion(ctx, owner, empty); err != nil || len(subjects) != 0 || got != nil {
		t.Errorf("SubjectsAndQuestion = %q, %v, %v; want nothing", subjects, got, err)
	}
	// Another user's item is not found, with nothing of it (RG-90).
	if subjects, got, err := e.st.SubjectsAndQuestion(ctx, owner, foreign); !errors.Is(err, store.ErrNotFound) || len(subjects) != 0 || got != nil {
		t.Errorf("SubjectsAndQuestion of another user's item = %q, %v, %v; want ErrNotFound", subjects, got, err)
	}
}
