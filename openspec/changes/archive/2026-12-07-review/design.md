# Design

See proposal.md for the decisions taken with Ghislain on 2026-12-07 (Q1 to Q5, all A; « Corriger… » deferred) and the validated mockups (R1 to T3 in `review-mockups.html`, S2 and S3 out of scope; G1 to G4 in `explore-mockups.html` for the merge); the specs give the observable behaviour. The adversarial pass of 2026-12-07 is folded into the decisions and listed at the end.

## Context

- The backend serves the review since `morning-review` (contract 0.7.1): `getReview` answers `items` (`ItemSummary`, ids only for category, type and tags), `proposed_categories` (`Category`), `proposed_content_types` (`ContentType`), `last_review_at` and `reviewed_until`, in one response; `completeReview` takes `{reviewed_until}` (non-null `date-time`, `additionalProperties: false`) and answers the stored `last_review_at`; an earlier or equal date changes nothing. Every `SyncPage` carries `last_review_at` (required, nullable), « replaced, never maximised; compare instants, never texts ». The server writes every date with milliseconds (`backend/internal/store/store.go:28`, `TimeLayout = "2006-01-02T15:04:05.000Z"`); RFC 3339 readers may still meet `.1` for `.100` (contract).
- The copy (`features/offline/`) is at `SCHEMA_VERSION` 1 (`schema.ts`): `MIGRATIONS[0]` calls `dataTables('live')` and `createIndexes`, and the same two functions create the next copy of a full sync (`createNextCopy`) and index it at the replacement (`replaceCopy`). An interrupted full sync leaves `next_*` tables and a `next_cursor` that the next opening keeps (offline-cache « A full sync cut before its end resumes where it stopped »). Items keep their full `Item` JSON in `items.item`, so `analyzed_at` is already on the phone. `sync_state` is a one-row table (`fingerprint`, `sync_token`, `next_cursor`, `last_success_ms`).
- The engine notifies the screens (`onApplied`) only after an incremental page that holds rows or at the replacement of a full sync (`sync.ts`, `if (full ? last : rowsOf(page) > 0)`): an empty page with a new `last_review_at` would notify nothing.
- `features/classification/` (change `explore`) has the writes (`useClassificationWrites`: one mutation per route under `['classification']`, `networkMode: 'always'`, `retry: 0`, 15 s bound, `busy` while another write waits, a sync after each attempt), the outcomes and their alerts (`problems.ts`), the native dialogs (`dialogs.ts`: `askName` has a fixed « Renommer » button), the merge sheet route `merge/[kind]/[id]` (`MergeTargetSheet`, which reads the source from the copy, confirms, sends, retries a lost answer, closes on `done` or `gone`), and `useCloseSheet` (go back only while the screen is mounted and focused). None of them tells a screen underneath that a merge succeeded.
- Library versions read in `app/node_modules` (`app/package.json`): expo-router 58.0.34, react-native 0.88.1, @tanstack/react-query and query-core 5.108.4, expo-sqlite 58.0.18 bundling SQLite 3.53.3 (`node_modules/expo-sqlite/vendor/sqlite3/sqlite3.h:149`); jest's `node:sqlite` is Node 22.17's SQLite 3.50.0 (checked 2026-12-07). Both have `json_extract`, `ALTER TABLE … ADD COLUMN` and `DROP COLUMN` (3.35+, https://www.sqlite.org/lang_altertable.html).
- `graphify affected` (2026-12-07): `createNextCopy` reaches the sync engine and its tests only; `entriesOf` the library, Aujourd'hui and their queries; `askName` and `MergeTargetSheet` the classification feature and the merge route; `useToday` Aujourd'hui only. Everything stays in `app/`.
- The Fiche session (track A) reserves `CategorySheet.tsx`, `ContentTypeSheet.tsx`, `TagsSheet.tsx`, `index.ts` in `features/classification/` and adds no copy migration (its queue is a separate SQLite file): migration 2 is this change's.

## Goals / Non-Goals

Goals: the specs. Non-goals: the proposal's (« Corriger… », offline review, completion queue, notification); no optimistic display of the copy (the copy stays the source of what the cards show); no change of `backend/`, `api/openapi.yaml` or generated code.

## Decisions

### D1. Files

| Where | What |
| --- | --- |
| `src/app/(tabs)/(today)/review.tsx` | thin route to `ReviewScreen` (URL `/review`, Aujourd'hui tab only) |
| `src/app/(tabs)/(today,library)/_layout.tsx` | `Stack.Screen name="review"` for the `(today)` segment, title « Revue de la nuit » (large title) |
| `src/features/review/` | `ReviewScreen.tsx` (D6), `useReview.ts` (D7), `useReviewEntries.ts` (D8), `useProposalGestures.ts` (D9), `useCompleteReview.ts` (D11), `ProposalCard.tsx`, `ReviewItemRow.tsx`, `treated.ts` (pure, D10), `proposalRename.ts` (pure, D9), `texts.ts` (pure: every text and accessibility label of the block and the screen) |
| `src/features/today/` | `ReviewBlock.tsx` (D5), `useToday.ts` (+ `review`), `TodayScreen.tsx` (block first) |
| `src/features/offline/` | `schema.ts` (D2), `apply.ts` and `sync.ts` (D3), `queries.ts` (`reviewCounts`, `reviewEntries`, D4, D8) |
| `src/features/classification/` | `mergeEvents.ts` (new, D9), `MergeTargetSheet.tsx` (announces a merge done), `dialogs.ts` and `renamePrompt.ts` (optional confirming verb, D9), `useClassificationWrites.ts` (exports its bounded `attempt` as `sendBounded`, D11) |
| `src/ui/dates.ts` | `formatReviewDate` (D6) |
| `src/testing/`, `features/offline/__fixtures__/` | `renderApp` helpers (D13), `olderCopy.ts` (D13) |

The routes stay thin (conventions-app, « Organisation »). The review route is in the Aujourd'hui stack, not at the root: its back button says « Aujourd'hui » (R2) and an item opened from it stays in the tab, as from « Reprendre la lecture ».

### D2. Migration 2 of the copy (`schema.ts`)

`SCHEMA_VERSION = 2`; one new entry appended to `MIGRATIONS`, entry 1 untouched (conventions-app, « Copie locale »):

```ts
// Entry 2: brings a version 1 copy to version 2.
async (tx) => {
  await addAnalysisColumn(tx, 'live');
  if (await hasTable(tx, tablesOf('next').items)) {
    await addAnalysisColumn(tx, 'next');
  }
  await tx.exec(`
    ALTER TABLE sync_state ADD COLUMN review_known INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE sync_state ADD COLUMN last_review_ms INTEGER;`);
}

/** Adds `analyzed_ms` to a target's items and fills it from the stored Item JSON. Frozen with entry 2. */
async function addAnalysisColumn(tx: CacheExecutor, target: CopyTarget): Promise<void>;
```

- **Where the values live**: `items.analyzed_ms INTEGER` (milliseconds since the epoch, null when never analysed) beside `created_ms` and `updated_ms`; the review date in `sync_state` (`review_known` 0 or 1, `last_review_ms` nullable): the row that already holds what the last page left (token, cursor, last success). A separate `meta` table would be a second one-row table for one value.
- **Filled without a full sync**: `addAnalysisColumn` adds the column, reads `key` and `json_extract(item, '$.analyzed_at')` of every row, and writes `Date.parse` of each in JS (the parser `apply.ts` uses for `created_ms`, same rounding to the millisecond); an unreadable or missing date stays null instead of failing the migration (a failed migration drops the copy). SQL date functions are not used: `unixepoch(…, 'subsec')` needs SQLite 3.42 and parses fewer offsets than `Date.parse`.
- **The next copy of an interrupted full sync** gets the same column and filling, so that the sync resumes at its cursor after the update (offline-cache MODIFIED scenario). Its rows come from the same pages, so the values are right.
- **Shape of a new next copy**: `dataTables` stays the version 1 shape, frozen, because entry 1 calls it; `createNextCopy` creates `dataTables('next')` then calls `addAnalysisColumn(tx, 'next')` on the empty tables. The rule written in `schema.ts`: a migration never edits `dataTables` nor `createIndexes`; it adds a step that both the entry and `createNextCopy` call. Editing `dataTables` would make entry 1 create the column and entry 2's `ADD COLUMN` fail on every new copy (`create` runs every entry).
- No index on `analyzed_ms`: the block counts once per notification over at most a few thousand rows (the copy holds the user's library); `items_created` and `items_category` are untouched. `replaceCopy` renames the next tables with their column.
- `openCopy`'s reset for another fingerprint also sets `review_known = 0, last_review_ms = NULL` (offline-cache « A copy filled for another token forgets its review date »). `recreate` and `create` build version 2 through both entries.
- `review_known` defaults to 0: a migrated copy does not know the review date until its next sync's last page, so the block stays hidden meanwhile (one launch at most) rather than counting every analysed item as before a first review.

### D3. The review date in the sync (`apply.ts`, `sync.ts`)

- `upsertItem` writes `analyzed_ms` = `millisOf(item.analyzed_at)` or null, on the live and next copies (the column exists on both, D2). An unreadable `analyzed_at` fails the page as an unreadable `created_at` does (a row out of the contract).
- At the **last page** only, in the transaction that stores `sync_token` and `last_success_ms`, the engine stores `review_known` and `last_review_ms` from `reviewDateOf(page)` (pure, `apply.ts`): the member absent (`!('last_review_at' in page)`, an older server) or not a readable date → unknown (`0`, null); `null` → known, null; a date → known, its milliseconds. Replaced, never maximised (contract). A page cut before its last page writes nothing of it (offline-cache « A sync cut before its last page keeps the review date »). An unreadable value does not fail the sync: the date only decides whether a block is shown.
- **Notification**: the last page's transaction reads `review_known` and `last_review_ms` before writing them; when they change, the engine calls `applied()` even when the page holds no row. Without it, the empty page that follows « Terminer » would leave the block on screen (today « A sync that brings only a later review date removes the block »).
- `isSyncPage` does not check `last_review_at`: a page stays accepted with or without it.

### D4. What the block counts (`queries.ts`)

```ts
export type ReviewCounts = { items: number; categories: number; types: number };
/** Null while the review date is unknown, or when no item was analysed after it (D4). */
export async function reviewCounts(db: CacheExecutor): Promise<ReviewCounts | null>;
```

- `items`: `count(*) FROM items WHERE analyzed_ms IS NOT NULL AND (last_review_ms IS NULL OR analyzed_ms > last_review_ms)`, the review date read from `sync_state` in the same read; strictly later, as the server's `analyzed_at > last_review_at` (RG-70). Compared as integers: `.1` and `.100` are the same instant.
- `categories` and `types`: `json_extract(row, '$.status') = 'proposed'` on `categories` and `content_types`, as the review lists every live proposal whatever its date (RG-73). Types are shared (ADR-0022): the copy holds every type, as the review lists every proposed type.
- Null when `review_known = 0` or `items = 0` (Q1-A: proposals alone show no block).
- Private items count like the others: the copy holds them, and the server lists those that kept their result (RG-13, RG-70).

### D5. The block in Aujourd'hui (`ReviewBlock.tsx`)

- `useToday` reads `review: await reviewCounts(db)` with the other blocks, in its one `useCopyQuery(['today'], …)`: invalidated by every notification of the engine (D3), shown offline, absent behind `CopyGate` (first sync, copy unavailable).
- Placed first in the content branch, after `ResyncNotice`, above `ResumeCard` (R1). One `Pressable`, role `button`, `onPress` → `router.navigate('/review')`. Title « Revue de la nuit » (`subheading`, semibold), line from `blockLine(counts)` (`texts.ts`), chevron as `ResumeCard`.
- `blockLine`: `itemCount`-style agreement, « rangé » / « rangés » below two; proposals: « 1 catégorie proposée », « 2 catégories proposées », « 1 type proposé », « 2 types proposés », both: « {c} catégorie(s) et {t} type(s) proposés » (masculine plural for the pair), joined by « · ». Accessibility label: the same parts joined by commas (today « The block is a button that opens the review »).
- « Rien à lire » keeps its rule on the two reading blocks only (today MODIFIED): the review block does not hide it.

### D6. The review screen (`ReviewScreen.tsx`)

- Root: a `FlatList` (conventions-app: the scrolling view first and alone; a first review lists every analysed item, possibly the whole library), `contentInsetAdjustmentBehavior="automatic"`. `ListHeaderComponent` (an element): the subtitle, `WritePending` when a write waits, the « Propositions » section (one `ProposalCard` each, categories then types, in the order answered), the heading « Rangés cette nuit ». Items: `ReviewItemRow`. `ListFooterComponent`: the help line « Tout est juste par défaut : corrige seulement ce qui est faux. » (`textMuted`, caption) and the button « Terminer la revue » (`ui/Button`). `ListEmptyComponent`: « Aucun élément rangé depuis ta dernière revue. » when proposals exist (spec).
- Header: `<Stack.Screen options={{ headerRight }} />` from the screen with `ui/HeaderButton` « Terminer » (bold), disabled while a write waits; no `headerRight` in the loading and error states (T2). It replaces the tab stack's « Réglages » there.
- Subtitle (`texts.ts`): `{itemCount} rangé(s) depuis ta revue {formatReviewDate(last, now)}` or « Ta première revue : {n} éléments rangés » when `last_review_at` is null; absent with no item. `formatReviewDate` (`ui/dates.ts`, pure, local calendar day as the other forms): « de 07:05 » today, « d'hier, 22:30 », « de vendredi, 08:12 » from two to six days before, « du 28 novembre, 08:00 » beyond (year when another year). The time uses the app's one form (`formatTime`, « 08:12 »), not the mockup's « 8:12 » (conventions-app « Dates »; to confirm at QA).
- `ProposalCard` (R2, R3): surface card with a 4-point left edge, `warning` while proposed, `success` once treated (corrected 2026-12-07, see Deviations); kicker « Catégorie proposée » / « Type proposé » (caption, bold, upper case, in the edge's colour); name (body, semibold, `oneLine`); line « Sous {racine} · {n} éléments » for a subcategory whose root the copy holds, « {n} éléments » otherwise, « {n} éléments · fiche générique » for a type (`itemCount`, the `item_count` the review answered); the reason in « … » (non-breaking spaces, as `explore`); three `ui/Button`s « Accepter », « Renommer », « Fusionner » on one row of equal widths, each 44 points, labelled « Accepter Kubernetes »… for VoiceOver, disabled while a write waits. Treated (D10): `success` border and kicker, no buttons.
- `ReviewItemRow` (R2): one `Pressable` (role `button`) that opens `/item/[id]` in the tab; category dot and path, badge « Proposée » (`ui/Badge`, `warning`, as Explorer; corrected 2026-12-07) when the category is proposed; title; `site · type` with badge « Proposé » when the type is proposed; tags as plain caption words; « Privé » and the badges « En attente », « Échec » as `ItemCard` (from `features/library/itemText`: `categoryPath`, `standingOf`). No `ContextMenu` (S2 is « Corriger… », out of scope). Accessibility label: title, path, « proposée », type, « proposé », tags.

Alternatives: reusing `ItemCard` with extra props (it shows progress and reading time, not tags; two looks in one component); a `SectionList` (one list section only, the proposals are a few cards in the header).

### D7. Reading the review (`useReview.ts`)

```ts
type ReviewRead =
  | { kind: 'done'; review: Review }
  | { kind: 'noAnswer' } | { kind: 'tokenRefused' } | { kind: 'failed'; status: number };
export function useReview(): { read: ReviewRead | undefined; retry: () => void };
```

- `useQuery({ queryKey: ['review'], queryFn, networkMode: 'always', retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false })`, as `useHealth` (library design D10). Online only, never in the copy (Q2-A); the query function never throws: it answers a `ReviewRead` (TanStack's error state is not used).
- **Read once per opening**: `staleTime: Infinity` means no refetch on mount, focus or reconnect while the screen holds it (`@tanstack/query-core/src/queryObserver.ts:918-931`: refetch only when stale, unless `'always'`); `gcTime: 0` drops it when the screen unmounts (`src/removable.ts:27-33`), so a new opening reads again. An item opened on top, or the merge sheet above the tabs, keep the screen mounted.
- **Never re-read after a gesture** (decided here): the `reviewed_until` sent must be the one of the list the user saw (RG-71). A re-read would answer a later `reviewed_until` covering items analysed meanwhile that the user never saw, and would drop the treated proposals the server no longer lists. The cards follow the copy instead (D8).
- Bounded at 15 s (`WRITE_TIMEOUT_MS` reused): an `AbortController` aborted by the timer and by TanStack's `signal`. `noAnswer`: rejected request, the bound, `502`, `503`, `504`; `tokenRefused`: `401`; `failed`: any other status, or a body that is not JSON (`404` from an older server included). « Réessayer » calls `refetch()`.
- **A sync is requested once at opening** (`useRequestSync()`, not awaited): proposals and items analysed since the copy's last sync come into the copy, for the names (D8) and the merge sheet, which reads its source from the copy.

### D8. Names from the copy (`useReviewEntries.ts`, `queries.ts`)

The review answers `ItemSummary` with ids only (ADR-0035). Decision: **membership and order from the review, everything shown on a card from the copy**.

```ts
export type ReviewEntry = LibraryEntry & { categoryProposed: boolean; typeProposed: boolean };
/** Each summary as the copy holds the item now, else as answered; names from the copy (D8). */
export async function reviewEntries(db: CacheExecutor, summaries: ItemSummary[]): Promise<ReviewEntry[]>;
```

- For each id of the review, in its order: the copy's current summary when the copy holds the item, else the answered summary; then the names `entriesOf` gives (category with root and colour, type name, tags), plus the `status` of the category and type rows (`json_extract(row, '$.status')`). Read in bulks of 500 ids (`BULK`).
- Read by `useCopyQuery(['review', readAt, items.length], …)` (corrected 2026-12-07, see Deviations): invalidated by each sync, so a card loses « Proposée » once Kubernetes is accepted and synced, and shows Tuto once Guide vidéo is merged (R3: « Les cartes des éléments suivent après la synchro »), while the list itself stays the one answered.
- Proposals' names come from the review (`Category.name`, `ContentType.name`), their root's name from the copy (or from another answered proposal), counts from the review (`item_count`).

Alternatives: names from the review alone (it has the proposals only, not the active categories, types and tags of the items); re-reading the review for fresher cards (D7: it moves the borne); `GET /api/categories` and friends (three more requests for what the copy holds, offline-proof).

### D9. Proposal gestures (`useProposalGestures.ts`)

Reuses `useClassificationWrites` (writes, `pending`, `busy`), `reportOutcome` and `tell` (alerts), `askName`, `oneLine`, `lengthOf`, `TYPE_NAME_MAX`, and the merge route. No write path is duplicated.

```ts
type ProposalRef = { kind: 'category'; id: number; name: string } | { kind: 'type'; key: string; name: string };
export function useProposalGestures(onTreated: (ref: ProposalRef, treatment: Treatment) => void): {
  pending: boolean;
  accept(ref: ProposalRef): Promise<void>;
  rename(ref: ProposalRef): Promise<void>;
  merge(ref: ProposalRef): void;
};
```

- **Accepter**: `updateCategory({ id, body: { status: 'active' } })` or `updateContentType({ key, body: { status: 'active' } })`; `done` → `onTreated(ref, { kind: 'accepted' })`; any other outcome → `reportOutcome` (`gone` says « Ce type n'existe plus. » …), the card unchanged.
- **Renommer (S1)**: `askName(proposalRenamePrompt(ref))`; `proposalRenamePrompt` (pure, `proposalRename.ts`): title « Renommer et accepter », message « Le nouveau nom est lu par l'IA pour ranger tes éléments. » for a category (RG-52), none for a type (S1 note), default value `oneLine(name)`, verb « Accepter ». `askName` gains the optional verb (`RenamePrompt.verb`, default « Renommer »: Explorer unchanged). `proposalRenameDecision(typed, ref)`: blank → nothing; equal once trimmed to `oneLine(name).trim()` → `accept` (body `{status:'active'}` only: an AI name with a line break is never sent back, inherited from E4-07); over 50 code points for a category → « 50 caractères au plus. », over 40 for a type → « Le nom d'un type a 40 caractères au plus. », nothing sent; else `send` with `{ name, status: 'active' }`: one write, applied together or not at all (category-management « Editing SHALL apply every member of the body together… a refused member applies none »; content-type-management, same), so the card never says « acceptée » for a name refused, and a rename the server would not count as a real change still accepts. `done` → `{ kind: 'renamed', from: name, to: answered name }`. `nameTaken` → alert « Ce nom est déjà pris. Pour réunir les deux, fusionne-les. » (S1, both kinds; Explorer's texts for a taken name stay); other outcomes → `reportOutcome`.
- **Fusionner**: `router.navigate({ pathname: '/merge/[kind]/[id]', params })` exactly as Explorer (`kind` `category` or `type`), same targets, confirmations G2 to G3, lost answer H5.
- **Knowing a merge succeeded** — `mergeEvents.ts` (new, `features/classification/`): `announceMerged(event)` and `onMerged(listener): () => void`, a module-level set of listeners; `event = { kind: 'category' | 'type' | 'tag'; id: string; targetName: string }`. `MergeTargetSheet.choose` announces on `done` only, with the answered target's name (the server answers the final target, also for a merge sent again). `ReviewScreen` subscribes in an effect while mounted and marks `{ kind: 'merged', target }` the proposal of that kind and id. Explorer ignores it.
- One write at a time and online only come from `useClassificationWrites` (`busy`, `networkMode: 'always'`, sync after each attempt). `pending` also covers the completion (D11): every button, and both « Terminer », are disabled while any write waits.

Alternatives for the merge result: a route parameter (expo-router has no result of a pushed route); reading TanStack's mutation cache (every management mutation shares the key and a category merge and a tag merge have the same variables; the cache entry goes after `gcTime`); deducing it from the copy (a tombstone does not say into what); a React context (the sheet is above the tabs, outside the review's tree).

### D10. Treated proposals (`treated.ts`, pure)

- `type Treatment = { kind: 'accepted' } | { kind: 'renamed'; to: string } | { kind: 'merged'; target: string }`, kept in the screen's `useState` as a `Map` keyed `category:7` or `type:video_guide`, until the screen unmounts (Q5-A). The proposals shown are always those of the review answered (D7); a treated one is drawn from its treatment.
- Texts (`treatedLines`): accepted « ✓ Acceptée » / « ✓ Accepté » with the card's usual line; renamed « ✓ Renommée et acceptée » / « ✓ Renommé et accepté », « {from} → {to} »; merged « ✓ Fusionnée » / « ✓ Fusionné », « {from} → {target} », « {n} éléments passés dans {target} » (`itemCount` agreement: « 1 élément passé dans… »). The check is text, not colour only; the colour is the theme's `success`.
- A later write to the same proposal from Explorer during the review (a merge after an accept) replaces the treatment: the last one done wins.

### D11. Terminer (`useCompleteReview.ts`)

```ts
export function useCompleteReview(): { pending: boolean; complete(reviewedUntil: string | null): Promise<void> };
```

- A TanStack `useMutation` under the key `['review']`, `networkMode: 'always'`, `retry: 0`, through `sendBounded` (the 15 s bounded `attempt` of `useClassificationWrites`, exported) and `outcomeOf` / `failureOutcome` (`problems.ts`). Refused with nothing sent while a management write waits (`queryClient.isMutating({ mutationKey: ['classification'] })`), and the gestures refuse while it waits (D9): one write at a time on this screen.
- Sends `{ reviewed_until }` with the **string as answered** by the review shown (no `Date` round trip: `2026-12-07T02:01:00.1Z` stays as is), never the phone's clock nor the copy (RG-71). No confirmation (Q4-A).
- `done` → `useRequestSync()()` (not awaited), then go back to Aujourd'hui with `useCloseSheet` (back only while the review is still mounted and focused; the name is generic enough, its file stays in `classification`). T1: the block goes once the sync brings the new date (D3). The answered `last_review_at` is not written to the copy (the app never writes the copy).
- `noAnswer` → alert « Pas de réseau », « La revue n'a peut-être pas été enregistrée. Réessayer la renvoie sans risque. », « Annuler », « Réessayer » (a new `askRetryCompletion` in `dialogs.ts`, as `askRetryMerge`). « Réessayer » sends the **same body** again: safe, an equal date changes nothing (contract). « Annuler » stays on the review; nothing is kept for later. A sync is requested after each attempt, as the management writes.
- `tokenRefused` → « Accès refusé » (texts of `problems.ts`); any other status → « Hippo a refusé » with `detail`, else « Le serveur a refusé ce changement (HTTP {code}). »; a `404` is said this way too (not « Cette catégorie n'existe plus. »): `completionAlertOf` in `texts.ts`.
- **`reviewed_until` null** (nothing analysed, no review yet): « Terminer » sends nothing (the contract refuses null, and there is no date to record), requests a sync and goes back. Decided here: it is no business rule, nothing being seen.
- « Terminer » is offered whatever is left (only proposals, nothing new: T3), the choice the backlog leaves to this screen (Q4-A).

### D12. States of the screen

| Read | Shown | « Terminer » |
| --- | --- | --- |
| pending | activity indicator, label « Chargement de la revue… » | no |
| `noAnswer` | T2: `StateMessage` « Pas de réseau », « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. », `Button` « Réessayer » | no |
| `tokenRefused` | « Accès refusé », « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. » | no |
| `failed` | « Revue indisponible », « Le serveur a répondu HTTP {code}. », « Réessayer » | no |
| done, no item, no proposal | T3: « Rien de neuf », « Aucun élément rangé depuis ta dernière revue. » (« Aucun élément rangé pour l'instant. » when `last_review_at` is null) | header only |
| done, proposals, no item | proposals, then « Aucun élément rangé depuis ta dernière revue. » | header and bottom |
| done, items | R2 | header and bottom |

The sync line is not shown on the review: the screen does not read the copy's state but the server (the line of Aujourd'hui stays one tap away).

### D13. Tests

- Every scenario is one jest test named after it, on the real routes (`renderApp`), the copy a real `node:sqlite` file filled by fake sync pages, `GET /api/review`, `POST /api/review/done` and the management routes answered by `FakeWrites` (`app.writes`), the syncs by `FakeSyncServer` (testing.md, « Écrans et navigation »). Pure modules (`texts.ts`, `treated.ts`, `proposalRename.ts`, `formatReviewDate`, `reviewDateOf`) get table tests too.
- **Builders**: `aReview(overrides)` in `src/testing/` (a contract-shaped `Review`), and the sync page builder gains `analyzed_at` on items (already in `anItem`) and an explicit `last_review_at`; « without the member » deletes it from a built page.
- **Version 1 copy** (`features/offline/__fixtures__/olderCopy.ts`): a copy is filled by sync pages at the current version, then `asVersion1(db)` reverses the schema of entry 2 only (`DROP COLUMN analyzed_ms` on `items` and `next_items` when present, the two `sync_state` columns) and sets `PRAGMA user_version = 1`. It writes no data, so the state stays set by sync pages (testing.md, « Copie locale »); its own test checks the shape equals entry 1's (`PRAGMA table_info`).
- **Merge**: the existing merge sheet helpers (`chooseAction` is not needed: the review's buttons are plain buttons); alerts and prompts through `alertsShown`, `pressAlertButton`, `answerPrompt`, which now reads the confirming verb from the prompt's buttons.
- **The 15 s bound** with jest's fake timers. « The review logs nothing » with `captureConsole`.
- `git grep -n console app/src/features/review` must be empty (as `features/classification`, `features/offline`).

| Not provable in jest | Checked by |
| --- | --- |
| Large title « Revue de la nuit », back « ‹ Aujourd'hui », « Terminer » in the header, dark theme of R3 and T2 | simulator iPhone 18 Pro, then QA |
| `Alert.prompt` S1 drawn with « Accepter » | simulator, QA |
| Merge sheet opened above the review and the card turning green after it closes | simulator, QA |
| VoiceOver labels of the three buttons and of the block; largest text size | simulator or QA |

## Texts

From the mockups, as is: « Revue de la nuit », « 6 éléments rangés · 1 catégorie et 1 type proposés », « 6 éléments rangés depuis ta revue de vendredi, 8:12 » (time form, D6), « Propositions », « Catégorie proposée », « Sous Infra & DevOps · 3 éléments », « Type proposé », « 4 éléments · fiche générique », « Accepter », « Renommer », « Fusionner », « Rangés cette nuit », « Proposée », « Proposé », « Tout est juste par défaut : corrige seulement ce qui est faux. », « Terminer la revue », « Terminer », « ✓ Acceptée », « ✓ Fusionné », « Guide vidéo → Tuto », « 4 éléments passés dans Tuto », « Renommer et accepter », « Le nouveau nom est lu par l'IA pour ranger tes éléments. », « Annuler », « Ce nom est déjà pris. Pour réunir les deux, fusionne-les. », « Pas de réseau », « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. », « Réessayer », « Rien de neuf », « Aucun élément rangé depuis ta dernière revue. ».

**Session texts** (not in a mockup, to validate at the grouped QA): the singular and plural forms of the block and the subtitle; « Ta première revue : {n} éléments rangés »; « {n} éléments rangés depuis ta dernière revue » (a `last_review_at` the phone cannot read); the VoiceOver label of a proposal's texts and the announcements of D10; « de 07:05 », « d'hier, 22:30 », « du 28 novembre, 08:00 » in the subtitle; « ✓ Accepté », « ✓ Renommée et acceptée », « ✓ Renommé et accepté », « ✓ Fusionnée », « {from} → {to} » for a rename, « 1 élément passé dans … »; « Aucun élément rangé pour l'instant. », also under proposals with no item at a first review; « Chargement de la revue… »; « Revue indisponible », « Le serveur a répondu HTTP {code}. »; « La revue n'a peut-être pas été enregistrée. Réessayer la renvoie sans risque. »; the accessibility labels (« Accepter Kubernetes », the block's and the rows'). Non-breaking spaces inside « … » as in `explore`.

## Paths touched

- App: `src/app/(tabs)/(today)/review.tsx`, `src/app/(tabs)/(today,library)/_layout.tsx`, `src/features/review/` (new), `src/features/today/`, `src/features/offline/` (`schema.ts`, `apply.ts`, `sync.ts`, `queries.ts`, fixtures), `src/features/classification/` (`mergeEvents.ts`, `MergeTargetSheet.tsx`, `dialogs.ts`, `renamePrompt.ts`, `useClassificationWrites.ts`), `src/ui/dates.ts`, `src/testing/`.
- Backend, `api/openapi.yaml`, generated code: none. No operation or schema added or changed: `getReview`, `completeReview`, `Review`, `ReviewDone`, `SyncPage.last_review_at`, `Item.analyzed_at` are used as they are.
- Migration: **server none**; **copy migration 2**, a new entry of `MIGRATIONS` (`PRAGMA user_version` 2), entry 1 untouched (D2).
- Prompt and fiche schemas: none; the eval set is not run.
- Docs (doc-keeper, in the groups that call for them): `docs/glossary.md` (« Revue de la nuit » block `ReviewBlock`; the review screen `ReviewScreen`, route `review` of `(today)`; « Date d'analyse » on the copy `analyzed_ms` if the glossary has no row for `analyzed_at`), `docs/spec-v1.md` (« Application mobile »: the Aujourd'hui and Revue rows; « Hors ligne »: the copy keeps `analyzed_ms` and the review date, the block offline, the review online only), `docs/dev/conventions-app.md` (routes table with `review`; « Copie locale »: how a migration adds a column without editing `dataTables`; « Écritures de gestion »: `mergeEvents`, the confirming verb of `askName`, the completion under `['review']`), `docs/dev/testing.md` (`asVersion1`, `aReview`), `docs/backlog.md` at the archive.

## Guarantees

- **RG-90**: the app sends no user id; `getReview`, `completeReview` and the management routes filter by the token's user on the server (`review` spec « Another user's items are never listed », « Completing records nothing for another user »). The copy is bound to its server and token, and its review date is forgotten with it (D2).
- **RG-12**: no path of this change reaches the AI; reading and completing the review and the management routes queue nothing (`review` « The review sends nothing to the AI »; RG-72). A private item is shown on the phone only.
- **RG-81**: no AI call, no budget check needed.
- **RG-71**: the date sent is the string answered by the review shown (D7, D11), tested by « Terminer sends the date the review answered » with a phone clock later than it.
- **Logs**: no `console` in `features/review/`; tested by « The review logs no content ».

## Risks / Trade-offs

- [A first review may list the whole library (1 MB for 2 000 items, spec-v1 « Revue »)] → one response by contract; a `FlatList`; names read from the copy in bulks of 500.
- [Right after the update the block is hidden until the first sync's last page] → one launch at most; the alternative (null = never reviewed) would show every analysed item as new.
- [The merge sheet reads its source from the copy: a proposal created tonight and not yet synced says « … n'existe plus »] → the review requests a sync at opening (D7); the copy usually holds it already, since the block that opens the review is read from the copy.
- [A module-level listener set (`mergeEvents`) outlives a screen if an effect forgets to unsubscribe] → `onMerged` returns its unsubscribe, used as the effect's cleanup; a test mounts and unmounts the screen twice and checks one treatment.
- [Between « Terminer » and the sync, Aujourd'hui still shows the block] → T1 accepts it (« le bloc disparaît dès la synchro qui suit »); the sync starts at once.
- [The help line invites to correct while « Corriger… » is not there yet] → the validated mockup; it arrives with the Fiche's sheets; noted for the QA.
- [« Rangés cette nuit » also holds items of earlier nights when reviews were skipped] → the mockup's heading; the subtitle gives the true date.
- [Hermes' `Date.parse` and `Intl` with weekday names] → the app already relies on both (`apply.ts`, `ui/dates.ts`); checked on the simulator.

## Migration Plan

Copy migration 2 runs at the first opening of the new build, in one transaction (D2); on failure the copy is dropped and refilled by a full sync (offline-cache). Rollback: a previous build meets a copy of version 2, « newer or unknown », drops it and refills it: nothing is lost, the server holds everything. No server change.

Simulator check (iPhone 18 Pro, iOS 27, local backend with fictitious analysed items, 2026-12-07): a version 1 copy migrates to version 2 at launch and shows the block after the next sync (« 8 éléments rangés · 1 catégorie et 1 type proposés », then « 1 élément rangé · 1 catégorie proposée »); the screen matches R2 once the review's fixes are in (warning edge and kicker, three buttons on one row, warning badges, tag chips); « Accepter » and a type merge (G1 sheet, G3 confirmation) turn the card green as R3, the item badges following the sync; « Terminer » goes back to Aujourd'hui, the block gone, and the server stored exactly the `reviewed_until` it had answered. Not checked on the simulator: « Renommer » (the simulator refuses typed text), the largest text sizes and the offline state; covered by jest, left to the grouped QA.

## Adversarial pass (2026-12-07)

| Objection | Class | Resolution |
| --- | --- | --- |
| Editing `dataTables` to add `analyzed_ms` changes entry 1: every new copy would fail entry 2's `ADD COLUMN` and be recreated in a loop of failures | blocking | D2: `dataTables` and `createIndexes` frozen; a column step shared by entry 2 and `createNextCopy` |
| An interrupted full sync leaves `next_items` without the column: resuming writes `analyzed_ms` into a table that lacks it, the page fails, the copy is abandoned | blocking | D2: entry 2 migrates the next copy too; offline-cache MODIFIED scenario |
| The empty page after « Terminer » notifies nothing (`rowsOf(page) > 0`): the block never disappears until another change | blocking | D3: a change of the review date notifies |
| Re-reading the review after a gesture moves `reviewed_until` past items the user never saw and drops treated proposals | blocking | D7: one read per opening; cards follow the copy (D8) |
| `last_review_at` absent: null would mean « never reviewed » and show every analysed item; the screen would then hit an older server without the route | to clarify | D3: absent or unreadable is unknown, the block is hidden |
| A migrated copy shows every analysed item as new until its next sync | to clarify | D2: `review_known` defaults to 0 |
| Names: the review has ids only; active categories, types and tags are not in it | to clarify | D8: names and classification from the copy, list from the review |
| The review has no way to know that the merge sheet succeeded | to clarify | D9: `mergeEvents`, announced by the sheet on `done` |
| Rename with an unchanged name: « Accepter » would send nothing, or send an AI name with a line break back | to clarify | D9: unchanged → `{status:'active'}` only |
| Rename sent as `{name}` alone: a change the server does not count as real would leave the proposal proposed while the card says « acceptée » | to clarify | D9: `{name, status:'active'}` in one atomic write |
| `reviewed_until` null cannot be sent (contract refuses it) | to clarify | D11: « Terminer » goes back without sending |
| The answered date round-tripped through `Date` could change its text; the server truncates anyway, but the scenario proves the very value | minor | D11: the string as answered |
| A completion and a gesture at once | minor | D9, D11: one write at a time across both keys |
| Text sizes, dark theme, VoiceOver of the three buttons | minor | D13 table, QA checklist |
| Time « 8:12 » in the mockup vs « 08:12 » everywhere else in the app | minor | D6: the app's form, to confirm at QA |

## Deviations found during implementation (2026-12-07)

| Where | Planned | Done | Why |
| --- | --- | --- | --- |
| D4 `reviewCounts` | null when `review_known = 0` **or** `items = 0` | null only while the review date is unknown; `{ items: 0, … }` otherwise. `useToday` hides the block when `items = 0` (Q1-A unchanged) | offline-cache « A deleted item no longer counts » says « they hold 0 items »; the rule « proposals alone show no block » belongs to the block, not to the count |
| D4 | the review date read « in the same read » | one statement over `sync_state` and the three counts | two reads on the reading connection could straddle a sync's commit |
| D2, D3 | `reviewDateOf` in `apply.ts` | also `ReviewDate`, `storedReviewDate` and `storeReviewDate` (the last answers whether the date changed, for D3's notification) in `apply.ts` | one place for the read and the write of the two `sync_state` columns |
| D2, D13 | `asVersion1`'s test compares to « a copy created by entry 1 alone » | `MIGRATIONS` is exported (read-only), for that test only; `next_items` of version 1 is compared to entry 1's `items` (same `dataTables` shape) | entry 1 creates no next copy |
| D1 layout | `Stack.Screen name="review"` for `(today)` | `index` and `review` in an **array**, not a fragment | expo-router's stack reads its screens among its direct children: a fragment made every route fail in jest (« Cannot convert a Symbol value to a string ») |
| D6 | `ui/Button` as is | `ui/Button` gains `accessibilityLabel` and `disabled` (muted text, border, no press) | « Accepter Kubernetes » for VoiceOver and the disabled gestures of D9 |
| D6 | heading « Rangés cette nuit » always in the list header | shown only when the review lists items; with proposals and no item, the proposals are followed by « Aucun élément rangé depuis ta dernière revue. » directly. The help line and « Terminer la revue » are shown whenever there is an item or a proposal | an empty section heading above « Aucun élément rangé » said the same thing twice |
| D6 | icons not named | block: `moon.stars` on an accent tint (R1); states: `icloud.slash` (no network, as `CopyGate`), `key` (token), `exclamationmark.triangle` (failed), `checkmark` (Rien de neuf) | |
| D6 badges | « Proposée » / « Proposé » in `accent` | in `warning`, as Explorer's rows and mockup R2 | seen on the simulator: D6 contradicted the validated mockup |
| D6 `ProposalCard` | surface card, kicker `textMuted`, `success` border once treated, three `ui/Button`s | as R2's `.pcard`: a left edge of 4 points (`sizes.edge`, new token), `warning` while proposed and `success` once treated; the kicker bold, upper case, in the same colour; the three buttons on **one row of equal widths** (`ui/Button` gains `fill: 'equal'`, flex 1 with a zero basis, `callout` text), wrapping only at the accessibility sizes (`fill: 'grow'`; `ui/textScale` holds the threshold `HighlightedTitle` already used). The texts are **one accessible element** whose label says the kicker, the name, the line and the reason without « ✓ », « → », « · » nor quotes (`proposalLabel`); the buttons stay apart | seen on the simulator (« Fusionner » fell on a second line) and in the interface review |
| D6 `ReviewItemRow` | tags as plain caption words; the title in full | tags as small chips (`border` background, `pill` radius, as R2's `.tg`); the title through `HighlightedTitle` (three lines at the standard sizes, never cut at the accessibility sizes, as the library) | seen on the simulator |
| D10 | the card changes in place | once a gesture is done, VoiceOver announces it (`treatedAnnouncement`: « Kubernetes acceptée », « Kubernetes renommée Conteneurs et acceptée », « Podcast fusionné dans Ressource »): the focused button disappears with the change | interface review |
| D9 merge events | the screen marks the proposal of that kind and id | only a proposal of the review shown is marked (and announced); the effect subscribes again when the proposals change | an announcement needs the proposal's name |
| D8 key | `useCopyQuery(['review', ids], …)` | `['review', readAt, items.length]`, `readAt` being the `dataUpdatedAt` of the review's read | a first review may list thousands of ids in a key |
| D7 shape | `items` and the two proposal lists are arrays | also `last_review_at` and `reviewed_until` a string or null: « Terminer » never sends anything else | code review |
| D12 | « Chargement de la revue » | « Chargement de la revue… »; under proposals with no item, « Aucun élément rangé pour l'instant. » before a first review, as T3 | interface review |
| D7 | `failed` for « a body that is not JSON » | a `200` whose body is not JSON or not shaped as a review is `failed` with status 200 (« Le serveur a répondu HTTP 200. »); an error status keeps its own | openapi-fetch reads an error body as text, so only a success can fail to parse |
| D7 | while « Réessayer » reads again | the screen shows the loading state (`isFetching`), not the previous error | |
| D8 | proposals' root names « from the copy » | `categoryNames(db)` (id → name), read with `reviewEntries` in the same `useCopyQuery(['review', readAt, items.length])` | |
| D9 | `pending` of the gestures | `useProposalGestures().pending` covers the management writes and the completion (`useIsMutating(['review'])`); `accept`, `rename` and `merge` also refuse while a completion waits (read from the cache at the call) | one write at a time on the screen, both ways (D11) |
| D11 | `REVIEW_MUTATION_KEY`, `completionAlertOf` | the key is exported by `useCompleteReview.ts`; `completionAlertOf` answers null for `noAnswer` (said by `askRetryCompletion`), `alertOf`'s texts for `tokenRefused` and `refused`, « Hippo a refusé … (HTTP 404) » / « (HTTP 409) » for `gone` and `nameTaken` | |
| D13 builders | « the sync page builder gains an explicit `last_review_at` » | `PageContent.lastReviewAt` (null by default) and `withoutReviewDate` (deletes the member) | |
| D13 `renderApp` | not planned | `renderApp({ writes })` scripts `FakeWrites` before the launch (a review opened by `initialUrl`); the launch sync and `app.syncs` carry the server's review date (the content's, then the last given to `app.syncs`); `headerTitles()` exported | without it every launch sync answered `last_review_at: null`, i.e. « never reviewed » |
| D13 `answerPrompt` | « now reads the confirming verb from the prompt's buttons » | unchanged: it already presses a button by its text (`answerPrompt(value, 'Accepter')`) | |
| D13 merge listeners | « mounts and unmounts the screen twice and checks one treatment » | the test spies `onMerged` and counts live subscriptions (1 after two openings, 0 once left), plus one « ✓ Fusionné » | a leaked listener on an unmounted screen shows nothing to check |
| Tests | review-screen and today scenarios | today's added scenarios are in `features/today/ReviewBlock.test.tsx`; the review's in `features/review/ReviewScreen.test.tsx` (reading, showing, states), `gestures.test.tsx` (D9, D10), `complete.test.tsx` (D11, logs); helpers in `features/review/__fixtures__/review.ts`, builders in `src/testing/review.ts` (`aReview`, `asSummary`) | |

## QA checklist (grouped QA, later)

On the iPhone, light and dark, after `make build-ios-sim` on the iPhone 18 Pro simulator first:

1. Aujourd'hui with items analysed since the last review: the block first, its counts (R1); offline: still there, « Hors ligne ».
2. The review screen: large title, « ‹ Aujourd'hui », « Terminer »; subtitle with the date of the last review; proposals with their reasons, items with badges and tags (R2); largest text size.
3. Accept a proposed category: green « ✓ Acceptée » in place; the item cards lose « Proposée » after the sync.
4. Rename a proposal (S1): prompt « Renommer et accepter » with « Accepter »; a taken name; a type has no AI sentence.
5. Merge a proposed type into Tuto through the sheet and its confirmation: « ✓ Fusionné », « Guide vidéo → Tuto » (R3, dark).
6. Open an item from the review and come back: the treated proposals are still green.
7. « Terminer » (header, then another day the bottom button): back to Aujourd'hui, the block disappears after the sync (T1).
8. Tailscale off: the screen says « Pas de réseau » (T2), « Réessayer » once back; « Terminer » with the network lost after the read: the retry alert.
9. Nothing new (T3) when the copy was late.
10. VoiceOver: the block, the three buttons per proposal, « Envoi au serveur… ».
11. The session texts of « Texts », and the time form « 08:12 ».

## Open Questions

None blocking: no business rule is missing (Q1 to Q5 decided on 2026-12-07; `reviewed_until` null and the unchanged rename are screen choices, D9 and D11). To show Ghislain at the grouped QA: the time form « 08:12 » against the mockup's « 8:12 », and the help line while « Corriger… » is absent.
