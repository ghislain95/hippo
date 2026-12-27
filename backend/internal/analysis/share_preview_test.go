package analysis_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"image"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/capture/imagetest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The scenarios of openspec/changes/link-preview/specs/item-analysis, one subtest each, named after it, and
// that of share-preview that comes while the night makes its batch; « A preview made private is never sent »
// goes through the API (internal/httpapi, TestPrivateSharePreview).

// post is an extracted post of Reddit of userID, the invented number n, with picture as its shared preview.
func (e *env) post(t *testing.T, userID string, n int, note *string, picture []byte) string {
	t.Helper()
	id := e.barePost(t, userID, n, note)
	e.addPreview(t, userID, id, picture)
	return id
}

// barePost is post without its preview.
func (e *env) barePost(t *testing.T, userID string, n int, note *string) string {
	t.Helper()
	in := redditPost(fmt.Sprintf("https://www.reddit.com/r/example/comments/abc%d/heron_lantern/", n), "Heron lantern")
	in.UserNote = note
	return e.capture(t, userID, in, store.Extraction{Mode: "fallback", Title: ptr("Heron lantern"), SiteName: ptr("Reddit · r/example")})
}

// addPreview adds picture to the item id of userID as its shared preview, which it must keep.
func (e *env) addPreview(t *testing.T, userID, id string, picture []byte) {
	t.Helper()
	assetID, err := e.st.NewID()
	if err != nil {
		t.Fatal(err)
	}
	rel := userID + "/" + assetID + ".png"
	file := filepath.Join(e.assetDir, filepath.FromSlash(rel))
	if err := os.MkdirAll(filepath.Dir(file), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(file, picture, 0o600); err != nil {
		t.Fatal(err)
	}
	asset := store.NewAsset{ID: assetID, Path: rel, MimeType: "image/png", SizeBytes: int64(len(picture))}
	if kept, err := e.st.AddSharePreview(t.Context(), userID, id, asset, capture.TakesSharePreview); err != nil || !kept {
		t.Fatalf("AddSharePreview = %t, %v", kept, err)
	}
}

// parseBody reads raw, the body of a batch received.
func parseBody(t *testing.T, raw []byte) (parsed body) {
	t.Helper()
	if err := json.Unmarshal(raw, &parsed); err != nil {
		t.Fatalf("the batch is not JSON: %v", err)
	}
	return parsed
}

// wantPicture checks that r holds one JPEG of width × height, without metadata.
func wantPicture(t *testing.T, r request, width, height int) {
	t.Helper()
	if b := singleJPEG(t, r).Bounds(); b.Dx() != width || b.Dy() != height {
		t.Errorf("picture of %d × %d, want %d × %d", b.Dx(), b.Dy(), width, height)
	}
	for _, marker := range []byte{0xE1, 0xFE} { // APP1 (EXIF, XMP), COM
		if segmentPresent(r.images(t)[0], marker) {
			t.Errorf("the copy has a segment 0xFF%02X", marker)
		}
	}
}

// dark tells whether the middle of line, in img, is a line of text rather than the white around it.
func dark(img image.Image, line image.Rectangle) bool {
	r, _, _, _ := img.At((line.Min.X+line.Max.X)/2, (line.Min.Y+line.Max.Y)/2).RGBA()
	return r < 0xC000
}

// previewLine is what the message says of a shared preview (docs/prompt/system-prompt.md).
const previewLine = "aperçu_de_partage: l'image jointe est l'aperçu fait par l'iPhone. Le nombre de commentaires qu'elle affiche n'est pas fiable : il ne dit rien de la publication, pas même qu'elle est sans réponse. Elle coupe un texte sans le signaler : un texte arrêté en cours de phrase est incomplet."

func TestSharePreviewSent(t *testing.T) {
	t.Parallel()

	t.Run("The night sends the preview with its post", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		post := e.post(t, userID, 1, ptr("Pour la lampe du salon"), imagetest.PNG(1024, 1024))
		other := e.link(t, userID, "https://example.com/other", nil, full)
		e.run(t, e.passConfig(t))

		requests := e.ai.Bodies()
		if len(requests) != 1 {
			t.Fatalf("%d batches, want one", len(requests))
		}
		parsed := parseBody(t, requests[0].Raw)
		wantPicture(t, parsed.of(t, post), 1024, 1024)
		// Without the title, which Hippo made from the address.
		want := "<element>\nforme: link\nurl: https://www.reddit.com/r/example/comments/abc1/heron_lantern/\nsite: Reddit · r/example\n" +
			"extraction: repli sur les métadonnées\ncontenu_tronqué: non\n" + previewLine + "\nnote_de_capture: Pour la lampe du salon\n</element>"
		if got := parsed.of(t, post).text(t); got != want {
			t.Errorf("message =\n%s\nwant\n%s", got, want)
		}
		if n := len(parsed.of(t, other).images(t)); n != 0 {
			t.Errorf("the other link left with %d images, want none", n)
		}
	})

	t.Run("The AI is told what a preview gets wrong", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		post := e.post(t, userID, 1, nil, imagetest.PNG(1024, 1024))
		captured, _ := e.image(t, userID, imagetest.PNG(640, 480), "image/png", nil)
		others := []string{
			e.barePost(t, userID, 2, nil), e.link(t, userID, "https://example.com/other", nil, full),
			e.note(t, userID, "Arroser le héron"), captured,
		}
		e.run(t, e.passConfig(t))

		parsed := parseBody(t, e.ai.Bodies()[0].Raw)
		if got := parsed.of(t, post).text(t); !strings.Contains(got, "\ncontenu_tronqué: non\n"+previewLine+"\nnote_de_capture: aucune\n") {
			t.Errorf("the message does not say what a preview gets wrong:\n%s", got)
		}
		for _, id := range others {
			if got := parsed.of(t, id).text(t); strings.Contains(got, "aperçu_de_partage") {
				t.Errorf("an item without shared preview says it has one:\n%s", got)
			}
		}
	})

	t.Run("The line of the votes and the comments is not sent", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		post := e.post(t, userID, 1, nil, imagetest.PostCard())
		captured, _ := e.image(t, userID, imagetest.PostCard(), "image/png", nil)
		e.run(t, e.passConfig(t))

		parsed := parseBody(t, e.ai.Bodies()[0].Raw)
		sent, whole := singleJPEG(t, parsed.of(t, post)), singleJPEG(t, parsed.of(t, captured))
		if !dark(whole, imagetest.PostFooter) || dark(sent, imagetest.PostFooter) {
			t.Errorf("line of the captured image %t, of the preview %t; want only the first", dark(whole, imagetest.PostFooter), dark(sent, imagetest.PostFooter))
		}
		if text := image.Rect(56, 772, 164, 800); !dark(sent, text) {
			t.Error("the preview lost the last line of its text")
		}
		assets := e.item(t, userID, post).Assets
		if len(assets) != 1 {
			t.Fatalf("%d pictures kept, want one", len(assets))
		}
		stored, err := os.ReadFile(filepath.Join(e.assetDir, filepath.FromSlash(assets[0].Path)))
		if err != nil || !bytes.Equal(stored, imagetest.PostCard()) {
			t.Errorf("the stored preview changed (%v)", err)
		}
	})

	t.Run("A preview without that line is sent whole", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		line := image.Rect(56, 530, 484, 550)
		post := e.post(t, userID, 1, nil, imagetest.Lines(1024, 576, image.Rect(56, 168, 678, 212), line))
		e.run(t, e.passConfig(t))
		if !dark(singleJPEG(t, parseBody(t, e.ai.Bodies()[0].Raw).of(t, post)), line) {
			t.Error("the view of the video lost its bottom line")
		}
	})

	t.Run("An immediate analysis sends the preview", func(t *testing.T) {
		e := newSecondPassEnv(t)
		id := e.post(t, e.userID, 1, nil, imagetest.PNG(1024, 1024))
		e.answer(e.broken(t), e.validTip(t, analysis.Usage{Input: 1000, Output: 200}))
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" {
			t.Errorf("item %s, want analyzed by the second answer", it.Status)
		}
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		for _, raw := range bodies {
			wantPicture(t, directRequest(t, raw), 1024, 1024)
		}
	})

	t.Run("A preview that cannot be copied is left out", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		cut := e.post(t, userID, 1, nil, imagetest.PNG(1024, 1024)[:64])
		other := e.post(t, userID, 2, nil, imagetest.PNG(640, 480))
		e.run(t, e.passConfig(t))

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || len(bodies[0].IDs()) != 2 {
			t.Fatalf("sent %v in %d batches, want both posts in one", e.sentIDs(), len(bodies))
		}
		parsed := parseBody(t, bodies[0].Raw)
		if n := len(parsed.of(t, cut).images(t)); n != 0 {
			t.Errorf("%d images for the cut preview, want none", n)
		}
		if got := parsed.of(t, cut).text(t); !strings.Contains(got, "\n"+previewLine+"\n") {
			t.Errorf("the message of the cut preview does not say that there was one:\n%s", got)
		}
		wantPicture(t, parsed.of(t, other), 640, 480)
		e.wantLog(t, map[string]string{"item_id": cut, "reason": "undecodable"})
	})
}

func TestSharePreviewMadePrivate(t *testing.T) {
	t.Parallel()

	t.Run("A preview made private before the send leaves the batch", func(t *testing.T) {
		e := newPassEnv(t)
		userID := e.user(t, "owner")
		private := e.post(t, userID, 1, nil, imagetest.PNG(1000, 700))
		public := e.post(t, userID, 2, nil, imagetest.PNG(1024, 1024))
		cfg := e.passConfig(t)
		analysis.WithAfterSubmit(&cfg, func(ctx context.Context, user, _ string) {
			if it := e.item(t, user, private); it.Status != "submitted" {
				t.Errorf("the post is %s at the hook, want submitted", it.Status)
			}
			if _, err := e.st.SetPrivate(ctx, user, private, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		e.run(t, cfg)

		bodies := e.ai.Bodies()
		if len(bodies) != 1 || fmt.Sprint(bodies[0].IDs()) != fmt.Sprint([]string{public}) {
			t.Fatalf("sent %v in %d batches, want one with only %s", e.sentIDs(), len(bodies), public)
		}
		wantPicture(t, parseBody(t, bodies[0].Raw).of(t, public), 1024, 1024)
		if n := bytes.Count(bodies[0].Raw, []byte(`"type":"image"`)); n != 1 {
			t.Errorf("%d pictures in the batch, want the public one", n)
		}
	})

	t.Run("A preview made private during its analysis is not sent again", func(t *testing.T) {
		e := newSecondPassEnv(t)
		id := e.post(t, e.userID, 1, nil, imagetest.PNG(1024, 1024))
		e.answer(e.broken(t), e.validTip(t, analysis.Usage{Input: 1000, Output: 200}))
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		it := e.mustAnalyze(t, id)
		if n := e.ai.Messages(); n != 1 {
			t.Errorf("%d calls, want no second one", n)
		}
		if !it.IsPrivate || it.Status != "extracted" {
			t.Errorf("item %s, private %t; want extracted and private", it.Status, it.IsPrivate)
		}
	})

	t.Run("a preview made private during its copy is not sent", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.post(t, e.userID, 1, nil, imagetest.PNG(1024, 1024))
		cfg := e.cfg
		cfg.Copier = privateDuringCopy{ImageCopier: cfg.Copier, makePrivate: func(ctx context.Context) {
			if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		}}
		e.pass = e.newPass(t, cfg)
		e.answer(e.validTip(t, analysis.Usage{}))
		if _, err := e.analyze(id); err == nil || e.ai.Calls() != 0 {
			t.Errorf("Analyze = %v after %d calls, want a refusal before any", err, e.ai.Calls())
		}
	})
}

// TestPreviewComesLate checks that no analysis settles an item with a preview that its request did not hold
// (RG-154, link-preview design D2).
func TestPreviewComesLate(t *testing.T) {
	t.Parallel()

	t.Run("A preview that comes while the night makes its batch", func(t *testing.T) {
		e := newResultsEnv(t)
		post := e.barePost(t, e.userID, 1, nil)
		storetest.SetAnalysisState(t, e.path, e.userID, post, "extracted", nil, 1)
		other := e.link(t, e.userID, "https://example.com/other", nil, full)
		cfg := e.cfg
		analysis.WithBeforeSubmit(&cfg, func(_ context.Context, _ string, ids []string) {
			if len(ids) != 2 {
				t.Errorf("requests of %v written, want both items: the test proves nothing", ids)
			}
			e.addPreview(t, e.userID, post, imagetest.PNG(1024, 1024))
		})
		e.run(t, cfg)
		if got := fmt.Sprint(e.sentIDs()); got != fmt.Sprint([]string{other}) {
			t.Fatalf("sent %s, want only the other link", got)
		}
		if it := e.item(t, e.userID, post); it.Status != "extracted" || it.Attempts != 1 || len(it.Assets) != 1 {
			t.Errorf("post %s, %d attempts, %d images; want extracted, 1 and its preview", it.Status, it.Attempts, len(it.Assets))
		}

		e.ended(e.batches(t, e.userID)[0], valid(t, other, tipInput(e.categoryID(t, e.userID, "Dev"))))
		e.run(t, e.cfg)
		bodies := e.ai.Bodies()
		if len(bodies) != 2 || fmt.Sprint(bodies[1].IDs()) != fmt.Sprint([]string{post}) {
			t.Fatalf("sent %v in %d batches, want the post alone in a second one", e.sentIDs(), len(bodies))
		}
		wantPicture(t, parseBody(t, bodies[1].Raw).of(t, post), 1024, 1024)
	})

	t.Run("an answer asked again counts the images of its own request", func(t *testing.T) {
		for during, want := range map[int]string{0: "analyzed", 1: "extracted"} { // the call that the preview comes during
			e := newImmediateEnv(t)
			id := e.barePost(t, e.userID, 1, nil)
			e.answer(e.broken(t), e.validTip(t, analysis.Usage{}))
			e.ai.OnMessage(func(_ context.Context, n int) {
				if n == during {
					e.addPreview(t, e.userID, id, imagetest.PNG(1024, 1024))
				}
			})
			it := e.mustAnalyze(t, id)
			if it.Status != want || it.FicheJSON == nil {
				t.Errorf("preview during call %d: item %s, fiche %s; want %s with its fiche", during, it.Status, it.FicheJSON, want)
			}
			bodies := e.ai.MessageBodies()
			if len(bodies) != 2 {
				t.Fatalf("preview during call %d: %d calls, want 2", during, len(bodies))
			}
			if n := len(directRequest(t, bodies[1]).images(t)); n != 1-during {
				t.Errorf("preview during call %d: %d images in the second request, want %d", during, n, 1-during)
			}
		}
	})

	t.Run("an item made private after its preview is analysed as ever", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := e.barePost(t, e.userID, 1, nil)
		e.answer(e.validTip(t, analysis.Usage{}))
		e.ai.OnMessage(func(ctx context.Context, _ int) {
			e.addPreview(t, e.userID, id, imagetest.PNG(1024, 1024))
			if _, err := e.st.SetPrivate(ctx, e.userID, id, true); err != nil {
				t.Errorf("SetPrivate: %v", err)
			}
		})
		if it := e.mustAnalyze(t, id); it.Status != "analyzed" || !it.IsPrivate || len(it.Assets) != 1 {
			t.Errorf("item %s, private %t, %d images; want it private, analyzed, with its preview", it.Status, it.IsPrivate, len(it.Assets))
		}
	})

	t.Run("a preview that cannot be copied does not come back each night", func(t *testing.T) {
		e := newImmediateEnv(t)
		cut := imagetest.PNG(1024, 1024)[:64]
		now, night := e.post(t, e.userID, 1, nil, cut), e.post(t, e.userID, 2, nil, cut)
		e.answer(e.validTip(t, analysis.Usage{}))
		if it := e.mustAnalyze(t, now); it.Status != "analyzed" {
			t.Errorf("item %s, want analyzed: a request made again would not hold its picture either", it.Status)
		}
		if n := len(directRequest(t, e.onlyCall(t)).images(t)); n != 0 {
			t.Fatalf("%d images sent, want none: the test proves nothing", n)
		}
		e.run(t, e.cfg)
		if got := fmt.Sprint(e.sentIDs()); got != fmt.Sprint([]string{night}) {
			t.Errorf("sent %s, want the item of the night alone", got)
		}
		e.wantStatus(t, e.userID, night, "submitted")
	})
}
