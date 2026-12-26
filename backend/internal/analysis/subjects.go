package analysis

import (
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file keeps, of an answer, what the item is about and what to search on the internet to complete
// its fiche (RG-34, analysis-prompt-13 design D6). What does not suit is left out: it never rejects an
// answer that was paid for.

// Bounds of the subjects and of the question, in characters but for maxSubjects.
const (
	maxSubjects = 3
	maxSubject  = 80
	maxQuestion = 200
)

// subjects returns the first three of names that are distinct as category names are (RG-54), without
// the spaces around them; those that are empty or too long are left out.
func subjects(names []string) []string {
	var kept, seen []string
	for _, name := range names {
		name = strings.TrimSpace(name)
		key := naming.CategoryKey(name)
		if key == "" || utf8.RuneCountInString(name) > maxSubject || slices.Contains(seen, key) {
			continue
		}
		if len(kept) == maxSubjects {
			break
		}
		kept, seen = append(kept, name), append(seen, key)
	}
	return kept
}

// webQuestion returns the question to keep for item, whose texts are src: that of a link only, neither
// too long nor with an address, and that repeats nothing that the capture note alone says, nor the
// title that a former analysis wrote after reading the note of then (RG-12, RG-34). The title is never
// one of these texts. Whether the note is still the one that was sent is for the write to tell.
func webQuestion(question *string, item store.AnalysisQueueItem, src store.ItemSources) *string {
	if question == nil || item.Kind != capture.KindLink {
		return nil
	}
	kept := strings.TrimSpace(*question)
	if kept == "" || utf8.RuneCountInString(kept) > maxQuestion || factcheck.HoldsAddress(kept) {
		return nil
	}
	var personal []string
	if item.UserNote != nil {
		personal = append(personal, *item.UserNote)
	}
	if item.TitleByAI {
		personal = append(personal, item.Title)
	}
	if onlyPersonal(strings.Join(personal, "\n"), item.SiteName, src).In(kept) {
		return nil
	}
	return &kept
}

// onlyPersonal are the words that personal, the capture note of an item or what may repeat it, alone says:
// neither the texts of the item nor the name of its site hold them. Its title and its fiche are never among
// these texts, since the AI wrote them after reading the note.
func onlyPersonal(personal string, site *string, src store.ItemSources) factcheck.Words {
	return factcheck.OnlyInNote(personal, textsOf(site, src)...)
}

// textsOf are the texts of an item that the AI did not write.
func textsOf(site *string, src store.ItemSources) []string {
	var texts []string
	for _, text := range []*string{src.Content, src.Transcript, src.ScreenText, site} {
		if text != nil {
			texts = append(texts, *text)
		}
	}
	return texts
}
