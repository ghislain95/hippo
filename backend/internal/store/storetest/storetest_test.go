package storetest_test

import (
	"context"
	"database/sql"
	"net/url"
	"path/filepath"
	"regexp"
	"testing"
	"time"

	"github.com/ghislain95/hippo/backend/internal/store"
	"github.com/ghislain95/hippo/backend/internal/store/storetest"
)

// readOne reads one value by SQL through a read-only connection to the database at path.
func readOne(t *testing.T, path, query string, dest any, args ...any) {
	t.Helper()
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: "mode=ro"}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		t.Fatalf("open read-only: %v", err)
	}
	defer func() { _ = db.Close() }() // read only
	if err := db.QueryRowContext(context.Background(), query, args...).Scan(dest); err != nil {
		t.Fatalf("read %q: %v", query, err)
	}
}

// TestNewDatabases proves that a new database, a copy of an image whose epoch writeImage
// writes into its bytes, is the database an UPDATE of the epoch gives: sound, holding what the
// image holds, with an epoch of its own of 32 lower-case hex digits (read-api design D14).
// TestOpen compares a new database with one store.Open migrates.
func TestNewDatabases(t *testing.T) {
	epochForm := regexp.MustCompile(`^[0-9a-f]{32}$`)
	seen := map[string]bool{}
	for range 3 {
		st, path := storetest.OpenWithPath(t)
		if _, err := st.EnsureSingleUser(context.Background(), "hash"); err != nil {
			t.Fatalf("EnsureSingleUser on a new database: %v", err)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity check of a new database = %q, want ok", got)
		}
		epoch := storetest.DatabaseEpoch(t, path)
		if !epochForm.MatchString(epoch) {
			t.Errorf("epoch of a new database = %q, want 32 lower-case hex digits", epoch)
		}
		if seen[epoch] {
			t.Errorf("two new databases share the epoch %q, want one each", epoch)
		}
		seen[epoch] = true
	}
	// A copy of a prepared image holds what the preparation wrote, at the image's clock, with an
	// epoch of its own.
	at := time.Date(2026, 10, 27, 10, 0, 0, 0, time.UTC)
	var owner string
	img, err := storetest.NewImage(func() time.Time { return at }, func(ctx context.Context, st *store.Store) error {
		var err error
		owner, err = st.EnsureSingleUser(ctx, "hash")
		return err
	})
	if err != nil {
		t.Fatalf("NewImage: %v", err)
	}
	for range 2 {
		st, path := storetest.OpenImage(t, img, time.Now)
		if got, err := st.EnsureSingleUser(context.Background(), "hash"); err != nil || got != owner {
			t.Errorf("EnsureSingleUser on a copy = %q, %v; want the image's owner %q", got, err, owner)
		}
		var created string
		readOne(t, path, `SELECT created_at FROM users WHERE id = ?`, &created, owner)
		if created != at.Format(store.TimeLayout) {
			t.Errorf("owner created at %s, want the image's clock %s", created, at.Format(store.TimeLayout))
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity check of a copy = %q, want ok", got)
		}
		epoch := storetest.DatabaseEpoch(t, path)
		if !epochForm.MatchString(epoch) || seen[epoch] {
			t.Errorf("epoch of a copy = %q, want 32 lower-case hex digits of its own", epoch)
		}
		seen[epoch] = true
	}
}

func TestBatchHelpers(t *testing.T) {
	ctx := context.Background()

	t.Run("InsertBatch then SetBatchState write the status and the cost of the user's batch", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		const batchID = "01JB8Z6Q4M1X2Y3Z4A5B6C7DA0"
		created := time.Date(2026, 11, 3, 1, 0, 0, 0, time.UTC)
		storetest.InsertBatch(t, path, userID, storetest.Batch{ID: batchID, Status: "pending", ItemCount: 2, CreatedAt: created})

		var state string
		readOne(t, path, `SELECT status || '|' || COALESCE(cost_usd, 'null') || '|' || created_at FROM batches WHERE user_id = ? AND id = ?`,
			&state, userID, batchID)
		if state != "pending|null|2026-11-03T01:00:00.000Z" {
			t.Errorf("inserted batch = %s, want pending without cost, created at 01:00", state)
		}

		cost := 0.42
		storetest.SetBatchState(t, path, userID, batchID, "ended", &cost)
		readOne(t, path, `SELECT status || '|' || cost_usd FROM batches WHERE user_id = ? AND id = ?`, &state, userID, batchID)
		if state != "ended|0.42" {
			t.Errorf("batch after SetBatchState = %s, want ended|0.42", state)
		}
	})
}

// ownerWithItem opens a store with its single user and one captured note.
func ownerWithItem(t *testing.T) (st *store.Store, path, userID, itemID string) {
	t.Helper()
	ctx := context.Background()
	st, path = storetest.OpenWithPath(t)
	userID, err := st.EnsureSingleUser(ctx, "hash")
	if err != nil {
		t.Fatalf("EnsureSingleUser: %v", err)
	}
	text := "A note"
	item, _, err := st.CaptureItem(ctx, userID,
		store.NewItem{Kind: "note", Source: "share", Status: "queued", Title: text, UserNote: &text}, nil)
	if err != nil {
		t.Fatalf("CaptureItem: %v", err)
	}
	return st, path, userID, item.ID
}

func TestAnalysisHelpers(t *testing.T) {
	ctx := context.Background()

	t.Run("SetUserEdited and SetLastError write the item with a new change_seq", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		captured, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		storetest.SetUserEdited(t, path, userID, itemID, "category", "tags")
		storetest.SetLastError(t, path, userID, itemID, "invalid_response")

		item, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		if len(item.UserEdited) != 2 || item.UserEdited[0] != "category" || item.UserEdited[1] != "tags" {
			t.Errorf("UserEdited = %v, want [category tags]", item.UserEdited)
		}
		if item.LastError == nil || *item.LastError != "invalid_response" {
			t.Errorf("LastError = %v, want invalid_response", item.LastError)
		}
		if item.ChangeSeq != captured.ChangeSeq+2 {
			t.Errorf("change_seq = %d, want %d", item.ChangeSeq, captured.ChangeSeq+2)
		}
	})

	t.Run("AddTag, AttachTag and DeleteTag write the tags of the user", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		goID := storetest.AddTag(t, path, userID, "go")
		testingID := storetest.AddTag(t, path, userID, "testing")
		storetest.AttachTag(t, path, userID, itemID, testingID)
		storetest.AttachTag(t, path, userID, itemID, goID)
		storetest.DeleteTag(t, path, userID, testingID)

		item, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		if len(item.TagIDs) != 1 || item.TagIDs[0] != goID {
			t.Errorf("TagIDs = %v, want only the non-deleted go (%d)", item.TagIDs, goID)
		}
		var deleted bool
		readOne(t, path, `SELECT deleted_at IS NOT NULL FROM tags WHERE user_id = ? AND id = ?`, &deleted, userID, testingID)
		if !deleted {
			t.Error("tag testing is not deleted")
		}
	})

	t.Run("InsertBatch records the versions it is given, SetBatchEnvelopeVersion changes one", func(t *testing.T) {
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		const batchID = "01JB8Z6Q4M1X2Y3Z4A5B6C7DA1"
		storetest.InsertBatch(t, path, userID, storetest.Batch{
			ID: batchID, Status: "in_progress", ItemCount: 1, CreatedAt: time.Now(),
			Model: "claude-haiku-4-5", PromptVersion: 4,
		})
		storetest.SetBatchEnvelopeVersion(t, path, userID, batchID, 2)
		var versions string
		readOne(t, path, `SELECT model || '|' || prompt_version || '|' || envelope_version FROM batches WHERE user_id = ? AND id = ?`,
			&versions, userID, batchID)
		if versions != "claude-haiku-4-5|4|2" {
			t.Errorf("batch versions = %s, want claude-haiku-4-5|4|2", versions)
		}
	})
}

func TestRefuseItemWrites(t *testing.T) {
	ctx := context.Background()
	st, path := storetest.OpenWithPath(t)
	userID, err := st.EnsureSingleUser(ctx, "hash")
	if err != nil {
		t.Fatalf("EnsureSingleUser: %v", err)
	}
	capture := func(rawURL string) string {
		t.Helper()
		item, _, err := st.CaptureItem(ctx, userID, store.NewItem{
			Kind: "link", Source: "share", Status: "queued", Title: "example.com", URL: &rawURL,
		}, nil)
		if err != nil {
			t.Fatalf("CaptureItem: %v", err)
		}
		return item.ID
	}

	t.Run("refuses every update of the item, and only of that item", func(t *testing.T) {
		refused, other := capture("https://example.com/refused"), capture("https://example.com/other")
		storetest.RefuseItemWrites(t, path, userID, refused, "")
		if _, err := st.SetPrivate(ctx, userID, refused, true); err == nil {
			t.Error("SetPrivate of the refused item succeeded")
		}
		if _, err := st.SetPrivate(ctx, userID, other, true); err != nil {
			t.Errorf("SetPrivate of another item: %v", err)
		}
	})

	t.Run("refuses only the updates of the item of that user", func(t *testing.T) {
		id := capture("https://example.com/other-user")
		otherID, err := st.CreateUser(ctx, "other", "hash-other")
		if err != nil {
			t.Fatal(err)
		}
		storetest.RefuseItemWrites(t, path, otherID, id, "")
		if _, err := st.SetPrivate(ctx, userID, id, true); err != nil {
			t.Errorf("SetPrivate of the owner's item, refused for another user: %v", err)
		}
	})

	t.Run("with a status, refuses only the updates to that status", func(t *testing.T) {
		id := capture("https://example.com/status")
		storetest.RefuseItemWrites(t, path, userID, id, "analyzed")
		if _, err := st.SetPrivate(ctx, userID, id, true); err != nil {
			t.Errorf("SetPrivate, which keeps the status: %v", err)
		}
	})
}

func TestRefuseBatchWrites(t *testing.T) {
	t.Run("refuses every update of the batch", func(t *testing.T) {
		ctx := context.Background()
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		const batchID = "01JB8Z6Q4M1X2Y3Z4A5B6C7DB0"
		storetest.InsertBatch(t, path, userID, storetest.Batch{
			ID: batchID, Status: "in_progress", AnthropicBatchID: new("msgbatch_refused"), ItemCount: 1, CreatedAt: time.Now(),
		})
		storetest.RefuseBatchWrites(t, path, userID, batchID)
		if _, err := st.RecordCutRead(ctx, userID, batchID, store.BatchTokens{Input: 1}, 1); err == nil {
			t.Error("RecordCutRead of the refused batch succeeded")
		}
	})
}

func TestSetFicheJSON(t *testing.T) {
	t.Run("writes the stored fiche as it is", func(t *testing.T) {
		ctx := context.Background()
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		u := "https://example.com/fiche"
		item, _, err := st.CaptureItem(ctx, userID, store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "t", URL: &u}, nil)
		if err != nil {
			t.Fatal(err)
		}
		storetest.SetFicheJSON(t, path, userID, item.ID, `{"template":"tip"`)
		got, err := st.Item(ctx, userID, item.ID)
		if err != nil || string(got.FicheJSON) != `{"template":"tip"` || got.ChangeSeq <= item.ChangeSeq {
			t.Errorf("fiche %q, change_seq %d (was %d), %v; want the raw fiche written", got.FicheJSON, got.ChangeSeq, item.ChangeSeq, err)
		}
	})
}

// sequenceOf reads the value of the modification sequence of the database at path.
func sequenceOf(t *testing.T, path string) int64 {
	t.Helper()
	var value int64
	readOne(t, path, `SELECT value FROM sync_sequence WHERE id = 1`, &value)
	return value
}

func TestReadingHelpers(t *testing.T) {
	ctx := context.Background()

	t.Run("SetPinned, SetAnnotations, SetTitle and SetCreatedAt write the item with a new change_seq", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		captured, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		created := time.Date(2026, 11, 2, 9, 30, 0, 0, time.UTC)
		storetest.SetPinned(t, path, userID, itemID, true)
		storetest.SetAnnotations(t, path, userID, itemID, new("Relu"))
		storetest.SetTitle(t, path, userID, itemID, "Un titre")
		storetest.SetCreatedAt(t, path, userID, itemID, created)

		item, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		if !item.IsPinned || item.Annotations == nil || *item.Annotations != "Relu" || item.Title != "Un titre" ||
			!item.CreatedAt.Equal(created) {
			t.Errorf("item = pinned %v, annotations %v, title %q, created %v; want pinned, Relu, Un titre, %v",
				item.IsPinned, item.Annotations, item.Title, item.CreatedAt, created)
		}
		if item.ChangeSeq != captured.ChangeSeq+4 {
			t.Errorf("change_seq = %d, want %d", item.ChangeSeq, captured.ChangeSeq+4)
		}

		storetest.SetPinned(t, path, userID, itemID, false)
		storetest.SetAnnotations(t, path, userID, itemID, nil)
		if item, err = st.Item(ctx, userID, itemID); err != nil || item.IsPinned || item.Annotations != nil {
			t.Errorf("item = pinned %v, annotations %v (%v); want unpinned without annotations", item.IsPinned, item.Annotations, err)
		}
	})

	t.Run("SetItemType and SetReadStatus write the type and the reading status", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		storetest.SetItemType(t, path, userID, itemID, "recipe")
		storetest.SetReadStatus(t, path, userID, itemID, "read")
		item, err := st.Item(ctx, userID, itemID)
		if err != nil || item.TypeKey == nil || *item.TypeKey != "recipe" || item.ReadStatus != "read" {
			t.Errorf("type %v, read status %q (%v); want recipe, read", item.TypeKey, item.ReadStatus, err)
		}
	})

	t.Run("SetSearchText writes the flattened fiche", func(t *testing.T) {
		_, path, userID, itemID := ownerWithItem(t)
		storetest.SetSearchText(t, path, userID, itemID, "Une fiche à plat")
		if got := storetest.ItemAnalysisColumns(t, path, userID, itemID).SearchText; got == nil || *got != "Une fiche à plat" {
			t.Errorf("search_text = %v, want the text written", got)
		}
	})

	t.Run("SetItemCategory writes any category id, another user's included, and nil", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		otherID, err := st.CreateUser(ctx, "other", "hash-other")
		if err != nil {
			t.Fatal(err)
		}
		foreign := storetest.AddCategory(t, path, otherID, storetest.NewCategory{Name: "Ailleurs", Status: "active"})
		storetest.SetItemCategory(t, path, userID, itemID, &foreign)
		item, err := st.Item(ctx, userID, itemID)
		if err != nil || item.CategoryID == nil || *item.CategoryID != foreign {
			t.Errorf("category = %v (%v), want %d", item.CategoryID, err, foreign)
		}
		storetest.SetItemCategory(t, path, userID, itemID, nil)
		if item, err = st.Item(ctx, userID, itemID); err != nil || item.CategoryID != nil {
			t.Errorf("category = %v (%v), want none", item.CategoryID, err)
		}
	})

	t.Run("SetCategoryColor writes the colour of the user's category", func(t *testing.T) {
		_, path, userID, _ := ownerWithItem(t)
		id := storetest.AddCategory(t, path, userID, storetest.NewCategory{Name: "Couleurs", Status: "active"})
		storetest.SetCategoryColor(t, path, userID, id, new("#FF8800"))
		var color string
		readOne(t, path, `SELECT COALESCE(color, 'null') FROM categories WHERE user_id = ? AND id = ?`, &color, userID, id)
		if color != "#FF8800" {
			t.Errorf("color = %s, want #FF8800", color)
		}
	})

	t.Run("SetCategoryParent moves the user's category, into a loop too", func(t *testing.T) {
		_, path, userID, _ := ownerWithItem(t)
		one := storetest.AddCategory(t, path, userID, storetest.NewCategory{Name: "Une", Status: "active"})
		two := storetest.AddCategory(t, path, userID, storetest.NewCategory{Name: "Deux", ParentID: &one, Status: "active"})
		for _, parent := range []*int64{&two, nil} {
			storetest.SetCategoryParent(t, path, userID, one, parent)
			want := int64(0)
			if parent != nil {
				want = *parent
			}
			var got int64
			readOne(t, path, `SELECT COALESCE(parent_id, 0) FROM categories WHERE user_id = ? AND id = ?`, &got, userID, one)
			if got != want {
				t.Errorf("parent = %d, want %d", got, want)
			}
		}
	})

	t.Run("RenameTag and DetachTag write the tags of the user", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		goID := storetest.AddTag(t, path, userID, "golang")
		keptID := storetest.AddTag(t, path, userID, "kept")
		storetest.AttachTag(t, path, userID, itemID, goID)
		storetest.AttachTag(t, path, userID, itemID, keptID)
		storetest.RenameTag(t, path, userID, goID, "go-lang")
		storetest.DetachTag(t, path, userID, itemID, keptID)

		if ids := storetest.TagIDs(t, path, userID); ids["go-lang"] != goID || ids["golang"] != 0 {
			t.Errorf("tags = %v, want golang renamed go-lang", ids)
		}
		item, err := st.Item(ctx, userID, itemID)
		if err != nil || len(item.TagIDs) != 1 || item.TagIDs[0] != goID {
			t.Errorf("TagIDs = %v (%v), want only %d", item.TagIDs, err, goID)
		}
	})

	t.Run("AddProposedType gives a proposed type to the item, DeleteContentType deletes it", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		id := storetest.AddProposedType(t, path, userID, itemID,
			storetest.NewProposedType{Key: "podcast", Name: "Podcast", Reason: "An episode"})
		item, err := st.Item(ctx, userID, itemID)
		if err != nil || item.TypeKey == nil || *item.TypeKey != "podcast" {
			t.Fatalf("type = %v (%v), want podcast", item.TypeKey, err)
		}
		var state string
		readOne(t, path, `SELECT status || '|' || proposal_reason FROM content_types WHERE id = ?`, &state, id)
		if state != "proposed|An episode" {
			t.Errorf("type = %s, want proposed with its reason", state)
		}
		storetest.DeleteContentType(t, path, "podcast")
		var deleted bool
		readOne(t, path, `SELECT deleted_at IS NOT NULL FROM content_types WHERE key = 'podcast'`, &deleted)
		if !deleted {
			t.Error("content type podcast is not deleted")
		}
	})

	t.Run("SearchRowids reads one row per live item, DropSearchIndex drops the index", func(t *testing.T) {
		_, path, userID, itemID := ownerWithItem(t)
		if got := storetest.SearchRowids(t, path); len(got) != 1 {
			t.Errorf("search rowids = %v, want one for the live item", got)
		}
		storetest.DeleteItem(t, path, userID, itemID)
		if got := storetest.SearchRowids(t, path); len(got) != 0 {
			t.Errorf("search rowids = %v after the deletion, want none", got)
		}
		storetest.DropSearchIndex(t, path)
		var tables int
		readOne(t, path, `SELECT COUNT(*) FROM sqlite_master WHERE name = 'items_fts'`, &tables)
		if tables != 0 {
			t.Error("items_fts still exists")
		}
	})

	t.Run("DatabaseEpoch reads the epoch of the database", func(t *testing.T) {
		_, path := storetest.OpenWithPath(t)
		epoch := storetest.DatabaseEpoch(t, path)
		if len(epoch) != 32 {
			t.Errorf("epoch = %q, want 32 hex digits", epoch)
		}
	})

	t.Run("HasDatabaseEpoch tells a database with an epoch from one behind the binary", func(t *testing.T) {
		_, path := storetest.OpenWithPath(t)
		behind := filepath.Join(t.TempDir(), "hippo.db")
		storetest.CreateAtVersion(t, behind, 7)
		if !storetest.HasDatabaseEpoch(t, path) || storetest.HasDatabaseEpoch(t, behind) {
			t.Errorf("HasDatabaseEpoch = %v at the latest version, %v at version 7; want true, false",
				storetest.HasDatabaseEpoch(t, path), storetest.HasDatabaseEpoch(t, behind))
		}
	})

	t.Run("SeedBeforeSearch stops the database at version 7 with its items and the sequence", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeSearch(t, path)
		if v := storetest.MigrationVersion(t, path); v != 7 {
			t.Errorf("migration version = %d, want 7", v)
		}
		if got := storetest.ItemCount(t, path, seed.UserID); got != 3 {
			t.Errorf("items = %d, want 3", got)
		}
		if got := sequenceOf(t, path); got != seed.Sequence {
			t.Errorf("sequence = %d, want %d", got, seed.Sequence)
		}
	})

	t.Run("OpenAt migrates the database at path and reads the time from its clock", func(t *testing.T) {
		path := filepath.Join(t.TempDir(), "hippo.db")
		seed := storetest.SeedBeforeSearch(t, path)
		now := time.Date(2026, 11, 30, 8, 0, 0, 0, time.UTC)
		st := storetest.OpenAt(t, path, func() time.Time { return now })
		if v := storetest.MigrationVersion(t, path); v < 8 {
			t.Errorf("migration version = %d, want the latest", v)
		}
		item, _, err := st.CaptureItem(ctx, seed.UserID, store.NewItem{Kind: "note", Source: "share", Status: "queued", Title: "Note"},
			func(existing *string, _ time.Time) (*string, bool) { return existing, false })
		if err != nil || !item.CreatedAt.Equal(now) {
			t.Errorf("CaptureItem = %v, %v; want an item created at %v", item.CreatedAt, err, now)
		}
	})

	t.Run("ExecWithoutSequence writes without advancing the sequence", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		before := sequenceOf(t, path)
		n := storetest.ExecWithoutSequence(t, path, `UPDATE items SET title = 'Autre' WHERE user_id = ? AND id = ?`, userID, itemID)
		if n != 1 {
			t.Errorf("rows written = %d, want 1", n)
		}
		if after := sequenceOf(t, path); after != before {
			t.Errorf("sequence = %d, want %d", after, before)
		}
		if item, err := st.Item(ctx, userID, itemID); err != nil || item.Title != "Autre" {
			t.Errorf("title = %q (%v), want Autre", item.Title, err)
		}
	})
}

func TestReadingPositionHelper(t *testing.T) {
	t.Run("SetReading writes the read status and the reading position with a new change_seq", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		ctx := context.Background()
		captured, err := st.Item(ctx, userID, itemID)
		if err != nil {
			t.Fatalf("Item: %v", err)
		}
		storetest.SetReading(t, path, userID, itemID, "in_progress", 0.6)
		item, err := st.Item(ctx, userID, itemID)
		if err != nil || item.ReadStatus != "in_progress" || item.ReadProgress != 0.6 || item.ChangeSeq != captured.ChangeSeq+1 {
			t.Errorf("item = read %s at %v, seq %d (%v); want in_progress at 0.6, seq %d",
				item.ReadStatus, item.ReadProgress, item.ChangeSeq, err, captured.ChangeSeq+1)
		}
	})
}

func TestAnalysisCallHelpers(t *testing.T) {
	t.Run("InsertAnalysisCall writes a row that AnalysisCalls reads for its user only", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		created := time.Date(2027, 1, 31, 23, 30, 0, 0, time.UTC)
		want := storetest.AnalysisCall{
			ID: "01JB8Z6Q4M1X2Y3Z4A5B6C7DA9", ItemID: itemID, Model: "claude-haiku-test", PromptVersion: 3, EnvelopeVersion: 1,
			Input: 1000, Output: 200, CacheCreation: 30, CacheRead: 40, CostUSD: 5, CreatedAt: created,
		}
		storetest.InsertAnalysisCall(t, path, userID, storetest.AnalysisCall{
			ID: want.ID, ItemID: itemID, Input: 1000, Output: 200, CacheCreation: 30, CacheRead: 40, CostUSD: 5, CreatedAt: created,
		})
		if got := storetest.AnalysisCalls(t, path, userID); len(got) != 1 || got[0] != want {
			t.Errorf("AnalysisCalls = %+v, want [%+v]", got, want)
		}
		other, err := st.CreateUser(context.Background(), "other", "hash-other")
		if err != nil {
			t.Fatalf("CreateUser: %v", err)
		}
		if got := storetest.AnalysisCalls(t, path, other); len(got) != 0 {
			t.Errorf("AnalysisCalls of another user = %+v, want none", got)
		}
	})

	t.Run("RefuseAnalysisCalls makes the user's cost rows fail, not another user's", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		other, err := st.CreateUser(context.Background(), "other", "hash-other")
		if err != nil {
			t.Fatal(err)
		}
		storetest.RefuseAnalysisCalls(t, path, userID)
		call := store.NewAnalysisCall{ItemID: itemID, Model: "m", PromptVersion: 1, EnvelopeVersion: 1, SentAt: time.Now()}
		if _, err := st.RecordAnalysisCall(context.Background(), userID, call); err == nil {
			t.Error("the user's row was recorded, want a refusal")
		}
		if _, err := st.RecordAnalysisCall(context.Background(), other, call); err != nil {
			t.Errorf("another user's row: %v, want recorded", err)
		}
	})
}

func TestReadProgressAtHelper(t *testing.T) {
	t.Run("SetReadProgressAt writes the date with a new change_seq", func(t *testing.T) {
		st, path, userID, itemID := ownerWithItem(t)
		at := time.Date(2026, 12, 1, 8, 0, 0, 0, time.UTC)
		before := sequenceOf(t, path)
		storetest.SetReadProgressAt(t, path, userID, itemID, &at)
		item, err := st.Item(context.Background(), userID, itemID)
		if err != nil {
			t.Fatal(err)
		}
		if item.ReadProgressAt == nil || !item.ReadProgressAt.Equal(at) || item.ChangeSeq != before+1 {
			t.Errorf("read_progress_at %v, change_seq %d; want %v, %d", item.ReadProgressAt, item.ChangeSeq, at, before+1)
		}
	})
}

// schemaAndCounts reads, read-only, the schema of the database at path (every table, index,
// trigger and view, by name) and the row count of each table.
func schemaAndCounts(t *testing.T, path string) (schema map[string]string, counts map[string]int) {
	t.Helper()
	uri := url.URL{Scheme: "file", OmitHost: true, Path: path, RawQuery: "mode=ro"}
	db, err := sql.Open("sqlite", uri.String())
	if err != nil {
		t.Fatalf("open read-only: %v", err)
	}
	defer func() { _ = db.Close() }() // read only
	ctx := context.Background()
	rows, err := db.QueryContext(ctx, `SELECT type, name, COALESCE(sql, '') FROM sqlite_master`)
	if err != nil {
		t.Fatalf("read schema: %v", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	schema = map[string]string{}
	var tables []string
	for rows.Next() {
		var kind, name, text string
		if err := rows.Scan(&kind, &name, &text); err != nil {
			t.Fatalf("read schema: %v", err)
		}
		schema[kind+" "+name] = text
		if kind == "table" {
			tables = append(tables, name)
		}
	}
	if err := rows.Err(); err != nil {
		t.Fatalf("read schema: %v", err)
	}
	counts = map[string]int{}
	for _, table := range tables {
		var n int
		if err := db.QueryRowContext(ctx, `SELECT COUNT(*) FROM "`+table+`"`).Scan(&n); err != nil {
			t.Fatalf("count %s: %v", table, err)
		}
		counts[table] = n
	}
	return schema, counts
}

func TestOpen(t *testing.T) {
	t.Run("a new database is the database store.Open migrates, with an epoch of its own", func(t *testing.T) {
		migratedPath := filepath.Join(t.TempDir(), "hippo.db")
		st, err := store.Open(context.Background(), migratedPath)
		if err != nil {
			t.Fatalf("store.Open: %v", err)
		}
		if err := st.Close(); err != nil {
			t.Fatalf("close: %v", err)
		}
		_, path := storetest.OpenWithPath(t)
		_, otherPath := storetest.OpenWithPath(t)

		wantSchema, wantCounts := schemaAndCounts(t, migratedPath)
		gotSchema, gotCounts := schemaAndCounts(t, path)
		if len(gotSchema) != len(wantSchema) {
			t.Errorf("schema has %d objects, want %d", len(gotSchema), len(wantSchema))
		}
		for name, want := range wantSchema {
			if got, ok := gotSchema[name]; !ok || got != want {
				t.Errorf("%s = %q, want %q", name, got, want)
			}
		}
		for table, want := range wantCounts {
			if got := gotCounts[table]; got != want {
				t.Errorf("%s holds %d rows, want %d", table, got, want)
			}
		}
		if got, want := storetest.MigrationVersion(t, path), storetest.MigrationVersion(t, migratedPath); got != want {
			t.Errorf("migration version = %d, want %d", got, want)
		}
		if got := storetest.IntegrityCheck(t, path); got != "ok" {
			t.Errorf("integrity_check = %q, want ok", got)
		}
		epoch, otherEpoch := storetest.DatabaseEpoch(t, path), storetest.DatabaseEpoch(t, otherPath)
		if len(epoch) != 32 || epoch == otherEpoch || epoch == storetest.DatabaseEpoch(t, migratedPath) {
			t.Errorf("epochs %q, %q, migrated %q: want three different values of 128 bits",
				epoch, otherEpoch, storetest.DatabaseEpoch(t, migratedPath))
		}
	})
}

func TestAddTagsCarriedBy(t *testing.T) {
	t.Run("writes what AddTag then AttachTag write, one sequence value per write", func(t *testing.T) {
		ctx := context.Background()
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		var items []store.Item
		for _, u := range []string{"https://example.com/first", "https://example.com/second"} {
			item, _, err := st.CaptureItem(ctx, userID, store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "t", URL: &u}, nil)
			if err != nil {
				t.Fatal(err)
			}
			items = append(items, item)
		}
		before := sequenceOf(t, path)
		ids := storetest.AddTagsCarriedBy(t, path, userID, []string{"alpha", "beta"}, items[0].ID, items[1].ID)
		if len(ids) != 2 || ids[0] == 0 || ids[0] == ids[1] {
			t.Fatalf("ids %v, want two distinct tags", ids)
		}
		if after := sequenceOf(t, path); after != before+6 {
			t.Errorf("sequence %d → %d, want 6 writes: 2 tags and 4 attachments", before, after)
		}
		for i, name := range []string{"alpha", "beta"} {
			var carriers int64
			readOne(t, path, `SELECT COUNT(*) FROM item_tags t JOIN tags g ON g.id = t.tag_id WHERE t.tag_id = ? AND g.name = ? AND t.user_id = ?`, &carriers, ids[i], name, userID)
			if carriers != 2 {
				t.Errorf("tag %s carried by %d items, want 2", name, carriers)
			}
		}
		for _, item := range items {
			got, err := st.Item(ctx, userID, item.ID)
			if err != nil || got.ChangeSeq <= item.ChangeSeq {
				t.Errorf("item %s change_seq %d (was %d), %v; want a new one", item.ID, got.ChangeSeq, item.ChangeSeq, err)
			}
		}
	})
}

func TestAddTagPerItem(t *testing.T) {
	t.Run("writes what AddTag then AttachTag write for each pair, one sequence value per write", func(t *testing.T) {
		ctx := context.Background()
		st, path := storetest.OpenWithPath(t)
		userID, err := st.EnsureSingleUser(ctx, "hash")
		if err != nil {
			t.Fatalf("EnsureSingleUser: %v", err)
		}
		var items []store.Item
		for _, u := range []string{"https://example.com/first", "https://example.com/second"} {
			item, _, err := st.CaptureItem(ctx, userID, store.NewItem{Kind: "link", Source: "share", Status: "queued", Title: "t", URL: &u}, nil)
			if err != nil {
				t.Fatal(err)
			}
			items = append(items, item)
		}
		before := sequenceOf(t, path)
		ids := storetest.AddTagPerItem(t, path, userID, []string{"alpha", "beta"}, []string{items[0].ID, items[1].ID})
		if len(ids) != 2 || ids[0] == 0 || ids[0] == ids[1] {
			t.Fatalf("ids %v, want two distinct tags", ids)
		}
		if after := sequenceOf(t, path); after != before+4 {
			t.Errorf("sequence %d → %d, want 4 writes: 2 tags and 2 attachments", before, after)
		}
		for i, name := range []string{"alpha", "beta"} {
			var carrier string
			readOne(t, path, `SELECT GROUP_CONCAT(t.item_id) FROM item_tags t JOIN tags g ON g.id = t.tag_id WHERE t.tag_id = ? AND g.name = ? AND t.user_id = ?`, &carrier, ids[i], name, userID)
			if carrier != items[i].ID {
				t.Errorf("tag %s carried by %q, want only the item %s", name, carrier, items[i].ID)
			}
		}
		for _, item := range items {
			got, err := st.Item(ctx, userID, item.ID)
			if err != nil || got.ChangeSeq <= item.ChangeSeq {
				t.Errorf("item %s change_seq %d (was %d), %v; want a new one", item.ID, got.ChangeSeq, item.ChangeSeq, err)
			}
		}
	})
}
