package promptev

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"strings"

	"github.com/ghislain95/hippo/backend/internal/analysis"
	"github.com/ghislain95/hippo/backend/internal/analysis/prompt"
	"github.com/ghislain95/hippo/backend/internal/analysis/schema"
	"github.com/ghislain95/hippo/backend/internal/capture"
	"github.com/ghislain95/hippo/backend/internal/classification"
	"github.com/ghislain95/hippo/backend/internal/naming"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// This file gives the user of a case what the case says they already have: their own types, other
// categories, items filed in them, and what they corrected by hand on the item played
// (analysis-prompt-13 design D11). Everything goes through the code of production, which then writes
// the référentiel and the message by itself: a line of the prompt is never made here.

// Shelf is a category with what it already holds, for the référentiel (RG-52).
type Shelf struct {
	// Category is its path. One the tree does not have is created under its parent, active, or
	// Proposed as the AI does, with Description.
	Category    string `json:"category"`
	Proposed    bool   `json:"proposed"`
	Description string `json:"description"`
	// Titles are those of the public items filed in it, shown in this order; ByHand those of the items
	// that the user filed there by hand, shown before.
	Titles []string `json:"titles"`
	ByHand []string `json:"by_hand"`
}

// CreatedType is a type the user created (RG-57).
type CreatedType struct {
	Key         string `json:"key"`
	Name        string `json:"name"`
	Description string `json:"description"`
}

// checkOwned refuses, in the input of c, what its user could not have.
func (c Case) checkOwned(tree []store.StartingCategory) error {
	members, err := ficheMembers()
	if err != nil {
		return err
	}
	types := map[string]bool{}
	for template := range members { // generic is the template of no type of its own, and no key either
		types[template] = true
	}
	for _, created := range c.Input.CreatedTypes {
		if key := naming.TypeKey(created.Name); created.Key != key {
			return fmt.Errorf("created_types: %q is not the key Hippo makes from the name %q, %q", created.Key, created.Name, key)
		}
		if types[created.Key] {
			return fmt.Errorf("created_types: the key %q is taken", created.Key)
		}
		types[created.Key] = true
	}
	if chosen := c.Input.ChosenType; chosen != "" && (!types[chosen] || chosen == genericTemplate) {
		return fmt.Errorf("chosen_type: %q is neither a starting type nor a created one", chosen)
	}

	paths := map[string]bool{}
	for _, path := range treePaths(tree) {
		paths[path] = true
	}
	for _, shelf := range c.Input.Shelves {
		if err := shelf.check(paths); err != nil {
			return fmt.Errorf("shelves: %q: %w", shelf.Category, err)
		}
		paths[shelf.Category] = true
	}
	if chosen := c.Input.ChosenCategory; chosen != "" && !paths[chosen] {
		return fmt.Errorf("chosen_category: %q is no category of the user", chosen)
	}
	return nil
}

// check refuses a shelf that cannot be put among the categories of paths.
func (s Shelf) check(paths map[string]bool) error {
	parent, name := splitPath(s.Category)
	blank := func(title string) bool { return strings.TrimSpace(title) == "" }
	switch {
	case blank(name) || parent != "" && !paths[parent]:
		return errors.New("neither a category of the user nor one directly under such a category")
	case slices.ContainsFunc(slices.Concat(s.Titles, s.ByHand), blank):
		return errors.New("an empty title")
	case paths[s.Category] && (s.Proposed || s.Description != ""):
		return errors.New("the user has this category already: proposed and description are those of a new one")
	case paths[s.Category] && len(s.Titles)+len(s.ByHand) == 0:
		return errors.New("it holds nothing")
	case s.Proposed && (len(s.Titles) == 0 || s.Description == ""):
		return errors.New("a proposed category has a description, and an item in titles that the AI proposed it for")
	}
	return nil
}

// splitPath cuts the path of a category into that of its parent, empty for a root, and its name.
func splitPath(path string) (parent, name string) {
	if at := strings.LastIndex(path, pathSeparator); at >= 0 {
		return path[:at], path[at+len(pathSeparator):]
	}
	return "", path
}

// treePaths are the paths of the categories of tree, at any depth.
func treePaths(tree []store.StartingCategory) []string {
	var paths []string
	for _, c := range tree {
		paths = append(paths, c.Name)
		for _, below := range treePaths(c.Children) {
			paths = append(paths, c.Name+pathSeparator+below)
		}
	}
	return paths
}

// own gives the user of e the types and the shelves of c, as the app and the analysis write them.
func (e *environment) own(ctx context.Context, service *capture.Service, c Case, p prompt.Prompt) error {
	settings := classification.NewService(e.store, slog.New(slog.DiscardHandler))
	for _, t := range c.Input.CreatedTypes {
		created, err := settings.CreateContentType(ctx, e.userID, classification.TypeCreation{Name: t.Name, Description: optional(t.Description)})
		if err != nil {
			return fmt.Errorf("create a type: %w", err)
		}
		if created.Key != t.Key {
			return fmt.Errorf("the created type has the key %q, want %q", created.Key, t.Key)
		}
	}
	if len(c.Input.Shelves) == 0 {
		return nil
	}
	f, err := newFiler(e, service, p)
	if err != nil {
		return err
	}
	for _, shelf := range c.Input.Shelves {
		if err := f.fill(ctx, settings, shelf); err != nil {
			return fmt.Errorf("fill the category %q: %w", shelf.Category, err)
		}
	}
	return nil
}

// choose corrects by hand, on the item itemID, the type and the category that c says the user chose
// (RG-60).
func (e *environment) choose(ctx context.Context, itemID string, c Case) error {
	if c.Input.ChosenType == "" && c.Input.ChosenCategory == "" {
		return nil
	}
	edit := store.ItemEdit{ContentType: optional(c.Input.ChosenType)}
	if c.Input.ChosenCategory != "" {
		id, err := e.categoryAt(ctx, c.Input.ChosenCategory)
		if err != nil {
			return err
		}
		edit.CategoryID = store.Change[int64]{Set: true, Value: &id}
	}
	if _, err := e.store.EditItem(ctx, e.userID, itemID, edit); err != nil {
		return fmt.Errorf("correct the item: %w", err)
	}
	return nil
}

// errNoCategory: the user has no category at a path.
var errNoCategory = errors.New("no such category")

// categoryAt returns the id of the category of the user at path, or errNoCategory.
func (e *environment) categoryAt(ctx context.Context, path string) (int64, error) {
	categories, err := e.store.Categories(ctx, e.userID)
	if err != nil {
		return 0, err
	}
	for id, at := range CategoryPaths(categories) {
		if at == path {
			return id, nil
		}
	}
	return 0, fmt.Errorf("%w: %q", errNoCategory, path)
}

// filer files analysed items in the categories of a user: notes, whose titles alone reach the
// référentiel.
type filer struct {
	*environment
	captures   *capture.Service
	provenance store.Provenance
	version    int // of the schema of the fiche of a note
}

func newFiler(e *environment, service *capture.Service, p prompt.Prompt) (*filer, error) {
	validator, err := schema.Compile()
	if err != nil {
		return nil, err
	}
	version, ok := validator.FicheVersion(capture.KindNote)
	if !ok {
		return nil, errors.New("no fiche schema for a note")
	}
	return &filer{
		environment: e, captures: service, version: version,
		provenance: store.Provenance{Model: evalSetModel, PromptVersion: p.Version, EnvelopeVersion: p.EnvelopeVersion},
	}, nil
}

// fill creates the category of shelf when the user does not have it, and files its items, the last
// title first: the référentiel shows the latest analysed first.
func (f *filer) fill(ctx context.Context, settings *classification.Service, shelf Shelf) error {
	titles := shelf.Titles
	id, err := f.categoryAt(ctx, shelf.Category)
	switch {
	case errors.Is(err, errNoCategory):
		parent, name := splitPath(shelf.Category)
		var parentID *int64
		if parent != "" {
			above, err := f.categoryAt(ctx, parent)
			if err != nil {
				return err
			}
			parentID = &above
		}
		if shelf.Proposed {
			last := titles[len(titles)-1] // checkOwned wants one
			titles = titles[:len(titles)-1]
			if err := f.file(ctx, last, store.CategoryChoice{Proposed: &store.ProposedCategory{
				Name: name, ParentID: parentID, Description: shelf.Description, Reason: "Aucune catégorie ne convient.",
			}}, false); err != nil {
				return err
			}
		} else if _, err := settings.Create(ctx, f.userID, classification.Creation{
			Name: name, ParentID: parentID, Description: optional(shelf.Description),
		}); err != nil {
			return err
		}
		// A proposal may land under another parent (RG-55): it is then no category of this path.
		if id, err = f.categoryAt(ctx, shelf.Category); err != nil {
			return err
		}
	case err != nil:
		return err
	}
	for _, title := range slices.Backward(titles) {
		if err := f.file(ctx, title, store.CategoryChoice{ID: id}, false); err != nil {
			return err
		}
	}
	for _, title := range slices.Backward(shelf.ByHand) {
		if err := f.file(ctx, title, store.CategoryChoice{ID: id}, true); err != nil {
			return err
		}
	}
	return nil
}

// file captures a note and writes on it an analysis named title in the category in, that the user
// chose by hand before it when byHand is set (RG-60).
func (f *filer) file(ctx context.Context, title string, in store.CategoryChoice, byHand bool) error {
	captured, err := f.captures.Capture(ctx, f.userID, capture.Request{Note: &title})
	if err != nil {
		return err
	}
	id := captured.Item.ID
	if err := f.extracted(ctx, id, store.Extraction{Mode: "none"}); err != nil {
		return err
	}
	if byHand {
		if _, err := f.store.EditItem(ctx, f.userID, id, store.ItemEdit{CategoryID: store.Change[int64]{Set: true, Value: &in.ID}}); err != nil {
			return err
		}
	}
	fiche, err := json.Marshal(map[string]any{"template": capture.KindNote, "idea": title, "key_points": []string{}, "leads": []string{}})
	if err != nil {
		return err
	}
	text, err := analysis.SearchText(fiche)
	if err != nil {
		return err
	}
	written, err := f.store.WriteCallAnalysis(ctx, f.userID, id, f.provenance, store.Analysis{
		Type: store.TypeChoice{Key: capture.KindNote}, Template: capture.KindNote, Category: in, Title: title, FicheJSON: fiche, SearchText: text,
		Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: f.version,
	})
	if err != nil {
		return err
	}
	if written.Settlement != store.SettledAnalyzed {
		return fmt.Errorf("the item was not filed: %s %s", written.Settlement, written.Reason)
	}
	return nil
}
