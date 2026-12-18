package httpapi_test

import (
	"net/http"
	"testing"
)

// The tests of this file follow openspec/changes/edition-redesign/specs/edition-gestures/spec.md,
// for the API: one subtest per scenario, named after it, grouped by requirement.

const gesturesPath = "/api/news/gestures"

// gestures is the swipe setting as the client reads it.
type gestures struct {
	Right string `json:"right"`
	Left  string `json:"left"`
}

// readGestures reads the swipe setting of the owner of token.
func (f fixture) readGestures(t *testing.T, token string) gestures {
	t.Helper()
	resp := f.get(t, gesturesPath, token)
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q, want no-store", got)
	}
	body, _ := wantBody[gestures](t, resp, "EditionGestures")
	return body
}

// putGestures sends body as the swipe setting of the owner of token.
func (f fixture) putGestures(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPut, gesturesPath, token, "application/json", body)
}

// setGestures is putGestures for a setting answered 200, and returns it as answered.
func (f fixture) setGestures(t *testing.T, token, body string) gestures {
	t.Helper()
	resp := f.putGestures(t, token, body)
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q, want no-store", got)
	}
	answer, _ := wantBody[gestures](t, resp, "EditionGestures")
	return answer
}

func TestEditionGestures(t *testing.T) {
	t.Parallel()
	t.Run("The swipe setting is read from the server", func(t *testing.T) {
		t.Run("A user who never chose gets the defaults", func(t *testing.T) {
			f := newFixture(t)
			resp := f.get(t, gesturesPath, testToken)
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			if got, _ := wantBody[gestures](t, resp, "EditionGestures"); got != (gestures{Right: "read", Left: "dismiss"}) {
				t.Errorf("setting %+v, want the defaults read and dismiss", got)
			}
		})
	})

	t.Run("The swipe setting is changed whole", func(t *testing.T) {
		t.Run("A setting is changed then read again", func(t *testing.T) {
			f := newFixture(t)
			want := gestures{Right: "keep", Left: "none"}
			if got := f.setGestures(t, testToken, `{"right":"keep","left":"none"}`); got != want {
				t.Errorf("the change answers %+v, want %+v", got, want)
			}
			if got := f.readGestures(t, testToken); got != want {
				t.Errorf("the setting read again is %+v, want %+v", got, want)
			}
		})

		t.Run("A setting that breaks the contract is refused", func(t *testing.T) {
			f := newFixture(t)
			f.setGestures(t, testToken, `{"right":"follow","left":"dismiss"}`)
			for _, body := range []string{
				`{"right":"read"}`, `{"right":"archive","left":"none"}`, `{"right":"read","left":"none","up":"keep"}`,
				`{"right":null,"left":"none"}`, `null`, ``,
			} {
				if problem := assertProblem(t, f.putGestures(t, testToken, body), http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("%s: problem %+v, want about:blank", body, problem)
				}
			}
			if got := f.readGestures(t, testToken); got != (gestures{Right: "follow", Left: "dismiss"}) {
				t.Errorf("the setting is %+v, want it unchanged", got)
			}
		})

		t.Run("the same action may be on both sides, and sent again answers the same", func(t *testing.T) {
			f := newFixture(t)
			for range 2 {
				if got := f.setGestures(t, testToken, `{"right":"follow","left":"follow"}`); got != (gestures{Right: "follow", Left: "follow"}) {
					t.Errorf("the change answers %+v", got)
				}
			}
		})
	})

	t.Run("The swipe setting of another user is out of reach", func(t *testing.T) {
		t.Run("Two users have their own setting", func(t *testing.T) {
			f := newFixture(t)
			f.setGestures(t, otherToken, `{"right":"keep","left":"follow"}`)
			f.setGestures(t, testToken, `{"right":"none","left":"none"}`)
			if got := f.readGestures(t, testToken); got != (gestures{Right: "none", Left: "none"}) {
				t.Errorf("the first user reads %+v", got)
			}
			if got := f.readGestures(t, otherToken); got != (gestures{Right: "keep", Left: "follow"}) {
				t.Errorf("the second user reads %+v, want their own setting unchanged", got)
			}
		})
	})
}
