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

// The sizes of a merge of types or tags (manage-types-and-tags design D11: under 1 s on the Mac):
// 5,000 items (25 full nights, RG-32), each with a content of 15 KB, a fiche of 6 KB and a note, on
// a real database, while a capture waits for the write lock. Each reports the longest merge, and
// the longest wait of a capture sent once a merge started.

// mergeChain is the number of types or tags a benchmark merges in turn, one merge per round.
const mergeChain = 40

// benchItems writes n analysed items, alternately of each of users, each written by a valid
// answer of answer(i), and returns their store, the path of its database and the users.
func benchItems(b *testing.B, n int, users int, answer func(i int) store.Analysis) (*store.Store, string, []string) {
	b.Helper()
	ctx := context.Background()
	clock := newClock()
	st, path := storetest.OpenWithClock(b, clock.Now)
	userIDs := make([]string, users)
	for i := range userIDs {
		id, err := st.CreateUser(ctx, fmt.Sprintf("user%d", i), fmt.Sprintf("hash%d", i))
		if err != nil {
			b.Fatal(err)
		}
		userIDs[i] = id
	}
	content, note := strings.Repeat("Un contenu extrait fictif. ", 560), strings.Repeat("Une note de capture fictive. ", 10)
	for i := range n {
		clock.Advance(time.Second)
		userID := userIDs[i%users]
		item, _, err := st.CaptureItem(ctx, userID, benchLink(i, note), nil)
		if err != nil {
			b.Fatal(err)
		}
		if _, err := st.WriteExtraction(ctx, userID, item.ID, store.Extraction{Mode: "full", ContentText: &content}); err != nil {
			b.Fatal(err)
		}
		written, err := st.WriteCallAnalysis(ctx, userID, item.ID, store.Provenance{Model: "claude-haiku-test", PromptVersion: 3, EnvelopeVersion: 1},
			answer(i))
		if err != nil || written.Settlement != store.SettledAnalyzed {
			b.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
		}
	}
	return st, path, userIDs
}

// benchLink is the i-th link of a benchmark.
func benchLink(i int, note string) store.NewItem {
	url := fmt.Sprintf("https://www.example.com/articles/%d", i)
	return store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &url, NormalizedURL: &url, UserNote: &note}
}

// benchFiche is a fiche of about 6 KB of the template.
func benchFiche(b *testing.B, template string) (json.RawMessage, string) {
	b.Helper()
	step := strings.Repeat("Une étape fictive de la recette. ", 18)
	fiche, err := json.Marshal(map[string]any{
		"template": template, "summary": step, "sections": []map[string]string{
			{"heading": "Un", "body": step},
			{"heading": "Deux", "body": step},
			{"heading": "Trois", "body": step},
			{"heading": "Quatre", "body": step},
			{"heading": "Cinq", "body": step},
			{"heading": "Six", "body": step},
			{"heading": "Sept", "body": step},
			{"heading": "Huit", "body": step},
		}, "key_points": []string{},
	})
	if err != nil {
		b.Fatal(err)
	}
	return fiche, step
}

// mergeRounds merges rounds of the benchmark while a capture of userID waits, and reports the
// longest merge and wait.
func mergeRounds(b *testing.B, st *store.Store, userID string, merge func(round int) error) {
	b.Helper()
	ctx := context.Background()
	var longestMerge, longestWait time.Duration
	round := 0
	for b.Loop() {
		if round+1 >= mergeChain {
			b.Fatal("no type or tag left to merge into: lower -benchtime")
		}
		started := make(chan struct{})
		type outcome struct {
			took time.Duration
			err  error
		}
		done := make(chan outcome, 1)
		go func(r int) {
			close(started)
			begin := time.Now()
			err := merge(r)
			done <- outcome{time.Since(begin), err}
		}(round)
		<-started
		runtime.Gosched()
		begin := time.Now()
		if _, _, err := st.CaptureItem(ctx, userID, benchLink(100000+round, "Une note."), nil); err != nil {
			b.Fatalf("capture during the merge: %v", err)
		}
		wait := time.Since(begin)
		merged := <-done
		if merged.err != nil {
			b.Fatal(merged.err)
		}
		longestMerge, longestWait = max(longestMerge, merged.took), max(longestWait, wait)
		round++
	}
	b.ReportMetric(float64(longestMerge.Milliseconds()), "longest-merge-ms")
	b.ReportMetric(float64(longestWait.Milliseconds()), "longest-capture-ms")
}

// BenchmarkMergeContentType merges a proposed type of 5,000 items, of two users, into the next
// proposed type, round after round.
func BenchmarkMergeContentType(b *testing.B) {
	const n = 5000
	ctx := context.Background()
	fiche, step := benchFiche(b, "generic")
	st, _, users := benchItems(b, n, 2, func(i int) store.Analysis {
		return store.Analysis{
			Type:     store.TypeChoice{Proposed: &store.ProposedType{Key: "type_0", Name: "Type 0", Reason: "Raison fictive"}},
			Template: "generic", Category: store.CategoryChoice{Proposed: &store.ProposedCategory{Name: "Racine", Description: "Fictive", Reason: "Fictive"}},
			Tags: []string{"go", "testing"}, Title: fmt.Sprintf("Un titre fictif, numéro %d", i), FicheJSON: fiche, SearchText: step,
			Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
		}
	})
	// The rest of the chain, proposed by one more answer each.
	for k := 1; k < mergeChain; k++ {
		item, _, err := st.CaptureItem(ctx, users[0], benchLink(n+k, "Une note."), nil)
		if err != nil {
			b.Fatal(err)
		}
		if _, err := st.WriteExtraction(ctx, users[0], item.ID, store.Extraction{Mode: "fallback"}); err != nil {
			b.Fatal(err)
		}
		key := fmt.Sprintf("type_%d", k)
		if _, err := st.WriteCallAnalysis(ctx, users[0], item.ID, store.Provenance{Model: "claude-haiku-test", PromptVersion: 3, EnvelopeVersion: 1},
			store.Analysis{
				Type:     store.TypeChoice{Proposed: &store.ProposedType{Key: key, Name: "Type " + key, Reason: "Raison fictive"}},
				Template: "generic", Category: store.CategoryChoice{Proposed: &store.ProposedCategory{Name: "Racine", Description: "Fictive", Reason: "Fictive"}},
				Tags: []string{"go", "testing"}, Title: "Un titre", FicheJSON: fiche, SearchText: step, Language: "fr", Freshness: "timeless",
				ContentOK: true, SchemaVersion: 1,
			}); err != nil {
			b.Fatal(err)
		}
	}
	mergeRounds(b, st, users[0], func(round int) error {
		merged, err := st.MergeContentType(ctx, users[0], fmt.Sprintf("type_%d", round), fmt.Sprintf("type_%d", round+1))
		if err == nil && merged.MovedItems < n {
			err = fmt.Errorf("%d items moved", merged.MovedItems)
		}
		return err
	})
}

// BenchmarkMergeTag merges a tag of 5,000 items, 500 of which carry the target too, into the next
// tag, round after round: the search rows of the items are rewritten (design D6), the heavy part.
func BenchmarkMergeTag(b *testing.B) {
	const n = 5000
	ctx := context.Background()
	fiche, step := benchFiche(b, "generic")
	// Item i carries tag_0 and four of the tags of the chain, so that each tag_k (k ≥ 1) is carried
	// by 500 items: the reunited items of the round that merges into it.
	st, path, users := benchItems(b, n, 1, func(i int) store.Analysis {
		tags := []string{"tag-0"}
		for m := range 4 {
			if k := 1 + i/500 + 10*m; k < mergeChain {
				tags = append(tags, fmt.Sprintf("tag-%d", k))
			}
		}
		if len(tags) < 2 {
			tags = append(tags, "testing")
		}
		return store.Analysis{
			Type: store.TypeChoice{Proposed: &store.ProposedType{Key: "podcast", Name: "Podcast", Reason: "Raison fictive"}}, Template: "generic",
			Category: store.CategoryChoice{Proposed: &store.ProposedCategory{Name: "Racine", Description: "Fictive", Reason: "Fictive"}},
			Tags:     tags, Title: fmt.Sprintf("Un titre fictif, numéro %d", i), FicheJSON: fiche, SearchText: step,
			Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
		}
	})
	ids := storetest.TagIDs(b, path, users[0])
	mergeRounds(b, st, users[0], func(round int) error {
		merged, err := st.MergeTag(ctx, users[0], ids[fmt.Sprintf("tag-%d", round)], ids[fmt.Sprintf("tag-%d", round+1)])
		if err == nil && (merged.MovedItems != n || merged.Reunited != 500) {
			err = fmt.Errorf("%d items moved, %d reunited", merged.MovedItems, merged.Reunited)
		}
		return err
	})
}
