# Design

## Context

See proposal.md for the why, the decisions Q1 to Q8 and the adversarial pass (B1 to B3, T1 to T10, M1 to M9). State of the code at the start (`74c3991`):

- The six type and tag operations are `notImplemented` stubs (`httpapi/stubs.go`). `/api/tags` is the example of an unimplemented route in `server_test.go` (lines 339, 386, 396, 533) and in the `api-conventions` spec; `PATCH /api/tags/1` is the example of an operation without a strict body (lines 487, 498).
- `content_types.key` is `UNIQUE` on every row, tombstones included (`00006`). The only writers of `content_types` are the seed and `insertProposedType`; no code deletes a type but the fixture `storetest.DeleteContentType`. `checkType` (`results.go:568`) refuses a key held only by a deleted type, « until E4 merges types ».
- `tags.name` is `CHECK (length(name) BETWEEN 1 AND 40)` (`00007`): a tombstone cannot have an empty name. `tags_user_name` is unique on `(user_id, name)` for live rows only.
- `resolveTag` (`tags.go`) is called by `writeAnalysis` and, through `resolveTags`, by `EditItem` (`graphify affected resolveTag`): one function for the AI and the user today.
- `items_fts_tag_au` (`00008`) refreshes the search row of the old and the new item on an `UPDATE` of `item_tags`; no writer updates `item_tags` yet. `items_fts_tags_au` refreshes every item carrying a tag whose name or deletion changes.
- `PurgeTombstones` (`delete.go`) purges items, then tags (guarded by `item_tags`), categories (guarded, repeated), content types (guarded by `items.type_id` only). `DeleteItem` clears `type_id` and the item's `item_tags`: a deleted item references neither a type nor a tag.
- The nightly queue is oldest first (`AnalysisQueue`): no part of this change queues an item (Q6), so RG-30 holds.
- Every write runs in `BEGIN IMMEDIATE`: a check made inside the transaction cannot be overtaken.

## Goals / Non-Goals

**Goals:** one transaction per operation, its checks inside; the answers of the AI sent before a change still filed without an attempt; a former tag name that never carries a name the AI was never sent; redirections and former names that a purged id can never reach.

**Non-Goals:** trimming the names the AI writes; a redirection for a type or tag chosen by hand; an index on the name of a type (T7); any change of the prompt, the référentiel format or the queue.

## Contract, migration, prompt

- **OpenAPI** (first, `make generate`): `info.version` 0.7.0.
  - Problem table: `unknown-tag` (400, « The tag is unknown, merged or another user's (RG-74, RG-90) »), new; `unknown-content-type` « unknown or merged »; `name-taken` cites « another content type » (M1).
  - `listContentTypes`: by id, live types only, the caller's `item_count`, private items included. `updateContentType`: summary « Rename or accept a content type »; acceptance (RG-72), the name forms, the key never changes, the order of the refusals (D5), types shared (Q1); `400` lists the forms; `409 name-taken` added. `mergeContentType`: what moves, **nothing queued** (the description that says the items are queued is wrong since Q6), the tombstone and Q3, the order of the refusals, the replay; `400` gains `unknown-content-type`.
  - `listTags`: by name, tags carried by no item included. `updateTag`: normalisation, `400 invalid-tag`, `409 name-taken`, the same normalised name writes nothing, former names (Q4, Q7). `mergeTag`: what moves, the order of the refusals, the replay; `400` gains `unknown-tag`.
  - `ContentTypePatch.name`: `maxLength: 40`, « 1 to 40 characters after trimming (RG-09), on one line, with at least one visible one (RG-72) ». `ContentTypeMerge.target_key`: description. `TagPatch.name`: « normalised (RG-58): cut to 40 characters ». `TagMerge.target_id`: `minimum: 1`.
  - `syncChanges`: one sentence: the items a merge of types or tags moves come before its tombstone.
- **Migration required**: new file `00013_types_and_tags.sql` (D1). No existing migration is edited, the outdated comment of `00008` on `item_tags` updates included.
- **Prompt and fiche schemas**: unchanged; no eval. Steps 4, 7 and 8 of `docs/prompt/README.md` are updated (D7, D8).

## Packages touched

`internal/naming` (`IsTag`, D6), `internal/editing` (uses `naming.IsTag`), `internal/classification` (`types.go`, `tags.go` new; `Store` interface extended), `internal/store` (`content_types.go`, `tags.go`; `type_merge.go`, `tag_merge.go` new; `results.go`, `delete.go`, `edit.go`, `sync.go` for the shared reads), `internal/store/storetest` (fixtures D10), `internal/httpapi` (`content_types.go`, `tags.go` new; `body.go`, `problem.go`, `stubs.go`, `server.go`), `cmd/hippo` only if the wiring of `classification` changes, `backend/.golangci.yml` unchanged (the depguard rules of `manage-categories` already cover the package). App: `src/api/schema.gen.ts` (generated). Conventions: conventions-backend « Dépendances entre couches », « Contrat d'API », « Stockage SQLite » (purge, tombstones, the maintenance exception), « Logs ».

## Decisions

### D1. Migration `00013_types_and_tags.sql`
```sql
-- The type a merged type went to (RG-57, RG-72): written once, by the merge, on the row it
-- deletes. Content types are shared (ADR-0022): no user.
ALTER TABLE content_types ADD COLUMN merged_into_id INTEGER REFERENCES content_types (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));

-- The tag a merged tag went to (RG-74), for the replay of a merge only. The store writes a tag
-- read for the same user (RG-90): ALTER TABLE adds no composite foreign key.
ALTER TABLE tags ADD COLUMN merged_into_id INTEGER REFERENCES tags (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));

-- Former names of a user's tags, renamed or merged, followed by the answers of the AI for 30
-- days (RG-74). Not synced. tag_id is always a live tag: a merge moves the rows of its source.
CREATE TABLE tag_former_names (
    user_id     TEXT    NOT NULL REFERENCES users (id),
    name        TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 40),   -- normalised (RG-58)
    tag_id      INTEGER NOT NULL,
    recorded_at TEXT    NOT NULL,                                          -- ISO 8601 UTC
    PRIMARY KEY (user_id, name),
    FOREIGN KEY (tag_id, user_id) REFERENCES tags (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX tag_former_names_tag ON tag_former_names (tag_id);
```
Null for every existing row; no sequence advances: nothing synced is written. A column added with `REFERENCES` must default to NULL, and its `CHECK` is tested against the existing rows (<https://sqlite.org/lang_altertable.html>); `00012` already relies on it with modernc.org/sqlite v1.63.0 (`migrations_categories_test.go`). The composite foreign key needs a unique index on `tags (id, user_id)`: `tags_id_user` (`00007`; <https://sqlite.org/foreignkeys.html>, « parent key »). The migration test of task 2.1 proves both on the pinned driver; if it fails, stop. *Done (task 2.1, `migrations_types_tags_test.go`): modernc.org/sqlite v1.63.0 accepts both `ALTER TABLE … REFERENCES … CHECK` on the existing rows and enforces them (a redirection on a live row and to itself fail the `CHECK`, to an unknown id the foreign key, a referenced target cannot be deleted), and enforces the composite foreign key of `tag_former_names` (another user's tag, an unknown tag refused).*

*Alternatives:* the tombstone of a merged tag keeping its name for the AI: renames need a table anyway, and two places to look up a name for one rule. A `name_key` column and a unique index on types: refused (T7), the AI already writes duplicate names and the migration would fail on them.

### D2. Tombstones and redirections
- A **merged type** is written `name = ''`, `proposal_reason = NULL`, `deleted_at = updated_at = now`, a new `change_seq`, `merged_into_id` the target; `key`, `status`, `has_template` stay: the key is its id in the sync and the lookup of Q3, `has_template` the template check (D7).
- A **merged tag** is written `name = '-'` (the `CHECK` forbids `''`, and `-` is never a normalised tag), `deleted_at = updated_at = now`, a new `change_seq`, `merged_into_id` the target. Its name lives on in `tag_former_names` only (T2). The fixture `storetest.DeleteTag` keeps its own behaviour.
- `merged_into_id` is written once, towards a row live at that moment; chains are finite and acyclic, and end at a live row (types and tags are never deleted by hand) or, for a fixture's tombstone, at nothing. Ids are reused once purged (`INTEGER PRIMARY KEY` without `AUTOINCREMENT`, <https://sqlite.org/autoinc.html>): the purge never removes a row a redirection or a former name points at (D9).

```go
// finalType returns the live content type that id is, or ends at following merged_into_id;
// false when there is none. Content types are shared: no user_id (ADR-0022).
func finalType(ctx context.Context, q querier, id int64) (int64, bool, error)
// finalTag is the same for userID's tags, every hop filtered by user_id (RG-90).
func finalTag(ctx context.Context, q querier, userID string, id int64) (int64, bool, error)
```
One recursive query each (`WITH RECURSIVE … UNION`), as `finalTarget` of the categories.

### D3. `internal/classification`
`Service` gains the type and tag operations; the forms that need no database stay in `forms.go`:

- type name: `checkName` takes its maximum (50 for a category, 40 for a type): trimmed, 1 to 40 runes, no control character nor U+2028/U+2029, at least one visible rune, non-empty `naming.CategoryKey`;
- `status` other than `active`, an edit without member, a malformed `target_key` (the decoder checks no `pattern`): `400 about:blank`;
- tag name: `naming.Tag`, then `naming.IsTag` (D6), else `ErrInvalidTag` (`400 invalid-tag`); `target_id` below 1: `checkMergeTarget`.

```go
// store
func (s *Store) ListContentTypes(ctx context.Context, userID string) ([]SyncContentType, error)
func (s *Store) UpdateContentType(ctx context.Context, userID, key string, edit ContentTypeEdit) (SyncContentType, error)
func (s *Store) MergeContentType(ctx context.Context, userID, key, targetKey string) (ContentTypeMerge, error)
func (s *Store) ListTags(ctx context.Context, userID string) ([]SyncTag, error)
func (s *Store) RenameTag(ctx context.Context, userID string, id int64, name string) (SyncTag, error)
func (s *Store) MergeTag(ctx context.Context, userID string, id, targetID int64) (TagMerge, error)

type ContentTypeEdit struct{ Name *string; Accept bool }
type ContentTypeMerge struct{ Target SyncContentType; AlreadyMerged bool; MovedItems, Users int }
type TagMerge struct{ Target SyncTag; AlreadyMerged bool; MovedItems, Reunited int }
```
`userID` of the type operations is the caller: it filters every item query of the merge (D4) and gives the counts of the answer. Errors: `ErrNotFound`, `ErrNameTaken` (its message becomes « name taken »: it now serves types and tags), `ErrInvalidMergeTarget`, `ErrUnknownContentType` (existing), `ErrTypeNotProposed`, `ErrUnknownTag` (new). Each answer is read in the same transaction by the reads of the sync (`syncContentTypes`, `syncTags`), so a type or tag reads as in the sync. The `item_count` is never a reason to write.

### D4. The type operations
**Edit.** Read the live type by key, compute the final name and status, refuse, then one `UPDATE` with one `change_seq` and `updated_at` when something differs.
- A name changes when its trim differs from the **stored name trimmed** (as T1 of `manage-categories`). `name-taken` is checked only then: `naming.CategoryKey` of the new name against every other live type's, read in the transaction (a dozen rows; no index, T7). So `{name: <current>, status: active}` never answers `409` (T9).
- `status` becomes `active` on a name change or `Accept`, never goes back; `proposal_reason` stays.

**Merge.** One transaction:
1. Read the source by key, deleted or not. Unknown: `ErrNotFound`. A tombstone: `AlreadyMerged` with `finalType(source)` when the requested key exists and `finalType(target) == finalType(source)`, else `ErrNotFound` (T8).
2. `key == targetKey`: `ErrInvalidMergeTarget`. Target not a live type: `ErrUnknownContentType`. Source `active`: `ErrTypeNotProposed`. This is the order of the proposal (T9).
3. For each user of `SELECT id FROM users ORDER BY id`: the user's live items of the source, by id, each written `type_id`, `updated_at`, `change_seq` only (`nextChangeSeq` per item). `user_edited`, status, fiche, pin, annotations, reading status and position, `analyzed_at`, `batch_id` untouched; no `cancelQueuedReanalysis` (nothing goes to `extracted`). The search trigger does not fire (`00008`: type is not searched).
4. The tombstone last (D2), so that every moved item comes before it in the sync.

**The maintenance exception (T6).** Reading `users` to visit each user is the one write path where a request of one user writes the rows of another: types are shared (ADR-0022, Q1). Every statement on `items` still filters by `user_id` (RG-90). Written in conventions-backend « Stockage SQLite » next to `PurgeTombstones` and `AssetPaths`, and tested with two users.

### D5. The order of the refusals
1. Path and body: `400 about:blank` (malformed key or id, strict body for the four bodies, `nonNullMembers`: `name`, `status`; `target_key`; `name`; `target_id`; then the forms of D3).
2. The row of the path: `404` (unknown, purged, merged, another user's tag). A merge sent again is D4.1 / D4'.1.
3. Type edit: `409 name-taken`. Type merge: `invalid-merge-target`, `unknown-content-type`, `type-not-proposed`. Tag rename: `409 name-taken`. Tag merge: `invalid-merge-target`, `unknown-tag`.

### D6. The tag operations
`naming.IsTag(s string) bool` is the pattern `^[a-z0-9]+(-[a-z0-9]+)*$`, moved from `editing` (`tagPattern`), which keeps its behaviour; the schema of the AI keeps its own pattern.

**Rename** (D4' for the tags). Read the live tag of the user. The same normalised name: no write. Another live tag of the user with the name: `ErrNameTaken` (the partial unique index is the safety net, mapped to it). Else, one transaction: the tag's `name`, `updated_at`, `change_seq`; `INSERT … ON CONFLICT (user_id, name) DO UPDATE SET tag_id, recorded_at` of the old name; `DELETE` of the former name equal to the new name (a live tag takes it, T3). `items_fts_tags_au` refreshes the search rows. No item is written: an item carries tag ids.

**Merge** (D4'.1 to 4). Read the source of the user, deleted or not: unknown or another user's, `ErrNotFound`; a tombstone, `AlreadyMerged` when `finalTag(target) == finalTag(source)`, else `ErrNotFound`. Then itself: `ErrInvalidMergeTarget`; target not a live tag of the user: `ErrUnknownTag`. Then, every statement with `user_id`:
1. the live items carrying the source, by id;
2. `DELETE` of the source from the items that carry the target too (`Reunited`), then `UPDATE item_tags SET tag_id = target` for the others: the trigger `items_fts_tag_au` refreshes each search row once, where a delete and an insert would refresh it twice. An item never carries more tags (RG-58);
3. each item: `updated_at`, `change_seq` only;
4. the former names of the source move to the target (`UPDATE tag_former_names SET tag_id`), their dates kept; the source's own name is recorded towards the target, at now;
5. the tombstone last (D2).

### D7. A type of the AI's answer follows a merge (Q3, T1)
`checkType` reads `id, has_template, deleted_at IS NOT NULL` by key, then:
- no row: a choice is `unknown_type`; a proposal is a type to create (template `generic`);
- a live row: as today (RG-57);
- a tombstone: the template must be `generic` (a merged type is a proposed type, without template), else `template`; then `finalType`: none (a fixture's tombstone without redirection) is `unknown_type`, as today; else the item is filed under **that id**, chosen or proposed, nothing created.

The check holds **as long as the row exists**, not for a date: with `key UNIQUE`, a proposal of a key still held by a tombstone would fail the insert and count an attempt (`storage_failed`) on every try. A type corrected by hand is kept (RG-61). Validation order and reasons unchanged (`template` before `unknown_type`, as the spec says).

### D8. A tag of the AI's answer follows a former name (Q4, Q7, T3 to T5)
Two resolutions replace `resolveTag`:

```go
// resolveAnswerTag: the live tag of the name; else the tag a former name leads to, when a live
// non-private item carries it; else a new tag.
func resolveAnswerTag(ctx context.Context, tx *sql.Tx, userID, name, date string) (int64, error)
// resolveTypedTag: the live tag of the name, else a new tag (RG-60): never a former name.
func resolveTypedTag(ctx context.Context, tx *sql.Tx, userID, name, date string) (int64, error)
```
- The former name is read with `EXISTS` a live item of the user, `is_private = 0`, carrying its tag (Q7, the words of RG-74), the item being written included as it stands before the write.
- Both create through one `insertTag`, which deletes the former name equal to the new name: a live tag takes it (T3), whoever creates it.
- A former name is followed **as long as its row exists**: written for 30 days, removed by the next purge (D9), as a tombstone is.
- The minimum of 2 distinct tags is counted before (`analysis`, step 4 of the validation), so two names that lead to one tag are valid and `replaceItemTags` keeps one (`ON CONFLICT DO NOTHING`) (T4).
- `EditItem` calls `resolveTypedTag` (T5): `graphify affected resolveTag` lists `writeAnalysis` and `EditItem` only.

### D9. The purge, in order
`PurgeTombstones` gains one step and two guards, in one transaction as today:
1. the rows of purged items (unchanged);
2. **new**: `DELETE FROM tag_former_names WHERE recorded_at < ?`, counted in `PurgeCounts.FormerTagNames`; not a tombstone, it does not raise the purge horizon;
3. items;
4. tags, guarded by `item_tags` (existing), `NOT EXISTS (SELECT 1 FROM tags m WHERE m.merged_into_id = tags.id)` and `NOT EXISTS (SELECT 1 FROM tag_former_names f WHERE f.tag_id = tags.id)`, **repeated** until none goes;
5. categories (unchanged);
6. content types, guarded by `items.type_id` (existing) and `NOT EXISTS (SELECT 1 FROM content_types m WHERE m.merged_into_id = content_types.id)`, **repeated**.

A chain goes from its start, and a target whose date went back stays as long as what points at it (the scenarios of `item-deletion`). The log `purge tombstones` gains `former_tag_names`.

### D10. Fixtures and tests
`storetest` gains `MergeContentType(path, key, targetKey, at)`, `MergeTag(path, userID, id, targetID, at)` and `AddFormerTagName(path, userID, name, tagID, at)`, by SQL, writing what D2, D4 and D6 write, for the scenarios dated in the past and the purge. `RenameTag` stays a bare rename (no former name), `DeleteContentType` and `DeleteTag` stay tombstones without redirection. The scenarios run on real SQLite, every migration applied; the AI service is the existing fake. Two users in every merge scenario that says so, and `isolation_test.go` extended to the six operations.

### D11. Size of a merge
The write lock is held for the whole merge; another writer waits 5 s (`busy_timeout`), then fails. Benchmarks, as D6 of `manage-categories` (threshold **1 s** mean on the Mac, a factor of 5 left for the NAS, whose disk is unverified):
- `BenchmarkMergeContentType`: 5,000 items over two users, 15 KB of content and a 6 KB fiche each, a capture sent once the merge started;
- `BenchmarkMergeTag`: 5,000 items carrying the tag, 500 of them carrying the target too: the search rows are rewritten (D6.2), the heavy part.

Above the threshold: the items' `change_seq` over a reserved range (`reserveChangeSeqs`, D6 of `manage-categories`), then for the tag merge one `UPDATE … FROM` instead of one statement per item. The figures go into this decision.

*Measured on 4 December 2026* (`go test ./internal/store/ -run '^$' -bench 'BenchmarkMerge(ContentType|Tag)$' -benchtime 5x`, Apple M4 Max, a chain of 40 types or tags merged in turn, a capture sent once each merge started):

| Benchmark | Mean per merge | Longest merge | Longest capture wait |
| --- | --- | --- | --- |
| `BenchmarkMergeContentType` (5,000 items of two users, then 5,001) | 398 ms | 615 ms | 454 ms |
| `BenchmarkMergeTag` (5,000 items, 500 reunited per round) | 477 ms | 591 ms | 445 ms |

Both under the threshold of 1 s: one `nextChangeSeq` per item and one `UPDATE item_tags` statement stay; no reserved range.

### D12. Guarantees on the paths touched
- **`user_id`** (RG-90): every statement on `items`, `tags`, `item_tags`, `tag_former_names`; every hop of `finalTag`; the type merge visits users through D4's exception only. Scenarios with a second user in each capability, and `isolation_test.go`.
- **Private items** (RG-12): no operation of this change calls the AI or queues an item (scenarios « … sends nothing to the AI »); a private item is moved and counted like the others; a former name never leads to a tag no live non-private item carries (Q7, scenario of `tag-management`), so a name the user wrote on private items only never reaches the référentiel by this path. The référentiel query itself is unchanged.
- **Budget** (RG-81): not on these paths; Q3 keeps an answer naming a merged type from counting an attempt.
- **Logs** (ADR-0027): `merge content type` in info (both type ids, `moved_items`, `users`), `merge tag` in info (both tag ids, `moved_items`, `reunited`), edits and renames in debug (id, member names), a merge sent again in debug (`already merged`, ids). Never a key, a name or a reason: a type key is the AI's word for the user's item. The request log names the route pattern only (`middleware.go`), not the path holding the key. Store errors name ids only.

### D13. Vocabulary
Glossary (`domain-modeling`), French names for the docs:
- **Type fusionné** (`content_types.merged_into_id`): a proposed type deleted by a merge, whose tombstone keeps its key, its template flag and its target, for the answers of the AI sent before (RG-57).
- **Tag fusionné** (`tags.merged_into_id`): a tag deleted by a merge, whose tombstone keeps its target for a merge sent again; its name has become a former name.
- **Ancien nom d'un tag** (`tag_former_names`): the name a tag had before a rename, or the name of a tag merged into it, followed by the answers of the AI only, 30 days (RG-74). Not to be confused with a tag typed by hand, which never follows it.
- **Marque de suppression**: amended: a merged type keeps its key, a merged tag the neutral name `-`.

## Risks / Trade-offs

- [A type merge writes another user's items, from the request of one user] → Q1, V1 limit; the exception is documented and tested (D4).
- [A merge cannot be undone] → backups (RG-98); the app confirms (E5).
- [The fiches of a merged type stay generic under a type with a template] → decided (Q6); E3-10 reformats them; until then « Relancer » or the immediate analysis.
- [A merge during the pages of a full sync: its items pass the bound] → known limit of the sync, as for categories (M5); E5 syncs after a merge.
- [The AI proposes a merged key again after the purge, or a duplicate name] → decided (RG-57, T7): a new proposal, the user merges.
- [A pending edit of the app gives an item a type merged meanwhile] → `400 unknown-content-type`, the edit is dropped (M4); noted for E5.
- [A tag merge rewrites the search rows of thousands of items] → D11.
- [A former name follows a tag the item does not want] → only the AI's answers, 30 days, never over a live tag; a correction by hand stays locked.

## Migration Plan

Applied at start-up: two nullable columns and one table. Rollback: an older binary opens the database (goose v3.29.0 lists nothing above its own versions, `migrations_calls_test.go`) but its purge lacks the guards of D9 and could fail on a foreign key, its `checkType` rejects the answers naming a merged type, and it ignores former names: restore the pre-update backup (RG-98) to stay on it. Server before app; no app version calls these routes yet.

## Deviations from this design during the implementation

Recorded on 4 December 2026, task by task (backend-dev).

- **D3, the service and its interface.** The methods of `classification.Service` are `ListContentTypes`, `EditContentType` (body `TypeEdit{Name, Status}`), `MergeContentType`, `ListTags`, `RenameTag` and `MergeTag`; `classification.ErrInvalidTag` is new (the form of a tag name, `400 invalid-tag`). `httpapi` reaches them through its existing `Categories` interface, extended with these six methods: `cmd/hippo` is unchanged.
- **D3, the merge of a type.** `store.ContentTypeMerge` gains `SourceID`, the id of the merged type: the log line `merge content type` names both type ids (D12), and the service only knows the key of the source.
- **D5, a tag rename without name.** The decoder reads a missing `name` of `TagPatch` as `""`, which the form would refuse as `400 invalid-tag`. The strict body middleware gains `requiredMembers` (only `updateTag`'s `name`): a missing member answers `400 about:blank`, as `{}` must (scenario « A rename outside the contract is refused »). A present but blank name (`" "`, `"---"`) stays `400 invalid-tag`; the « » of the scenario « A name invalid once normalised is refused » is read as a space.
- **D12, the instance of a problem.** A problem of a content type operation never names the path of the request, which holds the key: its `instance` is `/api/content-types` (handlers), and `writeProblem` writes the same for any path under `/api/content-types/` (strict body, path decoding). The scenario « Managing types logs no content » checks the problem bodies too.
- **D7, a tombstone without redirection.** `checkType` now checks the template before following a tombstone; a fixture's tombstone without redirection, chosen with a template other than `generic`, is rejected with the reason `template` where it was `unknown_type` (both count one attempt, nothing else changes).
- **D10, fixtures.** `storetest` also gains `FormerTagNames`, `ContentTypeRows` and `TagRows` (read-only), for the scenarios of former names and tombstones.
