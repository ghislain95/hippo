package httpapi_test

import (
	"net/http"
	"testing"
)

// The tests of this file follow openspec/changes/reading-gestures/specs/item-gestures/spec.md,
// for the API: one subtest per scenario, named after it, grouped by requirement.

const itemGesturesPath = "/api/item-gestures"

// readItemGestures reads the swipe setting of « À lire » of the owner of token.
func (f fixture) readItemGestures(t *testing.T, token string) gestures {
	t.Helper()
	resp := f.get(t, itemGesturesPath, token)
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q, want no-store", got)
	}
	body, _ := wantBody[gestures](t, resp, "ItemGestures")
	return body
}

// putItemGestures sends body as the swipe setting of « À lire » of the owner of token.
func (f fixture) putItemGestures(t *testing.T, token, body string) *http.Response {
	t.Helper()
	return f.do(t, http.MethodPut, itemGesturesPath, token, "application/json", body)
}

// setItemGestures is putItemGestures for a setting answered 200, and returns it as answered.
func (f fixture) setItemGestures(t *testing.T, token, body string) gestures {
	t.Helper()
	resp := f.putItemGestures(t, token, body)
	if got := resp.Header.Get("Cache-Control"); got != "no-store" {
		t.Errorf("Cache-Control %q, want no-store", got)
	}
	answer, _ := wantBody[gestures](t, resp, "ItemGestures")
	return answer
}

func TestItemGestures(t *testing.T) {
	t.Parallel()
	t.Run("The swipe setting of « À lire » is read from the server", func(t *testing.T) {
		t.Run("A user who never chose gets the defaults of « À lire »", func(t *testing.T) {
			f := newFixture(t)
			resp := f.get(t, itemGesturesPath, testToken)
			if got := resp.Header.Get("Cache-Control"); got != "no-store" {
				t.Errorf("Cache-Control %q, want no-store", got)
			}
			if got, _ := wantBody[gestures](t, resp, "ItemGestures"); got != (gestures{Right: "read", Left: "pin"}) {
				t.Errorf("setting %+v, want the defaults read and pin", got)
			}
		})
	})

	t.Run("The swipe setting of « À lire » is changed whole", func(t *testing.T) {
		t.Run("A setting of « À lire » is changed then read again", func(t *testing.T) {
			f := newFixture(t)
			want := gestures{Right: "annotate", Left: "annotate"}
			if got := f.setItemGestures(t, testToken, `{"right":"annotate","left":"annotate"}`); got != want {
				t.Errorf("the change answers %+v, want %+v", got, want)
			}
			if got := f.readItemGestures(t, testToken); got != want {
				t.Errorf("the setting read again is %+v, want %+v", got, want)
			}
		})

		t.Run("A setting of « À lire » that breaks the contract is refused", func(t *testing.T) {
			f := newFixture(t)
			f.setItemGestures(t, testToken, `{"right":"correct","left":"none"}`)
			for _, body := range []string{
				`{"right":"read"}`, `{"right":"keep","left":"none"}`, `{"right":null,"left":"pin"}`, `{"right":"read","left":"pin","up":"none"}`,
			} {
				if problem := assertProblem(t, f.putItemGestures(t, testToken, body), http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("%s: problem %+v, want about:blank", body, problem)
				}
			}
			if got := f.readItemGestures(t, testToken); got != (gestures{Right: "correct", Left: "none"}) {
				t.Errorf("the setting is %+v, want it unchanged", got)
			}
		})

		t.Run("refuses a null, an empty or a doubled body too, and sent again answers the same", func(t *testing.T) {
			f := newFixture(t)
			for _, body := range []string{`null`, ``, `{"right":"read","right":"pin","left":"none"}`, `{"Right":"read","left":"pin"}`} {
				if problem := assertProblem(t, f.putItemGestures(t, testToken, body), http.StatusBadRequest); problem.Type != "about:blank" {
					t.Errorf("%s: problem %+v, want about:blank", body, problem)
				}
			}
			for range 2 {
				if got := f.setItemGestures(t, testToken, `{"right":"none","left":"correct"}`); got != (gestures{Right: "none", Left: "correct"}) {
					t.Errorf("the change answers %+v", got)
				}
			}
		})
	})

	t.Run("The swipe setting of « À lire » is apart from the setting of the edition", func(t *testing.T) {
		t.Run("Changing one setting leaves the other", func(t *testing.T) {
			f := newFixture(t)
			f.setItemGestures(t, testToken, `{"right":"pin","left":"none"}`)
			if got := f.readGestures(t, testToken); got != (gestures{Right: "read", Left: "dismiss"}) {
				t.Errorf("after « À lire » changed, the edition answers %+v, want its defaults", got)
			}
			f.setGestures(t, testToken, `{"right":"keep","left":"follow"}`)
			if got := f.readItemGestures(t, testToken); got != (gestures{Right: "pin", Left: "none"}) {
				t.Errorf("« À lire » answers %+v, want pin and none", got)
			}
			if got := f.readGestures(t, testToken); got != (gestures{Right: "keep", Left: "follow"}) {
				t.Errorf("the edition answers %+v, want keep and follow", got)
			}
		})
	})

	t.Run("The swipe setting of « À lire » of another user is out of reach", func(t *testing.T) {
		t.Run("Two users have their own setting of « À lire »", func(t *testing.T) {
			f := newFixture(t)
			f.setItemGestures(t, otherToken, `{"right":"correct","left":"annotate"}`)
			f.setItemGestures(t, testToken, `{"right":"none","left":"none"}`)
			if got := f.readItemGestures(t, testToken); got != (gestures{Right: "none", Left: "none"}) {
				t.Errorf("the first user reads %+v", got)
			}
			if got := f.readItemGestures(t, otherToken); got != (gestures{Right: "correct", Left: "annotate"}) {
				t.Errorf("the second user reads %+v, want their own setting unchanged", got)
			}
		})
	})
}
