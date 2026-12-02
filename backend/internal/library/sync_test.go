package library_test

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/library"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The sync of the library (read-api design D11 to D13): token and cursor, their checks in
// order, the consistency of a cursor with its token, the default colour of a category.

// day is the retention of a sync token counted in days (ADR-0035).
const day = 24 * time.Hour

func (e *env) sync(t *testing.T, req library.SyncRequest) library.SyncResult {
	t.Helper()
	res, err := e.lib.Sync(context.Background(), e.user, req)
	if err != nil {
		t.Fatalf("Sync: %v", err)
	}
	return res
}

// syncAll follows the pages of a sync from req until its last page, and returns the item ids
// answered and the token of the last page.
func (e *env) syncAll(t *testing.T, req library.SyncRequest) (items []string, token string) {
	t.Helper()
	items = []string{}
	for range 100 {
		res := e.sync(t, req)
		for _, item := range res.Items {
			items = append(items, item.ID)
		}
		if res.NextCursor == nil {
			if res.Token == nil {
				t.Fatal("the last page has no token")
			}
			return items, *res.Token
		}
		if res.Token != nil {
			t.Error("a page before the last one carries a token")
		}
		req.Cursor = res.NextCursor
	}
	t.Fatal("more than 100 pages")
	return nil, ""
}

// sequence is the current value of the modification sequence.
func (e *env) sequence(t *testing.T) int64 {
	t.Helper()
	state, err := e.st.SyncState(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	return state.Sequence
}

func (e *env) epoch(t *testing.T) string {
	t.Helper()
	return storetest.DatabaseEpoch(t, e.path)
}

// forge writes a token or a cursor of the documented format: prefix, then base64url of body.
func forge(t *testing.T, prefix string, body any) string {
	t.Helper()
	data, err := json.Marshal(body)
	if err != nil {
		t.Fatal(err)
	}
	return prefix + base64.RawURLEncoding.EncodeToString(data)
}

func tokenOf(t *testing.T, epoch string, bound int64, at time.Time) string {
	t.Helper()
	return forge(t, "t1.", map[string]any{"e": epoch, "s": bound, "t": at.UnixMilli()})
}

func cursorOf(t *testing.T, epoch string, from, bound int64, at time.Time, full bool, pos []any) string {
	t.Helper()
	return forge(t, "s1.", map[string]any{"e": epoch, "f": from, "full": full, "s": bound, "t": at.UnixMilli(), "p": pos})
}

func ptrTo[T any](v T) *T { return &v }

func wantErr(t *testing.T, what string, err, want error) {
	t.Helper()
	if !errors.Is(err, want) {
		t.Errorf("%s: error = %v, want %v", what, err, want)
	}
}

func TestSyncTokenAndCursor(t *testing.T) {
	t.Run("a full sync follows its cursors to a token, an incremental sync answers what changed since", func(t *testing.T) {
		e := newEnv(t)
		a, b, c := e.item(t, "Un"), e.item(t, "Deux"), e.item(t, "Trois")
		items, token := e.syncAll(t, library.SyncRequest{Limit: ptrTo(5)})
		if !slices.Equal(items, []string{a, b, c}) {
			t.Errorf("full sync items = %v, want %v in modification order", items, []string{a, b, c})
		}
		d := e.item(t, "Quatre")
		if _, err := e.st.SetPrivate(context.Background(), e.user, a, true); err != nil {
			t.Fatal(err)
		}
		items, next := e.syncAll(t, library.SyncRequest{Token: &token, Limit: ptrTo(1)})
		if !slices.Equal(items, []string{d, a}) {
			t.Errorf("incremental items = %v, want %v", items, []string{d, a})
		}
		items, _ = e.syncAll(t, library.SyncRequest{Token: &next})
		if len(items) != 0 {
			t.Errorf("nothing changed, items = %v", items)
		}
	})

	t.Run("a token or cursor is opaque text without the user", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		e.item(t, "Deux")
		res := e.sync(t, library.SyncRequest{Limit: ptrTo(1)})
		_, token := e.syncAll(t, library.SyncRequest{})
		for _, value := range []string{*res.NextCursor, token} {
			if strings.Contains(value, e.user) {
				t.Errorf("%q holds the user id", value)
			}
		}
		if !strings.HasPrefix(*res.NextCursor, "s1.") || !strings.HasPrefix(token, "t1.") {
			t.Errorf("cursor %q, token %q; want the prefixes s1. and t1.", *res.NextCursor, token)
		}
	})
}

func TestSyncChecks(t *testing.T) {
	t.Run("a token is checked: unreadable 400, then version, epoch, bound and age 410", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		_, valid := e.syncAll(t, library.SyncRequest{})
		epoch, now := e.epoch(t), e.clock.Now()
		seq := e.sequence(t)
		bad := []string{
			"garbage", "t1.", "t1.!!!!", "t.abc", "tx.abc", "s1." + strings.TrimPrefix(valid, "t1."),
			forge(t, "t1.", map[string]any{"e": epoch, "s": seq}),                                               // no date
			forge(t, "t1.", map[string]any{"e": "", "s": seq, "t": now.UnixMilli()}),                            // no epoch
			forge(t, "t1.", map[string]any{"e": epoch, "s": -1, "t": now.UnixMilli()}),                          // negative bound
			forge(t, "t1.", map[string]any{"e": epoch, "s": seq, "t": now.UnixMilli(), "x": 1}),                 // unknown member
			forge(t, "t1.", []any{epoch, seq}),                                                                  // wrong shape
			forge(t, "l1.", map[string]any{"f": "abc", "o": 0}),                                                 // a list cursor
			forge(t, "t1.", map[string]any{"e": epoch, "s": seq, "t": now.UnixMilli()}) + "=",                   // padding
			forge(t, "t1.", map[string]any{"e": epoch, "s": "1", "t": now.UnixMilli()}),                         // a string bound
			"t1." + base64.RawURLEncoding.EncodeToString([]byte(`{"e":"x","s":1,"t":1} {"e":"x","s":1,"t":1}`)), // two values
		}
		for _, token := range bad {
			_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
			wantErr(t, "token "+token, err, library.ErrBadToken)
		}
		expired := map[string]string{
			"unknown version": "t2." + strings.TrimPrefix(valid, "t1."),
			"version 10":      "t10.abc",
			"another epoch":   tokenOf(t, strings.Repeat("0", 32), seq, now),
			"bound ahead":     tokenOf(t, epoch, seq+1, now),
			"31 days old":     tokenOf(t, epoch, seq, now.Add(-31*day)),
			"30 days and 1ms": tokenOf(t, epoch, seq, now.Add(-30*day-time.Millisecond)),
		}
		for what, token := range expired {
			_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
			wantErr(t, what, err, library.ErrSyncExpired)
		}
		for what, token := range map[string]string{
			"29 days old":       tokenOf(t, epoch, seq, now.Add(-29*day)),
			"30 days old":       tokenOf(t, epoch, seq, now.Add(-30*day)),
			"dated in a future": tokenOf(t, epoch, seq, now.Add(400*day)),
			"the valid one":     valid,
		} {
			if _, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token}); err != nil {
				t.Errorf("%s: Sync = %v, want accepted", what, err)
			}
		}
	})

	t.Run("the checks run in their order", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		seq, now := e.sequence(t), e.clock.Now()
		// Unreadable before an unknown version: a token that is neither.
		token := "t2"
		_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
		wantErr(t, "no dot", err, library.ErrBadToken)
		// Every later check answers 410: another epoch, ahead and too old at once.
		token = tokenOf(t, "other", seq+5, now.Add(-90*day))
		_, err = e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
		wantErr(t, "all at once", err, library.ErrSyncExpired)
	})

	t.Run("a cursor is checked: unreadable 400, then version, epoch, bound and age 410", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		e.item(t, "Deux")
		first := e.sync(t, library.SyncRequest{Limit: ptrTo(1)})
		valid := *first.NextCursor
		epoch, now, seq := e.epoch(t), e.clock.Now(), e.sequence(t)
		pos := []any{1, 0, "tech_article"}
		bad := []string{
			"garbage", "s1.", "s1.@@", "t1." + strings.TrimPrefix(valid, "s1."),
			cursorOf(t, epoch, 0, seq, now, true, nil),                               // no position
			cursorOf(t, epoch, 0, seq, now, true, []any{1, 9, "x"}),                  // unknown table
			cursorOf(t, epoch, 0, seq, now, true, []any{seq + 1, 0, "x"}),            // position past the bound
			cursorOf(t, epoch, 3, seq, now, true, pos),                               // a full sync from 3
			cursorOf(t, epoch, 0, seq, now, true, []any{1, 0, ""}),                   // no id
			forge(t, "l1.", map[string]any{"f": "abc", "k": []any{false, "x", "y"}}), // a list cursor
		}
		for _, cursor := range bad {
			_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Cursor: &cursor})
			wantErr(t, "cursor "+cursor, err, library.ErrBadCursor)
		}
		expired := map[string]string{
			"unknown version": "s2." + strings.TrimPrefix(valid, "s1."),
			"another epoch":   cursorOf(t, "other", 0, seq, now, true, pos),
			"bound ahead":     cursorOf(t, epoch, 0, seq+1, now, true, pos),
			"31 days old":     cursorOf(t, epoch, 0, seq, now.Add(-31*day), true, pos),
		}
		for what, cursor := range expired {
			_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Cursor: &cursor})
			wantErr(t, what, err, library.ErrSyncExpired)
		}
		for what, cursor := range map[string]string{
			"29 days old":       cursorOf(t, epoch, 0, seq, now.Add(-29*day), true, pos),
			"dated in a future": cursorOf(t, epoch, 0, seq, now.Add(400*day), true, pos),
			"the valid one":     valid,
		} {
			if _, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Cursor: &cursor}); err != nil {
				t.Errorf("%s: Sync = %v, want accepted", what, err)
			}
		}
	})

	t.Run("a cursor goes with the token of its sync, a full sync's with none", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		_, t1 := e.syncAll(t, library.SyncRequest{})
		e.item(t, "Deux")
		e.item(t, "Trois")
		_, t2 := e.syncAll(t, library.SyncRequest{})
		e.item(t, "Quatre")
		e.item(t, "Cinq")
		full := e.sync(t, library.SyncRequest{Limit: ptrTo(1)}).NextCursor
		incremental := e.sync(t, library.SyncRequest{Token: &t1, Limit: ptrTo(1)}).NextCursor
		if full == nil || incremental == nil {
			t.Fatal("want a next cursor on both syncs")
		}
		for what, req := range map[string]library.SyncRequest{
			"full sync cursor with a token":             {Cursor: full, Token: &t1},
			"incremental cursor with another token":     {Cursor: incremental, Token: &t2},
			"incremental cursor without its token":      {Cursor: incremental},
			"incremental cursor with a token elsewhere": {Cursor: incremental, Token: ptrTo(tokenOf(t, "other", 1, e.clock.Now()))},
		} {
			_, err := e.lib.Sync(context.Background(), e.user, req)
			wantErr(t, what, err, library.ErrBadCursor)
		}
		if _, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Cursor: incremental, Token: &t1}); err != nil {
			t.Errorf("incremental cursor with its token: %v", err)
		}
	})

	t.Run("a limit out of its bounds is refused", func(t *testing.T) {
		e := newEnv(t)
		for _, limit := range []int{0, -1, 101} {
			_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Limit: &limit})
			var validation *library.ValidationError
			if !errors.As(err, &validation) || validation.Field != "limit" {
				t.Errorf("limit %d: error = %v, want a validation error of limit", limit, err)
			}
		}
	})

	t.Run("a sync cursor or token is refused by the list", func(t *testing.T) {
		e := newEnv(t)
		e.item(t, "Un")
		e.item(t, "Deux")
		cursor := e.sync(t, library.SyncRequest{Limit: ptrTo(1)}).NextCursor
		_, token := e.syncAll(t, library.SyncRequest{})
		for _, value := range []string{*cursor, token} {
			_, err := e.lib.List(context.Background(), e.user, library.ListRequest{Cursor: &value})
			wantErr(t, "list with "+value[:3], err, library.ErrBadCursor)
		}
	})

	t.Run("an error never quotes the token nor the cursor", func(t *testing.T) {
		e := newEnv(t)
		const marker = "MARKERVALUE"
		for _, req := range []library.SyncRequest{
			{Token: ptrTo("t1." + marker)}, {Cursor: ptrTo("s1." + marker)}, {Token: ptrTo("t9." + marker)},
		} {
			_, err := e.lib.Sync(context.Background(), e.user, req)
			if err == nil || strings.Contains(err.Error(), marker) {
				t.Errorf("error %v, want one that does not quote the value", err)
			}
		}
	})
}

func TestSyncCategoryColour(t *testing.T) {
	t.Run("a category takes its colour, else its root's, else the default colour", func(t *testing.T) {
		e := newEnv(t)
		root := storetest.AddCategory(t, e.path, e.user, storetest.NewCategory{Name: "Racine fictive", Status: "active"})
		sub := storetest.AddCategory(t, e.path, e.user, storetest.NewCategory{Name: "Sous fictive", ParentID: &root, Status: "active"})
		bare := storetest.AddCategory(t, e.path, e.user, storetest.NewCategory{Name: "Nue fictive", Status: "active"})
		bareSub := storetest.AddCategory(t, e.path, e.user, storetest.NewCategory{Name: "Nue sous fictive", ParentID: &bare, Status: "active"})
		storetest.SetCategoryColor(t, e.path, e.user, root, ptrTo("#3A7D44"))
		res := e.sync(t, library.SyncRequest{Limit: ptrTo(100)})
		got := map[int64]string{}
		for _, c := range res.Categories {
			got[c.ID] = c.DisplayColor
		}
		for id, want := range map[int64]string{
			root: "#3A7D44", sub: "#3A7D44", bare: library.DefaultCategoryColor, bareSub: library.DefaultCategoryColor,
		} {
			if got[id] != want {
				t.Errorf("category %d display colour %q, want %q", id, got[id], want)
			}
		}
	})
}

// deleteAndPurge deletes the item id of the user, then purges its tombstone as the purge does
// 30 days later: the cutoff is just after the deletion, so that the token under test stays
// younger than its 30 days and only the purge horizon can refuse it.
func (e *env) deleteAndPurge(t *testing.T, id string) {
	t.Helper()
	e.deleteItem(t, id)
	e.purge(t)
}

func (e *env) deleteItem(t *testing.T, id string) {
	t.Helper()
	e.clock.advance(time.Minute)
	if _, err := e.st.DeleteItem(context.Background(), e.user, id); err != nil {
		t.Fatalf("DeleteItem: %v", err)
	}
}

// purge purges every tombstone deleted before the clock's present.
func (e *env) purge(t *testing.T) {
	t.Helper()
	e.clock.advance(time.Minute)
	counts, err := e.st.PurgeTombstones(context.Background(), e.clock.Now())
	if err != nil || counts.Items == 0 {
		t.Fatalf("PurgeTombstones = %+v, %v; want a purged item", counts, err)
	}
}

// purgeAfterState is the real store, which runs purge once SyncState has answered: a purge
// committed between the state the token is checked against and the page the sync reads.
type purgeAfterState struct {
	*store.Store
	purge func()
}

func (p purgeAfterState) SyncState(ctx context.Context) (store.SyncState, error) {
	state, err := p.Store.SyncState(ctx)
	p.purge()
	return state, err
}

// TestSyncPurgeHorizon follows openspec/changes/edit-and-delete/specs/offline-sync/spec.md,
// requirement « A token older than a purged tombstone is refused with 410 » (design D8). The
// horizon is read in the snapshot of the page (review of slice 1).
func TestSyncPurgeHorizon(t *testing.T) {
	t.Run("A token issued before a purged deletion answers 410", func(t *testing.T) {
		e := newEnv(t)
		id := e.item(t, "Un")
		e.item(t, "Deux")
		_, token := e.syncAll(t, library.SyncRequest{})
		e.deleteAndPurge(t, id)
		_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
		wantErr(t, "token before the purged deletion", err, library.ErrSyncExpired)
	})

	t.Run("A token issued after the purged deletion is accepted", func(t *testing.T) {
		e := newEnv(t)
		id := e.item(t, "Un")
		e.item(t, "Deux")
		e.deleteItem(t, id)
		_, token := e.syncAll(t, library.SyncRequest{})
		e.purge(t)
		if _, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token}); err != nil {
			t.Errorf("token after the purged deletion: Sync = %v, want accepted", err)
		}
	})

	t.Run("A cursor issued before a purged deletion answers 410", func(t *testing.T) {
		e := newEnv(t)
		id := e.item(t, "Un")
		e.item(t, "Deux")
		first := e.sync(t, library.SyncRequest{Limit: ptrTo(1)})
		if first.NextCursor == nil {
			t.Fatal("want a next cursor")
		}
		e.deleteAndPurge(t, id)
		_, err := e.lib.Sync(context.Background(), e.user, library.SyncRequest{Cursor: first.NextCursor, Limit: ptrTo(1)})
		wantErr(t, "cursor before the purged deletion", err, library.ErrSyncExpired)
	})

	t.Run("a purge committed between the state and the page refuses the token", func(t *testing.T) {
		e := newEnv(t)
		id := e.item(t, "Un")
		e.item(t, "Deux")
		_, token := e.syncAll(t, library.SyncRequest{})
		e.deleteItem(t, id)
		lib := library.NewService(purgeAfterState{Store: e.st, purge: func() { e.purge(t) }}, e.clock.Now)
		_, err := lib.Sync(context.Background(), e.user, library.SyncRequest{Token: &token})
		wantErr(t, "token checked before a purge the page sees", err, library.ErrSyncExpired)
	})
}
