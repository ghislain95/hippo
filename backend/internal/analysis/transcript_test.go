package analysis_test

import (
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What the voice of a reel says, in the request and in the check of its fiche (RG-37, RG-39, RG-106;
// reel-voice design D9). How it is listened to is tested in internal/httpapi.

// heardReel is an extracted reel of e with its caption, none when empty, and its transcript.
func heardReel(t *testing.T, e *immediateEnv, caption, transcript string) string {
	t.Helper()
	extracted := source(caption)
	if caption == "" {
		extracted = store.Extraction{Mode: "fallback"}
	}
	id := e.link(t, e.userID, "https://www.instagram.com/reel/FAKEREEL001/", nil, extracted)
	storetest.GiveVoice(t, e.st, e.userID, id, passStart, store.VoiceRead, transcript, 0.00385)
	return id
}

func TestTranscriptInTheRequest(t *testing.T) {
	t.Parallel()
	const caption, spoken = "Galettes au cumin\n\nLes étapes en vidéo", "Laisse reposer 25 minutes."
	const block = "\n<transcription>\n" + spoken + "\n</transcription>"

	t.Run("A reel with its transcript", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := heardReel(t, e, caption, spoken)
		e.answer(e.tipAnswer(t, tipOf("Laisser reposer.")), e.tipAnswer(t, tipOf("Laisser reposer 25 minutes.")))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		first, second := directRequest(t, bodies[0]).content(t)[0].Text, directRequest(t, bodies[1]).content(t)[0].Text
		want := "</element>\n<contenu>\n" + caption + "\n</contenu>" + block
		if !strings.HasSuffix(first, want) {
			t.Errorf("first message\n%s\nwant it to end with\n%s", first, want)
		}
		if !strings.Contains(second, want+"\n<fiche_actuelle>\n") {
			t.Errorf("second message\n%s\nwant it to hold\n%s", second, want)
		}
	})

	t.Run("A reel whose caption was not read", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := heardReel(t, e, "", spoken)
		e.answer(e.tipAnswer(t, tipOf("Laisser reposer.")), e.tipAnswer(t, tipOf("Laisser reposer 25 minutes.")))
		it := e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 || string(it.FicheJSON) != string(tipOf("Laisser reposer 25 minutes.")) {
			t.Fatalf("%d calls, fiche %s; want the second one, checked against the voice alone", len(bodies), it.FicheJSON)
		}
		for _, body := range bodies {
			text := directRequest(t, body).content(t)[0].Text
			if strings.Contains(text, "<contenu>") || !strings.Contains(text, "</element>"+block) {
				t.Errorf("message\n%s\nwant the voice alone", text)
			}
		}
	})
}

func TestTranscriptInTheCheck(t *testing.T) {
	t.Parallel()
	t.Run("A figure that is only said is missing", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := heardReel(t, e, "Galettes au cumin", "Mélange, puis laisse reposer 25 minutes")
		e.answer(e.tipAnswer(t, tipOf("Mélanger.")))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		if got := passages(t, bodies[1]); !slices.Equal(got, []string{"Mélange, puis laisse reposer 25 minutes"}) {
			t.Errorf("missing passages %q", got)
		}
	})

	t.Run("A number said in words is held by the source", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := heardReel(t, e, "Crumble", "Au four à cent quatre-vingts degrés pendant 25 minutes.")
		completed := tipOf("Cuire au four à 180 °C pendant 25 minutes.")
		e.answer(e.tipAnswer(t, tipOf("Cuire au four.")), e.tipAnswer(t, completed))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != string(completed) {
			t.Errorf("fiche %s, want the completed one\n%s", it.FicheJSON, e.logs)
		}
	})

	const text, address = "Va sur exemple.com pour le plan.", "https://exemple.com" //nolint:misspell // French
	for name, c := range map[string]struct {
		caption string
		links   []string
	}{
		"A spoken address is not a link":                                    {"Le plan du potager", nil},
		"An address of the caption stays a link when the voice says it too": {"Le plan du potager : exemple.com", []string{address}}, //nolint:misspell // French
	} {
		t.Run(name, func(t *testing.T) {
			e := newImmediateEnv(t)
			id := heardReel(t, e, c.caption, "Le plan est gratuit, va sur exemple.com") //nolint:misspell // French
			e.ai.ScriptMessages(analysistest.Answered(e.techAnswer(t, linked(text, address))))
			it := e.mustAnalyze(t, id)
			if want := linked(text, c.links...); string(it.FicheJSON) != want {
				t.Errorf("fiche %s\nwant %s", it.FicheJSON, json.RawMessage(want))
			}
			e.onlyCall(t)
		})
	}
}
