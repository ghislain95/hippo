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

// The tests of this file check how the voice of a reel is paid and kept (RG-106, reel-voice design
// D6, D7). The scenarios of the specification run through the pass, in internal/analysis, and the
// API, in internal/httpapi. The costs are sums of powers of two: a budget is reached exactly.

// spendAt are the limits of a transcription sent at at, for a budget of 5 $.
func spendAt(at time.Time) store.SpendLimits {
	return store.SpendLimits{From: at.Add(-24 * time.Hour), To: at.Add(24 * time.Hour), BudgetUSD: 5}
}

func soundOf(itemID string, at time.Time, maxCost float64) store.NewTranscription {
	return store.NewTranscription{ItemID: itemID, Model: storetest.TranscriptionModel, MaxCostUSD: maxCost, SentAt: at}
}

func TestReserveTranscription(t *testing.T) {
	t.Parallel()
	t.Run("records the highest cost, and writes nothing on the item", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		before, now := e.item(t, e.users[0], id), e.clock.Now()
		if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(id, now, 0.25), spendAt(now)); err != nil {
			t.Fatal(err)
		}
		want := []storetest.TranscriptionCall{{ItemID: id, Model: storetest.TranscriptionModel, CostUSD: 0.25, CreatedAt: now}}
		if got := storetest.TranscriptionCalls(t, e.path, e.users[0]); !reflect.DeepEqual(got, want) {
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
		{"one cent under the budget leaves", 4.74, 0.25, nil},
		{"that reaches the budget to the cent is refused", 4.75, 0.25, store.ErrTranscriptionBudget},
		{"that passes the budget is refused", 4.875, 0.25, store.ErrTranscriptionBudget},
	} {
		t.Run("a sound "+c.name, func(t *testing.T) {
			e := newResultsEnv(t)
			id, now := e.extractedLink(t, e.users[0]), e.clock.Now()
			storetest.InsertTranscription(t, e.path, e.users[0], now.Add(-time.Hour), c.spent)
			storetest.InsertTranscription(t, e.path, e.users[0], now.Add(-25*time.Hour), 5) // the month before
			storetest.InsertTranscription(t, e.path, e.users[1], now.Add(-time.Hour), 5)    // the other user's
			before := storetest.TranscriptionCalls(t, e.path, e.users[0])
			_, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(id, now, c.maxCost), spendAt(now))
			if !errors.Is(err, c.want) {
				t.Errorf("ReserveTranscription = %v, want %v", err, c.want)
			}
			if after := storetest.TranscriptionCalls(t, e.path, e.users[0]); c.want != nil && !reflect.DeepEqual(before, after) {
				t.Errorf("a refused sound was recorded: %+v", after)
			}
		})
	}

	t.Run("the sound of an item that may not leave is refused and costs nothing", func(t *testing.T) {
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
			if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(id, now, 0.25), spendAt(now)); !errors.Is(err, want) {
				t.Errorf("ReserveTranscription = %v, want %v", err, want)
			}
		}
		if calls := storetest.TranscriptionCalls(t, e.path, e.users[0]); len(calls) != 0 {
			t.Errorf("calls %+v, want none", calls)
		}
	})

	t.Run("a call the guards would misjudge is refused", func(t *testing.T) {
		e := newResultsEnv(t)
		id, now := e.extractedLink(t, e.users[0]), e.clock.Now()
		for name, c := range map[string]struct {
			call   store.NewTranscription
			limits store.SpendLimits
		}{
			"no cost":           {soundOf(id, now, 0), spendAt(now)},
			"a negative cost":   {soundOf(id, now, -1), spendAt(now)},
			"not a number":      {soundOf(id, now, math.NaN()), spendAt(now)},
			"no end":            {soundOf(id, now, math.Inf(1)), spendAt(now)},
			"a budget of NaN":   {soundOf(id, now, 0.25), store.SpendLimits{From: now, To: now.Add(1), BudgetUSD: math.NaN()}},
			"another month":     {soundOf(id, now.Add(48*time.Hour), 0.25), spendAt(now)},
			"no item":           {soundOf("", now, 0.25), spendAt(now)},
			"the zero of limit": {soundOf(id, now, 0.25), store.SpendLimits{}},
		} {
			if _, err := e.st.ReserveTranscription(t.Context(), e.users[0], c.call, c.limits); err == nil {
				t.Errorf("%s: no error", name)
			}
		}
	})
}

func TestSettleTranscription(t *testing.T) {
	t.Parallel()
	reserved := func(t *testing.T, e *resultsEnv, itemID string) int64 {
		t.Helper()
		id, err := e.st.ReserveTranscription(t.Context(), e.users[0], soundOf(itemID, e.clock.Now(), 0.25), spendAt(e.clock.Now()))
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	read := store.Heard{Outcome: store.VoiceRead, Transcript: "Laisse reposer 25 minutes.", Seconds: 61.5, CostUSD: 0.125}

	t.Run("replaces the highest cost and gives the item its transcript and its cost", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		call, before := reserved(t, e, id), e.item(t, e.users[0], id)
		e.clock.Advance(time.Minute)
		if err := e.st.SettleTranscription(t.Context(), e.users[0], call, read); err != nil {
			t.Fatal(err)
		}
		if calls := storetest.TranscriptionCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0.125 || calls[0].Seconds == nil || *calls[0].Seconds != 61.5 {
			t.Errorf("calls %+v, want one settled", calls)
		}
		after := e.item(t, e.users[0], id)
		e.assertWritten(t, before, after)
		wantItemCost(t, after, 125_000)
		if after.VoiceOutcome == nil || *after.VoiceOutcome != "read" || after.Transcript == nil || *after.Transcript != read.Transcript ||
			after.VoiceAt == nil || !after.VoiceAt.Equal(e.clock.Now()) {
			t.Errorf("voice %v at %v, transcript %v", after.VoiceOutcome, after.VoiceAt, after.Transcript)
		}
		if row := store.TombstoneColumnsForTest(t, e.st, e.users[0], id); row["transcript_model"] != storetest.TranscriptionModel {
			t.Errorf("transcript_model = %v", row["transcript_model"])
		}
		if sources, err := e.st.ItemSource(t.Context(), e.users[0], id); err != nil || sources.Content == nil || sources.Transcript == nil ||
			*sources.Transcript != read.Transcript || sources.ScreenText != nil {
			t.Errorf("ItemSource = %+v, %v", sources, err)
		}
		if err := e.st.SettleTranscription(t.Context(), e.users[0], call, read); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("settled twice: %v, want ErrNotFound", err)
		}
	})

	t.Run("a refusal before another try costs nothing and leaves the item as it is", func(t *testing.T) {
		e := newResultsEnv(t)
		id := e.extractedLink(t, e.users[0])
		call, before := reserved(t, e, id), e.item(t, e.users[0], id)
		if err := e.st.SettleTranscription(t.Context(), e.users[0], call, store.Heard{}); err != nil {
			t.Fatal(err)
		}
		if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) {
			t.Errorf("item %+v, want it unchanged", after)
		}
		if calls := storetest.TranscriptionCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0 {
			t.Errorf("calls %+v, want one that cost nothing", calls)
		}
	})

	t.Run("an item made private meanwhile keeps its transcript, a deleted one nothing", func(t *testing.T) {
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
			if err := e.st.SettleTranscription(t.Context(), e.users[0], call, read); err != nil {
				t.Fatal(err)
			}
		}
		if after := e.item(t, e.users[0], private); after.Transcript == nil || !after.IsPrivate {
			t.Errorf("private item: transcript %v", after.Transcript)
		}
		if after := store.TombstoneColumnsForTest(t, e.st, e.users[0], deleted); !reflect.DeepEqual(after, tombstone) {
			t.Errorf("tombstone %v, was %v", after, tombstone)
		}
		if calls := storetest.TranscriptionCalls(t, e.path, e.users[0]); len(calls) != 2 || calls[1].CostUSD != 0.125 {
			t.Errorf("calls %+v, want both settled", calls)
		}
	})

	for at, refuse := range map[string]func(t *testing.T, path, userID, itemID string){
		"its first write": func(t *testing.T, path, userID, itemID string) {
			storetest.RefuseItemWrites(t, path, userID, itemID, "")
		},
		"its revision, once its cost is raised": func(t *testing.T, path, userID, itemID string) { storetest.RefuseItemRevision(t, path, userID, itemID) },
	} {
		t.Run("a voice the item refuses at "+at+" keeps the real cost in the month", func(t *testing.T) {
			e := newResultsEnv(t)
			id := e.extractedLink(t, e.users[0])
			call, before, sequence := reserved(t, e, id), e.item(t, e.users[0], id), store.SequenceForTest(t, e.st)
			refuse(t, e.path, e.users[0], id)
			if err := e.st.SettleTranscription(t.Context(), e.users[0], call, read); !errors.Is(err, store.ErrItemCostNotAdded) {
				t.Errorf("SettleTranscription = %v, want ErrItemCostNotAdded", err)
			}
			if calls := storetest.TranscriptionCalls(t, e.path, e.users[0]); len(calls) != 1 || calls[0].CostUSD != 0.125 {
				t.Errorf("calls %+v, want the real cost", calls)
			}
			if after := e.item(t, e.users[0], id); !reflect.DeepEqual(after, before) || store.SequenceForTest(t, e.st) != sequence {
				t.Errorf("item %+v, want it unchanged", after)
			}
		})
	}

	t.Run("another user's call and impossible answers are refused", func(t *testing.T) {
		e := newResultsEnv(t)
		call := reserved(t, e, e.extractedLink(t, e.users[0]))
		if err := e.st.SettleTranscription(t.Context(), e.users[1], call, read); !errors.Is(err, store.ErrNotFound) {
			t.Errorf("another user's call: %v, want ErrNotFound", err)
		}
		for _, heard := range []store.Heard{
			{Outcome: store.VoiceRead}, {Outcome: store.VoiceNoSpeech, Transcript: "x"}, {CostUSD: -1}, {CostUSD: math.NaN()}, {Seconds: -1},
		} {
			if err := e.st.SettleTranscription(t.Context(), e.users[0], call, heard); err == nil || errors.Is(err, store.ErrNotFound) {
				t.Errorf("%+v: %v, want a refusal", heard, err)
			}
		}
	})
}

func TestWriteVoiceOutcome(t *testing.T) {
	t.Parallel()
	e := newResultsEnv(t)
	public, private, theirs := e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[0]), e.extractedLink(t, e.users[1])
	if _, err := e.st.SetPrivate(t.Context(), e.users[0], private, true); err != nil {
		t.Fatal(err)
	}
	before := e.item(t, e.users[0], public)
	e.clock.Advance(time.Minute)
	for id, want := range map[string]bool{public: true, private: false, theirs: false} {
		written, err := e.st.WriteVoiceOutcome(t.Context(), e.users[0], id, store.VoiceUnavailable)
		if err != nil || written != want {
			t.Errorf("WriteVoiceOutcome = %t, %v; want %t", written, err, want)
		}
	}
	after := e.item(t, e.users[0], public)
	e.assertWritten(t, before, after)
	if after.VoiceOutcome == nil || *after.VoiceOutcome != store.VoiceUnavailable || after.Transcript != nil {
		t.Errorf("voice %v, transcript %v", after.VoiceOutcome, after.Transcript)
	}
	for userID, id := range map[string]string{e.users[0]: private, e.users[1]: theirs} {
		if got := e.item(t, userID, id); got.VoiceOutcome != nil {
			t.Errorf("voice %v written on an item that may not have one", *got.VoiceOutcome)
		}
	}
	for _, outcome := range []string{store.VoiceRead, "", "other"} {
		if _, err := e.st.WriteVoiceOutcome(t.Context(), e.users[0], public, outcome); err == nil {
			t.Errorf("the outcome %q is accepted", outcome)
		}
	}
}

func TestMigrationReelVoice(t *testing.T) {
	t.Parallel()
	path := filepath.Join(t.TempDir(), "hippo.db")
	seed := storetest.SeedBeforeItemCost(t, path)
	storetest.CreateAtVersion(t, path, 25)
	before := dumpRows(t, rawDB(t, path))
	migrated := dumpRows(t, upToDescriptions(t, path))
	st := storetest.OpenAt(t, path, time.Now)

	t.Run("no row is written again", func(t *testing.T) {
		after := withoutTypeDescription(migrated)
		for i, line := range after {
			after[i] = strings.TrimSuffix(line, ", voice_outcome=<nil>, voice_at=<nil>, transcript=<nil>, transcript_model=<nil>"+
				", screen_outcome=<nil>, screen_at=<nil>, screen_text=<nil>, screen_shown=<nil>, screen_model=<nil>, screen_prompt_version=<nil>")
		}
		if !slices.Equal(before, after) {
			t.Error("rows changed by the migration")
		}
		item, err := st.Item(t.Context(), seed.UserID, seed.Analysed)
		if err != nil || item.VoiceOutcome != nil || item.VoiceAt != nil || item.Transcript != nil {
			t.Errorf("item %+v, %v; want it without voice", item, err)
		}
	})

	t.Run("the base refuses what no listening writes", func(t *testing.T) {
		linkOnly := extracted(t, st, seed.UserID, link("https://le-cap.example.com/a"), store.Extraction{Mode: "fallback", LinkOnly: true}).ID
		for name, c := range map[string]struct{ id, set string }{
			"an unknown outcome":                 {seed.Analysed, "voice_outcome = 'heard'"},
			"a transcript without voice read":    {seed.Analysed, "voice_outcome = 'no_speech', transcript = 'x'"},
			"a transcript never listened to":     {seed.Analysed, "transcript = 'x'"},
			"the voice of an item in link alone": {linkOnly, "voice_outcome = 'read', transcript = 'x'"},
		} {
			if _, err := rawDB(t, path).ExecContext(t.Context(), `UPDATE items SET `+c.set+` WHERE id = ?`, c.id); err == nil {
				t.Errorf("%s is accepted", name)
			}
		}
	})
}
