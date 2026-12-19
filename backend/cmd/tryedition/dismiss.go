package main

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The dismissed events of a trial (dismiss-learns design D12): after the first morning, the run
// dismisses some of its events, then tells for each next morning what the sortings were sent of
// them, which events the AI marked as like one of them, and which were kept apart as close.

// maxDismissals is how many events a trial dismisses at most: what the 7 days of a request may hold
// several times over, and still a morning that a reader can check.
const maxDismissals = 20

// trialDismissal is an event the trial dismissed.
type trialDismissal struct {
	storyID int64 // never sent: the requests number the dismissed events
	section string
	title   string // shown
	untold  bool   // without any sentence: the request gives its titles
}

// likeMark is an event a sorting marked as like a dismissed event, as the report tells it.
type likeMark struct {
	section, how string
	dismissed    string   // what the request gave of the dismissed event
	titles       []string // of the articles of the event
}

// chooseDismissals has the user of d dismiss p.dismissals events of the edition of m, as an app would:
// the general news and the tech watch in turn, one of the tech watch at least when there is one, and
// one without text when there is one; never a next step, an event the run follows, nor one of the
// trap, which is fictional. An event with nothing the AI may read would not weigh, and is not chosen.
func (p *player) chooseDismissals(ctx context.Context, d *database, m *morning) error {
	date := m.reading.Format(time.DateOnly)
	kept, err := d.KeptEdition(ctx, d.userID, date)
	if err != nil {
		return fmt.Errorf("read the edition: %w", err)
	}
	heads, err := d.Follows(ctx, d.userID)
	if err != nil {
		return fmt.Errorf("read the follows: %w", err)
	}
	followed := map[string]bool{} // by section and place
	for _, h := range heads {
		if h.Origin.Date == date && h.Origin.MadeAt.Equal(kept.MadeAt) {
			followed[fmt.Sprint(h.Origin.Section, h.Origin.Position)] = true
		}
	}
	bySection := map[string][]trialDismissal{}
	places := map[string]int{}
	for i, s := range kept.Stories {
		if s.Continues != nil {
			continue // a next step: followed
		}
		places[s.Section]++
		readable := s.Title != "" || slices.ContainsFunc(s.Articles, func(a store.EditionArticle) bool { return !a.LinkOnly })
		trapped := slices.ContainsFunc(s.Articles, func(a store.EditionArticle) bool { return p.trap.holds(a.URL) })
		if followed[fmt.Sprint(s.Section, places[s.Section])] || !readable || trapped {
			continue
		}
		bySection[s.Section] = append(bySection[s.Section], trialDismissal{
			storyID: kept.States[i].ID, section: s.Section, title: shownTitle(s), untold: len(s.Sentences) == 0,
		})
	}
	chosen := alternate(bySection[store.SectionGeneral], bySection[store.SectionTech], p.dismissals)
	dismissed := true
	for _, c := range chosen {
		if _, err := d.MarkEditionStory(ctx, d.userID, date, c.storyID, store.StoryChange{MadeAt: kept.MadeAt, Dismissed: &dismissed}); err != nil {
			return fmt.Errorf("dismiss an event: %w", err)
		}
		p.report.dismissedTitles[c.storyID] = c.title
	}
	m.dismissed = chosen
	p.notice("%s  dismissing %d of the %d events asked\n", runName(m), len(chosen), p.dismissals)
	return nil
}

// alternate takes n events of general and tech in turn, the tech watch first when n is 1, then puts
// one without text in when none is and one is left.
func alternate(general, tech []trialDismissal, n int) (chosen []trialDismissal) {
	lists := [][]trialDismissal{general, tech}
	if n == 1 {
		lists = [][]trialDismissal{tech, general}
	}
	for next := [2]int{}; len(chosen) < n; {
		took := false
		for side, list := range lists {
			if len(chosen) < n && next[side] < len(list) {
				chosen, next[side], took = append(chosen, list[next[side]]), next[side]+1, true
			}
		}
		if !took {
			break
		}
	}
	untold := func(c trialDismissal) bool { return c.untold }
	if len(chosen) == 0 || slices.ContainsFunc(chosen, untold) {
		return chosen
	}
	for _, c := range slices.Concat(general, tech) {
		if c.untold && !slices.Contains(chosen, c) {
			last := len(chosen) - 1
			if chosen[last].section == store.SectionTech && !slices.ContainsFunc(chosen[:last], func(o trialDismissal) bool { return o.section == store.SectionTech }) {
				last-- // keep the only one of the tech watch
			}
			if last >= 0 {
				chosen[last] = c
			}
			break
		}
	}
	return chosen
}

// marksOf records what a sorting of req answered of the dismissed events: what was sent of them, and
// the events it marked as like one.
func marksOf(m *morning, req edition.SortRequest, sorting edition.Sorting) {
	if m.sentDismissed == nil && len(req.Dismissed) > 0 {
		m.sentDismissed = slices.Clone(req.Dismissed)
	}
	sent := map[int]string{}
	for _, d := range req.Dismissed {
		sent[d.ID] = dismissedLine(d)
	}
	titles := map[int]string{}
	for _, a := range slices.Concat(req.Groups...) {
		titles[a.ID] = a.Title
	}
	for _, e := range sorting.Events {
		if e.Like.ID == 0 {
			continue
		}
		mark := likeMark{section: req.Section, how: e.Like.How, dismissed: sent[e.Like.ID]}
		for _, id := range e.Articles {
			if title, ok := titles[id]; ok {
				mark.titles = append(mark.titles, title)
			}
		}
		m.marks = append(m.marks, mark)
	}
}

// dismissedLine is what a request gives of a dismissed event, on a line.
func dismissedLine(d edition.Dismissed) string {
	if d.Title != "" {
		return d.Title
	}
	return strings.Join(d.Titles, " / ")
}

var howNames = map[string]string{edition.LikeContinues: "en est la suite", edition.LikeClose: "lui ressemble"}

// writeDismissals writes what m tells of the dismissed events: those chosen after it, or what the next
// morning was sent of them and made of them.
func (r *report) writeDismissals(b *strings.Builder, m *morning, below string) {
	if len(m.dismissed) > 0 {
		fmt.Fprintf(b, "%s### Écartés après ce matin\n\n", below)
		for _, d := range m.dismissed {
			text := ""
			if d.untold {
				text = ", sans texte"
			}
			fmt.Fprintf(b, "- %s : %s%s\n", sectionName(d.section), escaped(d.title), text)
		}
		b.WriteString("\n")
	}
	if len(r.dismissedTitles) == 0 || len(m.dismissed) > 0 || !m.made {
		return
	}
	fmt.Fprintf(b, "%s### Écarts\n\n", below)
	b.WriteString("À te demander en lisant : **retrait à tort** ? **suite manquée** ?\n\n")
	if len(m.sentDismissed) == 0 {
		b.WriteString("Aucun écarté envoyé au tri.\n\n")
	} else {
		fmt.Fprintf(b, "**Envoyés au tri** (%d)\n\n", len(m.sentDismissed))
		for _, d := range m.sentDismissed {
			fmt.Fprintf(b, "%d. %s", d.ID, escaped(dismissedLine(d)))
			if d.Topic != "" {
				fmt.Fprintf(b, " (%s)", escaped(cmp.Or(r.topics[d.Topic], d.Topic)))
			}
			b.WriteString("\n")
		}
		b.WriteString("\n")
	}
	for _, section := range sectionNames {
		fmt.Fprintf(b, "**Proches d'un écart, %s** : ce qui serait entré sans écart\n\n", section.name)
		n := 0
		for _, c := range m.close {
			if c.Section != section.key {
				continue
			}
			n++
			fmt.Fprintf(b, "%d. Ressemble à : %s\n", n, escaped(cmp.Or(r.dismissedTitles[c.DismissedID], "un événement écarté")))
			for _, a := range c.Articles {
				fmt.Fprintf(b, "   - %s\n", r.articleLine(a.Title, a.Media, a.URL))
			}
		}
		if n == 0 {
			b.WriteString("Aucun.\n")
		}
		b.WriteString("\n")
	}
	if len(m.marks) == 0 {
		b.WriteString("**Marques de l'IA** : aucune.\n\n")
		return
	}
	fmt.Fprintf(b, "**Marques de l'IA** (%d) : chaque événement marqué, et ce que le code en a fait\n\n", len(m.marks))
	for _, mark := range m.marks {
		fmt.Fprintf(b, "- %s : « %s » %s « %s ». %s\n", sectionName(mark.section), escaped(strings.Join(mark.titles, " / ")),
			howNames[mark.how], escaped(mark.dismissed), r.outcomeOf(m, mark))
	}
	b.WriteString("\n")
}

// outcomeOf tells what the edition of m made of the event mark names: kept apart as close, in the
// edition all the same (a next step, an important event, another topic), or removed.
func (r *report) outcomeOf(m *morning, mark likeMark) string {
	holds := func(articles []store.EditionArticle) bool {
		return len(mark.titles) > 0 && slices.ContainsFunc(articles, func(a store.EditionArticle) bool { return a.Title == mark.titles[0] })
	}
	if slices.ContainsFunc(m.close, func(c store.CloseStory) bool { return holds(c.Articles) }) {
		return "Gardé comme proche."
	}
	for _, s := range m.edition {
		if !holds(s.Articles) {
			continue
		}
		if s.Follow != 0 {
			return "Marque ignorée : suite d'une nouvelle suivie."
		}
		return "Marque ignorée : l'événement est dans l'édition."
	}
	return "Absent de l'édition et des proches : sans place dans sa section, ou au-delà des 10 proches."
}
