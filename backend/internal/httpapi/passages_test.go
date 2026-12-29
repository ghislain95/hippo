package httpapi_test

import (
	"fmt"
	"log/slog"
	"net/http"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What a user changes, annotates, adds and removes in a fiche (RG-164, RG-165, ADR-0062): one subtest per
// scenario of openspec/changes/fiche-passages/specs/item-editing and item-reading, named after it. What
// leaves for the AI is in passages_private_test.go. Every text is invented.

// passageID is the identifier of the n-th record of a test.
func passageID(n int) string { return fmt.Sprintf("01KDPASSAGE0000000000%05d", n) }

// ficheAt is the value of fiche at path: steps/0, details/1/body, tldr.
func ficheAt(t *testing.T, fiche any, path string) any {
	t.Helper()
	for part := range strings.SplitSeq(path, "/") {
		switch in := fiche.(type) {
		case map[string]any:
			fiche = in[part]
		case []any:
			n, err := strconv.Atoi(part)
			if err != nil || n >= len(in) {
				t.Fatalf("no %s in the fiche", path)
			}
			fiche = in[n]
		default:
			t.Fatalf("no %s in the fiche", path)
		}
	}
	return fiche
}

// did is the record n of what the user does to the passage path of item, as an answer gives it: text is nil
// for a removal.
func did(t *testing.T, item map[string]any, n int, change, path string, text any) members {
	t.Helper()
	record := members{
		"id": passageID(n), "change": change, "analyzed_at": item["analyzed_at"], "path": path,
		"hippo_text": "", "hippo_quantity": nil, "text": text, "quantity": nil,
	}
	switch hippo := ficheAt(t, item["fiche"], path).(type) {
	case string:
		record["hippo_text"] = hippo
	case map[string]any:
		record["hippo_text"], record["hippo_quantity"] = hippo["name"], hippo["quantity"]
	}
	return record
}

func (m members) with(name string, value any) members {
	other := members{}
	for k, v := range m {
		other[k] = v
	}
	other[name] = value
	return other
}

func passageBody(record members) members { return members{"passage": record} }

// written sends the record on the item id of the owner, and returns the answer.
func (f fixture) written(t *testing.T, id string, record members) map[string]any {
	t.Helper()
	f.clock.Advance(time.Minute)
	return f.patchOK(t, id, passageBody(record).json(t))
}

// wantPassages checks the records of an answered item, in their order.
func wantPassages(t *testing.T, item map[string]any, want ...members) {
	t.Helper()
	got, ok := item["passages"].([]any)
	if !ok || len(got) != len(want) {
		t.Fatalf("passages = %v, want %d: %v", item["passages"], len(want), want)
	}
	for i := range want {
		if !reflect.DeepEqual(got[i], map[string]any(want[i])) {
			t.Errorf("passage %d = %v\nwant %v", i, got[i], want[i])
		}
	}
}

// exampleItem is an analysed link of the owner with the example fiche of template, as GET answers it.
func (f fixture) exampleItem(t *testing.T, template string) (string, map[string]any) {
	t.Helper()
	id := f.extracted(t, "modele-"+template)
	f.analyse(t, id, template, jsonOf(t, exampleFiche(t, template)))
	return id, f.detail(t, id)
}

// reanalysed queues the item id of the owner again and analyses it as tipFiche.
func (f fixture) reanalysed(t *testing.T, id string) {
	t.Helper()
	f.clock.Advance(time.Minute)
	if _, err := f.store.RetryItem(t.Context(), f.userID, id); err != nil {
		t.Fatalf("RetryItem: %v", err)
	}
	f.analyse(t, id, "tip", tipFiche)
}

// passageRefused checks that the body is refused as one outside the contract, and that nothing is written.
func (f fixture) passageRefused(t *testing.T, id string, body members) {
	t.Helper()
	before := f.storedItem(t, f.userID, id)
	f.clock.Advance(time.Minute)
	assertProblemType(t, f.patchItem(t, testToken, id, body.json(t)), http.StatusBadRequest, blankType)
	f.wantStored(t, id, before)
}

// Requirement « A passage of a fiche can be changed, annotated, removed or added ».
func TestPassageWritten(t *testing.T) {
	t.Parallel()

	t.Run("A changed passage is kept beside the fiche", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		before := f.storedItem(t, f.userID, id)
		record := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre.")
		got := f.written(t, id, record)
		wantPassages(t, got, record)
		if !reflect.DeepEqual(got["fiche"], item["fiche"]) {
			t.Errorf("fiche %v, want the one of Hippo", got["fiche"])
		}
		after := f.storedItem(t, f.userID, id)
		if after.ChangeSeq != before.ChangeSeq+1 || !after.UpdatedAt.After(before.UpdatedAt) {
			t.Errorf("change_seq %d → %d, want one more", before.ChangeSeq, after.ChangeSeq)
		}
		wantPassages(t, f.detail(t, id), record)
	})

	t.Run("Three things done to one passage are kept side by side", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		changed, annotated := did(t, item, 3, "changed", "steps/0", "Tiédir le vinaigre."), did(t, item, 2, "annotated", "steps/0", "Ouvrir la fenêtre.")
		removed := did(t, item, 1, "removed", "steps/0", nil)
		f.written(t, id, changed)
		f.written(t, id, annotated)
		wantPassages(t, f.written(t, id, removed), changed, annotated, removed)
	})

	t.Run("The same write sent twice is one write", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		first, second := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."), did(t, item, 2, "added", "steps/2", "Aérer.")
		f.written(t, id, first)
		f.written(t, id, second)
		before := f.storedItem(t, f.userID, id)
		wantPassages(t, f.written(t, id, first), first, second)
		wantPassages(t, f.written(t, id, first.with("text", " Tiédir le vinaigre.\n")), first, second) // once cleaned
		f.wantStored(t, id, before)
	})

	t.Run("a removal and a passage of the same id, sent twice, are one write", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		first, other := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."), did(t, item, 2, "changed", "steps/0", "Chauffer doucement.")
		body := members{"passage": first, "removed_passage": passageID(1)}.json(t)
		f.patchOK(t, id, body)
		f.written(t, id, other)
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		wantPassages(t, f.patchOK(t, id, body), first, other) // the other keeps the place
		f.wantStored(t, id, before)
	})

	t.Run("A second text replaces the first", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		first, other := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."), did(t, item, 2, "annotated", "tip", "Essayé.")
		f.written(t, id, first)
		f.written(t, id, other)
		second := first.with("text", "Chauffer doucement.")
		wantPassages(t, f.written(t, id, second), other, second) // the last written is last
	})

	t.Run("Another user's item is not found", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		before := f.storedItem(t, f.userID, id)
		record := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre.")
		assertProblemType(t, f.patchItem(t, otherToken, id, passageBody(record).json(t)), http.StatusNotFound, blankType)
		assertProblemType(t, f.patchItem(t, otherToken, id, members{"removed_passage": passageID(1)}.json(t)), http.StatusNotFound, blankType)
		f.wantStored(t, id, before)
		wantPassages(t, f.detail(t, id))
	})

	t.Run("A private item takes a passage", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.patchOK(t, id, `{"is_private": true}`)
		record := did(t, item, 1, "annotated", "tip", "À refaire en mars.")
		got := f.written(t, id, record)
		wantPassages(t, got, record)
		assertMembers(t, got, map[string]any{"is_private": true})
	})

	t.Run("a passage and other members of one body are one write", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		first, second := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."), did(t, item, 2, "changed", "steps/0", "Chauffer doucement.")
		f.written(t, id, first)
		before := f.storedItem(t, f.userID, id)
		got := f.patchOK(t, id, members{"passage": second, "removed_passage": passageID(1), "is_pinned": true}.json(t))
		wantPassages(t, got, second)
		assertMembers(t, got, map[string]any{"is_pinned": true})
		if after := f.storedItem(t, f.userID, id); after.ChangeSeq != before.ChangeSeq+1 {
			t.Errorf("change_seq %d → %d, want one more", before.ChangeSeq, after.ChangeSeq)
		}
		// The removal comes first: the record sent with it stays.
		wantPassages(t, f.patchOK(t, id, members{"passage": second.with("text", "Chauffer."), "removed_passage": passageID(2)}.json(t)), second.with("text", "Chauffer."))
	})
}

// Requirement « The text of Hippo is put back by removing the record ».
func TestPassagePutBack(t *testing.T) {
	t.Parallel()

	t.Run("The text of Hippo is put back", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.written(t, id, did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."))
		got := f.patchOK(t, id, members{"removed_passage": passageID(1)}.json(t))
		wantPassages(t, got)
		if !reflect.DeepEqual(got["fiche"], item["fiche"]) {
			t.Errorf("fiche %v, want the one of Hippo", got["fiche"])
		}
		if columns := storetest.ItemAnalysisColumns(t, f.dbPath, f.userID, id); columns.Passages != nil || columns.ShownText != nil {
			t.Errorf("passages %v, shown_text %v, want NULL", columns.Passages, columns.ShownText)
		}
	})

	t.Run("Writing the text of Hippo again puts it back", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "recipe")
		step, flour := did(t, item, 1, "changed", "steps/0", "Cuire."), did(t, item, 2, "changed", "ingredients/0", "linguine").with("quantity", "250 g")
		f.written(t, id, step)
		wantPassages(t, f.written(t, id, flour), step, flour)
		wantPassages(t, f.written(t, id, step.with("text", step["hippo_text"].(string)+" ")), flour)
		// An ingredient says what Hippo says by its name and its quantity.
		renamed := flour.with("text", flour["hippo_text"])
		wantPassages(t, f.written(t, id, renamed), renamed)
		wantPassages(t, f.written(t, id, flour.with("text", flour["hippo_text"]).with("quantity", " 200  g ")))
		// Never written, it changes nothing.
		before := f.storedItem(t, f.userID, id)
		wantPassages(t, f.written(t, id, did(t, item, 3, "changed", "steps/1", did(t, item, 3, "changed", "steps/1", nil)["hippo_text"])))
		f.wantStored(t, id, before)
	})

	t.Run("A record already removed changes nothing", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.written(t, id, did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."))
		f.patchOK(t, id, members{"removed_passage": passageID(1)}.json(t))
		before := f.storedItem(t, f.userID, id)
		f.clock.Advance(time.Minute)
		wantPassages(t, f.patchOK(t, id, members{"removed_passage": passageID(1)}.json(t)))
		f.wantStored(t, id, before)
	})
}

// Requirement « The words of a passage are bounded and cleaned ».
func TestPassageBounds(t *testing.T) {
	t.Parallel()

	t.Run("The edges are trimmed", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		record := did(t, item, 1, "changed", "tip", "  Une ligne.\n\nUne autre.  ")
		wantPassages(t, f.written(t, id, record), record.with("text", "Une ligne.\n\nUne autre."))
	})

	t.Run("An empty or too long text is refused", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		for _, change := range []string{"changed", "annotated", "added"} {
			for _, text := range []any{" \n ", strings.Repeat("é", 10_001), nil} {
				f.passageRefused(t, id, passageBody(did(t, item, 1, change, "steps/0", text)))
			}
		}
		longest := strings.Repeat("é", 10_000)
		record := did(t, item, 1, "changed", "steps/0", "\n"+longest+" ")
		wantPassages(t, f.written(t, id, record), record.with("text", longest)) // counted once cleaned
	})

	t.Run("A quantity goes with an ingredient only", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "recipe")
		pasta := did(t, item, 1, "changed", "ingredients/0", "linguine")
		wantPassages(t, f.written(t, id, pasta.with("quantity", " 250 \n g ")), pasta.with("quantity", "250 g"))
		wantPassages(t, f.written(t, id, pasta.with("quantity", " ")), pasta) // blank, none
		step := did(t, item, 2, "changed", "steps/0", "Cuire.")
		f.passageRefused(t, id, passageBody(step.with("quantity", "250 g")))
		f.passageRefused(t, id, passageBody(step.with("hippo_quantity", "250 g")))
		f.passageRefused(t, id, passageBody(pasta.with("quantity", strings.Repeat("9", 201))))
		f.passageRefused(t, id, passageBody(did(t, item, 3, "removed", "ingredients/0", nil).with("quantity", "250 g")))
	})

	t.Run("A record too many is refused", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		for n := range store.MaxPassages {
			f.patchOK(t, id, passageBody(did(t, item, n, "added", "tip", "Ajout.")).json(t))
		}
		f.passageRefused(t, id, passageBody(did(t, item, store.MaxPassages, "added", "tip", "Un de trop.")))
		got := f.written(t, id, did(t, item, 7, "added", "tip", "Un autre texte."))
		if n := len(got["passages"].([]any)); n != store.MaxPassages {
			t.Errorf("%d passages, want %d", n, store.MaxPassages)
		}
	})

	t.Run("a body outside the contract is refused", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		good := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre.")
		for what, record := range map[string]members{
			"an id that is no ULID":       good.with("id", "un"),
			"a lower case id":             good.with("id", strings.ToLower(passageID(1))),
			"an unknown change":           good.with("change", "moved"),
			"a removal with a text":       good.with("change", "removed"),
			"a removal with a blank text": good.with("change", "removed").with("text", ""),
			"a path of another form":      good.with("path", "Steps/0"),
			"a path too deep":             good.with("path", "steps/0/body/1"),
			"an index too long":           good.with("path", "steps/12345"),
			"an empty path":               good.with("path", ""),
			"a member of nobody":          good.with("note", "x"),
			"a null analysis":             good.with("analyzed_at", nil),
			"a null text of Hippo":        good.with("hippo_text", nil),
			"a date before the year 0":    good.with("analyzed_at", "0000-01-01T00:00:00+01:00"),
			"a date after the year 9999":  good.with("analyzed_at", "9999-12-31T23:59:59-01:00"),
			"a text of Hippo too long":    good.with("hippo_text", strings.Repeat("a", 50_001)),
		} {
			t.Run(what, func(t *testing.T) { f.passageRefused(t, id, passageBody(record)) })
		}
		for name := range good {
			missing := good.with("", nil)
			delete(missing, "")
			delete(missing, name)
			t.Run("without "+name, func(t *testing.T) { f.passageRefused(t, id, passageBody(missing)) })
		}
		f.passageRefused(t, id, members{"passage": nil, "is_pinned": true})
		f.passageRefused(t, id, members{"removed_passage": nil, "is_pinned": true})
		f.passageRefused(t, id, members{"removed_passage": "un"})
	})
}

// Requirement « Words written on a fiche replaced meanwhile are kept ».
func TestPassageOfAFormerFiche(t *testing.T) {
	t.Parallel()

	t.Run("Words that arrive after a reanalysis are kept", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.reanalysed(t, id)
		changed := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre.")
		wantPassages(t, f.written(t, id, changed), changed)
		before := f.storedItem(t, f.userID, id)
		wantPassages(t, f.written(t, id, did(t, item, 2, "removed", "steps/1", nil)), changed)
		f.wantStored(t, id, before)
	})

	t.Run("An unknown passage is kept", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		record := did(t, item, 1, "annotated", "tip", "À voir.").with("path", "unknown_field/3")
		wantPassages(t, f.written(t, id, record), record)
	})

	t.Run("an item without a fiche keeps the words", func(t *testing.T) {
		f := newFixture(t)
		_, item := f.exampleItem(t, "tip")
		id := f.newLink(t, testToken, false)
		record := did(t, item, 1, "changed", "tip", "Un zanzibar fictif.")
		wantPassages(t, f.written(t, id, record), record)
		wantPassages(t, f.written(t, id, did(t, item, 2, "removed", "tip", nil)), record)
		wantIDs(t, "the words kept", f.search(t, "zanzibar").IDs, id)
	})
}

// Requirement « Writing a passage changes nothing else of the item ».
func TestPassageLeavesTheRest(t *testing.T) {
	t.Parallel()

	t.Run("The reading goes on", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		capturedItem(t, f.putProgress(t, testToken, id, `{"read_progress": 0.4}`), http.StatusOK)
		f.completedAs(t, testToken, doneBody(*f.review(t, testToken).ReviewedUntil))
		before := f.detail(t, id)
		after := f.written(t, id, did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre."))
		for name, value := range before {
			if name != "passages" && name != "updated_at" && !reflect.DeepEqual(after[name], value) {
				t.Errorf("%s = %v, want %v", name, after[name], value)
			}
		}
		assertMembers(t, after, map[string]any{"read_progress": 0.4, "read_status": "in_progress", "status": "analyzed"})
		if n := len(f.review(t, testToken).Items); n != 0 {
			t.Errorf("%d items to review, want none", n)
		}
	})

	t.Run("The words of a passage are not logged", func(t *testing.T) {
		f := newFixture(t)
		f.logLevel.Set(slog.LevelDebug)
		id, item := f.exampleItem(t, "tip")
		f.written(t, id, did(t, item, 1, "changed", "steps/0", "Le zanzibar."))
		f.passageRefused(t, id, passageBody(did(t, item, 2, "annotated", "steps/0", strings.Repeat("zanzibar ", 2000))))
		f.passageRefused(t, id, passageBody(did(t, item, 2, "annotated", "steps/0", "zanzibar").with("analyzed_at", "zanzibar")))
		if logs := f.logs.String(); strings.Contains(logs, "zanzibar") || strings.Contains(logs, "vinaigre") {
			t.Errorf("the logs hold a word of a passage:\n%s", logs)
		}
		if !strings.Contains(f.logs.String(), id) {
			t.Error("the logs do not name the item")
		}
	})
}

// Requirement « An item carries the passages of its user ».
func TestPassagesSynced(t *testing.T) {
	t.Parallel()

	t.Run("The sync brings a passage to the other iPhone", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		_, token := f.fullSync(t)
		record := did(t, item, 1, "changed", "steps/0", "Tiédir le vinaigre.")
		f.written(t, id, record)
		var synced []map[string]any
		for _, p := range f.syncPages(t, testToken, params("sync_token", token, "limit", "100")) {
			synced = append(synced, p.Items...)
		}
		if len(synced) != 1 || key(synced[0]) != id {
			t.Fatalf("%d items synced, want the one written", len(synced))
		}
		wantPassages(t, synced[0], record)
		if !reflect.DeepEqual(synced[0]["fiche"], item["fiche"]) {
			t.Errorf("fiche %v, want the one of Hippo", synced[0]["fiche"])
		}
	})
}

// Requirement « The search reads the version of the user ».
func TestPassagesSearched(t *testing.T) {
	t.Parallel()
	// onlyOne is a fiche whose second step alone holds zanzibar.
	const onlyOne = `{"template":"tip","tip":"Une astuce fictive.","steps":["Faire ceci.","Un zanzibar."],"materials":[],"warnings":[]}`

	t.Run("A word of the user is found", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "recipe")
		f.written(t, id, did(t, item, 1, "changed", "steps/0", "Cuire au zanzibar."))
		f.written(t, id, did(t, item, 2, "added", "ingredients/0", "pangolin").with("quantity", "3 samarcandes"))
		f.written(t, id, did(t, item, 3, "annotated", "tips/0", "Vrai chez Trébizonde."))
		for _, word := range []string{"zanzibar", "pangolin", "samarcandes", "trebizonde", "parmesan"} {
			wantIDs(t, word, f.search(t, word).IDs, id)
		}
	})

	t.Run("The replaced text is no longer found", func(t *testing.T) {
		f := newFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", onlyOne)
		item := f.detail(t, id)
		wantIDs(t, "before", f.search(t, "zanzibar").IDs, id)
		f.written(t, id, did(t, item, 1, "changed", "steps/1", "Un autre mot."))
		wantIDs(t, "changed", f.search(t, "zanzibar").IDs)
		f.patchOK(t, id, `{"tags": ["essai"]}`) // the triggers of the tags write the same text
		wantIDs(t, "changed, tagged", f.search(t, "zanzibar").IDs)
		f.patchOK(t, id, members{"removed_passage": passageID(1)}.json(t))
		wantIDs(t, "put back", f.search(t, "zanzibar").IDs, id)
	})

	t.Run("A removed passage is not found", func(t *testing.T) {
		f := newFixture(t)
		id := f.extracted(t, "a")
		f.analyse(t, id, "tip", onlyOne)
		f.written(t, id, did(t, f.detail(t, id), 1, "removed", "steps/1", nil))
		wantIDs(t, "removed", f.search(t, "zanzibar").IDs)
	})

	t.Run("Words gone down are found", func(t *testing.T) {
		f := newFixture(t)
		id, item := f.exampleItem(t, "tip")
		f.written(t, id, did(t, item, 1, "changed", "steps/0", "Un zanzibar."))
		f.reanalysed(t, id)
		wantIDs(t, "gone down", f.search(t, "zanzibar").IDs, id)
		wantIDs(t, "the new fiche", f.search(t, "fictive").IDs, id)
		if ids := f.search(t, "paroi").IDs; slices.Contains(ids, id) {
			t.Error("the words of the former fiche are still found")
		}
	})
}
