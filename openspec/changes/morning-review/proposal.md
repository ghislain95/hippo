# Proposal

## Why

Every night the AI files what was captured, and the user has no way to go over it: `GET /api/review` and `POST /api/review/done` answer `501` (backlog E4-06). The app opens on « Aujourd'hui » (decided by Ghislain on 3 December 2026), whose « Revue de la nuit » block waits for this review. The app reads mostly its local copy (ADR-0018), so it also needs the date of the last review offline.

## What Changes

Framing decided with Ghislain on 3 December 2026 (Q1 to Q6, all recommendations accepted), then hardened by the adversarial pass of the same day (B1 to B4, T1 to T9, M1 to M7).

- **`GET /api/review`** answers, for the user, read in one snapshot:
  - the live items whose `analyzed_at` is later than the last review, newest analysis first (`analyzed_at`, then `id`, descending), whatever their current processing status, without pagination (RG-70, T5). A reanalysis, at night or immediate, brings an item back (Q3). An item checked Privé after its analysis or during it, which kept its result (RG-13, RG-14), is listed; an item never analysed or deleted is not. An item whose reanalysis failed is listed here and stays in À trier (RG-35);
  - before any review, every analysed item (Q2);
  - every `proposed`, non-deleted category of the user, and every `proposed`, non-deleted content type (shared by every user, ADR-0022), with the user's `item_count`, whatever their date (RG-70, RG-73);
  - `last_review_at`, null before any review;
  - `reviewed_until` (new): the greater of the greatest `analyzed_at` listed and `last_review_at`, null only when both are missing. It is the value to send back to complete this review.
- **`POST /api/review/done`** takes a JSON body, required: `reviewed_until`, the date up to which the user has seen the analysed items (Q4), always a value answered by `GET /api/review`, never the phone's clock. It records it as `last_review_at` and answers the **stored** date. An item analysed while the user was reviewing has a later `analyzed_at`, so it comes back at the next review. The recorded date never goes back (an older value, or the same one sent again, changes nothing) and is never later than the server's clock when it is recorded (a later value is recorded as the server's time). Completing a review changes no item and no proposal (RG-71, RG-73). A date outside years 1 to 9999 in UTC, the zero date, a missing or null member, or a body outside the contract answers `400 about:blank` and records nothing (B2, B3).
- **Analysis dates strictly increase** (B1): `analyzed_at` of an item is later than that of every item of the user written before, and later than the last review, even within one millisecond or when the server's clock goes back. A date comparison then misses no item.
- **`GET /api/sync`**: every page carries `last_review_at` (null before any review), read in the snapshot of the page, so that the app computes the block from its copy, offline (Q5). The app keeps the value of the last page. It advances no modification sequence.
- **Out of this change** (Q6): accepting, renaming and merging content types stay in E4-08; categories come with the next change, `manage-categories` (E4-07).

## Capabilities

### New Capabilities
- `review`: what the review shows, and how completing it records the date the user has reviewed up to (RG-70, RG-71, RG-73).

### Modified Capabilities
- `offline-sync`: every page carries the date of the last review.
- `item-analysis`: the analysis dates of a user strictly increase.

## Impact

- **Story**: E4-06.
- **Rules**: RG-12, RG-13, RG-14, RG-35, RG-36, RG-57, RG-59, RG-62, RG-70, RG-71, RG-73, RG-90, RG-97, RG-98. **ADR**: ADR-0004, ADR-0009, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0033, ADR-0035.
- **Business rules written in `docs/metier.md`** (decided with Ghislain on 3 December 2026): RG-70 made precise (first review, reanalysis, private and deleted items); RG-71 made precise (the date recorded is the one up to which the items were seen; it never goes back, as a rule of the server's writes).
- **AI cost**: none. No path of this change calls the AI.
- **Private items**: no new path to the AI. The review is read by the user only.
- **Persisted data**: migration `00011_review.sql` creates `settings` (key-value per user, already described by `docs/spec-v1.md`), holding `last_review_at`, and an index on the analysis dates of `items`. Nothing existing is rewritten; from this change on, `analyzed_at` may be ahead of the clock: by a few milliseconds usually, by the size of the set-back when the clock goes back.
- **Backups** (RG-98): `settings` is in the database, hence in the backups. Restoring one puts back its review date; the app replaces its value by the server's.
- **API contract**: `getReview`, `completeReview` (request body, `400`) and `syncChanges`; schemas `Review` (`reviewed_until`), `ReviewDoneRequest` (new), `ReviewDone` (description), `SyncPage` (`last_review_at`, required). `info.version` 0.5.0. An app already deployed ignores the new member.
- **Prompt or fiche schemas**: none.
- **Code**: `internal/store` (settings, review reads, analysis date, category colour), new `internal/review`, `internal/library` (sync page), `internal/httpapi` (two handlers, two stubs removed, strict body registry), `cmd/hippo` (wiring), `.golangci.yml` (depguard).
- **App**: the generated client, and one line in `app/src/features/offline/__fixtures__/builders.ts`. No screen (E5-06), nothing in `isSyncPage`.

User QA: no (no app screen changes).

## Non-goals

- The app's « Revue de la nuit » block and review screen (E5-06), the analysis date column of its local copy, and completing a review offline (E5-09). Whether « Terminer » shows when a review holds only proposals is a screen choice of E5-06.
- Computing the value to complete a review from the local copy: the copy only serves to show the block (T1; a copy filled by a multi-page sync may lack an item analysed earlier than another it holds).
- Managing categories (E4-07) and content types (E4-08).
- Pagination of the review, `analyzed_at` in `ItemSummary` (the app holds the complete `Item` in its copy), and a review of items in failure (they are in À trier, RG-35).
- Reviewing item by item: the review is completed as a whole (RG-71).
- Repairing dates written while the server's clock was far ahead (design, Risks).
