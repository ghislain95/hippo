package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The completion of a review, POST /api/review/done: see review_test.go.

// done sends POST /api/review/done with a JSON body for the owner of token.
func (f fixture) done(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPost, "/api/review/done", token, "application/json", body)
}

// doneBody is the body of a completion with date, as the client sends a date of the server back.
func doneBody(date time.Time) string {
	return fmt.Sprintf(`{"reviewed_until": %q}`, date.Format(time.RFC3339Nano))
}

// completed completes the owner's review with a body and returns the stored date of its 200.
func (f fixture) completed(t *testing.T, body string) time.Time {
	t.Helper()
	return f.completedAs(t, testToken, body)
}

// completedAs is completed for the owner of token. The completion has no name, as from an app of
// before the hundreds: its hundred is always null (hundredth-item).
func (f fixture) completedAs(t *testing.T, token, body string) time.Time {
	t.Helper()
	stored, hundred := f.doneOK(t, token, body)
	if hundred != "null" {
		t.Errorf("a completion without a name is answered the hundred %s, want null", hundred)
	}
	return stored
}

// doneOK completes the review of the owner of token with body, under each of names, and returns
// the two members of its 200: the stored date, and the hundred as written, "null" for none.
func (f fixture) doneOK(t *testing.T, token, body string, names ...string) (lastReviewAt time.Time, hundred string) {
	t.Helper()
	status, raw, err := f.sendDone(token, body, names...)
	if err != nil {
		t.Fatalf("POST /api/review/done: %v", err)
	}
	return doneAnswer(t, status, raw)
}

// doneAnswer reads a 200 ReviewDone of the contract, of two members.
func doneAnswer(t *testing.T, status int, raw []byte) (lastReviewAt time.Time, hundred string) {
	t.Helper()
	var members map[string]json.RawMessage
	if status != http.StatusOK || json.Unmarshal(raw, &members) != nil || len(members) != 2 ||
		json.Unmarshal(members["last_review_at"], &lastReviewAt) != nil || lastReviewAt.IsZero() {
		t.Fatalf("POST /api/review/done: status %d, body %s; want 200 with last_review_at and hundred", status, raw)
	}
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, "ReviewDone").Validate(instance); err != nil {
		t.Errorf("body does not match the ReviewDone schema: %v\n%s", err, raw)
	}
	return lastReviewAt, string(members["hundred"])
}

// sendDone sends POST /api/review/done with a JSON body for the owner of token, with a header
// Completion-Id for each of names, and returns the status and the body of the answer. It fails no
// test itself, so that a goroutine may call it.
func (f fixture) sendDone(token, body string, names ...string) (int, []byte, error) {
	req, err := http.NewRequestWithContext(context.Background(), http.MethodPost, f.server.URL+"/api/review/done", strings.NewReader(body))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")
	for _, name := range names {
		req.Header.Add("Completion-Id", name)
	}
	resp, err := f.server.Client().Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer func() { _ = resp.Body.Close() }() // read whole below
	raw, err := io.ReadAll(resp.Body)
	return resp.StatusCode, raw, err
}

// wantCompleted completes the owner's review with date and checks the stored date.
func (f fixture) wantCompleted(t *testing.T, date, want time.Time) {
	t.Helper()
	if got := f.completed(t, doneBody(date)); !got.Equal(want) {
		t.Errorf("completed with %v: last_review_at = %v, want %v", date, got, want)
	}
}

// answeredNow analyses a new link of the owner now, through the route, the real pass and the fake
// AI service.
func (f fixture) answeredNow(t *testing.T, name string) string {
	t.Helper()
	id := f.extracted(t, name)
	f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
	_, item := capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
	assertMembers(t, item, map[string]any{"status": "analyzed"})
	return id
}

func TestCompleteReview(t *testing.T) {
	t.Parallel()
	t.Run("A private item with a result is reviewed like the others", func(t *testing.T) {
		t.Run("The review sends nothing to the AI", func(t *testing.T) {
			f := newAnalysisFixture(t)
			private, public := f.analysedNowAt(t, dec3(2, 0, 0, 0)), f.analysedNowAt(t, dec3(2, 1, 0, 0))
			f.private(t, private, true)
			f.clock.Set(dec3(8, 0, 0, 0))
			r := f.review(t, testToken)
			wantIDs(t, "items", keys(r.Items), public, private)
			f.completed(t, doneBody(*r.ReviewedUntil))
			if f.ai.Calls() != 0 || f.ai.Messages() != 0 {
				t.Errorf("%d batch calls, %d messages; want no request", f.ai.Calls(), f.ai.Messages())
			}
		})
	})

	t.Run("Completing the review records the date seen", func(t *testing.T) {
		t.Run("Completing the review records reviewed_until", func(t *testing.T) {
			f := newFixture(t)
			f.analysedNowAt(t, dec3(2, 0, 0, 7))
			f.clock.Set(dec3(8, 0, 0, 0))
			until := f.review(t, testToken).ReviewedUntil
			f.wantCompleted(t, *until, dec3(2, 0, 0, 7))
			r := f.review(t, testToken)
			wantIDs(t, "items", keys(r.Items))
			wantDate(t, "last_review_at", r.LastReviewAt, until)
		})

		t.Run("An item analysed during the review comes back", func(t *testing.T) {
			f := newFixture(t)
			f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.clock.Set(dec3(8, 0, 0, 0))
			until := f.review(t, testToken).ReviewedUntil
			meanwhile := f.analysedNowAt(t, dec3(8, 1, 0, 0))
			f.clock.Set(dec3(8, 2, 0, 0))
			f.completed(t, doneBody(*until))
			wantIDs(t, "items", keys(f.review(t, testToken).Items), meanwhile)
		})

		t.Run("An item analysed in the same millisecond as the last one seen comes back", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.clock.Set(dec3(10, 0, 0, 0))
			f.answeredNow(t, "a")
			until := f.review(t, testToken).ReviewedUntil
			second := f.answeredNow(t, "b")
			f.wantCompleted(t, *until, dec3(10, 0, 0, 0))
			wantIDs(t, "items", keys(f.review(t, testToken).Items), second)
		})

		t.Run("An item analysed after the clock went back during the review comes back", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.clock.Set(dec3(10, 0, 5, 0))
			f.answeredNow(t, "a")
			until := f.review(t, testToken).ReviewedUntil
			f.clock.Set(dec3(10, 0, 2, 0))
			after := f.answeredNow(t, "b")
			f.clock.Set(dec3(10, 0, 4, 0))
			f.completed(t, doneBody(*until))
			row(t, f.review(t, testToken).Items, after)
		})

		t.Run("An item analysed after the clock went back past the last review is shown", func(t *testing.T) {
			f := newAnalysisFixture(t)
			f.clock.Set(dec3(10, 0, 5, 0))
			f.wantCompleted(t, dec3(10, 0, 5, 0), dec3(10, 0, 5, 0))
			f.clock.Set(dec3(10, 0, 2, 0))
			id := f.answeredNow(t, "a")
			wantIDs(t, "items", keys(f.review(t, testToken).Items), id)
		})

		t.Run("A date with an offset and microseconds is stored in UTC milliseconds", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec3(12, 0, 0, 0))
			got := f.completed(t, `{"reviewed_until": "2026-12-03T03:00:00.1239+01:00"}`)
			if got.Format(time.RFC3339Nano) != "2026-12-03T02:00:00.123Z" {
				t.Errorf("last_review_at = %s, want 2026-12-03T02:00:00.123Z", got.Format(time.RFC3339Nano))
			}
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, &got)
		})

		t.Run("Completing changes no item and no proposal", func(t *testing.T) {
			f := newFixture(t)
			f.proposal(t, f.userID, f.extracted(t, "a"), "wine", "Vins")
			_, token := f.fullSync(t)
			f.clock.Advance(time.Minute)
			f.completed(t, doneBody(*f.review(t, testToken).ReviewedUntil))
			p := f.syncOK(t, testToken, params("sync_token", token, "limit", "100"))
			if got := p.entries(); len(got) != 0 || p.NextCursor != nil {
				t.Errorf("the sync answers %v, want no row", got)
			}
		})

		t.Run("Completing records nothing for another user", func(t *testing.T) {
			f := newFixture(t)
			theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs"))
			f.proposal(t, f.otherID, theirs, "wine", "Vins")
			f.clock.Advance(time.Minute)
			f.completed(t, doneBody(f.clock.Now()))
			r := f.review(t, otherToken)
			wantDate(t, "the other user's last_review_at", r.LastReviewAt, nil)
			wantIDs(t, "the other user's items", keys(r.Items), theirs)
		})

		t.Run("The review date survives a restart", func(t *testing.T) {
			f := newFixture(t)
			stored := f.completed(t, doneBody(f.clock.Now().Add(-time.Hour)))
			f = f.restart(t)
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, &stored)
		})
	})

	t.Run("The review date never goes back nor passes the server's clock", func(t *testing.T) {
		t.Run("An older date changes nothing", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec3(8, 0, 0, 0))
			f.wantCompleted(t, dec3(3, 0, 0, 0), dec3(3, 0, 0, 0))
			f.wantCompleted(t, dec3(2, 0, 0, 0), dec3(3, 0, 0, 0))
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, ptrTo(dec3(3, 0, 0, 0)))
		})

		t.Run("The same date sent again changes nothing", func(t *testing.T) {
			f := newFixture(t)
			f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.clock.Set(dec3(8, 0, 0, 0))
			until := f.review(t, testToken).ReviewedUntil
			f.wantCompleted(t, *until, dec3(2, 0, 0, 0))
			id := f.analysedNowAt(t, dec3(9, 0, 0, 0))
			f.clock.Set(dec3(9, 30, 0, 0))
			f.wantCompleted(t, *until, dec3(2, 0, 0, 0))
			wantIDs(t, "items", keys(f.review(t, testToken).Items), id)
		})

		t.Run("A date in the future is recorded as the server's time", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec3(8, 0, 0, 0))
			f.wantCompleted(t, time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC), dec3(8, 0, 0, 0))
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, ptrTo(dec3(8, 0, 0, 0)))
		})

		t.Run("A date in the future sent again moves to the server's time", func(t *testing.T) {
			f := newFixture(t)
			future := time.Date(2030, 1, 1, 0, 0, 0, 0, time.UTC)
			f.clock.Set(dec3(8, 0, 0, 0))
			f.wantCompleted(t, future, dec3(8, 0, 0, 0))
			f.clock.Set(dec3(9, 0, 0, 0))
			f.wantCompleted(t, future, dec3(9, 0, 0, 0))
		})

		t.Run("A clock set back does not move the review date back", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec3(10, 0, 5, 0))
			f.wantCompleted(t, dec3(10, 0, 5, 0), dec3(10, 0, 5, 0))
			f.clock.Set(dec3(10, 0, 2, 0))
			f.wantCompleted(t, dec3(10, 0, 5, 0), dec3(10, 0, 5, 0))
		})

		t.Run("Two completions at once keep the later date", func(t *testing.T) {
			f := newFixture(t)
			f.clock.Set(dec3(12, 0, 0, 0))
			dates := []time.Time{dec3(3, 0, 0, 0), dec3(2, 0, 0, 0)}
			statuses := make([]int, len(dates))
			var wg sync.WaitGroup
			for i, date := range dates {
				wg.Add(1)
				go func() {
					defer wg.Done()
					statuses[i], _, _ = f.sendDone(testToken, doneBody(date)) // an error leaves no status
				}()
			}
			wg.Wait()
			if statuses[0] != http.StatusOK || statuses[1] != http.StatusOK {
				t.Errorf("statuses = %v, want 200 twice", statuses)
			}
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, &dates[0])
		})
	})

	t.Run("A completion outside the contract is refused", func(t *testing.T) {
		for _, c := range []struct {
			scenario string
			bodies   []string
		}{
			{"An empty object is refused", []string{`{}`}},
			{"A null date is refused", []string{`{"reviewed_until": null}`}},
			{"An empty body is refused", []string{``}},
			{"An undeclared member is refused", []string{`{"reviewed_until": "2026-10-27T09:00:00Z", "items": []}`}},
			{"An unreadable date is refused", []string{`{"reviewed_until": "garbage"}`, `{"reviewed_until": 1764720000}`}},
			{"The zero date is refused", []string{`{"reviewed_until": "0001-01-01T00:00:00Z"}`, `{"reviewed_until": "0001-01-01T00:00:00.0005Z"}`}},
			{"A date before year 1 in UTC is refused", []string{`{"reviewed_until": "0000-01-01T00:00:00+23:59"}`}},
			{"A date after year 9999 in UTC is refused", []string{`{"reviewed_until": "9999-12-31T23:59:59-23:59"}`}},
			// Beyond the scenarios: the other bodies that are not one object with the date alone.
			{"a body that is not one object with the date alone is refused", []string{
				`null`, `[]`, `"2026-10-27T09:00:00Z"`, `{"reviewed_until": "2026-10-27T09:00:00Z"} {}`,
				`{"Reviewed_Until": null}`, `{"reviewed_until": "2026-10-27T09:00:00Z", "reviewed_until": null}`,
			}},
		} {
			t.Run(c.scenario, func(t *testing.T) {
				f := newFixture(t)
				for _, body := range c.bodies {
					wantBadRequest(t, f.done(t, testToken, body))
				}
				wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, nil)
				for _, p := range f.syncPages(t, testToken, "limit=100") {
					wantNullDate(t, p.raw)
				}
			})
		}

		t.Run("A name that is no ULID is refused", func(t *testing.T) {
			f := newFixture(t)
			storetest.AddFiledItems(t, f.dbPath, f.userID, 100)
			body, name := doneBody(f.clock.Now()), completionName()
			for what, names := range map[string][]string{
				"garbage": {"garbage"}, "an empty name": {""}, "two names": {name, completionName()},
				// Beyond the scenario: the same name twice, and forms the contract does not have.
				"the same name twice": {name, name}, "two names in one header": {name + ", " + completionName()}, "a lower-case name": {strings.ToLower(name)},
			} {
				status, raw, err := f.sendDone(testToken, body, names...)
				var problem httpapi.Problem
				if err != nil || status != http.StatusBadRequest || json.Unmarshal(raw, &problem) != nil || problem.Type != blankType {
					t.Errorf("%s: status %d, body %s (%v); want 400 about:blank", what, status, raw, err)
				}
			}
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, nil)
			if got := storetest.CelebratedHundred(t, f.dbPath, f.userID); got != "" {
				t.Errorf("celebrated_hundred = %q, want nothing recorded", got)
			}
			if _, hundred := f.doneOK(t, testToken, body, name); hundred != "100" {
				t.Errorf("hundred = %s, want 100", hundred)
			}
		})
	})

	t.Run("The review needs the token and logs no content", func(t *testing.T) {
		t.Run("The review is refused without a valid token", func(t *testing.T) {
			f := newFixture(t)
			body := doneBody(f.clock.Now())
			for _, token := range []string{"", "wrong-token-0123456789abcdef0123"} {
				assertProblem(t, f.get(t, "/api/review", token), http.StatusUnauthorized)
				assertProblem(t, f.done(t, token, body), http.StatusUnauthorized)
			}
			wantDate(t, "last_review_at", f.review(t, testToken).LastReviewAt, nil)
		})

		t.Run("The review logs no content", func(t *testing.T) {
			f := newFixture(t)
			id := f.extracted(t, "a")
			f.proposal(t, f.userID, id, "wine", "Pâtisserie")
			storetest.SetTitle(t, f.dbPath, f.userID, id, "Tarte tatin")
			f.clock.Advance(time.Minute)
			r := f.review(t, testToken)
			assertMembers(t, r.Items[0], map[string]any{"title": "Tarte tatin"})
			assertMembers(t, r.ProposedCategories[0], map[string]any{"name": "Pâtisserie"})
			f.completed(t, doneBody(*r.ReviewedUntil))
			wantBadRequest(t, f.done(t, testToken, `{"reviewed_until": "garbage"}`))
			logs := f.logs.String()
			for _, marker := range []string{"Tarte tatin", "Pâtisserie", "Raison de", "garbage", "reviewed_until", r.ReviewedUntil.Format(time.DateTime)} {
				if strings.Contains(logs, marker) {
					t.Errorf("the logs hold %q", marker)
				}
			}
			for _, route := range []string{"GET /api/review", "POST /api/review/done"} {
				if !strings.Contains(logs, `"route":"`+route+`"`) {
					t.Errorf("no request line of %s: the test would prove nothing\n%s", route, logs)
				}
			}
		})
	})
}

// wantNullDate checks that the answer raw carries a null last_review_at, never an unset one.
func wantNullDate(t *testing.T, raw []byte) {
	t.Helper()
	var members map[string]json.RawMessage
	if err := json.Unmarshal(raw, &members); err != nil {
		t.Fatal(err)
	}
	if string(members["last_review_at"]) != "null" {
		t.Errorf("last_review_at = %s, want null", members["last_review_at"])
	}
}
