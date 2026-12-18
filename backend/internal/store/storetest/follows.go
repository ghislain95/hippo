package storetest

import (
	"cmp"
	"context"
	"encoding/json"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// The states of a follow that only the edition writes (news-follow, tasks 4.7): its quiet mornings,
// its stop by itself, and the link of a next step. Until the edition writes them, and for the
// scenarios that start from them, they are written here by SQL, for one user.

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

// AddStep appends to the thread of the follow id of userID a step dated date, a copy of story, as an
// edition does (news-follow design D10), and makes it the last.
func AddStep(t testing.TB, path, userID, id, date string, story store.EditionStory) {
	t.Helper()
	body := stepBody(t, story)
	if ExecWithoutSequence(t, path, `INSERT INTO follow_steps (user_id, follow_seq, date, body)
		SELECT user_id, seq, ?, ? FROM follows WHERE user_id = ? AND id = ?`, date, body, userID, id) != 1 {
		t.Fatal("add step: no such follow")
	}
	title := cmp.Or(story.Title, story.Articles[0].Title)
	if ExecWithoutSequence(t, path, `UPDATE follows SET title = ?, last_step_date = ?, steps = steps + 1, quiet_mornings = 0
		WHERE user_id = ? AND id = ?`, title, date, userID, id) != 1 {
		t.Fatal("add step: no such follow")
	}
}

// stepBody is the body of follow_steps for story, in the form of the migration 00027 and
// store.encodeStep (ADR-0048).
func stepBody(t testing.TB, story store.EditionStory) string {
	t.Helper()
	type sentence struct {
		Text    string `json:"text"`
		Kind    string `json:"kind"`
		Sources []int  `json:"sources"`
	}
	type article struct {
		Media       string    `json:"media"`
		Title       string    `json:"title"`
		URL         string    `json:"url"`
		PublishedAt time.Time `json:"published_at"`
		LinkOnly    bool      `json:"link_only"`
	}
	body := struct {
		Title      string     `json:"title"`
		Section    string     `json:"section"`
		Importance string     `json:"importance"`
		Topic      string     `json:"topic"`
		TopicName  string     `json:"topic_name"`
		Sentences  []sentence `json:"sentences"`
		Articles   []article  `json:"articles"`
	}{
		Title: story.Title, Section: story.Section, Importance: story.Importance, Topic: story.Topic, TopicName: story.TopicName,
		Sentences: []sentence{}, Articles: []article{},
	}
	for _, s := range story.Sentences {
		body.Sentences = append(body.Sentences, sentence{Text: s.Text, Kind: cmp.Or(s.Kind, store.SentenceFact), Sources: s.Sources})
	}
	for _, a := range story.Articles {
		body.Articles = append(body.Articles, article{Media: a.Media, Title: a.Title, URL: a.URL, PublishedAt: a.PublishedAt.UTC(), LinkOnly: a.LinkOnly})
	}
	raw, err := json.Marshal(body)
	if err != nil {
		t.Fatalf("step body: %v", err)
	}
	return string(raw)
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
