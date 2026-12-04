# Proposal

## Why

The AI proposes content types (RG-57) and creates tags (RG-58) every night, and the user can do nothing with them: the six type and tag routes answer `501`. The review shows proposed types that cannot be accepted, renamed nor merged (RG-72), and duplicate tags (`golang`, `go`) cannot be reunited (RG-74). Backlog E4-08, right after E4-07 (decided with Ghislain on 3 December 2026).

## What Changes

Framing decided with Ghislain on 4 December 2026: Q1 to Q5 on the recommended option; after the adversarial pass (B1 to B3, T1 to T10, M1 to M9), Q6 (a type merge queues nothing: the reformatting of generic fiches becomes story E3-10, after the eval set E3-09, since it changes the prompt), Q7 (a former tag name never carries a name the AI was never sent) and Q8 (first analyses before reanalyses, moved to E3-10 with the queueing). The rules are written in `docs/metier.md` (RG-57, RG-72, RG-74) and E3-10 in `docs/backlog.md`.

**Content types**
- **`GET /api/content-types`**: every live type, active and proposed, by id, with the caller's `item_count` (live items, private ones included), as the sync answers it.
- **`PATCH /api/content-types/{type_key}`**: `name` and/or `status: active`, all or nothing. Any type can be renamed, active or proposed: only its displayed name changes, never its key (Q5). A real change of name (trimmed, compared with the stored name trimmed) or `status: active` accepts a proposed type. The name, trimmed (RG-09), has 1 to 40 characters on one line; a name another live type has, normalised as RG-54 does, answers `409 name-taken`, checked only on a real change, so that `{name: <current name>, status: active}` never answers `409` (T9). A body that changes nothing writes nothing. Uniqueness is checked in Go, with no index: the AI may still propose a type of the same name under another key, as today (T7).
- **`POST /api/content-types/{type_key}/merge`** with `target_key`, in one transaction (RG-72):
  - refusals in this order (T9): a body outside the contract `400 about:blank`; an unknown or purged key `404`; a replay (below); into itself `400 invalid-merge-target`; into an unknown or deleted key `400 unknown-content-type`; a source that is not proposed `409 type-not-proposed`;
  - every live item of the type moves to the target, private ones included, with its fiche, status, pin, annotations, reading status and manual corrections unchanged; a type corrected by hand stays locked, on the target (RG-61). **No item is queued** (Q6): its generic fiche stays until a reanalysis asked by hand (RG-63), then E3-10;
  - the target, active or proposed, keeps its name and status; the merged type becomes a tombstone that keeps its key, `has_template` and where it went (`merged_into_id`), its name and reason cleared (T8);
  - sent again once done (the answer was lost): `200` with the final target and nothing written, only when the requested target ends where the source ends; otherwise `404` (T8, as T11 of `manage-categories`).
- **Types are shared** (ADR-0022): accepting, renaming or merging acts for every user, a V1 limit accepted by Ghislain (Q1). A merge moves the items of each user with queries that each filter by `user_id` (RG-90); listing the users that hold items of the type is a declared maintenance exception (T6).
- **An answer of the AI that names a merged type's key**, chosen or proposed again, batch or immediate, is filed under the final target of its merges with its `generic` fiche, without an attempt counted and without being queued, as long as the tombstone row exists (Q3, RG-57, T1). It never loops and never pays twice. Once the tombstone is purged, the key is free for a new proposal.

**Tags**
- **`GET /api/tags`**: every live tag of the user, including those no item carries, by name, with `item_count` (live items, private ones included).
- **`PATCH /api/tags/{tag_id}`**: the name is normalised (RG-58); an invalid one answers `400 invalid-tag`, one another live tag of the user has `409 name-taken` (RG-74); the same normalised name writes nothing.
- **`POST /api/tags/{tag_id}/merge`** with `target_id`: every live item carrying the tag, private ones included, carries the target instead, once (an item that carried both keeps one), and the tag is deleted, in one transaction. Into itself: `400 invalid-merge-target`; into an unknown, deleted or another user's tag: `400 unknown-tag` (new problem type). Sent again once done: `200` with the final target only when the requested target ends where the source ends, otherwise `404`. Manual corrections, pins and analysis dates do not change; no item is queued. An item never ends with more tags than before (RG-58).
- **Former names** (Q4, Q7): an answer of the AI carrying the former name of a merged or renamed tag gets the current tag, for 30 days, unless a live tag has that name (it is reused, RG-58) or the current tag is carried by no live non-private item (the name is then resolved as today, RG-12, RG-52). One former name per user and name, the last one wins; it is dropped as soon as a live tag takes that name (T3). A tag typed by hand never follows a former name (T5). The minimum of 2 distinct tags of an answer is counted before former names are followed, so an answer `["go", "golang"]` whose names lead to one tag is valid and the item gets that one tag (T4). The `<tags>` block of the référentiel is unchanged (RG-52).

**Sync** (ADR-0035): a type accepted, renamed or merged, a tag renamed or merged, and every item a merge moves are written with a new modification sequence; a merged type or tag leaves a tombstone after the rows that left it. A rename of a tag writes no item (an item carries tag ids). An `item_count` change writes nothing. A full sync running across a merge gets the moved rows at the next sync, as for categories (M5).

## Capabilities

### New Capabilities
- `content-type-management`: listing, accepting, renaming and merging content types.
- `tag-management`: listing, renaming and merging tags, and the former names of tags.

### Modified Capabilities
- `classification`: a proposed type whose key is a merged type's; a tag of an answer whose name is a former name.
- `item-analysis`: an answer that chooses a merged type is filed under its final target (validation order).
- `offline-sync`: rows and tombstones written by a change of types and tags, and their order.
- `item-deletion`: the tombstone of a type or tag that another one was merged into outlives it; former names are purged after 30 days, before the tags.
- `api-conventions`: the example of a route not implemented yet.

## Impact

- **Story**: E4-08. **Follow-up**: E3-10 (reanalysis that reformats, prompt v4), after E3-09.
- **Rules**: RG-09, RG-12, RG-35, RG-52, RG-54, RG-56 to RG-58, RG-60, RG-61, RG-63, RG-70, RG-72 to RG-74, RG-79, RG-90. **ADR**: ADR-0009, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0035.
- **Business rules written in `docs/metier.md`** (decided with Ghislain on 4 December 2026): RG-57 (a merged type's key), RG-72 (a type merge moves without queueing, renaming and naming a type, shared types), RG-74 (tags renamed and merged, former names and their limits).
- **AI cost**: none. No path of this change calls the AI nor queues an item; Q3 keeps an answer naming a merged type from counting an attempt.
- **Private items**: no new path to the AI; a former tag name never leads to a tag carried only by private items (Q7), and a test proves it.
- **Persisted data**: migration `00013_types_and_tags.sql`: `content_types.merged_into_id`, `tags.merged_into_id`, table `tag_former_names` (design). A merge cannot be undone but by restoring a backup (RG-98). A type merge writes other users' items (Q1).
- **API contract**: the six operations (codes, order of refusals, lengths, replay), `409 name-taken` and `400 unknown-content-type` on the type operations, new problem `unknown-tag`, `name-taken` citing types (M1). `info.version` 0.7.0.
- **Prompt or fiche schemas**: none; no eval. `docs/prompt/README.md` (validation step 7) is updated.
- **Code**: `internal/classification` (types and tags), `internal/store` (type and tag writes, merges, analysis write, tag resolution for the AI apart from manual edits, purge, sync), `internal/httpapi` (six handlers, stubs removed), `cmd/hippo`; `docs/dev/conventions-backend.md` (the maintenance exception).
- **App**: the generated client only.

User QA: no.

## Non-goals

- Queueing or reformatting the generic fiches of a merged type (E3-10, after E3-09).
- Giving the AI the type to keep at a reanalysis (E3-10).
- First analyses before reanalyses in the queue (E3-10).
- A dedicated template for an accepted type (`/new-content-type`).
- Deleting a type or a tag by hand; merging an active type; undoing a merge.
- Per-user content types (would need a new ADR).
- Following a former tag name for a tag typed by hand, or a merged type chosen by hand (`PATCH` of an item answers `unknown-content-type` for it, M4).
- Keeping the AI from proposing again, after 30 days, a key or a name merged earlier.
- The app screens for types and tags (E5).
