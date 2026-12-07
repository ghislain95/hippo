package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
)

func TestWriteParams(t *testing.T) {
	t.Parallel()
	t.Run("writes the params of the batch segment of the item, byte for byte", func(t *testing.T) {
		e := newEnv(t)
		userID := e.user(t, "owner")
		ids := []string{
			e.link(t, userID, "https://example.com/a", ptr("Une note de capture"), full),
			e.note(t, userID, "Une note\nsur deux lignes"),
		}
		img, _ := e.image(t, userID, imagetest.JPEG(64, 48), "image/jpeg", nil)
		ids = append(ids, img)
		queue, err := e.st.AnalysisQueue(context.Background(), userID, analysis.MaxBatchItems)
		if err != nil {
			t.Fatal(err)
		}
		reqs := e.requests(t, userID, 0)
		for _, item := range queue {
			if added, err := reqs.Add(context.Background(), item); err != nil || !added {
				t.Fatalf("Add = %v, %v", added, err)
			}
		}
		raw, _ := assemble(t, reqs, ids)
		var batch struct {
			Requests []struct {
				CustomID string          `json:"custom_id"`
				Params   json.RawMessage `json:"params"`
			} `json:"requests"`
		}
		if err := json.Unmarshal(raw, &batch); err != nil {
			t.Fatal(err)
		}
		for i, id := range ids {
			var buf bytes.Buffer
			size, err := reqs.WriteParams(&buf, id)
			if err != nil || size != int64(buf.Len()) {
				t.Fatalf("WriteParams(%s) = %d, %v; wrote %d", id, size, err, buf.Len())
			}
			if batch.Requests[i].CustomID != id || !bytes.Equal(buf.Bytes(), batch.Requests[i].Params) {
				t.Errorf("params of %s:\n%s\nwant the batch's:\n%s", id, buf.Bytes(), batch.Requests[i].Params)
			}
			if bytes.Contains(buf.Bytes(), []byte("custom_id")) {
				t.Errorf("params of %s carry a custom_id", id)
			}
		}
	})

	t.Run("refuses an item without request", func(t *testing.T) {
		e := newEnv(t)
		reqs := e.requests(t, e.user(t, "owner"), 0)
		if _, err := reqs.WriteParams(&bytes.Buffer{}, "01JB8Z6Q4M1X2Y3Z4A5B6C7DZZ"); err == nil {
			t.Error("WriteParams of an unknown id = nil error")
		}
	})
}
