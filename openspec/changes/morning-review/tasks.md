# Tasks

Before starting: `graphify check-update .`; read RG-12 to RG-14, RG-35, RG-36, RG-57, RG-59, RG-62, RG-70 to RG-73, RG-90, RG-97, RG-98 and ADR-0017, 0018, 0022, 0035, then proposal.md and design.md (D1 to D9). Every scenario of the deltas gets one sub-test named after its title. No mock of SQLite. Dates come from the fixture's clock.

Within each group: tests first, see them fail, then implement, then the group's docs (doc-keeper).

## 1. Contract

- [ ] 1.1 `api/openapi.yaml` (design « Contract »): `info.version` 0.5.0, `getReview`, `completeReview`, `syncChanges`, `Review.reviewed_until`, `ReviewDoneRequest`, `ReviewDone`, `SyncPage.last_review_at`, the pagination exception in `info.description`. Run `make generate`. In the same commit: `syncPageOf` sets `last_review_at` to null explicitly (D7), the `requestBodies` case of `completeReview` in `operations_test.go`, and `last_review_at: null` in `page()` of `app/src/features/offline/__fixtures__/builders.ts` (one line, nothing in `isSyncPage`). Verify `make lint-api`, `make check-generated`, `make test-backend`, the app's typecheck and tests.

## 2. Migration, review date and analysis date

- [ ] 2.1 `00011_review.sql` (D1) with its header. Migration test: a version-10 base with items, migrated: `settings` exists, empty and `STRICT`, with its key and foreign key; items unchanged; the numbering test (no gap) passes. Verify `go test -race ./internal/store/ -run Migration`.
- [ ] 2.2 Store tests then `settings.go`: `lastReviewAt`, `UpdateLastReview` (D2: absent, written, unchanged value writes nothing, filtered by `user_id`, no sequence drawn, two concurrent calls). Verify with `-race`.
- [ ] 2.3 Tests of the six scenarios of `specs/item-analysis` (store and pass, batch and immediate), then the strictly increasing date in `writeAnalysis` (D3). Run the whole backend suite; adapt only tests whose expectation is the equality of two dates under a still clock, and list them in the PR. `EXPLAIN QUERY PLAN` test of the latest-analysis query. Verify `make test-backend`.
- [ ] 2.4 Docs: `docs/spec-v1.md` (« Autres tables » `settings` with key, value and the index; « Écriture d'une réponse valide », `analyzed_at`), conventions-backend « Stockage SQLite » (analysis date strictly increasing per user, its only writer; `settings` not synced), glossary « Date de revue » (D8). Verify `make check-docs`.

## 3. Category and content type reads shared

- [ ] 3.1 Add `store.SyncCategory.DisplayColor` and `store.DefaultCategoryColor`, move the unit cases; migrate `library/sync.go`, `httpapi/sync.go` and the two tests; remove the `library` versions (D6). No behaviour change. Verify `make test-backend`.
- [ ] 3.2 Take `categoryFromStore` and `contentTypeFromStore` out of `syncPageOf`. Verify `make test-backend` and the sync tests unchanged.

## 4. Reading the review

- [ ] 4.1 Store tests then `store.ReadReview` (D4): order and ties by id, no date / a date, deleted and never analysed left out, fiche, note, annotations and assets not read, tags over 100 items, live proposals in creation order, other user, `EXPLAIN QUERY PLAN` of the items query. Verify with `-race`.
- [ ] 4.2 `internal/review` `Service.Read` and its unit tests of `reviewed_until` (listed, only a review date, neither); depguard rule `review-knows-no-http` (D5). Verify `make lint-backend`.
- [ ] 4.3 HTTP tests of every scenario of `specs/review` requirements « The review lists the items analysed since the last review », « A private item with a result is reviewed like the others » (the completing half of « sends nothing » in 5.2), « The review lists every proposal », « The review answers the date to complete it with »; then handler `GetReview`, stub removed, `getReview` in `implementedOperations`, wiring in `httpapi.Options`, the fixture and `cmd/hippo`. Where a scenario needs a completed review, use `store.UpdateLastReview`. Verify they pass.
- [ ] 4.4 Measure a review of 2,000 items (time, response size, peak heap) with a Go benchmark; write the figures in design D4. Verify the benchmark runs in `go test -bench`.
- [ ] 4.5 Docs: `docs/spec-v1.md` « API » (a « Revue » section: what is listed, why unpaginated, one snapshot), conventions-backend « Organisation » and « Dépendances entre couches » (`review`, its depguard rule), glossary « Borne de la revue ». Verify `make check-docs`.

## 5. Completing the review

- [ ] 5.1 Unit tests of `review.NextReviewDate` (offset, truncation, older, equal, future, clock set back, first review) and of `Service.Complete` (zero date, years out of 1 to 9999 in UTC), then implement (D2).
- [ ] 5.2 HTTP tests of every scenario of `specs/review` requirements « Completing the review records the date seen », « The review date never goes back nor passes the server's clock », « A completion outside the contract is refused », « The review needs the token and logs no content », and « The review sends nothing to the AI »; the three clock scenarios of the first one run through a real analysis over the fake `Analyzer`. Then handler `CompleteReview`, `strictBody` and `nonNullMembers` entries, stub removed, `completeReview` in `implementedOperations` and out of `requestBodies`. Verify they pass with `-race`. (The sync half of « A date before year 1 in UTC is refused » passes once 6.1 is done.)
- [ ] 5.3 Docs: `docs/spec-v1.md` « Revue » (completion: stored date, bounds, order UTC, truncation, clock, format). Verify `make check-docs`.

## 6. The review date in the sync

- [ ] 6.1 Store test (`ReadSync` reads the date in the page's snapshot, its own user's) and HTTP tests of the six scenarios of `specs/offline-sync`; then `ReadSync`, `library.SyncResult`, `syncPageOf` (D7). Verify they pass, and the app's tests unchanged.
- [ ] 6.2 Docs: `docs/spec-v1.md` « Lecture, recherche et synchronisation » (`last_review_at`: last page, replaced never maximised, compared as instants) and, in `docs/backlog.md`, E5-06 (complete with a `getReview` value, never the phone's clock; the copy only shows the block; « Terminer » when only proposals is its choice; absent `last_review_at` tolerated; `analyzed_ms` derived from the rows already in the copy; sync again after a completion) and E5-09 (offline completion replays a kept `getReview` value, never one computed from the copy). Verify `make check-docs`.

## 7. Integration

- [ ] 7.1 `make check` green; `code-reviewer` on the uncommitted diff, no 🛑 nor 🔴 left; `/opsx:verify`.
- [ ] 7.2 `/dod-check` passes (make check green, definition of done in `docs/dev/workflow.md`).
