package analysis_test

import (
	"bytes"
	"encoding/json"
	"slices"
	"strings"
	"testing"

	"github.com/ghislain95/hippo/backend/internal/analysis/analysistest"
	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// What is read on the screen of a reel, in the request and in the check of its fiche (RG-37,
// RG-39, RG-107; reel-images design D9). How it is read is tested in internal/httpapi.

// seen writes on the reel id of e the screen outcome, with written and shown for a reading.
func seen(t *testing.T, st *store.Store, userID, id, outcome, written, shown string) {
	t.Helper()
	s := store.Seen{Outcome: outcome, Text: written, Shown: shown}
	if outcome == store.ScreenRead || outcome == store.ScreenCover || outcome == store.ScreenBlank {
		s.Model, s.PromptVersion = testModel, 1
	}
	if written, err := st.WriteScreenOutcome(t.Context(), userID, id, s); err != nil || !written {
		t.Fatalf("WriteScreenOutcome = %t, %v", written, err)
	}
}

// seenReel is an extracted reel of e with its caption, none when empty, its transcript, none when
// empty, and what was read on its screen.
func seenReel(t *testing.T, e *immediateEnv, caption, transcript, written, shown string) string {
	t.Helper()
	extracted := source(caption)
	if caption == "" {
		extracted = store.Extraction{Mode: "fallback"}
	}
	id := e.link(t, e.userID, "https://www.instagram.com/reel/FAKEREEL001/", nil, extracted)
	if transcript != "" {
		storetest.GiveVoice(t, e.st, e.userID, id, passStart, store.VoiceRead, transcript, 0.00385)
	}
	seen(t, e.st, e.userID, id, store.ScreenRead, written, shown)
	return id
}

func screenBlocks(written, shown string) string {
	var b strings.Builder
	if written != "" {
		b.WriteString("\n<ecran_ecrit>\n" + written + "\n</ecran_ecrit>")
	}
	if shown != "" {
		b.WriteString("\n<ecran_montre>\n" + shown + "\n</ecran_montre>")
	}
	return b.String()
}

func TestScreenInTheRequest(t *testing.T) {
	t.Parallel()
	const (
		caption = "Galettes au cumin\n\nLes étapes en vidéo"
		spoken  = "Laisse reposer 25 minutes."
		written = "Four 180 °C\n35 min"
		shown   = "1. On verse la pâte.\n2. On enfourne."
	)

	t.Run("A reel with its screen text", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, caption, spoken, written, shown)
		_, b := e.build(t, e.userID)
		r := b.of(t, id)
		content := r.content(t)
		want := "</element>\n<contenu>\n" + caption + "\n</contenu>\n<transcription>\n" + spoken + "\n</transcription>" + screenBlocks(written, shown)
		if len(content) != 1 || !strings.HasSuffix(content[0].Text, want) {
			t.Errorf("message %+v\nwant one text that ends with\n%s", content, want)
		}
		if images := r.images(t); len(images) != 0 {
			t.Errorf("%d images in the request of a reel", len(images))
		}
	})

	t.Run("A reel whose screen shows nothing written", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, caption, "", "", shown)
		_, b := e.build(t, e.userID)
		text := b.of(t, id).content(t)[0].Text
		if !strings.HasSuffix(text, "\n</contenu>"+screenBlocks("", shown)) || strings.Contains(text, "<ecran_ecrit>") {
			t.Errorf("message\n%s\nwant <ecran_montre> alone", text)
		}
	})

	t.Run("A reel without screen text keeps its request", func(t *testing.T) {
		e := newImmediateEnv(t)
		reel := e.link(t, e.userID, "https://www.instagram.com/reel/FAKEREEL001/", nil, source(caption))
		page := e.link(t, e.userID, "https://blog.example.com/billet", nil, source("Un billet public."))
		before, b := e.build(t, e.userID)
		if text := b.of(t, page).content(t)[0].Text; strings.Contains(text, "ecran") {
			t.Errorf("message of the page\n%s", text)
		}
		for _, outcome := range []string{store.ScreenBlank, store.ScreenUnavailable, store.ScreenUnreadable, store.ScreenNoVideo} {
			seen(t, e.st, e.userID, reel, outcome, "", "")
			if after, _ := e.build(t, e.userID); !bytes.Equal(after, before) {
				t.Errorf("the screen %s changed the requests:\n%s\nwant\n%s", outcome, after, before)
			}
		}
	})

	t.Run("The second pass carries the screen text", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, "Crumble", "", "Four 180 °C, 35 min", "")
		e.answer(e.tipAnswer(t, tipOf("Cuire au four.")), e.tipAnswer(t, tipOf("Cuire au four à 180 °C, 35 min.")))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		block := screenBlocks("Four 180 °C, 35 min", "")
		first, second := directRequest(t, bodies[0]).content(t)[0].Text, directRequest(t, bodies[1]).content(t)[0].Text
		if !strings.HasSuffix(first, block) || !strings.Contains(second, block+"\n<fiche_actuelle>\n") {
			t.Errorf("messages\n%s\n%s\nwant both to hold\n%s", first, second, block)
		}
		if got := passages(t, bodies[1]); !slices.Equal(got, []string{"Four 180 °C, 35 min"}) {
			t.Errorf("missing passages %q", got)
		}
	})
}

func TestScreenInTheCheck(t *testing.T) {
	t.Parallel()

	t.Run("A figure only written on screen is missing", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, "Ranger ses photos", "", "$ trier --keep-originals ~/Photos", "1. Un terminal.")
		e.answer(e.tipAnswer(t, tipOf("Trier ses photos.")))
		e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		if got := passages(t, bodies[1]); len(got) != 1 || !strings.Contains(got[0], "--keep-originals") {
			t.Errorf("missing passages %q, want the one with --keep-originals", got)
		}
	})

	t.Run("A figure written on screen is not invented", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, "Crumble", "", "Four 180 °C", "")
		completed := tipOf("Cuire au four à 180 °C.")
		e.answer(e.tipAnswer(t, tipOf("Cuire au four.")), e.tipAnswer(t, completed))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != string(completed) {
			t.Errorf("fiche %s, want the completed one\n%s", it.FicheJSON, e.logs)
		}
	})

	t.Run("What is shown is not a source", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, "Crumble, four à 180 °C", "", "", "1. Un bol rouge et 12 pommes.")
		first := tipOf("Un crumble.")
		e.answer(e.tipAnswer(t, first), e.tipAnswer(t, tipOf("Un crumble à 180 °C en 12 minutes.")))
		it := e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2", len(bodies))
		}
		if got := passages(t, bodies[1]); !slices.Equal(got, []string{"Crumble, four à 180 °C"}) {
			t.Errorf("missing passages %q, want the caption alone", got)
		}
		if string(it.FicheJSON) != string(first) {
			t.Errorf("fiche %s, want the first: the completed one invents 12", it.FicheJSON)
		}
	})

	t.Run("An address read on screen is not a link", func(t *testing.T) {
		e := newImmediateEnv(t)
		id := seenReel(t, e, "Le dépôt du projet", "", "depot.example/grivelle", "")
		completed := linked("Le dépôt : depot.example/grivelle")
		e.ai.ScriptMessages(analysistest.Answered(e.techAnswer(t, linked("Le dépôt du projet.", "https://depot.example/grivelle"))),
			analysistest.Answered(e.techAnswer(t, completed)))
		it := e.mustAnalyze(t, id)
		bodies := e.ai.MessageBodies()
		if len(bodies) != 2 {
			t.Fatalf("%d calls, want 2: the address is missing once its link is removed", len(bodies))
		}
		if got := passages(t, bodies[1]); !slices.Equal(got, []string{"depot.example/grivelle"}) {
			t.Errorf("missing passages %q", got)
		}
		if string(it.FicheJSON) != completed {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, completed)
		}
	})

	t.Run("An address of the caption stays a link when the screen shows it too", func(t *testing.T) {
		e := newImmediateEnv(t)
		const address = "https://depot.example/grivelle"
		id := seenReel(t, e, "Le dépôt : "+address, "", address, "")
		fiche := linked("Le dépôt du projet.", address)
		e.ai.ScriptMessages(analysistest.Answered(e.techAnswer(t, fiche)))
		if it := e.mustAnalyze(t, id); string(it.FicheJSON) != fiche {
			t.Errorf("fiche %s\nwant %s", it.FicheJSON, json.RawMessage(fiche))
		}
		e.onlyCall(t)
	})
}
