# Proposal

## Why

The app shows items, but nothing of how they are filed: the user cannot see the category tree, the content types or the tags, and cannot fix what the AI proposed (RG-56: only the user changes what exists). The backend has served every management route since `manage-categories` and `manage-types-and-tags`; the Explorer tab is the next story (E5-07), and its gestures are what the review (E5-06) needs next.

## What Changes

- A third native tab, **Explorer**, after Aujourd'hui and Bibliothèque (decided with Ghislain on 2026-12-03: the tab appears with its content). It reads the local copy only: the category tree (roots and subcategories by name, with the count of items computed by the copy, a « Proposée » badge on proposals), the content types with their counts and a « Proposé » badge, and a tag cloud (three sizes by count; tags carried by no item are not shown). Touching a row opens the library filtered on it, through `openLibrary`. Mockups C1 and C2 (validated 2026-12-03), E to H (`explore-mockups.html`, 2026-12-07).
- **Management gestures**, behind a long press that opens the native iOS context menu (VoiceOver offers the same gestures as actions), each written online to the server, then followed by a sync:
  - category: create (root or subcategory), edit in one sheet (name, description, place, colour; only the changed members are sent), accept a proposal, merge into another category, delete an empty one;
  - content type: rename, accept a proposal, merge a proposal into another type;
  - tag: rename (the name the server kept is the one shown), merge into another tag.
- **Confirmation** before every merge and every deletion, which cannot be undone (RG-98); the create and edit sheet says that the name and description are read by the AI (RG-52).
- **Errors**: without network, a gesture is refused with « Pas de réseau », nothing is queued; a refused name says why and points to merging (RG-74); a merge whose answer was lost can be sent again as is (the server answers the target without writing).
- **Colours**: eight provisional swatches from one constant, to be replaced by the category palette (backend change of track C) once Ghislain chooses it; a subcategory can take its root's colour (RG-59).
- The gestures live in one feature module, `features/classification/`, built to be reused by the review screen (E5-06).

## Capabilities

### New Capabilities

- `explore`: the Explorer tab — what it shows from the local copy (tree, counts, proposals, types, tag cloud), how a row opens the library, where the management gestures are reached.
- `classification-actions`: the app-side management gestures on categories, content types and tags — forms, confirmations, online-only writes, sync after a write, a lost answer sent again, refusals shown to the user. Reused by the review (E5-06).

### Modified Capabilities

- `app-shell`: the tab bar holds Aujourd'hui, Bibliothèque and Explorer.

## Impact

- **Story**: E5-07 (Explorer), with the constraints inherited from E4-07 and E4-08 in `docs/backlog.md`.
- **Rules and ADRs**: RG-50, RG-51, RG-52, RG-53, RG-56, RG-57, RG-58, RG-59, RG-72, RG-73, RG-74, RG-97, RG-98; ADR-0009 (the AI proposes, the user decides), ADR-0018 (offline reading, online writes here), ADR-0022 (content types shared by every user), ADR-0035 (ids and sync).
- **Code**: `app/` only — a new route `(tabs)/(explore)`, `features/explore/`, `features/classification/`; the first writes of the app through `src/api/client.ts` (TanStack Query mutations). No change in `backend/`.
- **AI cost**: none (no analysis is queued by any gesture; merging a type keeps generic fiches until a reanalysis asked by hand, RG-63, RG-72).
- **Private items**: none sent anywhere; counts include private items, as the copy holds them (RG-11).
- **Persisted data**: none on the phone (no migration of the local copy); on the server, through existing routes only.
- **API contract**: none (contract 0.6.x already has every route).
- **Prompt and fiche schemas**: none.
- **Dependencies**: none (native context menu from `expo-router`'s `Link.Menu`, alerts from React Native).
- **User QA**: yes — grouped later with the other app changes; merge on green CI and a clean review (decided by Ghislain).

## Non-goals

- Offline management writes (no queue); the offline write queue of the fiche (E5-04, track A) is not used.
- The final category palette and any colour picker beyond the swatches.
- Creating or deleting a tag or a content type (no route; a tag no item carries simply stops showing).
- The review screen and its block in Aujourd'hui (E5-06, next change).
- Reordering categories, a third level (RG-51), counts from the server (the copy computes them, ADR-0035).
