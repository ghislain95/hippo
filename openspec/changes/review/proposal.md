# Proposal

## Why

Every night the AI files items and proposes categories and types, but the app gives no place to go over them: the user can only find a proposal by chance in Explorer. The backend has served the review since `morning-review` (`GET /api/review`, `POST /api/review/done`, `last_review_at` in every sync page), and `explore` has just built the gestures (accept, rename, merge) the review needs. This is story E5-06.

## What Changes

- **« Revue de la nuit » block in Aujourd'hui**, first, above « Reprendre la lecture » (mockup R1). It is read from the local copy only: it shows when at least one item was analysed after the last review date (or any analysed item before a first review), and counts those items and the live proposals (« 6 éléments rangés · 1 catégorie et 1 type proposés »). Without such an item it is not shown, even if proposals remain (decided with Ghislain on 2026-12-07, Q1-A; RG-73, RG-100). It stays visible offline.
- **The local copy keeps what the block needs**: the analysis date of each item (`analyzed_ms`, deduced from the item JSON already stored, without a full sync) and the `last_review_at` of the last sync page applied (replaced, never maximised; compared as an instant; absent tolerated for an older server). This is migration 2 of the copy (`PRAGMA user_version` 2), reserved for this change with the Fiche session.
- **Review screen**, opened from the block (mockups R2, R3, S1, S2, T1 to T3), online only (Q2-A): it reads `GET /api/review` and shows first the proposals (categories and types, with their reason and three buttons: Accepter, Renommer, Fusionner), then the items filed since the last review, latest first, with their category, type and tags, a proposed category or type carrying its badge. A touch opens the item; « Corriger… » arrives later with the Fiche's sheets (Q3-A, label decided 2026-12-07).
- **One-gesture proposals**: Accepter writes at once; Renommer opens a native prompt whose new name accepts the proposal (RG-72); Fusionner opens the target sheet of Explorer and its confirmation (RG-98). They reuse `features/classification` (online only, one write at a time, sync after each attempt). A treated proposal stays in place, in green, with what was done (« ✓ Acceptée », « Guide vidéo → Tuto »), until the end of the review (Q5-A).
- **Terminer la revue**, always offered, at the top and at the bottom of the list, without confirmation (Q4-A): it sends the `reviewed_until` answered by the `GET /api/review` the screen shows, never the phone's clock nor a value computed from the copy (RG-71); then it syncs and goes back to Aujourd'hui, where the block disappears once the sync brings the new `last_review_at`. A completion whose answer was lost can be sent again: an earlier or equal date changes nothing.
- **States**: without network the screen says « Pas de réseau » with « Réessayer » (T2); with nothing new it says « Rien de neuf » and still offers « Terminer » (T3).

## Capabilities

### New Capabilities

- `review-screen`: the app's review — the screen reached from Aujourd'hui, what it shows from `GET /api/review`, the one-gesture handling of proposals, and completing the review with the answered `reviewed_until`.

### Modified Capabilities

- `today`: Aujourd'hui gains the « Revue de la nuit » block, first, shown only when an item was analysed since the last review.
- `offline-cache`: the copy keeps each item's analysis date and the last review date of the last page, through a migration that needs no full sync.

## Impact

- **Story**: E5-06, with the constraints inherited from E4-06, E4-07, E4-08 and E5-07 in `docs/backlog.md`.
- **Rules and ADRs**: RG-70, RG-71, RG-72, RG-73, RG-74, RG-97, RG-98, RG-100; ADR-0009, ADR-0018, ADR-0022, ADR-0035.
- **Code**: `app/` only — `features/review/`, a route for the review screen in the Aujourd'hui stack, the block in `features/today/`, the copy schema and sync apply in `features/offline/`; reuse of `features/classification/`. No change in `backend/` nor in the contract.
- **AI cost**: none (accepting, renaming, merging or completing queue nothing; RG-72).
- **Private items**: none sent anywhere; a private item that kept its result is listed like the others (RG-70, RG-13).
- **Persisted data**: on the phone, migration 2 of the local copy (two columns or values, filled from rows already there); on the server, through existing routes only.
- **API contract**: none (contract already has `getReview`, `completeReview`, `SyncPage.last_review_at`).
- **Prompt and fiche schemas**: none.
- **Dependencies**: none.
- **User QA**: yes — grouped later with the other app changes; merge on green CI and a clean review (decided by Ghislain).

## Non-goals

- « Corriger… » an item (category, type, tags) from the review: it comes with the Fiche's sheets (E5-04) once they are on `main`.
- Reviewing offline, or replaying a completion queued offline (E5-09, the Fiche's offline queue).
- A notification or a digest of the review (V2).
- Changing what the server lists in a review or how it records the date (RG-70, RG-71 unchanged).
