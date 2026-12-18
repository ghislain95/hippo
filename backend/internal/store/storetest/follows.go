package storetest

import (
	"context"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The states of a follow that only the edition writes (news-follow design D10, D11): its quiet
// mornings, its stop by itself, and the link of a next step. For the scenarios that start from them,
// they are written here by SQL, for one user; a whole next step goes through the store (AddStep).

// SetQuietMornings gives the follow id of userID n quiet mornings.
func SetQuietMornings(t testing.TB, path, userID, id string, n int) {
	t.Helper()
	if ExecWithoutSequence(t, path, `UPDATE follows SET quiet_mornings = ? WHERE user_id = ? AND id = ?`, n, userID, id) != 1 {
		t.Fatal("set quiet mornings: no such follow")
	}
}

// StopQuietly stops the follow id of userID by itself at at, after 14 quiet mornings (RG-128).
func StopQuietly(t testing.TB, path, userID, id string, at time.Time) {
	t.Helper()
	if ExecWithoutSequence(t, path,
		`UPDATE follows SET quiet_mornings = 14, stopped_at = ?, stopped_by = 'quiet' WHERE user_id = ? AND id = ?`,
		at.UTC().Format(store.TimeLayout), userID, id) != 1 {
		t.Fatal("stop quietly: no such follow")
	}
}

// LinkStep makes the event at position in section of the edition of date of userID a next step of
// the follow id: the link an edition writes (news-follow design D11).
func LinkStep(t testing.TB, path, userID, date, section string, position int, id string) {
	t.Helper()
	if ExecWithoutSequence(t, path,
		`INSERT INTO edition_story_follows (story_id, user_id, follow_seq)
		 SELECT s.id, s.user_id, f.seq FROM edition_stories s
		 JOIN editions e ON e.id = s.edition_id AND e.user_id = s.user_id
		 JOIN follows f ON f.user_id = s.user_id AND f.id = ?
		 WHERE s.user_id = ? AND e.date = ? AND s.section = ? AND s.position = ?`,
		id, userID, date, section, position) != 1 {
		t.Fatal("link step: no such event or follow")
	}
}

// AddStep makes the story a next step of the follow id of userID, in an edition of date that holds it
// alone, saved by the store as the morning edition saves a next step (news-follow design D10): the
// step is copied to the thread, and the follow takes its title, its day and no quiet morning. date
// must have no edition yet.
func AddStep(t testing.TB, st *store.Store, path, userID, id, date string, story store.EditionStory) {
	t.Helper()
	day, err := time.Parse(time.DateOnly, date)
	if err != nil {
		t.Fatalf("add step: %v", err)
	}
	story.Follow = FollowSeq(t, path, userID, id)
	madeAt := day.Add(4 * time.Hour) // 05:00 in Paris, in winter
	if _, err := st.SaveEdition(context.Background(), userID, store.Edition{Date: date, MadeAt: madeAt, Stories: []store.EditionStory{story}}); err != nil {
		t.Fatalf("add step: %v", err)
	}
}

// FollowSeq is the seq of the follow id of userID, which must exist.
func FollowSeq(t testing.TB, path, userID, id string) int64 {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var seq int64
	if err := db.QueryRowContext(context.Background(), `SELECT seq FROM follows WHERE user_id = ? AND id = ?`, userID, id).Scan(&seq); err != nil {
		t.Fatalf("no follow %s: %v", id, err)
	}
	return seq
}

// StepLinks is how many events of the editions of userID are next steps, read read-only.
func StepLinks(t testing.TB, path, userID string) int {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	var n int
	if err := db.QueryRowContext(context.Background(), `SELECT count(*) FROM edition_story_follows WHERE user_id = ?`, userID).Scan(&n); err != nil {
		t.Fatalf("count the next steps: %v", err)
	}
	return n
}

// Follows reads, read-only, the follows of userID in the database at path: the number of steps of
// the thread of each, by its id. It reads a backup copy as well as the database.
func Follows(t testing.TB, path, userID string) map[string]int {
	t.Helper()
	db := openForRead(t, path)
	defer func() { _ = db.Close() }() // read-only: nothing to flush
	rows, err := db.QueryContext(context.Background(),
		`SELECT f.id, (SELECT count(*) FROM follow_steps s WHERE s.follow_seq = f.seq AND s.user_id = f.user_id)
		 FROM follows f WHERE f.user_id = ?`, userID)
	if err != nil {
		t.Fatalf("read follows: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only
	follows := map[string]int{}
	for rows.Next() {
		var (
			id    string
			steps int
		)
		if err := rows.Scan(&id, &steps); err != nil {
			t.Fatalf("read follows: %v", err)
		}
		follows[id] = steps
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read follows: %v", err)
	}
	return follows
}
