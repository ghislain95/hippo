package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"reflect"
	"slices"
	"testing"
	"time"

	"github.com/santhosh-tekuri/jsonschema/v6"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// The tests of this file and of review_done_test.go follow
// openspec/changes/morning-review/specs/review/spec.md: one subtest per scenario, named after it,
// grouped by requirement. Dates come from the fixture's clock; analyses are written by the store
// functions of the pipeline, or by the real pass over the fake AI service where the scenario is
// about the analysis itself.

// reviewBody is the Review of the contract as the client reads it.
type reviewBody struct {
	Items                []map[string]any `json:"items"`
	ProposedCategories   []map[string]any `json:"proposed_categories"`
	ProposedContentTypes []map[string]any `json:"proposed_content_types"`
	LastReviewAt         *time.Time       `json:"last_review_at"`
	ReviewedUntil        *time.Time       `json:"reviewed_until"`
	raw                  []byte
}

// review reads GET /api/review for the owner of token: a 200 Review of the contract.
func (f fixture) review(t *testing.T, token string) reviewBody {
	t.Helper()
	resp := f.get(t, "/api/review", token)
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatalf("read body: %v", err)
	}
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("GET /api/review: status = %d, want 200; body %s", resp.StatusCode, raw)
	}
	instance, err := jsonschema.UnmarshalJSON(bytes.NewReader(raw))
	if err != nil {
		t.Fatalf("parse body: %v", err)
	}
	if err := componentSchema(t, "Review").Validate(instance); err != nil {
		t.Errorf("body does not match the Review schema: %v\n%s", err, raw)
	}
	var body reviewBody
	if err := json.Unmarshal(raw, &body); err != nil {
		t.Fatalf("decode review: %v", err)
	}
	body.raw = raw
	return body
}

// reviewedAt records date as the review date of userID.
func (f fixture) reviewedAt(t *testing.T, userID string, date time.Time) {
	t.Helper()
	if _, _, err := f.store.UpdateLastReview(context.Background(), userID, func(*time.Time, time.Time) time.Time { return date }, nil); err != nil {
		t.Fatalf("UpdateLastReview: %v", err)
	}
}

// dec3 is a time of 3 December 2026, UTC, to the millisecond.
func dec3(hour, minute, second, millisecond int) time.Time {
	return time.Date(2026, 12, 3, hour, minute, second, millisecond*int(time.Millisecond), time.UTC)
}

// wantDate checks a nullable date of an answer, nil for null.
func wantDate(t *testing.T, what string, got, want *time.Time) {
	t.Helper()
	if (got == nil) != (want == nil) || (got != nil && !got.Equal(*want)) {
		t.Errorf("%s = %v, want %v", what, got, want)
	}
}

// analysedNowAt sets the clock to date and analyses a new link of the owner, as a tip in Dev.
func (f fixture) analysedNowAt(t *testing.T, date time.Time) string {
	t.Helper()
	f.clock.Set(date)
	return f.analysedLink(t, fmt.Sprintf("at/%d", date.UnixNano()))
}

// proposal is an analysis of userID's item id that proposes the type typeKey and the category
// name, with reasons.
func (f fixture) proposal(t *testing.T, userID, id, typeKey, name string) {
	t.Helper()
	written, err := f.store.WriteCallAnalysis(context.Background(), userID, id,
		store.Provenance{Model: "claude-haiku-4-5", PromptVersion: 3, EnvelopeVersion: 1},
		store.Analysis{
			Type:     store.TypeChoice{Proposed: &store.ProposedType{Key: typeKey, Name: "Type " + typeKey, Reason: "Raison du type " + typeKey}},
			Template: "generic",
			Category: store.CategoryChoice{Proposed: &store.ProposedCategory{Name: name, Description: "d", Reason: "Raison de " + name}},
			Title:    "Un titre fictif", FicheJSON: json.RawMessage(`{"template":"generic","summary":"s","sections":[],"key_points":[]}`),
			SearchText: "s", Language: "fr", Freshness: "timeless", ContentOK: true, SchemaVersion: 1,
		})
	if err != nil || written.Settlement != store.SettledAnalyzed {
		t.Fatalf("WriteCallAnalysis = %+v, %v; want the item analysed", written, err)
	}
}

// private checks or unchecks Privé on an item of the owner.
func (f fixture) private(t *testing.T, id string, private bool) {
	t.Helper()
	f.patchOK(t, id, fmt.Sprintf(`{"is_private": %t}`, private))
}

func TestReview(t *testing.T) {
	t.Parallel()
	ctx := context.Background()

	t.Run("The review lists the items analysed since the last review", func(t *testing.T) {
		t.Run("The first review lists every analysed item", func(t *testing.T) {
			f := newFixture(t)
			// Captured in an order, analysed in another: the analysis date orders them.
			second, third, first := f.extracted(t, "a"), f.extracted(t, "b"), f.extracted(t, "c")
			for i, id := range []string{first, second, third} {
				f.clock.Set(dec3(2, 0, 0, 0).AddDate(0, 0, i))
				f.analyse(t, id, "tip", tipFiche)
			}
			r := f.review(t, testToken)
			wantIDs(t, "items", keys(r.Items), third, second, first)
			wantDate(t, "last_review_at", r.LastReviewAt, nil)
		})

		t.Run("The next review lists only what was analysed since", func(t *testing.T) {
			f := newFixture(t)
			f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.reviewedAt(t, f.userID, dec3(2, 0, 0, 0))
			since := f.analysedNowAt(t, dec3(3, 0, 0, 0))
			r := f.review(t, testToken)
			wantIDs(t, "items", keys(r.Items), since)
			wantDate(t, "last_review_at", r.LastReviewAt, ptrTo(dec3(2, 0, 0, 0)))
		})

		t.Run("An item is listed with its type, category and tags", func(t *testing.T) {
			f := newFixture(t)
			id := f.extracted(t, "a")
			dev := f.analyse(t, id, "recipe", recipeFiche(t), "levain", "pain")
			cuisine := f.categoryID(t, "Cuisine")
			storetest.SetSecondaryCategories(t, f.dbPath, f.userID, id, cuisine)
			got := row(t, f.review(t, testToken).Items, id)
			assertMembers(t, got, map[string]any{"content_type": "recipe"})
			wantCategories(t, got, dev, cuisine)
			if !reflect.DeepEqual(got["tag_ids"], f.tagIDs(t, "levain", "pain")) {
				t.Errorf("tag_ids = %v, want levain and pain", got["tag_ids"])
			}
			if listed := f.listEntry(t, id); !reflect.DeepEqual(got, listed) {
				t.Errorf("review item = %v, want the list's %v", got, listed)
			}
		})

		t.Run("A nightly reanalysis brings an item back", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.reviewedAt(t, f.userID, dec3(2, 0, 0, 0))
			capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
			wantIDs(t, "items while it waits", keys(f.review(t, testToken).Items))
			f.clock.Set(dec3(2, 0, 0, 0).AddDate(0, 0, 1))
			f.analyse(t, id, "tip", newTipFiche)
			wantIDs(t, "items", keys(f.review(t, testToken).Items), id)
		})

		t.Run("An immediate reanalysis brings an item back", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.reviewedAt(t, f.userID, dec3(2, 0, 0, 0))
			f.clock.Set(dec3(9, 0, 0, 0))
			f.ai.ScriptMessages(f.validAnswer(t, newTipFiche))
			capturedItem(t, f.analyzeNow(t, testToken, id), http.StatusOK)
			wantIDs(t, "items", keys(f.review(t, testToken).Items), id)
		})

		t.Run("An edited item does not come back", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.reviewedAt(t, f.userID, dec3(2, 0, 0, 0))
			f.clock.Set(dec3(9, 0, 0, 0))
			f.patchOK(t, id, fmt.Sprintf(`{"is_pinned": true, "category_id": %d}`, f.categoryID(t, "Cuisine")))
			wantIDs(t, "items", keys(f.review(t, testToken).Items))
		})

		t.Run("An item waiting for its reanalysis is listed", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
			assertMembers(t, row(t, f.review(t, testToken).Items, id), map[string]any{"status": "extracted"})
		})

		t.Run("An item whose reanalysis failed is listed", func(t *testing.T) {
			f := newAnalysisFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			capturedItem(t, f.retry(t, testToken, id), http.StatusOK)
			for range store.MaxAttempts {
				if _, err := f.store.SettleItem(ctx, f.userID, f.submit(t, id), id, store.OutcomeInvalid, 0); err != nil {
					t.Fatalf("SettleItem: %v", err)
				}
			}
			assertMembers(t, row(t, f.review(t, testToken).Items, id), map[string]any{"status": "failed"})
		})

		t.Run("A never analysed or deleted item is not listed", func(t *testing.T) {
			f := newFixture(t)
			f.newLink(t, testToken, false)
			f.extracted(t, "extracted")
			f.failed(t, "failed")
			f.deleted(t, f.analysedNowAt(t, dec3(2, 0, 0, 0)))
			if r := f.review(t, testToken); len(r.Items) != 0 {
				t.Errorf("items = %v, want none", keys(r.Items))
			}
		})

		t.Run("An item whose stored fiche is unreadable is listed", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			storetest.SetFicheJSON(t, f.dbPath, f.userID, id, `{"template":"tip","tip":["broken"]}`)
			assertProblem(t, f.get(t, "/api/items/"+id, testToken), http.StatusInternalServerError)
			wantIDs(t, "items", keys(f.review(t, testToken).Items), id)
		})

		t.Run("A review of many items comes in one response", func(t *testing.T) {
			f := newFixture(t)
			f.reviewedAt(t, f.userID, dec3(1, 0, 0, 0))
			const n = 250
			want := make([]string, n)
			for i := range n {
				id := f.extracted(t, fmt.Sprintf("many/%d", i))
				f.clock.Set(dec3(2, 0, i, 0))
				f.analyse(t, id, "tip", tipFiche, fmt.Sprintf("tag-%d", i))
				want[n-1-i] = id
			}
			r := f.review(t, testToken)
			wantIDs(t, "items", keys(r.Items), want...)
			tags := storetest.TagIDs(t, f.dbPath, f.userID)
			for i, item := range r.Items {
				if want := tags[fmt.Sprintf("tag-%d", n-1-i)]; !slices.Equal(tagIDsOf(t, item), []int64{want}) {
					t.Errorf("item %d has tags %v, want %d", i, item["tag_ids"], want)
				}
			}
		})

		t.Run("Another user's items are never listed", func(t *testing.T) {
			f := newFixture(t)
			theirs := f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs"))
			f.proposal(t, f.otherID, theirs, "wine", "Vins")
			r := f.review(t, testToken)
			if len(r.Items) != 0 {
				t.Errorf("items = %v, want none", keys(r.Items))
			}
			wantDate(t, "reviewed_until", r.ReviewedUntil, nil)
			wantIDs(t, "the other user's items", keys(f.review(t, otherToken).Items), theirs)
		})
	})

	t.Run("A private item with a result is reviewed like the others", func(t *testing.T) {
		t.Run("An item checked Privé after its analysis is listed", func(t *testing.T) {
			f := newFixture(t)
			id := f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.private(t, id, true)
			assertMembers(t, row(t, f.review(t, testToken).Items, id), map[string]any{"is_private": true})
		})

		t.Run("An item checked Privé during its batch is listed", func(t *testing.T) {
			f := newFixture(t)
			id := f.extracted(t, "a")
			batchID := f.submit(t, id)
			f.private(t, id, true)
			f.applied(t, batchID, id, "tip", tipFiche)
			assertMembers(t, row(t, f.review(t, testToken).Items, id), map[string]any{"is_private": true})
		})

		t.Run("A private item never analysed is not listed", func(t *testing.T) {
			f := newFixture(t)
			in := linkTo("https://example.com/private")
			in.IsPrivate = true
			f.extractedItem(t, f.userID, in)
			wantIDs(t, "items", keys(f.review(t, testToken).Items))
		})
	})

	t.Run("The review lists every proposal", func(t *testing.T) {
		t.Run("The review lists proposed categories and types", func(t *testing.T) {
			f := newFixture(t)
			f.proposal(t, f.userID, f.extracted(t, "a"), "wine", "Vins")
			r := f.review(t, testToken)
			if len(r.ProposedCategories) != 1 || len(r.ProposedContentTypes) != 1 {
				t.Fatalf("proposals = %s, want one category and one type", r.raw)
			}
			assertMembers(t, r.ProposedCategories[0], map[string]any{
				"name": "Vins", "status": "proposed", "proposal_reason": "Raison de Vins", "item_count": float64(1),
			})
			assertMembers(t, r.ProposedContentTypes[0], map[string]any{
				"key": "wine", "status": "proposed", "proposal_reason": "Raison du type wine", "item_count": float64(1),
			})
			// As the sync answers them.
			p := f.syncOK(t, testToken, "limit=100")
			if got := row(t, p.Categories, key(r.ProposedCategories[0])); !reflect.DeepEqual(got, r.ProposedCategories[0]) {
				t.Errorf("the review answers %v, the sync %v", r.ProposedCategories[0], got)
			}
			if got := row(t, p.ContentTypes, "wine"); !reflect.DeepEqual(got, r.ProposedContentTypes[0]) {
				t.Errorf("the review answers %v, the sync %v", r.ProposedContentTypes[0], got)
			}
		})

		t.Run("A proposal left untouched comes back", func(t *testing.T) {
			f := newFixture(t)
			f.proposal(t, f.userID, f.extracted(t, "a"), "wine", "Vins")
			f.reviewedAt(t, f.userID, f.clock.Now())
			r := f.review(t, testToken)
			if len(r.Items) != 0 || len(r.ProposedCategories) != 1 || len(r.ProposedContentTypes) != 1 {
				t.Errorf("review = %s, want no item and both proposals", r.raw)
			}
		})

		t.Run("An active or deleted category or type is not listed", func(t *testing.T) {
			f := newFixture(t)
			id := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{Name: "Partie", Status: "proposed"})
			storetest.DeleteCategory(t, f.dbPath, f.userID, id)
			storetest.AddProposedType(t, f.dbPath, f.userID, f.extracted(t, "a"), storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
			storetest.DeleteContentType(t, f.dbPath, "wine")
			r := f.review(t, testToken)
			if len(r.ProposedCategories) != 0 || len(r.ProposedContentTypes) != 0 {
				t.Errorf("review = %s, want no proposal", r.raw)
			}
		})

		t.Run("A proposed subcategory shows the colour of its root", func(t *testing.T) {
			f := newFixture(t)
			root := f.category(t, f.userID, "Racine", nil)
			storetest.SetCategoryColor(t, f.dbPath, f.userID, root, ptrTo("#3A7D44"))
			sub := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{Name: "Sous", ParentID: &root, Status: "proposed"})
			assertMembers(t, row(t, f.review(t, testToken).ProposedCategories, idKey(sub)),
				map[string]any{"color": nil, "display_color": "#3A7D44"})
		})

		t.Run("Another user's proposed category is never listed", func(t *testing.T) {
			f := newFixture(t)
			storetest.AddCategory(t, f.dbPath, f.otherID, storetest.NewCategory{Name: "La leur", Status: "proposed"})
			if r := f.review(t, testToken); len(r.ProposedCategories) != 0 {
				t.Errorf("proposed_categories = %v, want none", r.ProposedCategories)
			}
		})

		t.Run("A type proposed for another user is listed with its reason", func(t *testing.T) {
			f := newFixture(t)
			f.proposal(t, f.otherID, f.extractedItem(t, f.otherID, linkTo("https://example.com/theirs")), "wine", "Vins")
			assertMembers(t, row(t, f.review(t, testToken).ProposedContentTypes, "wine"),
				map[string]any{"proposal_reason": "Raison du type wine", "item_count": float64(0)})
		})
	})

	t.Run("The review answers the date to complete it with", func(t *testing.T) {
		t.Run("reviewed_until is the latest analysis listed", func(t *testing.T) {
			f := newFixture(t)
			f.reviewedAt(t, f.userID, dec3(1, 0, 0, 0))
			f.analysedNowAt(t, dec3(2, 0, 0, 0))
			f.analysedNowAt(t, dec3(2, 1, 0, 0))
			f.clock.Set(dec3(8, 0, 0, 0))
			wantDate(t, "reviewed_until", f.review(t, testToken).ReviewedUntil, ptrTo(dec3(2, 1, 0, 0)))
		})

		t.Run("A review with only proposals answers the review date", func(t *testing.T) {
			f := newFixture(t)
			id := storetest.AddCategory(t, f.dbPath, f.userID, storetest.NewCategory{Name: "Vins", Status: "proposed"})
			f.reviewedAt(t, f.userID, dec3(1, 0, 0, 0))
			r := f.review(t, testToken)
			if len(r.Items) != 0 {
				t.Errorf("items = %v, want none", keys(r.Items))
			}
			wantIDs(t, "proposed_categories", keys(r.ProposedCategories), idKey(id))
			wantDate(t, "reviewed_until", r.ReviewedUntil, ptrTo(dec3(1, 0, 0, 0)))
			wantDate(t, "last_review_at", r.LastReviewAt, ptrTo(dec3(1, 0, 0, 0)))
		})

		t.Run("Nothing ever analysed answers no date", func(t *testing.T) {
			f := newFixture(t)
			storetest.AddProposedType(t, f.dbPath, f.userID, f.extracted(t, "a"), storetest.NewProposedType{Key: "wine", Name: "Vin", Reason: "r"})
			r := f.review(t, testToken)
			wantDate(t, "reviewed_until", r.ReviewedUntil, nil)
			wantDate(t, "last_review_at", r.LastReviewAt, nil)
			// Null, never the zero date of an unset member.
			var members map[string]json.RawMessage
			if err := json.Unmarshal(r.raw, &members); err != nil {
				t.Fatal(err)
			}
			if string(members["reviewed_until"]) != "null" || string(members["last_review_at"]) != "null" {
				t.Errorf("dates = %s, %s; want null", members["reviewed_until"], members["last_review_at"])
			}
		})
	})
}
