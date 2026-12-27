package analysis

import (
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file keeps, of an answer, what the capture note of its item asks to search on the web and to compare
// with other fiches (E7-06, RG-158, capture-note design D13, D14). The code finds the request in the note,
// the AI words it: a page that asks gets nothing.

// asksOf are the requests of an answer as the AI gives them, before their passages are looked for: none for
// a text that names nothing.
func asksOf(search, compare *string) []store.NoteAsk {
	var asks []store.NoteAsk
	for _, ask := range []struct {
		kind string
		text *string
	}{{store.RequestWeb, search}, {store.RequestCompare, compare}} {
		if text := written(ask.text); text != nil {
			asks = append(asks, store.NoteAsk{Kind: ask.kind, Asked: *text})
		}
	}
	return asks
}

// noteAsks are the requests of a that the capture note of item asks for itself, whose texts are src, with
// their passages. The text of a note item is its content, and asks nothing. A request whose question may not
// leave, or whose item is kept alone (RG-125) or gave the AI nothing of its source (RG-27), is kept as refused,
// on one short line: the user must know that Hippo heard it. The words to compare with never leave.
func noteAsks(a store.Analysis, item store.AnalysisQueueItem, src store.ItemSources) []store.NoteAsk {
	if item.UserNote == nil || item.Kind == capture.KindNote {
		return nil
	}
	texts := textsOf(item.SiteName, src)
	request := factcheck.RequestIn(*item.UserNote, pageTexts(item, src)...)
	asking := factcheck.Asking{Note: *item.UserNote, Request: factcheck.RequestOf(factcheck.RequestWeb, request), Sources: texts}
	if !hasText(src) {
		asking.Read = []string{a.Title, a.SearchText}
	}
	// The picture of a link is the shared preview of a post of Reddit: no other link holds one (RG-154).
	answerable := !item.LinkOnly && (item.Kind == capture.KindImage || len(item.Assets) > 0 || hasText(src))

	var asks []store.NoteAsk
	for _, ask := range a.Asks {
		if ask.Passage = factcheck.RequestOf(ask.Kind, request); ask.Passage == "" {
			continue
		}
		ask.Refused = !answerable || ask.Kind == store.RequestWeb && !asking.Allows(ask.Asked)
		if ask.Refused || ask.Kind == store.RequestCompare {
			ask.Asked = factcheck.ShortLine(ask.Asked, factcheck.MaxQuestionLength)
		} else {
			ask.Asked = strings.TrimSpace(ask.Asked)
		}
		asks = append(asks, ask)
	}
	return asks
}

// pageTitle is the title that the page of item gave it, "" for none. That of an image, never analysed, is the
// start of its note (RG-26), and an analysis wrote any other after reading the note.
func pageTitle(item store.AnalysisQueueItem) string {
	if item.Kind != capture.KindLink || item.TitleByAI {
		return ""
	}
	return item.Title
}

// pageTexts are the texts that tell the sentences of the capture note of item copied from its page, and the
// names that the page holds: those of src, its site, and its title.
func pageTexts(item store.AnalysisQueueItem, src store.ItemSources) []string {
	return append(textsOf(item.SiteName, src), pageTitle(item))
}

// hasText tells whether something was read of a link: its content, its voice or its screen.
func hasText(src store.ItemSources) bool {
	return slices.ContainsFunc(textsOf(nil, src), func(text string) bool { return strings.TrimSpace(text) != "" })
}
