package analysis

import (
	"context"
	"errors"
	"fmt"

	"github.com/ghislain95/hippo/backend/internal/analysis/factcheck"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/fiche"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file removes from a fiche, before it is stored, the links that its item does not hold (RG-37,
// haiku-5-5 design D12). An address inside a text or a code block is left there.

// sourceOf returns what the fiche of item is compared with, src being the texts of a link: what is
// written, what the voice of a reel says, and what is written on its screen; never what its screen
// shows (RG-39, RG-107). ok is false for an image, which has no text to compare with.
func sourceOf(item store.AnalysisQueueItem, src store.ItemSources) (source factcheck.Item, ok bool) {
	source.Title = item.Title
	text := src.Content
	switch item.Kind {
	case capture.KindLink:
		if item.URL != nil {
			if clean, ok := withoutUserInfo(*item.URL); ok {
				source.URL = clean
			}
		}
		if item.UserNote != nil {
			source.Note = *item.UserNote
		}
		if src.Transcript != nil {
			source.Spoken = *src.Transcript
		}
		if src.ScreenText != nil {
			source.Screen = *src.ScreenText
		}
	case capture.KindNote:
		text = item.UserNote
	default:
		return factcheck.Item{}, false
	}
	if text != nil {
		source.Source = *text
	}
	return source, true
}

// withItsItem returns a, the valid analysis of the item itemID of userID, without what its item does
// not allow: the links of its fiche that the item does not hold, whose number it returns, the
// question to search (webQuestion), and the two texts and the two requests of the capture note
// (withNoteTexts, noteAsks), which an image has too. An item that is gone is left to the write, which writes nothing on it.
func (p *Pass) withItsItem(ctx context.Context, userID, itemID string, a store.Analysis) (store.Analysis, int, error) {
	item, err := p.cfg.Store.ItemForAnalysis(ctx, userID, itemID)
	var sources store.ItemSources
	if err == nil && item.Kind == capture.KindLink {
		sources, err = p.cfg.Store.ItemSource(ctx, userID, itemID)
	}
	switch {
	case errors.Is(err, store.ErrNotFound):
		return a, 0, nil
	case err != nil:
		return store.Analysis{}, 0, fmt.Errorf("links of item %s: %w", itemID, err)
	}
	a = withNoteTexts(a, item, sources)
	a.WebQuestion = webQuestion(a.WebQuestion, item, sources)
	a.Asks = noteAsks(a, item, sources)
	source, ok := sourceOf(item, sources)
	if !ok {
		return a, 0, nil
	}
	return p.removeUnknownLinks(a, source)
}

// removeUnknownLinks returns a without the links of its fiche that source does not hold, and their
// number. The search text follows the fiche.
func (p *Pass) removeUnknownLinks(a store.Analysis, source factcheck.Item) (store.Analysis, int, error) {
	kept, removed, err := p.validator.RemoveLinks(a.FicheJSON, factcheck.LinksOf(source).Has)
	if err != nil {
		return store.Analysis{}, 0, err
	}
	if removed > 0 {
		a.FicheJSON = kept
		if a.SearchText, err = fiche.SearchText(kept); err != nil {
			return store.Analysis{}, 0, err
		}
	}
	return a, removed, nil
}
