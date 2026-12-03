package store_test

import (
	"context"
	"encoding/json"
	"fmt"
	"runtime"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// BenchmarkMergeCategory merges a category of 5,000 items (25 full nights, RG-32), each with a
// content of 15 KB, a fiche of 6 KB and a note, on a real database, while a capture waits for the
// write lock (manage-categories design D6: under 1 s on the Mac). It reports the longest merge, and
// the longest wait of a capture sent once a merge started.
func BenchmarkMergeCategory(b *testing.B) {
	// The id of the category keeps its stored size, as between two categories of a young database.
	b.Run("rows of the same size", func(b *testing.B) { benchmarkMerge(b, false) })
	// Each merge goes from an id of one byte to one of two, or back: the size of every row changes,
	// so SQLite rewrites it whole, the worst case.
	b.Run("rows of another size", func(b *testing.B) { benchmarkMerge(b, true) })
}

func benchmarkMerge(b *testing.B, resize bool) {
	const n = 5000
	ctx := context.Background()
	clock := newClock()
	st, path := storetest.OpenWithClock(b, clock.Now)
	userID, err := st.CreateUser(ctx, "owner", "hash")
	if err != nil {
		b.Fatal(err)
	}
	var low, high []int64
	for i := range 260 {
		id := storetest.AddCategory(b, path, userID, storetest.NewCategory{Name: fmt.Sprintf("Racine %d", i), Status: "active"})
		if id < 128 {
			low = append(low, id)
		} else {
			high = append(high, id)
		}
	}
	chain := low
	if resize {
		chain = nil
		for i := range low {
			chain = append(chain, low[i], high[i])
		}
	}
	step := strings.Repeat("Une étape fictive de la recette. ", 18)
	fiche, err := json.Marshal(map[string]any{
		"template": "tip", "tip": step, "steps": []string{step, step, step, step, step, step, step, step}, "materials": []string{}, "warnings": []string{},
	})
	if err != nil {
		b.Fatal(err)
	}
	content, note := strings.Repeat("Un contenu extrait fictif. ", 560), strings.Repeat("Une note de capture fictive. ", 10)
	newLink := func(i int) store.NewItem {
		url := fmt.Sprintf("https://www.example.com/articles/%d", i)
		return store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &url, NormalizedURL: &url, UserNote: &note}
	}
	for i := range n {
		clock.Advance(time.Second)
		item, _, err := st.CaptureItem(ctx, userID, newLink(i), nil)
		if err != nil {
			b.Fatal(err)
		}
		if _, err := st.WriteExtraction(ctx, userID, item.ID, store.Extraction{Mode: "full", ContentText: &content}); err != nil {
			b.Fatal(err)
		}
		written, err := st.WriteCallAnalysis(ctx, userID, item.ID, store.Provenance{Model: "claude-haiku-test", PromptVersion: 3, EnvelopeVersion: 1},
			store.Analysis{
				Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: chain[0]}, Tags: []string{"go", "testing"},
				Title: fmt.Sprintf("Un titre fictif, numéro %d", i), FicheJSON: fiche, SearchText: step,
				Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
			})
		if err != nil || written.Settlement != store.SettledAnalyzed {
			b.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
		}
	}

	var longestMerge, longestWait time.Duration
	round := 0
	for b.Loop() {
		if round+1 >= len(chain) {
			b.Fatal("no root left to merge into: lower -benchtime")
		}
		started := make(chan struct{})
		type outcome struct {
			took time.Duration
			err  error
		}
		done := make(chan outcome, 1)
		go func(from, into int64) {
			close(started)
			begin := time.Now()
			merged, err := st.MergeCategory(ctx, userID, from, into)
			if err == nil && merged.MovedItems != n {
				err = fmt.Errorf("%d items moved", merged.MovedItems)
			}
			done <- outcome{time.Since(begin), err}
		}(chain[round], chain[round+1])
		<-started
		runtime.Gosched()
		begin := time.Now()
		if _, _, err := st.CaptureItem(ctx, userID, newLink(n+round), nil); err != nil {
			b.Fatalf("capture during the merge: %v", err)
		}
		wait := time.Since(begin)
		merge := <-done
		if merge.err != nil {
			b.Fatal(merge.err)
		}
		longestMerge, longestWait = max(longestMerge, merge.took), max(longestWait, wait)
		round++
	}
	b.ReportMetric(float64(longestMerge.Milliseconds()), "longest-merge-ms")
	b.ReportMetric(float64(longestWait.Milliseconds()), "longest-capture-ms")
}
