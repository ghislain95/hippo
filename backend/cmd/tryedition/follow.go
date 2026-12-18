package main

import (
	"context"
	"fmt"
	"slices"
	"strings"
	"time"
	"unicode"

	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The followed events of a trial (news-follow design D15): after the first morning, the run follows
// its first events, then tells for each next morning which next steps the AI found, and what it may
// have missed.

// maxFollows is how many events a trial follows at most: what a user may (RG-128).
const maxFollows = store.MaxActiveFollows

// trialFollow is an event the trial follows.
type trialFollow struct {
	id    string // a ULID, as an app would choose it
	title string // shown when it was followed
}

// followNote is what a morning tells of a follow.
type followNote struct {
	trialFollow
	// step is its next step that morning, nil without any; last is then its last step, and near the
	// titles of the articles of that morning that share words with it, in the edition or not.
	step *store.EditionStory
	last store.FollowStep
	near []string
}

// followID is the identifier of the follow n of a trial, from 1.
func followID(n int) string { return fmt.Sprintf("01JFQ0F0110W%014d", n) }

// chooseFollows has the user of d follow the first p.follows events of the general news of the edition
// of m, as an app would: by their place. A real run takes those that have a text and an article that is
// not link-only (design D15); a dry run, which writes no text, the articles alone.
func (p *player) chooseFollows(ctx context.Context, d *database, m *morning) error {
	date := m.reading.Format(time.DateOnly)
	position := 0
	for _, s := range d.saved.Stories {
		if s.Section != store.SectionGeneral || s.Follow != 0 {
			continue
		}
		position++
		if len(p.followed) == p.follows {
			break
		}
		readable := slices.ContainsFunc(s.Articles, func(a store.EditionArticle) bool { return !a.LinkOnly })
		if !readable || len(s.Sentences) == 0 && p.ledger != nil {
			continue
		}
		f := trialFollow{id: followID(len(p.followed) + 1), title: shownTitle(s)}
		origin := store.FollowOrigin{Date: date, MadeAt: d.saved.MadeAt, Section: store.SectionGeneral, Position: position}
		if _, _, err := d.FollowEvent(ctx, d.userID, f.id, origin); err != nil {
			return fmt.Errorf("follow an event: %w", err)
		}
		p.followed = append(p.followed, f)
	}
	m.chosen = slices.Clone(p.followed)
	p.notice("%s  following %d of the %d events asked\n", runName(m), len(p.followed), p.follows)
	return nil
}

// noteFollows tells, for the edition of m, the next step of each follow, or its last step and the
// articles of the morning that share words with it: what the AI may have missed.
func (p *player) noteFollows(ctx context.Context, d *database, m *morning) error {
	date := m.reading.Format(time.DateOnly)
	kept, err := d.KeptEdition(ctx, d.userID, date)
	if err != nil {
		return fmt.Errorf("read the edition: %w", err)
	}
	steps := map[string]store.EditionStory{}
	for _, s := range kept.Stories {
		if s.Continues != nil {
			steps[s.Continues.ID] = s
		}
	}
	m.follows = nil
	for _, f := range p.followed {
		note := followNote{trialFollow: f}
		if step, ok := steps[f.id]; ok {
			note.step = &step
			m.follows = append(m.follows, note)
			continue
		}
		follow, err := d.Follow(ctx, d.userID, f.id)
		if err != nil {
			return fmt.Errorf("read a follow: %w", err)
		}
		note.last = follow.Thread[0]
		for _, title := range m.found {
			if sharesWords(titlesOfStory(note.last.Story), []string{title}) && !slices.Contains(note.near, title) {
				note.near = append(note.near, title)
			}
		}
		m.follows = append(m.follows, note)
	}
	return nil
}

// titlesOfStory are the title written of s, if any, and those of its articles.
func titlesOfStory(s store.EditionStory) []string {
	titles := []string{}
	if s.Title != "" {
		titles = append(titles, s.Title)
	}
	for _, a := range s.Articles {
		titles = append(titles, a.Title)
	}
	return titles
}

// minShared is the number of words two titles share for an event to be told near a follow: one would
// list every event of the same country.
const minShared = 2

// sharesWords tells whether a title of a and one of b share minShared words of 5 letters or more,
// without case nor accents.
func sharesWords(a, b []string) bool {
	for _, x := range a {
		for _, y := range b {
			shared := 0
			words := wordsOf5(y)
			for w := range wordsOf5(x) {
				if words[w] {
					shared++
				}
			}
			if shared >= minShared {
				return true
			}
		}
	}
	return false
}

func wordsOf5(title string) map[string]bool {
	words := map[string]bool{}
	for _, w := range strings.FieldsFunc(naming.CategoryKey(title), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }) {
		if len([]rune(w)) >= 5 {
			words[w] = true
		}
	}
	return words
}

// writeFollows writes what m tells of the follows: those chosen after it, or « Tu suis » and the
// follows without next step.
func (r *report) writeFollows(b *strings.Builder, m *morning, below string) {
	if len(m.chosen) > 0 {
		fmt.Fprintf(b, "%s### Nouvelles suivies après ce matin\n\n", below)
		for _, f := range m.chosen {
			fmt.Fprintf(b, "- %s\n", escaped(f.title))
		}
		b.WriteString("\n")
	}
	if m.follows == nil {
		return
	}
	fmt.Fprintf(b, "%s### Tu suis\n\n", below)
	quiet := 0
	for _, note := range m.follows {
		if note.step == nil {
			quiet++
			continue
		}
		s := *note.step
		fmt.Fprintf(b, "%s#### Suite de « %s » : %s\n\n", below, escaped(note.title), escaped(shownTitle(s)))
		var disagreements []store.EditionSentence
		for _, sentence := range s.Sentences {
			if sentence.Kind == store.SentenceDisagreement {
				disagreements = append(disagreements, sentence)
				continue
			}
			fmt.Fprintf(b, "- %s (%s)\n", escaped(sentence.Text), sourcesOf(s, sentence))
		}
		if len(disagreements) > 0 {
			b.WriteString("\nLes médias ne disent pas la même chose :\n\n")
			for _, sentence := range disagreements {
				fmt.Fprintf(b, "- %s (%s)\n", escaped(sentence.Text), sourcesOf(s, sentence))
			}
		}
		if len(s.Sentences) == 0 {
			b.WriteString("Sans texte :\n\n")
			for _, a := range s.Articles {
				fmt.Fprintf(b, "- %s\n", r.articleLine(a.Title, a.Media, a.URL))
			}
		}
		b.WriteString("\n")
	}
	if quiet == len(m.follows) {
		b.WriteString("Aucune suite ce matin.\n\n")
	}
	if quiet == 0 {
		return
	}
	fmt.Fprintf(b, "%s### Nouvelles suivies sans suite\n\n", below)
	for _, note := range m.follows {
		if note.step != nil {
			continue
		}
		fmt.Fprintf(b, "- « %s », dernière étape du %s : « %s ».", escaped(note.title), note.last.Date, escaped(note.last.Title))
		if len(note.near) == 0 {
			b.WriteString(" Aucun article de ce matin ne lui ressemble.\n")
			continue
		}
		b.WriteString(" Articles de ce matin qui lui ressemblent :\n")
		for _, title := range note.near {
			fmt.Fprintf(b, "  - %s\n", escaped(title))
		}
	}
	b.WriteString("\n")
}
