package store_test

import (
	"errors"
	"math"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file check how the screen of a reel is paid and kept (RG-107, reel-images
// design D6, D7). The scenarios of the specification run through the pass, in internal/analysis,
// and the API, in internal/httpapi. The costs are sums of powers of two: a budget is reached
// exactly.

func screenCallOf(itemID, step string, at time.Time, maxCost float64) store.NewScreenCall {
	return store.NewScreenCall{ItemID: itemID, Step: step, Model: storetest.ScreenModel, MaxCostUSD: maxCost, SentAt: at}
}

func TestReserveScreenCall(t *testing.T) {
	t.Parallel()
	t.Run("records the highest cost of each step, and writes nothing on the item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		before, now := e.item(t, e.users[0], id), e.clock.Now()
		for _, step := range []string{store.ScreenChoose, store.ScreenRead} {
			if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(id, step, now, 0.25), spendAt(now)); err != nil {
				t.Fatal(err)
			}
		}
		want := []storetest.ScreenCall{
			{ItemID: id, Step: "choose", Model: storetest.ScreenModel, CostUSD: 0.25, CreatedAt: now},
			{ItemID: id, Step: "read", Model: storetest.ScreenModel, CostUSD: 0.25, CreatedAt: now},
		}
		if got := storetest.ScreenCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
			t.Errorf("calls %+v, want %+v", got, want)
		}
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
	})

	for _, c := range []struct {
		name           string
		spent, maxCost float64
		want           error
	}{
		{"under the budget leaves", 4.5, 0.25, nil},
		{"one micro-dollar under the budget leaves", 4.749999, 0.25, nil},
		{"that reaches the budget to the micro-dollar is refused", 4.75, 0.25, store.ErrScreenBudget},
		{"that passes the budget is refused", 4.875, 0.25, store.ErrScreenBudget},
	} {
		t.Run("a screen call "+c.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, now := e.extractedLink(t, e.users[0]), e.clock.Now()
			storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-time.Hour), c.spent)
			storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-25*time.Hour), 5) // the month before
			storetest.InsertScreenCall(t, e.path, e.users[1], now.Add(-time.Hour), 5)    // the other user's
			before := storetest.ScreenCalls(t, e.path, e.users[0])
			_, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(id, store.ScreenRead, now, c.maxCost), spendAt(now))
			if !errors.Is(err, c.want) {
				t.Errorf("ReserveScreenCall = %v, want %v", err, c.want)
			}
			if after := storetest.ScreenCalls(t, e.path, e.users[0]); c.want != nil && !reflect.DeepEqual(before, after) {
				t.Errorf("a refused call was recorded: %+v", after)
			}
		})
	}

	t.Run("every part of the month counts in the guard of a screen call", func(t *testing.T) {
		e := newResultsEnv(t)
		id, now := e.extractedLink(t, e.users[0]), e.clock.Now()
		storetest.InsertTranscription(t, e.path, e.users[0], now.Add(-time.Hour), 2)
		storetest.InsertScreenCall(t, e.path, e.users[0], now.Add(-time.Hour), 2.75)
		if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(id, store.ScreenChoose, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrScreenBudget) {
			t.Errorf("ReserveScreenCall = %v, want ErrScreenBudget", err)
		}
		if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(id, now, 0.25), spendAt(now)); !errors.Is(err, store.ErrTranscriptionBudget) {
			t.Errorf("ReserveTranscription = %v, want ErrTranscriptionBudget: the screen calls count for the voice", err)
		}
	})

	t.Run("the call of an item that may not leave is refused and costs nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		now := e.clock.Now()
		private, deleted, theirs := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[1])
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], private, true); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		linkOnly := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		for id, want := range map[string]error{
			private: store.ErrPrivate, deleted: store.ErrNotFound, theirs: store.ErrNotFound, linkOnly: store.ErrLinkOnly,
			"01JB8Z6Q4M1X2Y3Z4A5B6C7V99": store.ErrNotFound,
		} {
			if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(id, store.ScreenRead, now, 0.25), spendAt(now)); !errors.Is(err, want) {
				t.Errorf("ReserveScreenCall = %v, want %v", err, want)
			}
		}
		if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("a call the guards would misjudge is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id, now := e.extractedLink(t, e.users[0]), e.clock.Now()
		for name, c := range map[string]struct {
			call   store.NewScreenCall
			limits store.SpendLimits
		}{
			"no cost":           {screenCallOf(id, store.ScreenRead, now, 0), spendAt(now)},
			"a negative cost":   {screenCallOf(id, store.ScreenRead, now, -1), spendAt(now)},
			"not a number":      {screenCallOf(id, store.ScreenRead, now, math.NaN()), spendAt(now)},
			"no end":            {screenCallOf(id, store.ScreenRead, now, math.Inf(1)), spendAt(now)},
			"a budget of NaN":   {screenCallOf(id, store.ScreenRead, now, 0.25), store.SpendLimits{From: now, To: now.Add(1), BudgetUSD: math.NaN()}},
			"another month":     {screenCallOf(id, store.ScreenRead, now.Add(48*time.Hour), 0.25), spendAt(now)},
			"no item":           {screenCallOf("", store.ScreenRead, now, 0.25), spendAt(now)},
			"no model":          {store.NewScreenCall{ItemID: id, Step: store.ScreenRead, MaxCostUSD: 0.25, SentAt: now}, spendAt(now)},
			"another step":      {screenCallOf(id, "look", now, 0.25), spendAt(now)},
			"the zero of limit": {screenCallOf(id, store.ScreenRead, now, 0.25), store.SpendLimits{}},
		} {
			if _, err := e.st.ReserveScreenCall(t.Context(), e.users[0], c.call, c.limits); err == nil {
				t.Errorf("%s: no error", name)
			}
		}
		if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})
}

func TestSettleScreenCall(t *testing.T) {
	t.Parallel()
	reserved := func(t *testing.T, e *resultsEnv, itemID string) int64 {
		t.Helper()
		id, err := e.st.ReserveScreenCall(t.Context(), e.users[0], screenCallOf(itemID, store.ScreenRead, e.clock.Now(), 0.25), spendAt(e.clock.Now()))
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	used := store.ScreenUsage{InputTokens: 19_000, OutputTokens: 900, CostUSD: 0.125}

	t.Run("replaces the highest cost and raises the cost of the item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		call, before := reserved(t, e, id), e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, used); err != nil {
			t.Fatal(err)
		}
		calls := storetest.ScreenCalls(t, e.path, e.users[0])
		if len(calls) != 1 || calls[0].CostUSD != 0.125 || calls[0].InputTokens == nil || *calls[0].InputTokens != 19_000 ||
			calls[0].OutputTokens == nil || *calls[0].OutputTokens != 900 {
			t.Errorf("calls %+v, want one settled", calls)
		}
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		wantItemCost(t, after, 125_000)
		if after.ScreenOutcome != nil {
			t.Errorf("screen %v written by the cost alone", *after.ScreenOutcome)
		}
		if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("settled twice: %v, want ErrNotFound", err)
		}
	})

	t.Run("a real cost above the highest stays at the highest", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		call := reserved(t, e, id)
		if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, store.ScreenUsage{InputTokens: 1, OutputTokens: 1, CostUSD: 0.5}); err != nil {
			t.Fatal(err)
		}
		if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0.25 {
			t.Errorf("calls %+v, want the highest cost", calls)
		}
		wantItemCost(t, e.item(t, e.users[0], id), 250_000)
	})

	t.Run("a refusal of the service costs nothing and leaves the item as it is", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		call, before := reserved(t, e, id), e.item(t, e.users[0], id)
		if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, store.ScreenUsage{}); err != nil {
			t.Fatal(err)
		}
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
		if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0 {
			t.Errorf("calls %+v, want one that cost nothing", calls)
		}
	})

	t.Run("an item made private meanwhile pays its call, a deleted one nothing", func(t *testing.T) {
		e := newResultsEnv(t)
		private, deleted := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0])
		first, second := reserved(t, e, private), reserved(t, e, deleted)
		if _, err := e.st.SetPrivate(t.Context(), e.users[0], private, true); err != nil {
			t.Fatal(err)
		}
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		tombstone := store.TombstoneColumnsForTest(t, e.st, e.users[0], deleted)
		for _, call := range []int64{first, second} {
			if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, used); err != nil {
				t.Fatal(err)
			}
		}
		wantItemCost(t, e.item(t, e.users[0], private), 125_000)
		if after := store.TombstoneColumnsForTest(t, e.st, e.users[0], deleted); !reflect.DeepEqual(after, tombstone) {
			t.Errorf("tombstone %v, was %v", after, tombstone)
		}
		if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 2 || calls[1].CostUSD != 0.125 {
			t.Errorf("calls %+v, want both settled", calls)
		}
	})

	t.Run("A screen call its item refuses still counts in the month", func(t *testing.T) {
		for at, refuse := range map[string]func(t *testing.T, path, userID, itemID string){
			"its first write": func(t *testing.T, path, userID, itemID string) {
				storetest.RefuseItemWrites(t, path, userID, itemID, "")
			},
			"its revision, once its cost is raised": func(t *testing.T, path, userID, itemID string) { storetest.RefuseItemRevision(t, path, userID, itemID) },
		} {
			t.Run(at, func(t *testing.T) {
				e := newResultsEnv(t)
				id := e.extractedLink(t, e.users[0])
				call, before, sequence := reserved(t, e, id), e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
				refuse(t, e.path, e.users[0], id)
				if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, used); !errors.Is(err, store.ErrItemCostNotAdded) {
					t.Errorf("SettleScreenCall = %v, want ErrItemCostNotAdded", err)
				}
				if calls := storetest.ScreenCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0.125 {
					t.Errorf("calls %+v, want the real cost", calls)
				}
				if spent, err := e.st.MonthSpend(t.Context(), e.users[0], spendAt(e.clock.Now()).From, spendAt(e.clock.Now()).To); err != nil || spent != 0.125 {
					t.Errorf("MonthSpend = %v, %v; want 0.125", spent, err)
				}
				if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) || store.SequenceForTest(t, e.st) != sequence {
					t.Errorf("item %+v, want it unchanged", after)
				}
			})
		}
	})

	t.Run("another user's call and impossible usages are refused", func(t *testing.T) {
		e := newResultsEnv(t)
		call := reserved(t, e, e.extractedLink(t, e.users[0]))
		if err := e.st.SettleScreenCall(t.Context(), e.users[1], call, used); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user's call: %v, want ErrNotFound", err)
		}
		for _, u := range []store.ScreenUsage{{CostUSD: -1}, {CostUSD: math.NaN()}, {InputTokens: -1}, {OutputTokens: -1}} {
			if err := e.st.SettleScreenCall(t.Context(), e.users[0], call, u); err == nil || errors.Is(err, store.ErrNotFound) {
				t.Errorf("%+v: %v, want a refusal", u, err)
			}
		}
	})
}

func TestWriteScreenOutcome(t *testing.T) {
	t.Parallel()
	read := store.Seen{Outcome: store.ScreenRead, Text: "$ fictif init --projet demo", Shown: "Un terminal.", Model: storetest.ScreenModel, PromptVersion: 1}

	t.Run("writes the outcome and the texts of a screen read, with a new revision", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		before := e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, read); err != nil || !written {
			t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
		}
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		if after.ScreenOutcome == nil || *after.ScreenOutcome != "read" || after.ScreenText == nil || *after.ScreenText != read.Text ||
			after.ScreenShown == nil || *after.ScreenShown != read.Shown || after.ScreenAt == nil || !after.ScreenAt.Equal(e.clock.Now()) {
			t.Errorf("screen %v at %v, text %v, shown %v", after.ScreenOutcome, after.ScreenAt, after.ScreenText, after.ScreenShown)
		}
		row := store.TombstoneColumnsForTest(t, e.st, e.users[0], id)
		if row["screen_model"] != storetest.ScreenModel || row["screen_prompt_version"] != int64(1) {
			t.Errorf("screen_model = %v, screen_prompt_version = %v", row["screen_model"], row["screen_prompt_version"])
		}
		sources, err := e.st.ItemSource(t.Context(), e.users[0], id)
		if err != nil || sources.Content == nil || sources.ScreenText == nil || *sources.ScreenText != read.Text ||
			sources.ScreenShown == nil || *sources.ScreenShown != read.Shown || sources.Transcript != nil {
			t.Errorf("ItemSource = %+v, %v", sources, err)
		}
	})

	t.Run("a screen with nothing to read keeps its model and its prompt version", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		blank := store.Seen{Outcome: store.ScreenBlank, Model: storetest.ScreenModel, PromptVersion: 1}
		if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, blank); err != nil || !written {
			t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
		}
		after := e.item(t, e.users[0], id)
		if after.ScreenOutcome == nil || *after.ScreenOutcome != "blank" || after.ScreenText != nil || after.ScreenShown != nil {
			t.Errorf("screen %v, text %v, shown %v", after.ScreenOutcome, after.ScreenText, after.ScreenShown)
		}
		if row := store.TombstoneColumnsForTest(t, e.st, e.users[0], id); row["screen_model"] != storetest.ScreenModel || row["screen_prompt_version"] != int64(1) {
			t.Errorf("screen_model = %v, screen_prompt_version = %v", row["screen_model"], row["screen_prompt_version"])
		}
	})

	t.Run("an outcome without text clears the texts of an earlier one", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		for _, seen := range []store.Seen{read, {Outcome: store.ScreenUnavailable}} {
			if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, seen); err != nil || !written {
				t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
			}
		}
		after := e.item(t, e.users[0], id)
		if after.ScreenOutcome == nil || *after.ScreenOutcome != "unavailable" || after.ScreenText != nil || after.ScreenShown != nil {
			t.Errorf("screen %v, text %v, shown %v", after.ScreenOutcome, after.ScreenText, after.ScreenShown)
		}
		if row := store.TombstoneColumnsForTest(t, e.st, e.users[0], id); row["screen_model"] != nil || row["screen_prompt_version"] != nil {
			t.Errorf("screen_model = %v, screen_prompt_version = %v", row["screen_model"], row["screen_prompt_version"])
		}
	})

	t.Run("an item made private meanwhile keeps what was read, never a failure", func(t *testing.T) {
		e := newResultsEnv(t)
		private, failed := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0])
		for _, id := range []string{private, failed} {
			if _, err := e.st.SetPrivate(t.Context(), e.users[0], id, true); err != nil {
				t.Fatal(err)
			}
		}
		if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], private, read); err != nil || !written {
			t.Errorf("a reading: %t, %v; want it kept", written, err)
		}
		if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], failed, store.Seen{Outcome: store.ScreenBudget}); err != nil || written {
			t.Errorf("a failure: %t, %v; want nothing written", written, err)
		}
		if got := e.item(t, e.users[0], failed); got.ScreenOutcome != nil {
			t.Errorf("screen %v written on a private item", *got.ScreenOutcome)
		}
	})

	t.Run("nothing is written on an item deleted, another user's, or in link alone", func(t *testing.T) {
		e := newResultsEnv(t)
		deleted, theirs := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[1])
		if _, err := e.st.DeleteItem(t.Context(), e.users[0], deleted); err != nil {
			t.Fatal(err)
		}
		linkOnly := extracted(t, e.st, e.users[0], link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		sequence := store.SequenceForTest(t, e.st)
		for _, id := range []string{deleted, theirs, linkOnly, "01JB8Z6Q4M1X2Y3Z4A5B6C7V99"} {
			if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, read); err != nil || written {
				t.Errorf("WriteScreenOutcome = %t, %v; want nothing written", written, err)
			}
		}
		if store.SequenceForTest(t, e.st) != sequence {
			t.Error("a sequence was drawn for nothing")
		}
		if got := e.item(t, e.users[1], theirs); got.ScreenOutcome != nil {
			t.Errorf("screen %v written on another user's item", *got.ScreenOutcome)
		}
	})

	t.Run("impossible outcomes are refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		for name, seen := range map[string]store.Seen{
			"no outcome":                  {},
			"an unknown outcome":          {Outcome: "seen"},
			"a text without reading":      {Outcome: store.ScreenBlank, Text: "x"},
			"a shown part without one":    {Outcome: store.ScreenUnavailable, Shown: "x"},
			"a reading without model":     {Outcome: store.ScreenRead, Text: "x", PromptVersion: 1},
			"a reading without version":   {Outcome: store.ScreenRead, Text: "x", Model: storetest.ScreenModel},
			"a reading without any text":  {Outcome: store.ScreenRead, Model: storetest.ScreenModel, PromptVersion: 1},
			"a written part too long":     {Outcome: store.ScreenRead, Text: strings.Repeat("é", store.MaxScreenText+1), Model: storetest.ScreenModel, PromptVersion: 1},
			"a shown part too long":       {Outcome: store.ScreenCover, Shown: strings.Repeat("é", store.MaxScreenShown+1), Model: storetest.ScreenModel, PromptVersion: 1},
			"a model without reading":     {Outcome: store.ScreenNoVideo, Model: storetest.ScreenModel},
			"a blank without model":       {Outcome: store.ScreenBlank, PromptVersion: 1},
			"a blank without version":     {Outcome: store.ScreenBlank, Model: storetest.ScreenModel},
			"a text that is not UTF-8":    {Outcome: store.ScreenRead, Text: "\xff", Model: storetest.ScreenModel, PromptVersion: 1},
			"a version without a reading": {Outcome: store.ScreenNoVideo, PromptVersion: 1},
		} {
			if _, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, seen); err == nil {
				t.Errorf("%s is accepted", name)
			}
		}
		full := store.Seen{Outcome: store.ScreenRead, Text: strings.Repeat("é", store.MaxScreenText), Shown: strings.Repeat("é", store.MaxScreenShown), Model: storetest.ScreenModel, PromptVersion: 1}
		if written, err := e.st.WriteScreenOutcome(t.Context(), e.users[0], id, full); err != nil || !written {
			t.Errorf("texts at their bounds: %t, %v", written, err)
		}
	})
}

func TestMigrationReelScreen(t *testing.T) {
	t.Parallel()
	path := filepath.Join(t.TempDir(), "hippo.db")
	seed := storetest.SeedBeforeItemCost(t, path)
	storetest.CreateAtVersion(t, path, 30) // the version before
	if _, err := rawDB(t, path).ExecContext(t.Context(),
		`UPDATE items SET voice_outcome = 'read', voice_at = updated_at, transcript = 'Laisse reposer.' WHERE id = ?`, seed.Analysed); err != nil {
		t.Fatal(err)
	}
	before := dumpRows(t, rawDB(t, path))
	migrated := dumpRows(t, upToDescriptions(t, path))
	st := storetest.OpenAt(t, path, time.Now)

	t.Run("no row is written again", func(t *testing.T) {
		after := withoutTypeDescription(migrated)
		for i, line := range after {
			after[i] = strings.TrimSuffix(line,
				", screen_outcome=<nil>, screen_at=<nil>, screen_text=<nil>, screen_shown=<nil>, screen_model=<nil>, screen_prompt_version=<nil>")
		}
		if !slices.Equal(before, after) {
			t.Error("rows changed by the migration")
		}
		item, err := st.Item(t.Context(), seed.UserID, seed.Analysed)
		if err != nil || item.ScreenOutcome != nil || item.ScreenAt != nil || item.ScreenText != nil || item.ScreenShown != nil ||
			item.VoiceOutcome == nil || item.Transcript == nil {
			t.Errorf("item %+v, %v; want its voice and no screen", item, err)
		}
	})

	t.Run("the base refuses what no reading writes", func(t *testing.T) {
		linkOnly := extracted(t, st, seed.UserID, link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		for name, c := range map[string]struct{ id, set string }{
			"an unknown outcome":                  {seed.Analysed, "screen_outcome = 'seen'"},
			"a text without screen read":          {seed.Analysed, "screen_outcome = 'blank', screen_text = 'x'"},
			"a shown part without screen read":    {seed.Analysed, "screen_outcome = 'budget', screen_shown = 'x'"},
			"a text never looked at":              {seed.Analysed, "screen_text = 'x'"},
			"the screen of an item in link alone": {linkOnly, "screen_outcome = 'read', screen_text = 'x'"},
		} {
			if _, err := rawDB(t, path).ExecContext(t.Context(), `UPDATE items SET `+c.set+` WHERE id = ?`, c.id); err == nil {
				t.Errorf("%s is accepted", name)
			}
		}
		for name, insert := range map[string]string{
			"another step":     `INSERT INTO screen_calls (user_id, item_id, step, model, cost_usd, created_at) VALUES (?, 'x', 'look', 'm', 0, 'now')`,
			"a negative cost":  `INSERT INTO screen_calls (user_id, item_id, step, model, cost_usd, created_at) VALUES (?, 'x', 'read', 'm', -1, 'now')`,
			"negative tokens":  `INSERT INTO screen_calls (user_id, item_id, step, model, input_tokens, cost_usd, created_at) VALUES (?, 'x', 'read', 'm', -1, 0, 'now')`,
			"a cost in a text": `INSERT INTO screen_calls (user_id, item_id, step, model, cost_usd, created_at) VALUES (?, 'x', 'read', 'm', 'free', 'now')`,
		} {
			if _, err := rawDB(t, path).ExecContext(t.Context(), insert, seed.UserID); err == nil {
				t.Errorf("%s is accepted", name)
			}
		}
	})
}
