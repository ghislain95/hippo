# Design

## Context

See proposal.md for the why, the decisions Q1 to Q6 and the adversarial pass (B, T, M). State of the code at the start (`main` at `0f4c5da`):

- `GetReview` and `CompleteReview` are `notImplemented` stubs (`httpapi/stubs.go`). No `settings` table exists, although `docs/spec-v1.md` describes it.
- `analyzed_at` has one writer, `store.writeAnalysis` (`results.go`): the clock is read inside the `BEGIN IMMEDIATE` transaction, at the millisecond (`TimeLayout`). Everything else keeps it (Relancer, RG-36, RG-14, the tombstone of a deletion).
- The sync already reads a category with its counts and colours and a content type with the user's counts, by id, in a given transaction (`syncCategories`, `syncContentTypes`). The display colour (RG-59) is computed in `library/sync.go`.
- `itemColumns` reads `fiche_json`, `user_note` and `annotations`, which an `ItemSummary` does not show.
- The strict body refuses undeclared members and, for declared names, null; nothing refuses a **missing** required member: `{}` decodes to the zero date (checked with Go 1.27.3, as is every date case below).

## Goals / Non-Goals

**Goals:** a date comparison that loses no item; one definition of a review date, its bounds and its writer; a review read that never loads a fiche.

**Non-Goals:** a server-side guard for a client that sends a value not answered by `getReview` (the contract states it; only the clock bounds it); correcting dates already written ahead of time.

## Contract, migration, prompt

- **OpenAPI** (first, `make generate`): `info.version` 0.5.0. `getReview` (order, no pagination and why, D4; what `reviewed_until` is). `completeReview`: required body `ReviewDoneRequest`, `400` as `Problem` with its cases listed as in `updateReadingProgress`; the description says the value is one answered by `getReview`, never the client's clock nor a value computed from its copy, that any offset is accepted and truncated to the millisecond, and that the answer is the stored date, which may be later than the one sent. `Review.reviewed_until` (required, nullable), `ReviewDoneRequest` (`additionalProperties: false`, `reviewed_until` required, `date-time`), `ReviewDone` described as the answer, `SyncPage.last_review_at` (required, nullable: the app keeps the last page's value and **replaces** its own, never a maximum, since a restored backup may carry an earlier one; compare instants, never texts: the server writes `.100` as `.1`). `info.description` names the review as the exception to « Collections are paginated by cursor ». `ItemSummary` unchanged: no `analyzed_at` (M3).
- **Migration required**: new file `00011_review.sql` (D1). No existing migration is edited.
- **Prompt and fiche schemas**: unchanged; no eval.

## Packages touched

`internal/store` (`settings.go`, `review.go` new; `results.go`, `sync.go`, `reading.go`), `internal/review` (new), `internal/library` (sync page), `internal/httpapi` (`review.go` new; `body.go`, `sync.go`, `stubs.go`, `server.go`), `cmd/hippo`, `backend/.golangci.yml`. App: `src/api/schema.gen.ts` (generated), `src/features/offline/__fixtures__/builders.ts` (one line). Conventions: conventions-backend « Dépendances entre couches », « Contrat d'API », « Stockage SQLite », « Migrations ».

## Decisions

### D1. Migration `00011_review.sql`
```sql
CREATE TABLE settings (
    user_id TEXT NOT NULL REFERENCES users (id),
    key     TEXT NOT NULL,
    value   TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
) STRICT;
CREATE INDEX items_user_analyzed ON items (user_id, analyzed_at, id) WHERE analyzed_at IS NOT NULL;
```
Not synced: no `change_seq`, no `updated_at`; it advances no sequence. The partial index serves the review (`analyzed_at > ?`, an empty text before any review) and the latest analysis (D3). It does not exclude tombstones, which D3 counts. Both plans are asserted by a store test with `EXPLAIN QUERY PLAN` on the pinned driver (modernc.org/sqlite v1.63.0): a covering search for the latest analysis, a search on `(user_id=? AND analyzed_at>?)` for the review, neither with a scan nor a sort. A missing key means « no review yet ». No test checked the numbering of the migrations: the migration test of this change adds one.

*Alternative:* a column on `users`: simpler today, but `settings` is the documented model and the next settings would each need a migration.

### D2. The review date
Stored under key `last_review_at` in `TimeLayout`, read by one store helper inside the caller's transaction (`lastReviewAt(ctx, querier, userID) (*time.Time, error)`), written only by:

```go
// store
func (s *Store) UpdateLastReview(ctx context.Context, userID string,
	next func(current *time.Time, now time.Time) time.Time) (time.Time, error)
```
One `BEGIN IMMEDIATE` transaction: read, `next`, write when the result differs, answer the stored date, as read back from its stored form (a date that form cannot read back is an error and nothing is written: a second guard behind `Complete`). `now` is the store's clock read inside the transaction, as `UpdateReading` does. Two completions are thus serialised (T3). The rule is `review.NextReviewDate(current, now, until)`, a pure function: `until` in UTC, truncated to the millisecond, then `min(until, now)`, `now` truncated alike, then the later of that and `current`. Formatting comes last, so no out-of-range year is ever compared or stored as text.

`review.Service.Complete` refuses first (`*review.ValidationError`, → `400 about:blank`): the zero date once truncated to the millisecond (which is also what `{}` decodes to), and a year outside 1 to 9999 **after** conversion to UTC. Without it, `0000-01-01T00:00:00+23:59` is stored as `-0001-…`, which `parseTime` cannot read back: every review and every sync would answer `500`. `completeReview` enters `strictBody` and `nonNullMembers` (null decodes to the zero date without error).

*Alternative:* `400` for a date after the server's clock: a clock set back between the read and the completion would refuse a legitimate value.

### D3. Analysis dates strictly increase (B1)
In `writeAnalysis`, inside its transaction:

`analyzed_at = max(now, latest analyzed_at of the user + 1 ms, last_review_at + 1 ms)`

The latest date comes from `items` of that `user_id` (`ORDER BY analyzed_at DESC LIMIT 1`, tombstones included: an item seen, then deleted, still bounds what was seen), read before the update, so a reanalysis counts its own previous date. `updated_at` and the dates of new categories, types and tags keep `now`. A date comparison then orders like the commit order, which is what makes `reviewed_until` (a maximum over **listed** items) safe: a transaction not yet visible to the read will commit with a later date. The three loss cases become tests: same millisecond, clock set back before the completion, clock set back after it.

This does not challenge ADR-0035, which refuses dates for the sync because writes of one millisecond and clock jumps would be lost: the date here carries its own order. No ADR: one helper, reversible.

*Alternatives:* a separate `analyzed_seq` compared instead of the date: contradicts Q4 (the app completes with a date) and adds a synced column. `>=` instead of `>`: the last item seen would come back every morning. Refusing a date only equal: misses the clock set back.

### D4. Reading the review
```go
// store
type ReviewData struct {
	LastReviewAt         *time.Time
	Items                []Item // without fiche, capture note, annotations nor assets
	ProposedCategories   []SyncCategory
	ProposedContentTypes []SyncContentType
}
func (s *Store) ReadReview(ctx context.Context, userID string) (ReviewData, error)
```
One read-only transaction (deferred `begin`: modernc.org/sqlite v1.63.0 `tx.go:27`), so items, proposals, counts and the review date are one snapshot (M6). `review.Service.Read` computes `reviewed_until` from it.

- Items: the columns of `itemColumns` with `NULL` in place of `user_note`, `annotations` and `fiche_json` (a constant of its own, a test keeps the two in step: a query built at start-up is what gosec refuses as a concatenation), so that `scanItem` and `itemSummaryFromStore` are reused and no fiche is loaded (T5). Tags by `bulkTags` per `bulkChunk` (100 ids), split out of `loadAssetsAndTags`; assets are not read.
- No `LIMIT`: at most 200 items a night (RG-32), some hundreds of bytes each; a month without review is of the order of 6,000 items and a few MB. Measured at 2,000 items (`BenchmarkReview` in `httpapi`, fiches of about 6 KB, notes, five tags; Apple M4 Max, Go 1.27.3, 3 December 2026, machine under load, so an upper bound): 83 ms per request, a response of 1.0 MB (508 bytes an item), a peak heap of 13 MB over the idle state, 22 MB allocated per request. The NAS is slower and was not measured. The V1 review is complete by decision (Q1 to Q6).
- Proposals: ids of live `proposed` rows `ORDER BY id`, then `syncCategories` (filtered by `user_id`) and `syncContentTypes` (shared, ADR-0022, the user's counts): a proposal reads exactly as in the sync.

### D5. `internal/review`, not `library`
`library` « n'écrit jamais » (conventions-backend), and `review` is the package that document already announces. It declares the two-method store interface it needs. Depguard rule `review-knows-no-http`: no `net/http`, `internal/httpapi`, `internal/assetfs`, nor `internal/analysis` (no path to the AI, RG-12). `library.Sync` only copies `LastReviewAt` from the store's page.

### D6. The display colour moves to the store's row
`func (c SyncCategory) DisplayColor() string` and `store.DefaultCategoryColor` replace `library.displayColor`, `library.DefaultCategoryColor` and the wrapper `library.SyncCategory`; `SyncResult.Categories` becomes `[]store.SyncCategory`. Callers: `library/sync.go`, `httpapi/sync.go`, and two tests (git grep). The mappings `categoryFromStore` and `contentTypeFromStore` are taken out of `syncPageOf` in `httpapi`, for the sync, the review and, next, `manage-categories`.

*Why:* every reader of a category (library, review, the next change) depends on the store and none on another domain; the colour only derives from columns of the row. *Alternatives:* exporting it from `library` (a domain importing a domain); a leaf package for one function. The types keep their `Sync` prefix here; `manage-categories` may rename them with its own writes.

### D7. `last_review_at` in the sync
Read by `ReadSync` in the page's transaction, after its first statement (the bound and the purge horizon stay first). Filtered by `user_id`. Not an entry: neither `limit` nor the bound see it, and `UpdateLastReview` draws no `change_seq`. A page may thus carry a review date later than the bound: right, since it means seen.

Required in the contract. `nullable.Nullable` left unset marshals the **zero value**, not null (`nullable@v1.2.0/nullable.go:98-108`): `syncPageOf` sets it explicitly in the same commit as the generated member. The app's `isSyncPage` does not check it, so a server without it (RG-99, a fixed version) still syncs.

### D8. Vocabulary
Two entries for the glossary (`domain-modeling`), French names to use in docs: **Date de revue** (`last_review_at`), the date up to which the user has seen the analysed items; **Borne de la revue** (`reviewed_until`), the date a review answers to be completed with. `ReviewDoneRequest` follows `CaptureRequest`; `ReviewDone` stays the answer.

### D9. Guarantees on the paths touched
- **`user_id`** (RG-90): `settings`, items, tags, categories, counts and the latest analysis all filter by it; content types are the documented exception. Scenarios with a second user in the three deltas.
- **Private items** (RG-12): nothing is sent; depguard (D5) and the scenario « The review sends nothing to the AI ».
- **Budget** (RG-81): not on these paths. `writeAnalysis` runs after the send; its guard is untouched.
- **Logs**: errors name the user's key or an item id only; never a title nor the body.

## Risks / Trade-offs

- [A clock far ahead for a while: dates analysed then are in the future, and D3 keeps the following ones after them; a completion is bounded by the corrected clock, so these items come back at every review until the time catches up] → visible, never lost; a repair by hand is documented as out of scope. The reverse choice loses items silently.
- [`analyzed_at` may be some milliseconds ahead of the clock, and of `updated_at`] → no reader compares them; a whole batch of 200 is at most 0.2 s.
- [A client sends its own clock: items analysed between the read and the completion are marked seen] → the contract forbids it, the backlog note for E5-06 repeats it.
- [A value from a copy filled by a multi-page sync: an item analysed earlier may not have arrived] → contract, non-goal, backlog note for E5-09 (keep a `getReview` value).
- [Existing tests that analyse several items under a still clock expect equal dates] → run in 2.3; adapt only those whose expectation is the date itself.
- [One more read per sync page] → a primary key lookup.

## Migration Plan

Applied at start-up; creates a table and an index on an existing table of a few thousand rows. Rollback: an older binary opens the database and ignores both (goose v3.29.0 lists nothing above its own versions, test in `migrations_calls_test.go`); otherwise restore the pre-update backup (RG-98). Server before app: the deployed app ignores the new member, and no app version calls the review yet.
