package newswriting

import (
	"encoding/json/jsontext"
	"encoding/json/v2"
	"errors"

	"github.com/ghislain95/hippo/backend/internal/edition"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The reading of an answer (design D5): strict on its form, tolerant on its entries. encoding/json/v2
// refuses what encoding/json lets pass: a member repeated, a name in another case, text after the
// value. A member that the schema does not have is ignored.

// errForm: the answer is not the expected call with its required members. It holds nothing of it.
var errForm = errors.New("the answer has not the form of the tool")

// reasons are those an article may be set aside for.
var reasons = map[string]bool{"already_told": true, "price_forecast": true}

// likes are the ways an event may be like a dismissed event in each section: « close » is for the
// tech watch only (dismiss-learns design D3).
var likes = map[string]map[string]bool{
	store.SectionGeneral: {edition.LikeContinues: true},
	store.SectionTech:    {edition.LikeContinues: true, edition.LikeClose: true},
}

// readSorting reads the input of sort_general or sort_tech, and returns the reasons of the articles
// set aside beside it, in the same order. A pointer left nil, or a list, tells a member that is
// missing or null. A mark dismissed_like whose id is not among dismissed, the numbers of the dismissed
// events of the request, or whose how the section does not know, is dropped, its event kept.
func readSorting(raw []byte, section string, dismissed map[int]bool) (sorting edition.Sorting, why []string, err error) {
	var answer struct {
		Events []struct {
			Articles      []int          `json:"articles"`
			Importance    jsontext.Value `json:"importance"`
			Topic         jsontext.Value `json:"topic"`
			Follows       jsontext.Value `json:"follows"`
			DismissedLike jsontext.Value `json:"dismissed_like"`
		} `json:"events"`
		SetAside []struct {
			Article *int    `json:"article"`
			Reason  *string `json:"reason"`
		} `json:"set_aside"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil || answer.Events == nil || answer.SetAside == nil {
		return edition.Sorting{}, nil, errForm
	}
	for _, e := range answer.Events {
		sorted := edition.SortedEvent{Articles: e.Articles, Follows: numberOf(e.Follows), Like: likeOf(e.DismissedLike, section, dismissed)}
		worth, dest := e.Importance, &sorted.Importance
		if section == store.SectionTech {
			worth, dest = e.Topic, &sorted.Topic
		}
		// The member of the other section is not in this schema: it is not even read.
		if e.Articles == nil || worth.Kind() != '"' || json.Unmarshal(worth, dest) != nil {
			return edition.Sorting{}, nil, errForm
		}
		sorting.Events = append(sorting.Events, sorted)
	}
	for _, a := range answer.SetAside {
		if a.Article == nil || a.Reason == nil {
			return edition.Sorting{}, nil, errForm
		}
		if reasons[*a.Reason] {
			sorting.SetAside, why = append(sorting.SetAside, *a.Article), append(why, *a.Reason)
		}
	}
	return sorting, why, nil
}

// likeOf is the mark value holds, none for anything else: a dismissed_like that is absent, null, not
// an object of a known id and a known how costs its mark alone (dismiss-learns design D3).
func likeOf(value jsontext.Value, section string, dismissed map[int]bool) edition.DismissedLike {
	if value.Kind() != '{' {
		return edition.DismissedLike{}
	}
	var mark struct {
		ID  jsontext.Value `json:"id"`
		How *string        `json:"how"`
	}
	if json.Unmarshal(value, &mark) != nil || mark.How == nil {
		return edition.DismissedLike{}
	}
	id := numberOf(mark.ID)
	if !dismissed[id] || !likes[section][*mark.How] {
		return edition.DismissedLike{}
	}
	return edition.DismissedLike{ID: id, How: *mark.How}
}

// numberOf is the number value holds, 0 for anything else: a follows that is absent, null, or not a
// number costs its entry alone, as an unknown number does (news-follow design D6).
func numberOf(value jsontext.Value) int {
	var n int
	if value.Kind() != '0' || json.Unmarshal(value, &n) != nil || n < 1 {
		return 0
	}
	return n
}

// writtenEvent is an event of the input of write_events.
type writtenEvent struct {
	Event     *int              `json:"event"`
	Title     *string           `json:"title"`
	Sentences []writtenSentence `json:"sentences"`
}

type writtenSentence struct {
	Text    *string `json:"text"`
	Sources []int   `json:"sources"`
	// ForecastBy is the author of a price forecast; empty or null, it is no forecast.
	ForecastBy string `json:"forecast_by"`
	// Disagreement marks what the media do not say alike: true, and nothing else, marks it.
	Disagreement jsontext.Value `json:"disagreement"`
}

// disagrees tells whether s is marked as a disagreement.
func (s writtenSentence) disagrees() bool { return string(s.Disagreement) == "true" }

// readTexts reads the input of write_events. The pointers of what it returns are not nil.
func readTexts(raw []byte) ([]writtenEvent, error) {
	var answer struct {
		Events []writtenEvent `json:"events"`
	}
	if err := json.Unmarshal(raw, &answer); err != nil || answer.Events == nil {
		return nil, errForm
	}
	for _, e := range answer.Events {
		if e.Event == nil || e.Title == nil || e.Sentences == nil {
			return nil, errForm
		}
		for _, s := range e.Sentences {
			if s.Text == nil || s.Sources == nil {
				return nil, errForm
			}
		}
	}
	return answer.Events, nil
}
