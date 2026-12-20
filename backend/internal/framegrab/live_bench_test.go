package framegrab

import (
	"bytes"
	"io"
	"runtime"
	"runtime/debug"
	"runtime/metrics"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/childproc"
)

// BenchmarkGrabLiveHeap measures what the grab keeps alive, under the guard of the child (its
// limits, GOMAXPROCS=2 as childproc.Env gives it): live-MB is the largest heap the collector found
// alive, read before each picture (/gc/heap/live:bytes), held-MB the largest memory the guard saw
// held, garbage included. Above the hard limit the guard ends the process, as it ends the child.
// It changes the memory limit and GOMAXPROCS of the process, and puts them back:
//
//	go test -tags noasm -run '^$' -bench GrabLiveHeap -benchtime 3x ./internal/framegrab/
func BenchmarkGrabLiveHeap(b *testing.B) {
	defer runtime.GOMAXPROCS(runtime.GOMAXPROCS(2))
	defer debug.SetMemoryLimit(debug.SetMemoryLimit(-1))
	for _, name := range []string{"large-1080.mp4", "long-100s.mp4"} {
		b.Run(name, func(b *testing.B) {
			video := fixture(b, name)
			sample := []metrics.Sample{{Name: "/gc/heap/live:bytes"}}
			var live, held uint64
			for b.Loop() {
				runtime.GC()
				watch := childproc.GuardEvery(ChildMemoryLimit, ChildMemoryLimit/softLimitDen*softLimitNum, watchInterval)
				stop := func() bool {
					metrics.Read(sample)
					live = max(live, sample[0].Value.Uint64())
					return false
				}
				ans, err := grab(bytes.NewReader(video), int64(len(video)), io.Discard, io.Discard, fullLimits, stop)
				held = max(held, watch.Peak())
				if err != nil || ans.Reason != ReasonOK {
					b.Fatalf("grab: %s, %v", ans.Reason, err)
				}
			}
			b.ReportMetric(float64(live)/(1<<20), "live-MB")
			b.ReportMetric(float64(held)/(1<<20), "held-MB")
		})
	}
}
