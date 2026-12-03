# Design

## Context

See proposal.md for the why, the decisions Q1, Q7 to Q10 and the adversarial pass (B, T, M). State of the code at the start (`d4c0cf2`):

- The five category operations are `notImplemented` stubs (`httpapi/stubs.go`). `/api/categories` is also the example of an unimplemented or not strict route in `server_test.go` (six places) and in the `api-conventions` spec.
- The only writers of `categories` are the seed (`seedCategories`), the proposals (`resolveProposedCategory`) and `fillCategoryKeys` at start-up. Nothing deletes a category but test fixtures.
- `checkCategory` (`results.go`) answers a reason only; `writeAnalysis` then files under `a.Category.ID`, the id **as answered**.
- The name of a proposal is stored as the AI answered it, not trimmed (`analysis.typed`). This change leaves that write alone.
- `categories_user_parent_name` is unique on `(user_id, COALESCE(parent_id, 0), name_key)` for live rows with a `name_key`. The composite foreign key keeps a parent of the same user; nothing but the store keeps the depth.
- Every write runs in `BEGIN IMMEDIATE`: a check made inside the transaction cannot be overtaken (M3).

## Goals / Non-Goals

**Goals:** one transaction per operation, its checks inside; a sync whose partial copy never points at a missing category; redirections that outlive every answer that may need them.

**Non-Goals:** trimming the AI's names at write; changing the référentiel (RG-52); a generic redirection for types and tags (E4-08 decides its own).

## Contract, migration, prompt

- **OpenAPI** (first, `make generate`): `info.version` 0.6.0. `listCategories` (order by id, what is listed). `createCategory`, `updateCategory`, `mergeCategory`: `400` gains `unknown-category`; the descriptions state what accepts (RG-72), the order of the refusals (D5), the replayed merge, what a merge reunites and activates. `deleteCategory`: empty as RG-74 says, `204` also for a category already deleted or merged; `400` for a malformed id. `CategoryCreate`, `CategoryPatch`: `name` `minLength: 1`, `maxLength: 50`, `description` `maxLength: 200`, each « after trimming »; `color` `pattern: "^#[0-9A-Fa-f]{6}$"`, « stored in upper case ». `CategoryMerge.target_id` `minimum: 1`. `Category.proposal_reason` « kept once accepted ». Problems `category-not-empty` and `invalid-merge-target` cite RG-74, `name-taken` the creation and the move. `syncChanges`: one sentence on D7.
- **Migration required**: new file `00012_categories.sql` (D1). No existing migration is edited.
- **Prompt and fiche schemas**: unchanged; no eval. Only the validation steps 9 and 10 of `docs/prompt/README.md` are completed.

## Packages touched

`internal/classification` (new), `internal/store` (`category_edit.go`, `category_merge.go` new; `categories.go`, `results.go`, `delete.go`, `review.go`, and `sync.go`, whose count of items reads the index of the category), `internal/store/storetest`, `internal/httpapi` (`categories.go` new; `body.go`, `problem.go`, `stubs.go`, `server.go`), `cmd/hippo`, `backend/.golangci.yml`. App: `src/api/schema.gen.ts` (generated). Conventions: conventions-backend « Dépendances entre couches », « Contrat d'API », « Stockage SQLite », « Migrations », « Logs ».

## Decisions

### D1. Migration `00012_categories.sql`
```sql
ALTER TABLE categories ADD COLUMN merged_into_id INTEGER REFERENCES categories (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));
```
Null for every existing row; it advances no sequence. A column added with `REFERENCES` must default to NULL, and its `CHECK` is tested against existing rows (<https://sqlite.org/lang_altertable.html>); modernc.org/sqlite v1.63.0, the pinned driver, accepts the statement and enforces it (`migrations_categories_test.go`). `ALTER TABLE` adds no composite foreign key: the same user is the store's to keep (D6), as for `items.category_id`.

*Alternatives:* rebuilding `categories` for a composite key: it is referenced by `items`, for a guard the store needs anyway. A table of redirections: one more table to purge in step with the tombstones.

### D2. Redirections outlive what may need them
`merged_into_id` is written once, by the merge, on the row it deletes, and points at a row live at that moment; a deleted row is never revived. Chains are therefore finite and acyclic, and end at a live row or at a row deleted by hand (null). Ids of purged rows may be reused (`INTEGER PRIMARY KEY` without `AUTOINCREMENT`): a redirection never points at one, thanks to the purge:

`purgeCategories` gains `AND NOT EXISTS (SELECT 1 FROM categories m WHERE m.merged_into_id = categories.id)`. Without it one target older than its source (a clock set back) fails the whole purge transaction on the foreign key, items included, every night (B3). The existing repeat loop then purges a chain from its start. A batch lives 24 h and its results 29 days (unverified), less than the 30 days of a tombstone.

### D3. `internal/classification`
`editing` writes an item, `library` never writes, `review` reads: a new package, which E4-08 extends to types and tags. `Service` holds the forms, which need no database (`ValidationError{Field, Reason}`):

- name: `strings.TrimSpace`, then 1 to 50 runes, no `unicode.IsControl` rune nor U+2028 or U+2029, at least one letter, number, punctuation or symbol (a zero-width space or a lone accent is blank), and a non-empty `naming.CategoryKey`;
- description: trimmed, 200 runes, blank clears; no control character but line feed, carriage return and tab, nor U+2028 or U+2029 (the référentiel writes one line per category);
- colour: `^#[0-9A-Fa-f]{6}$`, upper-cased;
- an edit without member, a `status` other than `active` (the decoder checks no `enum`), a `target_id` below 1 (a missing one decodes to 0): `checkMergeTarget`.

The normalised name comes from `naming.CategoryKey`, computed by the store as for proposals. Depguard `classification-knows-no-http`: no `net/http`, `internal/httpapi`, `internal/assetfs`, `internal/analysis`; and `analysis-manages-no-category`: `internal/analysis` may not import `internal/classification` (RG-56, ADR-0009: the pipeline is offered no such operation; its store interface stays unchanged).

```go
// store
func (s *Store) ListCategories(ctx context.Context, userID string) ([]SyncCategory, error)
func (s *Store) CreateCategory(ctx context.Context, userID string, c NewCategory) (SyncCategory, error)
func (s *Store) UpdateCategory(ctx context.Context, userID string, id int64, edit CategoryEdit) (SyncCategory, error)
func (s *Store) DeleteCategory(ctx context.Context, userID string, id int64) (deleted bool, err error)
func (s *Store) MergeCategory(ctx context.Context, userID string, id, targetID int64) (CategoryMerge, error)

type NewCategory struct{ Name string; ParentID *int64; Description, Color *string }
type CategoryEdit struct {
	Name               *string
	ParentID           Change[int64]
	Description, Color Change[string]
	Accept             bool
}
type CategoryMerge struct {
	Target                                          SyncCategory
	AlreadyMerged                                   bool
	MovedItems, MovedSubcategories, MergedSubcategories int
}
```
Errors: `ErrNotFound`, `ErrUnknownCategory` (existing), `ErrNameTaken`, `ErrCategoryTooDeep`, `ErrCategoryNotEmpty`, `ErrInvalidMergeTarget` (new). Each answer is read by `syncCategories` in the same transaction, so a category reads as in the sync. `ListCategories` is one read-only transaction, by id. `SyncCategory` keeps its name: renaming it would touch four packages for nothing observable.

### D4. Editing writes one row, plus the inherited colour
`UpdateCategory` reads the row, computes the final value of every column, refuses, then writes a single `UPDATE` when something differs, with one `change_seq` and `updated_at`.

- A name changes when it differs from the **stored name trimmed** (T1): the AI's edge spaces, sent back trimmed by a form, must not accept a proposal. A description compares the same way; a colour on its stored value.
- `status` becomes `active` on a name change or `Accept`, and never goes back. `proposal_reason` stays.
- `ErrNameTaken` is checked on the final `(parent, name_key)`, the row itself excluded, whenever either changes: an upper-case correction is no collision, and a name taken under the old parent does not matter (T7). The unique index is the safety net (`asUniqueViolation` → `ErrNameTaken`). A missing `name_key` would switch that index off in silence: a test reads it after each write (M5).
- When the displayed colour of a **root** (`DisplayColor` before and after) changes, its live subcategories with a null colour are written too, by id, after the root, `updated_at` and `change_seq` only (T3, confirmed by Ghislain: a category whose shown colour changes comes with the sync). The app's copy does not need it, and `offline-cache` stays true: it derives the colour from the root it holds. A root that moves under another one has no subcategory. *Alternative:* leaving it to the copy: the server's own answer would change without the sync ever telling.
- `item_count` is never a reason to write (ADR-0035).

### D5. The order of the refusals
1. Body and forms: `400 about:blank` (strict body for the three operations, `nonNullMembers`: `name`; `name`, `status`; `target_id`).
2. The category of the path: `404` (unknown, purged, deleted, merged, another user's). `DELETE` answers `204` for its own tombstone; a merge replayed is D6 step 1.
3. Creation and edit: parent not live (`unknown-category`), two levels (`category-too-deep`: the parent is the category itself or has a parent, or the category has a live subcategory), then `name-taken`. An unchanged parent is not checked.
4. Merge: itself (`invalid-merge-target`), target not live (`unknown-category`), target under the source (`invalid-merge-target`), then `category-too-deep`.

### D6. The merge
One transaction. Since a category with children is a root, `category-too-deep` is exactly: the target has a parent **and** the source a live subcategory (T6). A collision with the source itself is impossible for the same reason. Steps, every statement with `user_id` and `deleted_at IS NULL`, each row its own `change_seq` from `nextChangeSeq`:

1. Read the source. When it is a tombstone with a redirection: answer the target when `finalTarget(source)` is the requested id, else `ErrNotFound` (T11). Then D5.4.
2. Read the source's subcategories and match them with the target's by `name_key`.
3. Activate: the target, then each reunited subcategory of the target, when it is `proposed` and what joins it is `active` (Q8).
4. Move the other subcategories (`parent_id`), by id. No name can collide: names are unique under the source, and the equal ones are reunited.
5. Move the items of the source to the target and of each reunited subcategory to its twin, in id order: `category_id`, `updated_at`, `change_seq` only. `user_edited`, pin, `analyzed_at`, status untouched (RG-70, RG-74). The search trigger does not fire (`00008`: `AFTER UPDATE OF title, search_text, user_note, annotations, deleted_at`).
6. Tombstones last: each reunited subcategory, then the source (D7), with `merged_into_id` its twin or the target. A reunited one keeps its `parent_id`: the purge takes it first.

Tombstones last, because pages follow the sequence: with the tombstone of the source in an earlier page than its subcategories, a copy cut there would show them at the root and their items nowhere. Within a page the app already upserts categories, then deletes, then upserts items. One shared sequence value would break it: at an equal value a category, tombstone included, sorts before an item.

`DELETE` writes the tombstone after its emptiness check: no live item (index `items_user_category`), no live subcategory.

**Size (T9).** Two statements an item (`nextChangeSeq`, and the `UPDATE` prepared once; preparing the first gained nothing measurable) hold the write lock for the whole merge; another writer waits 5 s (`busy_timeout`), then fails. A benchmark merges 5,000 items (25 full nights, RG-32, in one category). Threshold: **1 s** on the Mac, leaving the NAS a factor of 5. Above it, the items are written by one `UPDATE … FROM` with `row_number()`, over a range reserved by a second function of `sequence.go` (`reserveChangeSeqs(ctx, tx, n)`), each row keeping its own value. Measured on 3 December 2026 (`BenchmarkMergeCategory`, Apple M4 Max, modernc.org/sqlite v1.63.0, 5,000 items with 15 KB of content, a 6 KB fiche and a note, a capture sent once the merge started):

| Case | Merge, mean | Longest merge | Longest wait of the capture |
| --- | --- | --- | --- |
| rows of the same size (both ids stored on as many bytes) | 0.27 to 0.30 s | 0.57 s | 0.53 s |
| rows of another size (an id under 128 to one over it, or back: every row is rewritten whole) | 0.74 to 0.81 s | 0.80 to 1.04 s | 0.73 to 0.97 s |

The mean is under the threshold in both cases: no range. One merge of some 200 in the worst case took 1.04 s, the Mac being loaded by other work. 68 % of the time is the writing of the rows to the WAL, some 100 MB, which a range does not avoid: tried, it takes 0.24 s and 0.58 s, about a fifth less, for a second way to advance the sequence. It stays the next step if a merge is ever slow on the NAS, whose disk is **unverified**: there the factor of 5 depends on its writes, not on its processor.

### D7. Tombstones without content
A category deleted by hand or merged is written `name = ''`, `name_key = ''`, `description`, `proposal_reason` and `color` null, `deleted_at = updated_at = now` (conventions-backend: « une marque sans contenu »). `name_key` is `''` and not null, or `fillCategoryKeys` would count it at each start. `parent_id` and `status` stay. Redirections use ids only.

### D8. The answers of the AI follow a merge
```go
// finalTarget returns the live category of userID that id is or ends at, following merged_into_id; false when there is none.
func finalTarget(ctx context.Context, q querier, userID string, id int64) (int64, bool, error)
```
One recursive query (`WITH RECURSIVE … UNION`, so that even a forged cycle ends), **each hop filtered by `user_id`**, keeping the row with `deleted_at IS NULL`: at most one, the last.

- `checkCategory` returns the resolved id with its reason, as `checkType` does, and `writeAnalysis` files under **that id** (T2): changing the check alone would file the item in a tombstone, neither in À trier nor in a category. A correction by hand is kept as before. No target: `unknown_category`, an attempt (RG-35).
- `correctedParent` resolves the proposed parent first, then applies RG-55 to the result; no target: a root, never a rejection (B1). RG-54 then matches under the corrected parent.
- The batch and the immediate analysis share `writeAnalysis`: one change, tested on both.
- Not followed: a category chosen by hand (`checkCategoryOf`), a list filter, a name.

### D9. Guarantees on the paths touched
- **`user_id`** (RG-90): every statement, every hop of D8, and `merged_into_id` only ever set to a category read for the same user; scenarios with a second user; `isolation_test.go` extended to the five operations. The purge stays the documented exception.
- **Private items** (RG-12): nothing is sent nor queued; depguard (D3) and the scenario « Managing categories sends nothing to the AI ». Merged and counted like the others.
- **Budget** (RG-81): not on these paths.
- **Logs**: `merge category` in info (both ids, the three counts), `delete category` in info (id), creations and edits in debug (id, member names); a deletion or a merge sent again, in debug only (`delete category: already deleted`, `merge category: already merged`, ids). Store errors name ids only; SQLite's constraint messages name columns.

### D10. Vocabulary
Glossary (`domain-modeling`), French names for the docs: **Catégorie fusionnée** (`merged_into_id`), a category deleted by a merge, whose tombstone keeps its target, as opposed to one **supprimée à la main**; **Cible d'une fusion** (`target_id`) and **cible finale**, the live category successive merges end at; **Fusion** completed (subcategories of the same normalised name are reunited). `internal/classification` takes the name of the API tag and of the spec.

## Risks / Trade-offs

- [A merge cannot be undone] → backups (RG-98); the app confirms (E5).
- [A merge during the pages of a full sync: its items pass the bound and are missing from the replaced copy until the next sync] → known limit of the sync; E5 syncs after a merge (backlog note).
- [A lost answer of `POST /api/categories` replayed answers `name-taken`] → the list shows the category.
- [The AI proposes again the name of a merged or deleted category] → decided (RG-54, RG-74).
- [An answer with an invented id that is the one of a merged category is filed in its target] → same chance as an invented live id.
- [A write cut on the merge by a lost client] → the request's context rolls the transaction back, all or nothing; the replay answers.

## Migration Plan

Applied at start-up; one nullable column. Rollback: an older binary opens the database and ignores the column (goose v3.29.0 lists nothing above its own versions, test in `migrations_calls_test.go`), but its purge lacks the guard of D2 and could fail, and answers naming a merged category would be rejected: restore the pre-update backup (RG-98) to stay on it. Server before app; no app version calls these routes yet.

## Open Questions

- RG-52 and a category that holds only private items, or nothing: asked to Ghislain; written with RG-52 unchanged.
