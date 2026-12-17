package newswriting_test

import (
	"net/http"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// When the edition is made with an AI that does not answer, through the loop of the collector (RG-114,
// RG-116, RG-121, design D2).

// aMorning is an env at now whose sources le Marais and la Dune announce an event published at at.
func aMorning(t *testing.T, now, at string) *env {
	t.Helper()
	e := newEnv(t, now, marais, dune)
	e.web.announce(marais, e.entry(barrage, "", at))
	e.web.announce(dune, e.entry(barrageToo, "", at))
	return e
}

// wantTold checks that made holds the event of aMorning alone, told by the AI or not.
func wantTold(t *testing.T, made store.Edition, told bool) {
	t.Helper()
	if len(made.Stories) != 1 || len(made.Stories[0].Articles) != 2 {
		t.Fatalf("edition %+v, want the event of two articles", made)
	}
	if !told {
		wantPlain(t, made.Stories[0])
		return
	}
	wantStrings(t, "sentences", texts(made.Stories[0]), "Phrase rédigée.")
}

// silence is a reply of a service that is overloaded, which may bill the request.
var silence = status(529, "overloaded_error")

// TestSilence follows « A silent AI is waited for until 6:00 ».
func TestSilence(t *testing.T) {
	t.Parallel()

	t.Run("An AI silent at 5:00 writes the edition later", func(t *testing.T) {
		e := aMorning(t, "2026-12-16 04:50", four)
		answers := e.paris("2026-12-16 05:10")
		e.ai.on("sort general", func(rw http.ResponseWriter, r *http.Request, req request) {
			if e.clock.Now().Before(answers) {
				silence(rw, r, req)
				return
			}
			usualReply(rw, r, req)
		})
		e.start()
		e.advance(fiveAM)
		e.wantMade()
		if n := len(e.lines("news edition postponed")); n != 1 {
			t.Errorf("%d tries postponed, want 1", n)
		}
		e.advance("2026-12-16 05:29")
		wantTold(t, e.wantMade("2026-12-16 05:15")[0], true)
	})

	t.Run("An AI silent until 6:00 gives an edition without it", func(t *testing.T) {
		e := aMorning(t, "2026-12-16 04:50", four)
		e.ai.on("sort general", status(http.StatusTooManyRequests, "rate_limit_error"))
		e.start()
		e.advance("2026-12-16 05:59")
		e.wantMade()
		e.advance("2026-12-16 06:29")
		wantTold(t, e.wantMade("2026-12-16 06:00")[0], false)
		// Refused, it costs nothing: it left at each try.
		if n := len(e.ai.requests("sort general")); n != 5 {
			t.Errorf("%d requests, want one at each of the 5 tries", n)
		}
	})

	// Of news-writing (news-keep): a NAS without network learns nothing of the sites.
	t.Run("An edition made while the sites are unreachable marks the sources only", func(t *testing.T) {
		e := newEnv(t, "2026-12-16 08:20", phare, marais)
		e.announce(phare, e.entry(barrage, "", four))
		e.announce(marais, e.entry(barrageToo, "", four))
		e.web.unreachable()
		made := e.today()
		if len(e.ai.requests("")) != 0 || len(made.Stories) != 1 {
			t.Fatalf("edition %+v after %d requests, want one event made without the AI", made, len(e.ai.requests("")))
		}
		e.wantMarks(map[string]bool{"Le Phare": true, "Le Marais": false})
	})

	t.Run("A late edition does not wait", func(t *testing.T) {
		e := aMorning(t, "2026-12-16 08:20", "2026-12-16 07:00")
		e.ai.on("sort general", silence)
		e.start()
		wantTold(t, e.wantMade("2026-12-16 08:20")[0], false)
	})

	t.Run("a call without any answer in time is a silence", func(t *testing.T) {
		e := aMorning(t, "2026-12-16 08:20", "2026-12-16 07:00")
		e.timeout = 200 * time.Millisecond
		e.ai.on("sort general", func(_ http.ResponseWriter, r *http.Request, _ request) { <-r.Context().Done() })
		e.start()
		wantTold(t, e.wantMade("2026-12-16 08:20")[0], false)
		wantStrings(t, "outcomes", e.outcomes(), "sort general silent")
	})
}

// TestLastTry follows the same requirement: a try is put off only when the next one may ask for
// everything again.
func TestLastTry(t *testing.T) {
	t.Parallel()
	// morning is a service at 04:50 whose two sections have an event each.
	morning := func(t *testing.T) *env {
		t.Helper()
		e := newEnv(t, "2026-12-16 04:50", marais, dune, octet)
		e.web.announce(marais, e.entry(barrage, "", four))
		e.web.announce(dune, e.entry(barrageToo, "", four))
		e.web.announce(octet, e.entry(compilateur, "", four))
		return e
	}
	// wantTechMissing checks the edition whose tech watch alone was not told.
	wantTechMissing := func(t *testing.T, made store.Edition) {
		t.Helper()
		if len(made.Stories) != 2 {
			t.Fatalf("edition %+v, want an event in each section", made)
		}
		wantStrings(t, "general news", texts(made.Stories[0]), "Phrase rédigée.")
		wantPlain(t, made.Stories[1])
		if made.Stories[1].Topic != "java" {
			t.Errorf("event %+v, want it sorted", made.Stories[1])
		}
	}

	t.Run("A silent request does not cost the others their text", func(t *testing.T) {
		e := morning(t)
		e.ai.on("write tech", silence)
		e.start()
		e.advance("2026-12-16 05:29")
		e.wantMade()
		e.advance("2026-12-16 05:59")
		wantTechMissing(t, e.wantMade("2026-12-16 05:30")[0])
		if n := len(e.ai.requests("")); n != 12 {
			t.Errorf("%d requests, want the four of three tries", n)
		}
	})

	t.Run("a first request silent twice leaves one try to the last one", func(t *testing.T) {
		e := morning(t)
		e.ai.on("sort general", inTurn(silence, silence, usualReply))
		e.ai.on("write tech", silence)
		e.start()
		e.advance("2026-12-16 05:59")
		wantTechMissing(t, e.wantMade("2026-12-16 05:30")[0])
		if n := len(e.ai.requests("write tech")); n != 1 {
			t.Errorf("the writing of the tech watch left %d times, want once", n)
		}
	})

	t.Run("a refused request is asked again until 6:00, since it costs nothing", func(t *testing.T) {
		e := morning(t)
		e.ai.on("sort general", inTurn(status(429, "rate_limit_error"), status(429, "rate_limit_error"), status(429, "rate_limit_error"), usualReply))
		e.start()
		e.advance("2026-12-16 05:59")
		made := e.wantMade("2026-12-16 05:45")[0]
		for _, s := range made.Stories {
			wantStrings(t, "sentences", texts(s), "Phrase rédigée.")
		}
	})
}

// TestSends follows « A request that may have been billed leaves three times a day at most ».
func TestSends(t *testing.T) {
	t.Parallel()

	t.Run("Restarts do not repeat a request without end", func(t *testing.T) {
		e := aMorning(t, fiveAM, four)
		e.sources = append(e.sources, octet) // a second section, which the AI answers
		e.web.announce(octet, e.entry(compilateur, "", four))
		arrived := make(chan struct{}, 1)
		e.ai.on("sort general", func(_ http.ResponseWriter, r *http.Request, _ request) {
			arrived <- struct{}{}
			<-r.Context().Done()
		})
		for range 3 {
			e.launch()
			select {
			case <-arrived:
			case <-time.After(10 * time.Second):
				t.Fatalf("the sorting never left; logs:\n%s", e.logs)
			}
			e.stop()
			e.wantMade()
		}
		e.start()
		made := e.wantMade(fiveAM)[0]
		if n := len(e.ai.requests("sort general")); n != 3 {
			t.Errorf("the sorting left %d times, want 3", n)
		}
		wantStrings(t, "general news", titles(made, store.SectionGeneral), barrage+" | "+barrageToo)
		for _, s := range made.Stories {
			if s.Section == store.SectionGeneral {
				wantPlain(t, s)
				continue
			}
			wantStrings(t, "tech watch", texts(s), "Phrase rédigée.")
		}
	})

	t.Run("unusable answers count, the next day starts again", func(t *testing.T) {
		e := aDay(t, fiveAM)
		e.ai.on("sort general", inTurn(input(object{}), silence, input(object{})))
		e.make() // an unusable answer, then a silence
		e.make() // an unusable answer, then nothing may leave
		if n := len(e.ai.requests("sort general")); n != 3 {
			t.Errorf("%d requests, want 3", n)
		}
		wantStrings(t, "outcomes", e.outcomes()[:4], "sort general invalid", "sort general silent", "sort general invalid", "sort general sends")
		e.wantMade(fiveAM)

		e.clock.Set(e.paris("2026-12-17 05:00"))
		e.ai.on("sort general", usualReply)
		for _, s := range []store.FeedSource{marais, dune} {
			e.announce(s, e.entry(ferry, "", "2026-12-17 04:00"))
		}
		e.today()
		if n := len(e.ai.requests("sort general")); n != 4 {
			t.Errorf("%d requests, want one more the next day", n)
		}
	})
}
