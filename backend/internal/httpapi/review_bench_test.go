package httpapi_test

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"runtime"
	"runtime/metrics"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/auth"
	"github.com/ghislain95/hippo/backend/internal/httpapi"
	"github.com/ghislain95/hippo/backend/internal/review"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// BenchmarkReview reads a review of 2,000 items (ten full nights, RG-32), each with a fiche of
// about 6 KB, a capture note and five tags, through the real handler on a real database: the
// measure of the unpaginated review (morning-review design D4). It reports the size of the
// response and the peak of live and not yet collected heap over the state before the requests.
func BenchmarkReview(b *testing.B) {
	const n = 2000
	ctx := context.Background()
	clock := &testClock{now: dec3(2, 0, 0, 0)}
	st, _ := storetest.OpenWithClock(b, clock.Now)
	userID, err := st.EnsureSingleUser(ctx, auth.HashToken(testToken))
	if err != nil {
		b.Fatal(err)
	}
	categories, err := st.Categories(ctx, userID)
	if err != nil {
		b.Fatal(err)
	}
	step := strings.Repeat("Une étape fictive de la recette. ", 18)
	fiche, err := json.Marshal(map[string]any{
		"template": "tip", "tip": step, "steps": []string{step, step, step, step, step, step, step, step}, "materials": []string{}, "warnings": []string{},
	})
	if err != nil {
		b.Fatal(err)
	}
	note := strings.Repeat("Une note de capture fictive. ", 10)
	for i := range n {
		clock.Advance(time.Second)
		in := linkTo(fmt.Sprintf("https://www.example.com/articles/2026/12/un-article-fictif-numero-%d", i))
		in.UserNote = &note
		item, _, err := st.CaptureItem(ctx, userID, in, nil)
		if err != nil {
			b.Fatal(err)
		}
		if _, err := st.WriteExtraction(ctx, userID, item.ID, store.Extraction{Mode: "full", ContentText: ptrTo("Le contenu.")}); err != nil {
			b.Fatal(err)
		}
		written, err := st.WriteCallAnalysis(ctx, userID, item.ID,
			store.Provenance{Model: "claude-haiku-4-5", PromptVersion: 3, EnvelopeVersion: 1},
			store.Analysis{
				Type: store.TypeChoice{Key: "tip"}, Template: "tip", Category: store.CategoryChoice{ID: categories[i%len(categories)].ID},
				Tags:  []string{"go", "testing", "cuisine", fmt.Sprintf("tag-%d", i%100), fmt.Sprintf("autre-%d", i%50)},
				Title: fmt.Sprintf("Un titre fictif d'une longueur ordinaire, numéro %d", i), FicheJSON: fiche, SearchText: step,
				Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
			})
		if err != nil || written.Settlement != store.SettledAnalyzed {
			b.Fatalf("WriteCallAnalysis = %+v, %v", written, err)
		}
	}
	handler := httpapi.NewServer(httpapi.Options{
		Store: st, Auth: auth.NewSingleUser(userID, auth.HashToken(testToken)), Reviews: review.NewService(st),
		Logger: slog.New(slog.DiscardHandler), Version: "test",
	})
	runtime.GC()
	base := heapObjects()
	var peak atomic.Uint64
	stop, stopped := make(chan struct{}), make(chan struct{})
	go func() {
		defer close(stopped)
		ticker := time.NewTicker(time.Millisecond)
		defer ticker.Stop()
		for {
			select {
			case <-stop:
				return
			case <-ticker.C:
				peak.Store(max(peak.Load(), heapObjects()))
			}
		}
	}()
	size := 0
	b.ReportAllocs()
	for b.Loop() {
		req := httptest.NewRequestWithContext(ctx, http.MethodGet, "/api/review", nil)
		req.Header.Set("Authorization", "Bearer "+testToken)
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		if rec.Code != http.StatusOK {
			b.Fatalf("status %d: %s", rec.Code, rec.Body)
		}
		size = rec.Body.Len()
	}
	close(stop)
	<-stopped
	var body reviewBody
	req := httptest.NewRequestWithContext(ctx, http.MethodGet, "/api/review", nil)
	req.Header.Set("Authorization", "Bearer "+testToken)
	rec := httptest.NewRecorder()
	handler.ServeHTTP(rec, req)
	if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil || len(body.Items) != n {
		b.Fatalf("%d items, %v; want %d", len(body.Items), err, n)
	}
	b.ReportMetric(float64(size), "response-B")
	b.ReportMetric(float64(peak.Load()-min(base, peak.Load())), "peak-heap-B")
}

// heapObjects is the memory of the heap's objects, live and not yet collected.
func heapObjects() uint64 {
	sample := []metrics.Sample{{Name: "/memory/classes/heap/objects:bytes"}}
	metrics.Read(sample)
	return sample[0].Value.Uint64()
}
