package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"runtime/debug"
	"strings"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/backup"
	"github.com/ghislain95/hippo/backend/internal/extraction/pagestest"
	"github.com/ghislain95/hippo/backend/internal/soundcopy/soundtest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// One subtest per scenario of openspec/changes/reel-voice/specs/reel-transcription/spec.md, named
// after it; those of a private item are in reel_private_test.go.

func TestReelListenedToBeforeItsAnalysis(t *testing.T) {
	t.Parallel()
	t.Run("A reel is listened to before the batch leaves", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		page := f.saved(t, f.userID, "https://blog.example.com/post", "Un article public.")
		f.ai.OnCreate(func(context.Context) { f.wantSounds(t, 1) })
		f.night(t)
		texts := f.wantBatch(t, id, page)
		if !strings.HasSuffix(texts[id], "\n<contenu>\n"+captionOf(1)+"\n</contenu>"+transcription(spoken)) {
			t.Errorf("message of the reel:\n%s", texts[id])
		}
		if strings.Contains(texts[page], "transcription") {
			t.Errorf("message of the page:\n%s", texts[page])
		}
		f.wantVoice(t, "read", id)
		f.wantVoice(t, "", page)
		f.web.wantAsked(0, "blog.example.com")
		if !strings.Contains(f.logs.String(), `"listened":1,"looked":0,"submitted":2`) {
			t.Errorf("no line of the pass with one reel listened to:\n%s", f.logs.String())
		}
	})

	t.Run("A reel is listened to when it is analysed now", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		item := f.analysed(t, id)
		sources, _ := item["reel_sources"].(map[string]any)
		assertMembers(t, sources, map[string]any{"caption": true, "voice": "read", "in_fiche": true, "transcript": spoken})
		if !strings.Contains(messageText(t, f.ai.MessageBodies()[0]), transcription(spoken)) {
			t.Error("the analysis did not receive the transcript")
		}
		f.wantSounds(t, 1)
	})

	t.Run("A capture listens to nothing", func(t *testing.T) {
		f := newReelFixture(t)
		f.serve(1, reel{caption: captionOf(1)})
		_, captured := capturedItem(t, f.capture(t, testToken, `{"url": "`+addressOf(1)+`"}`), http.StatusCreated)
		f.extractAll(t, f.web, "www.instagram.com", "scontent.example.com")
		id, _ := captured["id"].(string)
		if item := f.storedItem(t, f.userID, id); item.Status != "extracted" {
			t.Fatalf("status %s, want extracted", item.Status)
		}
		f.wantSounds(t, 0)
		f.web.wantAsked(1, "www.instagram.com")
		f.web.wantAsked(0, "scontent")
		if sources := f.sourcesOf(t, id); sources != nil {
			t.Errorf("reel_sources = %v, want null", sources)
		}
	})

	t.Run("Another link is never listened to", func(t *testing.T) {
		f := newReelFixture(t)
		ids := []string{
			f.saved(t, f.userID, "https://blog.example.com/post", "Un article."),
			f.saved(t, f.userID, "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "Une description."),
			f.saved(t, f.userID, "https://www.instagram.com/example.user/", ""),
		}
		f.night(t)
		f.wantBatch(t, ids...)
		f.wantSounds(t, 0)
		f.web.wantAsked(0, "")
		f.wantVoice(t, "", ids...)
	})

	t.Run("Several reels are listened to one at a time", func(t *testing.T) {
		f := newReelFixture(t)
		ids := f.reels(t, 3)
		f.service.answers(hears("Première voix.", 60), hears("Deuxième voix.", 60), hears("Troisième voix.", 60))
		f.night(t)
		texts := f.wantBatch(t, ids...)
		for i, voice := range []string{"Première voix.", "Deuxième voix.", "Troisième voix."} {
			if !strings.HasSuffix(texts[ids[i]], transcription(voice)) {
				t.Errorf("the reel %d has not its own voice:\n%s", i+1, texts[ids[i]])
			}
		}
		if f.service.most != 1 {
			t.Errorf("%d sounds at once, want 1", f.service.most)
		}
	})

	t.Run("A transcript comes with the next sync", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		_, token := f.fullSync(t)
		f.clock.Advance(time.Minute)
		f.night(t)
		next := all(f.syncPages(t, testToken, params("sync_token", token)))
		if got := keys(next.Items); len(got) != 1 || got[0] != id {
			t.Fatalf("the sync answers the items %v, want the reel", got)
		}
		assertMembers(t, next.Items[0], map[string]any{"status": "submitted"})
		sources, _ := next.Items[0]["reel_sources"].(map[string]any)
		assertMembers(t, sources, map[string]any{"voice": "read", "in_fiche": false, "transcript": spoken})
	})
}

func TestOnlyTheSoundLeaves(t *testing.T) {
	t.Parallel()
	soundOf := func(v soundtest.Video) []byte { return bytes.Join(v.Sound(1), nil) }

	t.Run("The images never leave", func(t *testing.T) {
		f := newReelFixture(t)
		video := soundtest.Video{Packets: 100}
		f.analysed(t, f.stored(t, 1, reel{caption: captionOf(1), video: video}))
		f.wantSounds(t, 1)
		sent := f.service.sounds()[0]
		if !bytes.Contains(video.Bytes(), []byte(soundtest.ImageMarker)) || bytes.Contains(sent, []byte(soundtest.ImageMarker)) {
			t.Error("the request holds the images, or the video none")
		}
		if !bytes.Contains(sent, soundOf(video)) {
			t.Error("the request does not hold the sound packets in their order")
		}
	})

	t.Run("A sound that points at the images is refused", func(t *testing.T) {
		f := newReelFixture(t)
		for i, defect := range []soundtest.Defect{soundtest.SoundOnImage, soundtest.SoundOnSound} {
			id := f.stored(t, i+1, reel{caption: captionOf(i + 1), video: soundtest.Video{Defect: defect}})
			f.analysed(t, id)
			f.wantVoice(t, "unreadable", id)
		}
		f.wantSounds(t, 0)
	})

	t.Run("Nothing is copied of the description of the sound", func(t *testing.T) {
		f := newReelFixture(t)
		f.analysed(t, f.stored(t, 1, reel{caption: captionOf(1), video: soundtest.Video{MarkDescription: true, Rate: 48000, Channels: 1}}))
		f.wantSounds(t, 1)
		sent := f.service.sounds()[0]
		if !bytes.Contains(sent, []byte{5, 2, 0x11, 0x88}) || bytes.Contains(sent, []byte(soundtest.DescriptionMarker)) {
			t.Error("want the configuration of 48 kHz mono, and the marker nowhere")
		}
	})

	t.Run("Of several sound tracks, the first is heard", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), video: soundtest.Video{SoundTracks: 2}})
		f.analysed(t, id)
		f.wantSounds(t, 1)
		sent := f.service.sounds()[0]
		if !bytes.Contains(sent, []byte(soundtest.SoundMarker(1))) || bytes.Contains(sent, []byte(soundtest.SoundMarker(2))) {
			t.Error("want the first track alone")
		}
		if line := f.linesOf(id); !strings.Contains(line, `"sound_tracks":2`) {
			t.Errorf("log line %s, want sound_tracks 2", line)
		}
	})

	const note = "pour le brunch de samedi"
	tracked := func(t *testing.T, f *reelFixture) {
		t.Helper()
		f.serve(1, reel{caption: captionOf(1)})
		in := linkTo("https://www.instagram.com/example.user/reel/" + reelName(1) + "/?igsh=tracking-parameter")
		userNote := note
		in.UserNote = &userNote
		f.analysed(t, f.extractedItem(t, f.userID, in))
	}

	t.Run("Nothing goes with the sound", func(t *testing.T) {
		f := newReelFixture(t)
		tracked(t, f)
		f.wantSounds(t, 1)
		sent := f.service.sounds()[0]
		for _, want := range []string{`name="model"`, analysis.TranscriptionModel, `name="file"; filename="audio.m4a"`} {
			if !bytes.Contains(sent, []byte(want)) {
				t.Errorf("the request lacks %s", want)
			}
		}
		if parts := bytes.Count(sent, []byte("Content-Disposition")); parts != 2 {
			t.Errorf("%d parts, want 2", parts)
		}
		headers := fmt.Sprint(f.service.headers)
		for _, secret := range []string{"Le contenu extrait", note, reelName(1), "instagram", "scontent", "example.user", "tracking-parameter", "owner", f.userID} {
			if bytes.Contains(sent, []byte(secret)) || strings.Contains(headers, secret) {
				t.Errorf("the service received %q", secret)
			}
		}
	})

	t.Run("Instagram is asked by the id alone", func(t *testing.T) {
		f := newReelFixture(t)
		tracked(t, f)
		if got := f.web.requests(""); len(got) != 2 || got[0] != embedAddress(1) || got[1] != videoAddress(1)+"?oe=6A" {
			t.Errorf("asked %v, want the embed page without query, then the video", got)
		}
		received := strings.ToLower(string(f.web.bytes()))
		for _, secret := range []string{"cookie:", "referer:", "example.user", "tracking-parameter", note} {
			if strings.Contains(received, secret) {
				t.Errorf("Instagram received %q", secret)
			}
		}
	})

	t.Run("A local address is never asked for a video", func(t *testing.T) {
		home, requests := plainServer(t)
		f := newReelFixture(t, func(b *voiceBounds) { b.local = netip.MustParseAddrPort(home.Host) })
		local := "https://" + home.Host + "/v.mp4"
		for n, r := range []reel{
			{caption: captionOf(1), page: htmlAnswer(pagestest.ReelPage(pagestest.Reel{ID: reelName(1), Seconds: 60, VideoURL: local}))},
			{caption: captionOf(2), media: func(rw http.ResponseWriter, r *http.Request) { http.Redirect(rw, r, local, http.StatusFound) }},
		} {
			id := f.stored(t, n+1, r)
			f.analysed(t, id)
			f.wantVoice(t, "unavailable", id)
			if line := f.linesOf(id); !strings.Contains(line, `"reason":"video_blocked"`) {
				t.Errorf("log line %s, want the refusal of the address", line)
			}
		}
		if requests() != 0 {
			t.Errorf("%d requests to the local address", requests())
		}
		f.wantSounds(t, 0)
	})

	t.Run("A video redirected to http is not downloaded", func(t *testing.T) {
		f := newReelFixture(t)
		plain, requests := plainServer(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), media: func(rw http.ResponseWriter, r *http.Request) {
			http.Redirect(rw, r, plain.String()+"/v.mp4", http.StatusFound)
		}})
		f.analysed(t, id)
		f.wantVoice(t, "unavailable", id)
		if requests() != 0 {
			t.Errorf("%d requests in http", requests())
		}
	})
}

func TestReelTooLongOrTooHeavy(t *testing.T) {
	t.Parallel()
	long := soundtest.Seconds(400, 44100)

	t.Run("A long reel is not downloaded", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), seconds: 301})
		f.analysed(t, id)
		f.wantVoice(t, "too_long", id)
		f.web.wantAsked(0, "scontent")
		if strings.Contains(messageText(t, f.ai.MessageBodies()[0]), "transcription") {
			t.Error("the message has a transcription")
		}
	})

	t.Run("A sound longer than announced is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), seconds: 60, video: soundtest.Video{Packets: long, PacketSize: 64}})
		f.analysed(t, id)
		f.wantVoice(t, "too_long", id)
		f.wantSounds(t, 0)
	})

	t.Run("A sound that lies about its length is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		lying := f.stored(t, 1, reel{caption: captionOf(1), video: soundtest.Video{Packets: long, PacketSize: 64, PacketTime: 1024 * 60 / 400}})
		timeless := f.stored(t, 2, reel{caption: captionOf(2), video: soundtest.Video{Defect: soundtest.TimescaleZero}})
		f.analysed(t, lying)
		f.analysed(t, timeless)
		f.wantVoice(t, "too_long", lying)
		f.wantVoice(t, "unreadable", timeless)
		f.wantSounds(t, 0)
	})

	t.Run("A heavy video is given up once", func(t *testing.T) {
		f := newReelFixture(t)
		for n, media := range []http.HandlerFunc{
			func(rw http.ResponseWriter, _ *http.Request) {
				rw.Header().Set("Content-Length", fmt.Sprint(81<<20))
				rw.WriteHeader(http.StatusOK)
			},
			func(rw http.ResponseWriter, _ *http.Request) {
				for step := make([]byte, 1<<20); ; {
					if _, err := rw.Write(step); err != nil {
						return
					}
				}
			},
		} {
			id := f.stored(t, n+1, reel{caption: captionOf(n + 1), media: media})
			f.analysed(t, id)
			f.analysed(t, id)
			f.wantVoice(t, "too_large", id)
			f.web.wantAsked(1, videoAddress(n+1))
		}
		f.wantSounds(t, 0)
	})
}

func TestTranscriptionCostReserved(t *testing.T) {
	t.Parallel()
	const minute = 0.00385

	t.Run("The highest cost is recorded before the answer", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1), video: soundtest.Video{Packets: soundtest.Seconds(61, 44100), PacketSize: 64}})
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			f.wantSpent(t, 2*minute)
			hears(spoken, 61)(rw, r)
		})
		f.night(t)
		f.wantVoice(t, "read", id)
		f.wantSpent(t, minute*61/60)
	})

	t.Run("A voice that could reach the budget is not sent", func(t *testing.T) {
		f := newReelFixture(t)
		f.spent(t, f.userID, 4.99)
		id := f.stored(t, 1, reel{caption: captionOf(1), video: soundtest.Video{Packets: soundtest.Seconds(180, 44100) - 1, PacketSize: 64}})
		f.night(t)
		f.wantSounds(t, 0)
		f.wantVoice(t, "budget", id)
		if text := f.wantBatch(t, id)[id]; !strings.HasSuffix(text, captionOf(1)+"\n</contenu>") {
			t.Errorf("message %s, want the caption alone", text)
		}
	})

	t.Run("A lost answer keeps its highest cost", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(hangsUp)
		item := f.analysed(t, id)
		f.wantSounds(t, 1)
		f.wantVoice(t, "unavailable", id)
		f.wantCalls(t, minute)
		f.wantSpent(t, minute+0.002)
		assertMembers(t, item, map[string]any{"analysis_cost_micro_usd": float64(2000)})
	})

	t.Run("An error of the service is not sent again", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(refuses(500, ""))
		f.analysed(t, id)
		f.wantSounds(t, 1)
		f.wantCalls(t, minute)
		f.wantVoice(t, "unavailable", id)
	})

	t.Run("A sound the service cannot decode costs nothing", func(t *testing.T) {
		f := newReelFixture(t)
		ids := f.reels(t, 2)
		f.service.answers(refuses(400, `{"code":"3310"}`), hears(spoken, 60))
		f.night(t)
		f.wantVoice(t, "unreadable", ids[0])
		f.wantVoice(t, "read", ids[1])
		f.wantCalls(t, 0, minute)
	})

	t.Run("The voice counts in the cost of its item", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		answer := f.validAnswer(t, spokenFiche)
		answer.Result.Usage = analysis.Usage{Input: 800, Output: 200}
		f.script(answer)
		assertMembers(t, f.analysed(t, id), map[string]any{"analysis_cost_micro_usd": float64(5650)})
	})

	t.Run("A budget reached while the reels are listened to stops the batch", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			storetest.AddEditionCall(t, f.store, f.userID, f.clock.Now(), 5) // an edition, outside the lock of the pass
			hears(spoken, 60)(rw, r)
		})
		f.night(t)
		f.wantVoice(t, "read", id)
		if f.ai.Calls() != 0 {
			t.Errorf("%d calls to the AI, want none", f.ai.Calls())
		}
		if item := f.storedItem(t, f.userID, id); item.Status != "extracted" {
			t.Errorf("status %s, want extracted", item.Status)
		}
		if !strings.Contains(f.logs.String(), `"outcome":"budget_reached","selected":1`) {
			t.Errorf("no line of the pass with budget_reached:\n%s", f.logs.String())
		}
	})

	t.Run("Another user's spend does not stop a voice", func(t *testing.T) {
		f := newReelFixture(t)
		f.spent(t, f.otherID, 5)
		f.analysed(t, f.stored(t, 1, reel{caption: captionOf(1)}))
		f.wantSounds(t, 1)
		f.wantCalls(t, minute)
		if calls := storetest.TranscriptionCalls(t, f.dbPath, f.otherID); len(calls) != 0 {
			t.Errorf("the other user paid %+v", calls)
		}
	})

	t.Run("A transcription its item refuses still counts in the month", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			storetest.RefuseItemWrites(t, f.dbPath, f.userID, id, "")
			hears(spoken, 30)(rw, r)
		})
		f.night(t)
		f.wantCalls(t, minute/2)
		f.wantVoice(t, "", id)
		if line := f.linesOf(id); !strings.Contains(line, `"outcome":"item_cost_not_added"`) {
			t.Errorf("log line %s, want item_cost_not_added", line)
		}
	})

	t.Run("the seconds the service says never cost more than what was reserved", func(t *testing.T) {
		f := newReelFixture(t)
		f.service.answers(hears(spoken, 1e9))
		f.analysed(t, f.stored(t, 1, reel{caption: captionOf(1)}))
		f.wantCalls(t, minute)
	})
}

func TestVoiceThatFails(t *testing.T) {
	t.Parallel()
	const minute = 0.00385

	t.Run("Without a key nothing changes", func(t *testing.T) {
		// The log line of the start is checked by cmd/hippo (TestRun).
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		without := newAnalysisFixture(t)
		same := without.extractedItem(t, without.userID, linkTo(addressOf(1)))
		text := messageText(t, mustMarshal(t, without.nightRequest(t, same)))
		if want := "<element>\nforme: link\nurl: " + addressOf(1) + "\ntitre_original: example.com\nextraction: complète\ncontenu_tronqué: non\nnote_de_capture: aucune\n</element>\n" +
			"<contenu>\nLe contenu extrait de la page.\n</contenu>"; text != want {
			t.Errorf("message\n%s\nwant\n%s", text, want)
		}
		if item := without.storedItem(t, without.userID, same); item.VoiceOutcome != nil {
			t.Errorf("voice %s without a key", *item.VoiceOutcome)
		}
		if strings.Contains(without.logs.String(), "reel voice") {
			t.Error("a listening is logged without a key")
		}
		f.night(t) // with one, the same reel is listened to
		f.wantVoice(t, "read", id)
	})

	t.Run("A reel without video is analysed on its caption", func(t *testing.T) {
		f := newReelFixture(t)
		photo := f.stored(t, 1, reel{caption: captionOf(1), page: htmlAnswer(pagestest.ReelPage(pagestest.Reel{ID: reelName(1), Caption: "c"}))})
		blocked := f.stored(t, 2, reel{caption: captionOf(2), page: htmlAnswer(pagestest.ReelPage(pagestest.Reel{ID: reelName(2), Seconds: 12, Blocked: true}))})
		f.analysed(t, photo)
		f.analysed(t, blocked)
		f.wantVoice(t, "no_video", photo, blocked)
		f.web.wantAsked(0, "scontent")
	})

	t.Run("A video that is not given is tried again", func(t *testing.T) {
		f := newReelFixture(t)
		media := pagestest.ReelMedia(pagestest.Reel{ID: reelName(1), Caption: captionOf(1), Seconds: 60})
		delete(media, "video_url")
		id := f.stored(t, 1, reel{caption: captionOf(1), page: htmlAnswer(pagestest.EmbedPage(pagestest.EmbedScript(pagestest.ReelContext(media))))})
		f.analysed(t, id)
		f.wantVoice(t, "unavailable", id)
		f.clock.Advance(24 * time.Hour)
		f.serve(1, reel{caption: captionOf(1)})
		f.analysed(t, id)
		f.wantVoice(t, "read", id)
	})

	t.Run("A reel whose caption was not read is analysed on its voice", func(t *testing.T) {
		f := newReelFixture(t)
		const voice = "Chauffe l'étiquette, tire doucement, puis rince."
		f.service.answers(hears(voice, 20))
		id := f.stored(t, 1, reel{})
		item := f.analysed(t, id)
		text := messageText(t, f.ai.MessageBodies()[0])
		if strings.Contains(text, "<contenu>") || !strings.HasSuffix(text, "</element>"+transcription(voice)) {
			t.Errorf("message\n%s\nwant the voice alone", text)
		}
		sources, _ := item["reel_sources"].(map[string]any)
		assertMembers(t, sources, map[string]any{"caption": false, "voice": "read", "in_fiche": true})
	})

	t.Run("A reel without voice is analysed on its caption", func(t *testing.T) {
		f := newReelFixture(t)
		f.service.answers(hears(" \n", 60))
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.analysed(t, id)
		f.wantVoice(t, "no_speech", id)
		f.wantCalls(t, minute)
		if strings.Contains(messageText(t, f.ai.MessageBodies()[0]), "transcription") {
			t.Error("the message has a transcription")
		}
		// No sound track at all: the same outcome, without any call.
		mute := f.stored(t, 2, reel{caption: captionOf(2), video: soundtest.Video{SoundTracks: soundtest.NoSound}})
		f.analysed(t, mute)
		f.wantVoice(t, "no_speech", mute)
		f.wantSounds(t, 1)
	})

	t.Run("A video that cannot be read is analysed on its caption", func(t *testing.T) {
		f := newReelFixture(t)
		for i, defect := range []soundtest.Defect{soundtest.Fragmented, soundtest.Cut, soundtest.NoSizes, soundtest.OutsideByOffset} {
			id := f.stored(t, i+1, reel{caption: captionOf(i + 1), video: soundtest.Video{Defect: defect}})
			f.analysed(t, id)
			f.wantVoice(t, "unreadable", id)
		}
		f.wantSounds(t, 0)
		if resp := f.get(t, "/healthz", ""); resp.StatusCode != http.StatusOK {
			t.Errorf("the backend answers %d", resp.StatusCode)
		}
	})

	t.Run("A refused key is asked once in a night", func(t *testing.T) {
		f := newReelFixture(t)
		ids := f.reels(t, 3)
		f.service.answers(refuses(401, ""))
		f.night(t)
		f.wantSounds(t, 1)
		f.web.wantAsked(3, "www.instagram.com") // for their screen (RG-107): the voice is not asked again
		f.wantSpent(t, 0)
		f.wantVoice(t, "unavailable", ids...)
		f.wantBatch(t, ids...)
	})

	t.Run("Any other refusal stops the listening of the night", func(t *testing.T) {
		for _, refusal := range []struct {
			status int
			body   string
		}{{400, `{"message":"unknown model"}`}, {404, ""}, {408, ""}, {410, ""}, {413, ""}, {415, ""}, {422, ""}} {
			f := newReelFixture(t)
			ids := f.reels(t, 2)
			f.service.answers(refuses(refusal.status, refusal.body))
			f.night(t)
			f.wantSounds(t, 1)
			f.wantSpent(t, 0)
			f.wantVoice(t, "unavailable", ids...)
			f.wantBatch(t, ids...)
		}
	})

	t.Run("A sound that has no time left is not sent", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.reel = time.Minute })
		late := f.stored(t, 1, reel{caption: captionOf(1), onVideo: func() { f.clock.Advance(31 * time.Second) }})
		next := f.stored(t, 2, reel{caption: captionOf(2)})
		f.night(t)
		f.wantVoice(t, "unavailable", late)
		f.wantVoice(t, "read", next)
		f.wantSounds(t, 1)
		f.wantCalls(t, minute)
		if line := f.linesOf(late); !strings.Contains(line, `"reason":"no_time_left"`) {
			t.Errorf("log line %s, want no_time_left", line)
		}
	})

	t.Run("Instagram that asks for a login is left alone for the night", func(t *testing.T) {
		for name, page := range map[string]http.HandlerFunc{
			"429": refuses(429, ""),
			"a redirect to its login": func(rw http.ResponseWriter, r *http.Request) {
				http.Redirect(rw, r, "/accounts/login/", http.StatusFound)
			},
		} {
			f := newReelFixture(t)
			ids := []string{f.stored(t, 1, reel{caption: captionOf(1), page: page}), f.stored(t, 2, reel{caption: captionOf(2)}), f.stored(t, 3, reel{caption: captionOf(3)})}
			f.night(t)
			if got := f.web.requests("embed"); len(got) != 1 {
				t.Errorf("%s: asked %v, want one reel", name, got)
			}
			f.wantVoice(t, "unavailable", ids...)
			f.wantBatch(t, ids...)
		}
	})

	t.Run("An overloaded service is asked once more", func(t *testing.T) {
		f := newReelFixture(t)
		f.service.answers(refuses(429, ""), hears(spoken, 60))
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.analysed(t, id)
		f.wantSounds(t, 2)
		f.wantVoice(t, "read", id)
		f.wantCalls(t, 0, minute)
	})

	t.Run("a service overloaded twice is left alone for the night", func(t *testing.T) {
		f := newReelFixture(t)
		f.service.answers(refuses(429, ""))
		ids := f.reels(t, 2)
		f.night(t)
		f.wantSounds(t, 2)
		f.wantVoice(t, "unavailable", ids...)
		f.wantSpent(t, 0)
	})

	t.Run("The voices of a night are bounded", func(t *testing.T) {
		// A reel with a screen to read starts with its whole 3 minutes left.
		f := newReelFixture(t, func(b *voiceBounds) { b.reel, b.screen, b.grab = time.Minute, 2*time.Minute, time.Minute })
		ids := f.reels(t, 4)
		f.service.answers(func(rw http.ResponseWriter, r *http.Request) {
			f.clock.Advance(14*time.Minute + 31*time.Second) // 29 min 2 s after two reels: less than 3 minutes are left
			hears(spoken, 60)(rw, r)
		})
		f.night(t)
		f.wantVoice(t, "read", ids[:2]...)
		f.wantVoice(t, "unavailable", ids[2:]...)
		f.wantSounds(t, 2)
		f.wantBatch(t, ids...)
	})
}

// TestSilentVoice is not parallel: its scenarios wait for a bound of a few hundred milliseconds.
func TestSilentVoice(t *testing.T) {
	t.Run("A silent service is waited for once in a night", func(t *testing.T) {
		f := newReelFixture(t, func(b *voiceBounds) { b.client = 500 * time.Millisecond })
		ids := f.reels(t, 3)
		over := make(chan struct{})
		defer close(over)
		f.service.answers(func(_ http.ResponseWriter, r *http.Request) {
			select {
			case <-r.Context().Done():
			case <-over:
			}
		})
		f.night(t)
		f.wantSounds(t, 1)
		f.web.wantAsked(3, "www.instagram.com") // for their screen (RG-107): the voice is not asked again
		f.wantCalls(t, 0.00385)
		f.wantVoice(t, "unavailable", ids...)
		f.wantBatch(t, ids...)
		if line := f.linesOf(ids[0]); !strings.Contains(line, `"reason":"service_timeout"`) {
			t.Errorf("log line %s, want service_timeout", line)
		}
	})

	t.Run("A service that is down is asked once in a night", func(t *testing.T) {
		address, connections := refusingService(t)
		f := newReelFixture(t, func(b *voiceBounds) { b.endpoint = address })
		ids := f.reels(t, 3)
		f.night(t)
		if n := connections(); n != 1 {
			t.Errorf("%d connections, want 1", n)
		}
		f.wantVoice(t, "unavailable", ids...)
		f.wantBatch(t, ids...)
	})

	t.Run("A slow voice is given up", func(t *testing.T) {
		const steps = 2 * time.Second // the page, the video and the sound; 30 s in production
		f := newReelFixture(t, func(b *voiceBounds) { b.reel = analysis.TranscriptionTimeout + steps })
		id := f.stored(t, 1, reel{caption: captionOf(1), media: func(rw http.ResponseWriter, r *http.Request) {
			for r.Context().Err() == nil {
				_, _ = rw.Write([]byte("slow"))
				rw.(http.Flusher).Flush()
				time.Sleep(20 * time.Millisecond)
			}
		}})
		begin := time.Now()
		f.analysed(t, id)
		if took := time.Since(begin); took > analysis.ListeningTimeout {
			t.Errorf("answered after %v", took)
		}
		f.wantVoice(t, "unavailable", id)
		f.wantSounds(t, 0)
	})

	t.Run("A stop during the transcription leaves the reel in the queue", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		waiting, over := make(chan struct{}), make(chan struct{})
		defer close(over)
		f.service.answers(func(_ http.ResponseWriter, r *http.Request) {
			close(waiting)
			select {
			case <-r.Context().Done():
			case <-over:
			}
		})
		ctx, stop := context.WithCancel(t.Context())
		done := make(chan error, 1)
		go func() { done <- f.pass.Run(ctx) }()
		<-waiting
		stop()
		select {
		case err := <-done:
			if err == nil {
				t.Error("Run: no error, want the stop")
			}
		case <-time.After(10 * time.Second):
			t.Fatal("the pass did not stop")
		}
		if item := f.storedItem(t, f.userID, id); item.Status != "extracted" {
			t.Errorf("status %s, want extracted", item.Status)
		}
		f.wantVoice(t, "", id)
		f.wantSpent(t, 0.00385)
		if f.ai.Creates() != 0 {
			t.Error("a batch left after the stop")
		}
	})
}

func TestTranscriptNeverPaidTwice(t *testing.T) {
	t.Parallel()
	t.Run("A reanalysis reads the transcript already kept", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		storetest.GiveVoice(t, f.store, f.userID, id, f.clock.Now(), store.VoiceRead, spoken, 0.00385)
		f.giveScreen(t, id, store.ScreenRead)
		f.analyse(t, id, "tip", tipFiche, "testing", "go")
		f.analysed(t, id)
		capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
		f.night(t)
		f.web.wantAsked(0, "")
		f.wantSounds(t, 0)
		if !strings.Contains(messageText(t, f.ai.MessageBodies()[0]), transcription(spoken)) || !strings.Contains(f.lastBatch(t)[id], transcription(spoken)) {
			t.Error("an analysis did not receive the transcript")
		}
	})

	withVoices := func(t *testing.T, f *reelFixture, outcomes ...string) []string {
		t.Helper()
		ids := f.reels(t, len(outcomes))
		for i, outcome := range outcomes {
			if written, err := f.store.WriteVoiceOutcome(t.Context(), f.userID, ids[i], outcome); err != nil || !written {
				t.Fatalf("WriteVoiceOutcome = %t, %v", written, err)
			}
			f.giveScreen(t, ids[i], store.ScreenNoVideo) // final: only the voice is to be tried again
		}
		return ids
	}

	t.Run("A reel without voice is not listened to again", func(t *testing.T) {
		f := newReelFixture(t)
		for _, id := range withVoices(t, f, "no_speech", "no_video", "too_long", "too_large") {
			f.analysed(t, id)
		}
		f.web.wantAsked(0, "")
		f.wantSounds(t, 0)
	})

	t.Run("A failed listening is tried again at the next analysis", func(t *testing.T) {
		f := newReelFixture(t)
		ids := withVoices(t, f, "unavailable", "unreadable", "budget")
		for _, id := range ids {
			f.analysed(t, id)
		}
		f.wantVoice(t, "read", ids...)
		f.wantSounds(t, 3)
	})

	// before is a database of before the update, with an analysed public reel.
	before := func(t *testing.T) (path string, seed storetest.BeforeItemCost) {
		t.Helper()
		path = filepath.Join(t.TempDir(), "hippo.db")
		seed = storetest.SeedBeforeItemCost(t, path)
		storetest.CreateAtVersion(t, path, 25)
		if n := storetest.ExecWithoutSequence(t, path, `UPDATE items SET url = ?1, normalized_url = ?1 WHERE id = ?2`, addressOf(1), seed.Analysed); n != 1 {
			t.Fatalf("%d rows, want 1", n)
		}
		cost := 0.001
		storetest.SetBatchState(t, path, seed.UserID, seed.BatchID, store.BatchEnded, &cost) // it would hold the night
		return path, seed
	}

	t.Run("A reel saved before is listened to when it is analysed now", func(t *testing.T) {
		path, seed := before(t)
		f := newReelFixtureAt(t, path)
		f.serve(1, reel{caption: "Une légende changée"})
		storetest.AddCategory(t, path, f.userID, storetest.NewCategory{Name: "Dev", Status: "active"}) // what the AI answers
		f.web.wantAsked(0, "")
		f.analysed(t, seed.Analysed)
		f.wantVoice(t, "read", seed.Analysed)
		if sources, err := f.store.ItemSource(t.Context(), f.userID, seed.Analysed); err != nil || sources.Content == nil ||
			*sources.Content != "Le contenu" || sources.Transcript == nil {
			t.Errorf("content %v, transcript %v, %v; want the caption unchanged", sources.Content, sources.Transcript, err)
		}
	})

	t.Run("A reel saved before is listened to by the night that analyses it again", func(t *testing.T) {
		path, seed := before(t)
		f := newReelFixtureAt(t, path)
		f.serve(1, reel{caption: "Une légende"})
		capturedItem(t, f.retry(t, testToken, seed.Analysed), http.StatusOK)
		f.web.wantAsked(0, "")
		f.night(t)
		if text := f.lastBatch(t)[seed.Analysed]; !strings.HasSuffix(text, transcription(spoken)) {
			t.Errorf("message %s, want the transcript", text)
		}
	})

	t.Run("An answer asked again does not listen again", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.script(textAnswer, f.validAnswer(t, newTipFiche), f.validAnswer(t, spokenFiche))
		f.analysed(t, id)
		bodies := f.ai.MessageBodies()
		if len(bodies) != 3 {
			t.Fatalf("%d calls to the AI, want 3", len(bodies))
		}
		for i, body := range bodies {
			if !strings.Contains(messageText(t, body), transcription(spoken)) {
				t.Errorf("the call %d has not the transcript", i+1)
			}
		}
		f.wantSounds(t, 1)
	})
}

func TestVoiceBeforeUnavailableAnalysis(t *testing.T) {
	t.Parallel()
	f := newReelFixture(t)
	id := f.stored(t, 1, reel{caption: captionOf(1)})
	f.analyse(t, id, "tip", tipFiche, "testing", "go")
	f.clock.Advance(time.Minute)
	before := f.storedItem(t, f.userID, id)

	t.Run("A voice read before an unavailable analysis is kept and not claimed", func(t *testing.T) {
		f.script(analysistest.ServerFailure(500, "api_error"), f.validAnswer(t, spokenFiche)) // the second one for the next scenario
		assertProblemType(t, f.analyzeNow(t, testToken, id), http.StatusServiceUnavailable, problemUnavailable)
		after := f.storedItem(t, f.userID, id)
		if !bytes.Equal(after.FicheJSON, before.FicheJSON) || !after.AnalyzedAt.Equal(*before.AnalyzedAt) || after.Status != before.Status || after.Attempts != before.Attempts {
			t.Errorf("item %+v, want its fiche, date, status and attempts unchanged", after)
		}
		if after.AnalysisCostMicroUSD == nil || *after.AnalysisCostMicroUSD != 3850 {
			t.Errorf("cost %v, want the transcription alone", after.AnalysisCostMicroUSD)
		}
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"voice": "read", "in_fiche": false, "transcript": spoken})
	})

	t.Run("The next analysis claims the voice without paying for it", func(t *testing.T) {
		f.clock.Advance(time.Minute)
		f.analysed(t, id)
		f.wantSounds(t, 1)
		if bodies := f.ai.MessageBodies(); !strings.Contains(messageText(t, bodies[len(bodies)-1]), transcription(spoken)) {
			t.Error("the analysis did not receive the transcript")
		}
		assertMembers(t, f.sourcesOf(t, id), map[string]any{"in_fiche": true})
	})
}

// TestListeningLeavesNothing is not parallel: it counts the descriptors of the process.
func TestListeningLeavesNothing(t *testing.T) {
	t.Run("No file remains after a listening", func(t *testing.T) {
		defer debug.SetGCPercent(debug.SetGCPercent(-1)) // the collector would close a file left open
		f := newReelFixture(t)
		before := unlinkedFiles(t)
		for n, c := range []struct {
			voice string
			r     reel
		}{
			{"read", reel{}},
			{"unreadable", reel{video: soundtest.Video{Defect: soundtest.SoundOnImage}}},
			{"unavailable", reel{media: hangsUp}},
		} {
			c.r.caption = captionOf(n + 1)
			id := f.stored(t, n+1, c.r)
			f.analysed(t, id)
			f.wantVoice(t, c.voice, id)
			// The videos and the sounds have no name: only their descriptors keep them on the disk.
			if n := unlinkedFiles(t); n != before {
				t.Errorf("%d descriptors open on a file without name after the voice %s, want %d", n, c.voice, before)
			}
		}
		left, err := os.ReadDir(f.tmp)
		if err != nil || len(left) != 0 {
			t.Errorf("left in the temporary folder: %v, %v", left, err)
		}

		dir := filepath.Join(t.TempDir(), "backups")
		if err := os.Mkdir(dir, 0o700); err != nil {
			t.Fatal(err)
		}
		if res, err := backup.Run(t.Context(), backup.Options{
			Database: f.dbPath, Assets: f.assetsDir, Dir: dir, Location: time.UTC, Now: f.clock.Now, Version: "test",
		}); err != nil || res.Outcome != backup.OutcomeOK {
			t.Fatalf("backup: %+v, %v", res, err)
		}
		files := 0
		if err := filepath.WalkDir(dir, func(path string, entry os.DirEntry, err error) error {
			if err != nil || !entry.Type().IsRegular() {
				return err
			}
			files++
			content, err := os.ReadFile(path)
			for _, marker := range []string{soundtest.ImageMarker, soundtest.SoundMarker(1), "ftypM4A"} {
				if bytes.Contains(content, []byte(marker)) {
					t.Errorf("%s holds %q", entry.Name(), marker)
				}
			}
			return err
		}); err != nil || files < 2 {
			t.Errorf("backup of %d files, %v", files, err)
		}
	})
}

func TestTranscriptKeptClean(t *testing.T) {
	t.Parallel()
	t.Run("A hostile transcript is cleaned and cut", func(t *testing.T) {
		f := newReelFixture(t)
		id := f.stored(t, 1, reel{caption: captionOf(1)})
		f.service.answers(hears(strings.Repeat("mot\x00 autre\x1b\r\n", 2500), 60))
		f.analysed(t, id)
		item := f.storedItem(t, f.userID, id)
		if item.Transcript == nil {
			t.Fatal("no transcript")
		}
		kept := *item.Transcript
		if n := len([]rune(kept)); n > 20_000 || n < 19_900 {
			t.Errorf("%d characters, want 20 000 at most", n)
		}
		if strings.ContainsFunc(kept, func(r rune) bool { return r < ' ' && r != '\n' }) {
			t.Error("the transcript holds a control character")
		}
		if !strings.HasSuffix(kept, " autre") && !strings.HasSuffix(kept, "\nmot") {
			t.Errorf("it ends with %q, want a whole word", kept[len(kept)-10:])
		}
	})
}

func TestListeningLogs(t *testing.T) {
	t.Parallel()
	t.Run("Listening logs no content", func(t *testing.T) {
		const private = "Private thought"
		f := newReelFixture(t)
		ids := []string{f.stored(t, 1, reel{caption: private + " one"}), f.stored(t, 2, reel{caption: private + " two"})}
		f.service.answers(hears(private, 60), refuses(400, `{"message":"cannot read `+private+` of `+voiceKey+`"}`))
		for _, id := range ids {
			f.analysed(t, id)
		}
		logs := f.logs.String()
		for _, secret := range []string{private, "instagram.com", "scontent", "FAKEREEL", voiceKey, "cannot read", "127.0.0.1"} {
			if strings.Contains(logs, secret) {
				t.Errorf("the logs hold %q", secret)
			}
		}
		for i, want := range []map[string]any{
			{"outcome": "read", "level": "INFO", "user_id": f.userID, "item_id": ids[0], "seconds": 60.0, "cost_usd": 0.00385},
			{"outcome": "unavailable", "level": "WARN", "reason": "service_status", "http_status": 400.0, "item_id": ids[1]},
		} {
			lines := f.linesOf(ids[i])
			var line map[string]any
			if err := json.Unmarshal([]byte(lines), &line); err != nil { // one line exactly
				t.Fatalf("lines of the reel %d: %v\n%s", i+1, err, lines)
			}
			assertMembers(t, line, want)
			for _, size := range []string{"video_bytes", "sound_bytes", "duration_ms"} {
				if _, ok := line[size]; !ok {
					t.Errorf("no %s in %s", size, lines)
				}
			}
		}
	})
}

func mustMarshal(t *testing.T, v any) []byte {
	t.Helper()
	raw, err := json.Marshal(v)
	if err != nil {
		t.Fatal(err)
	}
	return raw
}
