# Design

See proposal.md for the decisions taken with Ghislain on 2026-12-05 and 2026-12-07 (split « Q1 : A », templates, `expo-clipboard`, RG-102, RG-76 made precise, « Corriger… ») and mockups.md for the validated screens (E1 to G6); the specs give the observable behaviour. The architect's adversarial pass of 2026-12-07 (B1, B2, I1 to I8 and the minor objections) was resolved with the main session; the resolutions are written below as decisions and listed at the end, not reopened.

## Context

- **Contract**: every route exists and is used as is: `updateItem` (`PATCH /api/items/{item_id}`, `ItemPatch`, `additionalProperties: false`, `minProperties: 1`, `400` typed `unknown-content-type`, `unknown-category`, `invalid-tag`, `too-many-tags`, `empty-note`, else `about:blank`, `404`), `updateReadingProgress` (`PUT …/progress`, `ReadingProgress`, `400 about:blank`, `404`), `deleteItem` (`204`, also for an item already deleted, `404`), `analyzeItem` (`200` whatever the outcome, `409 private-item | not-ready | already-submitted | analysis-busy | budget-exceeded`, `503 analysis-unavailable`; the server gives it 5 minutes, spec-v1 « Analyse immédiate »; « a client never retries it automatically »), `retryItem` (`200`, `409 private-item | not-retryable`), `getAsset` (`Cache-Control: private, max-age=31536000, immutable`). `Item` carries everything the fiche shows: `fiche` (union discriminated by `template`), `content_ok`, `content_issue`, `content_truncated`, `status`, `last_error`, `assets`, `analyzed_at`, `read_progress`, `read_progress_at`, `annotations`, `user_note`.
- **Server reading rules**: `editing.NextReading` (`backend/internal/editing/progress.go:70`) and its table test (`progress_test.go:51`, `TestNextReading`); **tag form**: `naming.Tag` and `naming.IsTag` (`backend/internal/naming/naming.go:25`, `:51`) and their tables (`naming_test.go`, `TestTag`, `TestIsTag`).
- **The copy** (`features/offline/`) is at `SCHEMA_VERSION` 2 since `review` (`items.analyzed_ms`, `sync_state.review_known`, `last_review_ms`). `items.item` holds the server's `Item` JSON; the columns `is_pinned`, `read_status`, `content_type`, `category_id`, `summary`, the `item_tags` rows and the `items_fts` row are derived from it by `upsertItem` (`apply.ts`). Every write goes through `CacheDb.write` (one chain, `withExclusiveTransactionAsync`). A full sync fills `next_*` tables and renames them at its last page (`replaceCopy`). The copy is dropped and refilled on an unknown version, a failed migration or another fingerprint.
- **Screens**: a card opens `item/[id]` in its tab (`(tabs)/(today,library)/item/[id].tsx` → `features/library/ItemScreen`, which writes nothing). Management writes (`features/classification/`) are online only, one at a time, bounded to 15 s (`sendBounded`), followed by a sync, and « l'appli n'écrit jamais la copie » (conventions-app, « Écritures de gestion »). `ui/ContextMenu` is the only `Link.Menu`; `renderApp` replaces it by its child, and spies on `Alert`.
- **Library versions** read in `app/node_modules` (`app/package.json`): expo 58.1.1, expo-router 58.0.34, react-native 0.88.1, expo-sqlite 58.0.18, @tanstack/react-query 5.108.4; Node 22 (`app/.nvmrc`) for `node:sqlite`. `expo-clipboard` 58.0.4 (installed by task 1.1).
- **`graphify affected`** (2026-12-07): `upsertItem` reaches `applyPage` and the sync engine only; `getEntry` the item screen, its route and `queries.list.test.ts`; `ItemScreen` its route only. Everything stays in `app/`.

## Goals / Non-Goals

Goals: the specs. Design-level non-goals: no change of `backend/`, `api/openapi.yaml`, generated code, prompt or fiche schemas; **no migration of the copy** (if one became unavoidable during the implementation, it is **migration 3**, a new entry of `MIGRATIONS`, and the implementation stops to say so); no network detection library (I2); no queue for the management writes of Explorer and the review; no optimistic write of `items.item`.

## Decisions

### D1. Files

| Where | What |
| --- | --- |
| `src/app/(tabs)/(today,library)/item/[id].tsx` | thin route to `FicheScreen` (was `ItemScreen`) |
| `src/app/correct/[id].tsx` | thin route to `CorrectSheet` (formSheet at the root, as `category/[id]`) |
| `src/app/annotations/[id].tsx` | thin route to `AnnotationsSheet` (formSheet at the root) |
| `src/app/_layout.tsx` | `Stack.Screen` `correct/[id]` and `annotations/[id]` with the `sheet` options; `ReplayRefusals` mounted under `SyncProvider` |
| `src/features/fiche/` (new) | `FicheScreen.tsx` (D9), `useFiche.ts` (D8), `FicheHeader.tsx`, `notices.ts` (pure, D11) and `FicheNotices.tsx`, `AnalysisState.tsx` (no fiche or failed, with its buttons), `templates/` (D10: `templateFor.ts` pure, `TechArticleTemplate.tsx`, `TutorialTemplate.tsx`, `GenericTemplate.tsx`, `FallbackTemplate.tsx`, `InlineText.tsx`, `inlineText.ts` pure, `FicheSection.tsx`), `CodeBlock.tsx` (D10), `position.ts` (pure) and `useReadingPosition.ts` (D12), `ResumeOffer.tsx`, `menu.ts` (pure, D13) and `FicheMenu.tsx` (the only `Stack.Toolbar`), `useFicheActions.ts` (D14), `ItemImage.tsx` and `ImageViewer.tsx` (D15), `Annotations.tsx` and `AnnotationsSheet.tsx`, `OpenOriginal.tsx` and `ItemText.tsx` (moved from `library`), `texts.ts` (pure: every text and accessibility label) |
| `src/features/classification/` | `CorrectSheet.tsx`, `CategorySheet.tsx`, `ContentTypeSheet.tsx`, `TagsSheet.tsx`, `index.ts` (D16, names reserved by `review` for this change); `useClassificationWrites.ts` (`sendBounded` takes an optional bound) |
| `src/features/offline/` | `queue/queueSchema.ts` and `queue/WriteQueue.ts` (D2, D3), `reading.ts` and `tagName.ts` (pure replicas, D4), `overlay.ts` (D5), `replay.ts` (D6), `itemWrites.ts` and `useItemWrites.ts` (D7), `ReplayRefusals.tsx` (D6), `apply.ts` (one row writer for both, D5), `sync.ts` (queue, overlay, replay hooks, D5, D6), `queries.ts` (`getFicheEntry`, `itemToResume` from `summary`, D8), `db/openQueueInCaches.ts`, `db/expoCacheDb.ts` (file name as a parameter), `appEngine.ts` |
| `src/features/library/` | `ItemScreen.tsx`, `ItemScreen.test.tsx` removed; `OpenOriginal.tsx` moved to `fiche/` |
| `src/testing/`, `features/offline/__fixtures__/` | `renderApp` (queue file, `FicheMenu` and `expo-clipboard` replaced, scroll and layout helpers), `FakeWrites` without network, harness with a queue (D17) |

The routes stay thin (conventions-app, « Organisation »). The templates live in `features/fiche/templates/`, not in the `src/templates/` the conventions announced before any template existed: they are only used by the fiche, and conventions-app is updated (task 2.6).

### D2. The queue file (`queue/queueSchema.ts`)

`hippo-writes.db`, its own SQLite file in the copy's folder (`cacheFolderFrom`, `Library/Caches/SQLite`, RG-92), opened by the same adapter (`openExpoDb(folder, fileName)`, WAL, every write on its own chain by `withExclusiveTransactionAsync`); its own `PRAGMA user_version`, **1**:

```sql
CREATE TABLE queue_state (id INTEGER PRIMARY KEY CHECK (id = 1), fingerprint TEXT) STRICT;
INSERT INTO queue_state (id) VALUES (1);
CREATE TABLE writes (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,  -- order of the last change; never reused
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('pin', 'annotations', 'category', 'content_type', 'tags', 'unread', 'reading')),
  body TEXT NOT NULL,                      -- the JSON body sent, exactly
  analyzed_at TEXT,                        -- 'reading' with a position: the fiche measured (D6)
  written_ms INTEGER NOT NULL,             -- when the user made it: the « now » of the overlay (D4)
  accepted_ms INTEGER,                     -- null while pending
  UNIQUE (item_id, kind)
) STRICT;
```

- **Why a file of its own** rather than tables of the copy or an `ATTACH`: the copy is disposable (dropped on an unknown version, a failed migration, refilled by a full sync, ADR-0018); the queue is the only place a user's change lives until the server has it, and must survive all of these. No `ATTACH`: the overlay (D5) reads the queue inside the copy's write slot on the queue's own connection; a transaction spanning both files is not needed because every recompute is idempotent and repeated at the next opening.
- **Bound to the copy's fingerprint** (`copyFingerprint`, never the token): opened with another one, `DELETE FROM writes` then the new fingerprint (RG-102, offline-writes « A queue filled for another token is emptied »).
- **Version**: 0 creates version 1; a higher or unknown version, or a schema creation that fails, drops the file's tables and creates them again (a build older than its queue; see Risks). A failed opening makes the copy unavailable (`CopyGate`): the engine opens both or neither.
- `incremental_vacuum` is not needed: the queue stays tiny.

### D3. Queuing rules (`queue/WriteQueue.ts`)

One method per gesture, each one write of the queue's chain. `seq` follows the last change: replacing a row is `DELETE` then `INSERT`.

| Gesture | Row(s) | Body |
| --- | --- | --- |
| pin | `pin` replaced | `{"is_pinned":b}` |
| annotations | `annotations` replaced | `{"annotations":t}`, `t` trimmed as RG-09 (JS `trim()` of the edges), blank → `null` |
| category | `category` replaced | `{"category_id":n}` (`null` for À trier) |
| type | `content_type` replaced | `{"content_type":k}` |
| tags | `tags` replaced | `{"tags":[…]}`, names already normalised and checked (D4), at most 5 |
| forced Non lu | every `reading` and `unread` row of the item deleted, `unread` inserted | `{"read_status":"to_read"}` |
| forced Lu | merged into `reading` (inserted when absent) | adds `"read_status":"read"` |
| position | merged into `reading` | sets `"read_progress":p`, `analyzed_at` of the fiche measured |

So an item holds at most one `unread` then one `reading`, in that order (B2): « a position after Lu is sent with it » (the server gives the same state for `{read, p}` as for Lu then `p`: `NextReading` takes the position sent with a forced Lu, and a read item stays read), « a position after Non lu is two requests », « Non lu replaces what comes before ». A merged row is pending again (`accepted_ms` null). *As implemented (task 3.3)*: a merged row is deleted and inserted too, so that a `seq` always names one content and `accept(seq)` after an answer never marks a content changed while it was in flight as accepted; `dropPositions` alone updates its row in place (a removal, not a new change); `pendingCount(itemId)` counts the rows with `accepted_ms` null; `pending()` and `pendingFor()` answer every row still in the queue, accepted ones included (the overlay applies both), the replay sending only those with `accepted_ms` null. Other methods: `pending()` (in `seq` order), `pendingFor(itemId)`, `accept(seq, ms)`, `drop(seq)`, `dropPositions(itemId)` (removes `read_progress` from `reading`, deletes the row if nothing remains), `dropItem(itemId)`, `dropAccepted(beforeMs)` (answers the item ids touched), `queuedItemIds()`.

### D4. Replicas of the server's rules (`reading.ts`, `tagName.ts`)

- `nextReading(current, write, nowMs)`: the TypeScript replica of `editing.NextReading` (RG-75), on `{status, progress, readAt, progressAt}`; `ReadThreshold` 0.95. Its jest table recopies every subtest of `TestNextReading` under the same name, plus « forced read with a position » and the two forced `to_read` cases. The overlay calls it with the row's `written_ms`.
- `normaliseTag(name)` and `isTag(name)`: replicas of `naming.Tag` and `naming.IsTag` (RG-58): `name.normalize('NFD')`, `\p{Mn}` removed, `toLowerCase()`, runs of white space, `_` and `-` as one dash, no dash at the ends, 40 code points at most; `^[a-z0-9]+(-[a-z0-9]+)*$`. Their jest tables recopy every case of `TestTag` and `TestIsTag` with the same names. The cases are **recopied, not shared by a file**: a shared fixture would change the backend's tests, out of this change (proposal, Non-goals); a comment on each side names the other, and the code review checks both tables match.
- A divergence of Unicode tables between Go and Hermes is possible on rare letters: the server's answer wins at the next sync (Risks).

### D5. The overlay: what the copy shows (`overlay.ts`, `apply.ts`) — B1

- **`items.item` is the server's state, written by the sync only.** Every other column of an item (`is_pinned`, `read_status`, `content_type`, `category_id`, `summary`), its `item_tags` rows and its `items_fts` row are derived from `shown = overlayItem(item, writes, tagIdsByName)`, the server's `Item` with its pending and accepted writes applied in `seq` order: pin, annotations (also in the index), category, type, tags (names → ids of the copy's tags by exact name; a name without tag kept apart, I6), reading through `nextReading` (a position whose `analyzed_at` differs from `item.analyzed_at` is ignored, I1). `analyzed_ms` and `created_ms`, `updated_ms` always come from the server's `item`.
- **One row writer**: `upsertItem` becomes `writeItemRow(tx, tables, server, shown, extraTagNames)`: `item` = `server`, everything else from `shown`; the `tags` column of the index is the names of the present tags of `shown` plus `extraTagNames` (a new tag is searched at once, but counts in no filter: offline-cache « A new tag of a pending write is searched before it is in the copy »).
- **Where it is recomputed**, always through `CacheDb.write`, reading `queue.pending()` inside the slot (no `ATTACH`):
  1. **each live page** (incremental sync): after `applyPage` and its tag rewrite, `recomputeOverlay(tx, 'live', writes)` for every queued item the page touched or whose tags it renamed — simply every queued item, the queue being small;
  2. **the switch of a full sync**: in `replaceCopy`, on the `next_*` tables **before** the renames, so that the copy that appears already shows the writes and keeps its `analyzed_ms`;
  3. **after each local write** (D7) and **after a write leaves the queue** (refused, dropped, accepted then synced): `recomputeOverlay` of that item; without any write left, the item's derived columns are those of its `item` again;
  4. **at the opening of the engine**: every queued item, which repairs an app killed between a queue write and its recompute (offline-writes « A write cut between the queue and the copy… »).
  Idempotent: the same `item` and writes give the same rows.
- *As implemented (task 4.4)*: `replaceCopy(tx, beforeRenames)` rewrites the index's tag names on the `next_*` tables first (it used to do it on the live tables after the renames), then calls `beforeRenames`, which the engine gives as `recomputeOverlay(tx, 'next', writes)`, then renames: the tag names of a new tag of a pending write survive the switch. `overlay.ts` imports `writeItemRow` from `apply.ts`, never the reverse (no cycle). The index's `tags` column is `trim(<present tag names> || ' ' || <extra names>)`.
- `getItem` keeps answering `items.item` (offline-cache MODIFIED requirement). `itemToResume` reads `read_progress_at` from `summary`, which carries the overlay (a pending reading dated by `written_ms`).
- No copy schema change: the overlay uses existing columns only.

### D6. The replay (`replay.ts`) — I1, I2

- **Triggers** (no network detection, I2): at the end of each sync run that ends `upToDate` (so at the opening and at each return to the foreground, which sync), and after each local write. Never while a sync runs: asked during one, it runs when that run ends `upToDate`; never two at a time (one follow-up, as the sync). Sequence: sync until up to date → replay → one more sync when the replay got at least one answer (accepted, refused or `404`).
- **Order**: `queue.pending()` in `seq` order, one request at a time, each bounded to 15 s (`WRITE_TIMEOUT_MS`), through the write client. Order only matters within an item; a refusal goes on with the next write.
- **Before sending a `reading` row with a position**: if the copy's `items.item.analyzed_at` differs from the row's `analyzed_at` (or the item is not in the copy), the position is removed silently; a forced Lu in the row is still sent (I1, RG-62).

| Answer | Effect |
| --- | --- |
| `2xx` | `accepted_ms` = now; the copy keeps showing it (D5) |
| `404` | row dropped, item recomputed, nothing said |
| `400` typed or `about:blank`, any other `4xx` but `401`, `408` and `429` | row dropped, item recomputed, refusal said once (below) |
| `401` | stop; every row kept; the sync line already says « token refused » |
| `408`, `429` (try later, added at the review of slice A), `5xx` (`502`–`504` included), no answer, 15 s | stop; every row kept, the one sent included; next trigger |

- **Accepted rows leave the queue** at the end of the first sync run **started after** their `accepted_ms` that ends up to date (`dropAccepted(runStartedMs)`), then their items are recomputed: until then the copy keeps the effect even if a page brings the item as it was (offline-cache, offline-writes « An accepted write stays shown until the sync after it »).
- **A refusal is said once**: the replayer emits `{kind, problemType}`; `ReplayRefusals` (mounted once under `SyncProvider`) shows one `Alert` per replay run that had refusals: title « Une modification n'a pas pu être appliquée », one line per distinct message: category (`unknown-category`) « La catégorie choisie n'existe plus. L'élément garde celle du serveur. » (G6), type, tags and any other refusal (session texts, « Texts »). The event carries no value, id nor name.
- **After a refusal of a tags write** the copy's tags of the item come back with the recompute.
- **The replayer only exists with the engine**: `SyncEngineOptions` gains `openQueue` and `writeClient` (the app's `apiClient`; in tests `FakeWrites.client`).
- *As implemented (tasks 3.4, 5.5)*: `openQueue` answers the queue's `CacheDb` (like `openDb`), wrapped in a `WriteQueue` by the engine; `engine.stores()` answers both or null, the copy closed when the queue cannot be opened. `replay.ts` holds the `Replayer` (asked flag, single flight, `kick` refused while a sync runs) and the response table; the engine asks it at the end of a run that ended `upToDate` when no follow-up sync starts, and after each local write. **Accepted before / started after** are compared on a strictly increasing instant of the engine (`tick()`: `max(now, last + 1)`), used for `accepted_ms` and for the start of a run, so that an acceptance and a sync start in the same millisecond, or under a test's frozen clock, keep their order; `dropAccepted(startedMs)` drops `accepted_ms < startedMs`. A `2xx` whose body cannot be read counts as no answer (kept, sent again: every queued write is idempotent). `engine.onRefusals(listener)` gives `ReplayRefusals` each run's refusals (`{kind, problemType}`); the message is chosen by the problem type (`unknown-category`, `unknown-content-type`, `invalid-tag` and `too-many-tags`, any other). `engine.idle()` waits until neither a sync nor a replay runs (tests).

### D7. Local writes (`itemWrites.ts`, `useItemWrites.ts`)

```ts
export type ForcedReadStatus = 'read' | 'to_read';
export type ItemWrites = {
  setPinned(itemId: string, pinned: boolean): Promise<void>;
  setAnnotations(itemId: string, text: string): Promise<void>;
  setCategory(itemId: string, categoryId: number | null): Promise<void>;
  setContentType(itemId: string, key: string): Promise<void>;
  setTags(itemId: string, names: readonly string[]): Promise<void>;
  recordPosition(itemId: string, position: number, analyzedAt: string, options: { notify: boolean }): Promise<void>;
  forceReadStatus(itemId: string, status: ForcedReadStatus): Promise<void>;
  /** After an immediate analysis that succeeded (I1). */
  dropPositions(itemId: string): Promise<void>;
  /** After a deletion that succeeded: the queue rows, then the item's tombstone applied to the copy. */
  forgetItem(itemId: string): Promise<void>;
  pendingCount(itemId: string): Promise<number>;
};
export function useItemWrites(): ItemWrites; // from SyncContext, the engine's
```

Each call: queue write → copy write (`recomputeOverlay` of the item) → notification (the engine's `onApplied` listeners, so the `SyncProvider` invalidates `['offline']` in its 300 ms groups) → replay asked. **Notification**: every write notifies, except a position recorded by the 5 s timer that changes neither the read status shown nor is the first of an opening (`notify: false`): the screens around do not re-read the copy every 5 s; leaving the fiche notifies (minor resolution). `forgetItem` applies `deleteItem` of `apply.ts` to the live copy at once, as the tombstone the next sync brings would: it removes the row, it never writes `items.item` (minor resolution « masquer localement »). *As implemented (task 4.4)*: `createItemWrites(engine)` maps each gesture onto `engine.writeItem(itemId, write, { notify })` (queue write, recompute of the item read inside the copy's write, notification, replay asked) and `engine.forgetItem(itemId)`; `useItemWrites()` memoises it on the engine of `SyncContext`. Each call rejects only when the copy is unavailable. `recordPosition` takes `analyzedAt: string` (only a fiche records a position, RG-76). `forgetItem` also removes the item from the `next_*` tables when a full sync is under way, so that it does not come back at the switch (review of slice A).

### D8. Reading the fiche (`queries.ts`, `useFiche.ts`)

`getFicheEntry(db, writes, id)` → `FicheEntry | null`: the names of `getEntry` (category with path and colour, type name, tags) read from the overlaid `summary`, the `Item` overlaid by `overlayItem` with `writes = queue.pendingFor(id)` (pending and accepted), the tag names without id added to the tags, and `pendingCount` (rows with `accepted_ms` null). `useFiche(id)` = `useCopyQuery(['fiche', id], …)`, plus the sync state for « Hors ligne · N modifications en attente » (shown only when the state is `offline` and N > 0). *As implemented (review of slice B)*: the hook is `useFicheEntry(id)` in `features/offline/useFicheEntry.ts`, read by the fiche and by the Corriger and annotations sheets. The two reads (copy, queue) are not one snapshot: any interleaving shows the write either way, since an accepted row stays until the sync after it (D6).

### D9. The fiche screen (`FicheScreen.tsx`)

- **Layout** (conventions-app, « Routes et navigation »: the first child is the scroll view, alone at the root): one `ScrollView` with `contentInsetAdjustmentBehavior="automatic"` and `stickyHeaderIndices={[0]}`; child 0 is the sticky strip (progress bar in the category colour, `ProgressBar` of `library` moved to `ui/`, and the floating `ResumeOffer`); then the image (D15), the header (path, title, meta line, tags, pin and lock), the pending line, the notices, the template **wrapped in one `View` whose `onLayout` gives its bottom** (D12), « Lu ✓ » when the status shown is read, `Annotations`, the capture note, the text of a note (« Texte de la note », whole, selectable, no `NOTE_LIMIT`), `OpenOriginal`.
- **Header**: back by the stack (« ‹ Bibliothèque » or « ‹ Aujourd'hui »), title inline once the heading is scrolled past (`headerTitle` set from the scroll), `FicheMenu` on the right: the pin button and the « ⋯ » menu.
- **States**: copy unavailable → `CopyGate`; not in the copy (unknown, or removed while shown) → « Cet élément n'est plus dans ta bibliothèque. », and the reading hook is disabled (no write on leaving).

### D10. Templates and code blocks (`templates/`, `CodeBlock.tsx`) — ADR-0011, RG-41

- `templateFor(fiche: unknown)` (pure) answers `{ kind: 'tech_article' | 'tutorial' | 'generic', fiche }` only when a structural guard accepts the value as that template's schema version 1 (every required member of the right JSON type, lists of the right shape), else `{ kind: 'fallback', fiche }`. A fiche of `tip`, `recipe`, `place`, `resource`, `note` or a proposed type's is the fallback until the next change. The template shows, never interprets (conventions-app, « Fiches et templates »).
- `FallbackTemplate` walks the fiche as `searchText` does (document order, root `template` skipped), showing every string **and every number** as a paragraph, a list's items as a list, and an object with a string `code` as a `CodeBlock`; null, booleans and keys are not shown (RG-41: nothing hidden; the numbers of a recipe come without labels until its template).
- `inlineText(text)` (pure) splits `**bold**` and `` `code` `` (the schema's only formatting, `_common.schema.json` `text`); an unpaired mark stays as written. `InlineText` renders the pieces with `ThemedText` (bold weight, monospace family from the theme).
- `CodeBlock`: header with the language and « Copier »; the code in a horizontal `ScrollView`, monospace `ThemedText` with `selectable`, never wrapped (no width constraint on the text); the caption below. « Copier » calls `Clipboard.setStringAsync(code)` of `expo-clipboard` and shows « Copié » for 2 s (one timer, cleared on unmount). Source: https://docs.expo.dev/versions/v58.0.0/sdk/clipboard/ (`setStringAsync`); installed version `expo-clipboard` 58.0.4 (`~58.0.4` in `app/package.json`, task 1.1), whose `build/Clipboard.d.ts` declares `setStringAsync(text: string, options?: SetStringOptions): Promise<boolean>`. No syntax colouring (decided 2026-12-07; ADR-0011's « code coloré » comes with the next templates).
- *As implemented (task 6.5)*: the component of `inlineText` is `FicheText.tsx` (`FicheText`), not `InlineText.tsx`: on macOS's case-insensitive disk `InlineText` and `inlineText` are one module for jest's resolver, which loaded the pure file for the component. Its bold and code pieces are spans (`Text`) of one `ThemedText`, so they follow its size. The monospace family is `theme.fonts.mono` (Menlo), added to the theme (not to `tokens.json`, shared with the extension for its colours only), used by `ThemedText mono`. `templates/` also holds `FicheTemplate.tsx` (the choice of `templateFor` drawn), `SectionTitle.tsx` and `TextList.tsx`. The links of a `tech_article` show their label and their URL (the URL is a text of the fiche: nothing hidden). The image source is built by `imageSource.ts` (`assetSource`). The test of a `forgetItem` during a full sync (asked at the review of slice A) already existed in `itemWrites.test.ts` (« A deleted item does not come back at the switch of a full sync under way »); a mutation of `forgetItem`'s `next_*` branch makes it fail, so no second test was added.
- Section headings from the mockups: tech_article TL;DR box, « Ce qui change », versions as `ui/Badge`, detail sections by their `heading`, « Pièges », « Liens » (each link opened by `Linking.openURL` when `http`/`https`, as `OpenOriginal`); tutorial « Objectif », « Prérequis », « Étapes » (numbered, all expanded), « Résultat attendu », « Dépannage »; generic summary, sections, « Points clés ». An empty list hides its heading.

### D11. Notices and the state without fiche (`notices.ts`, `AnalysisState.tsx`)

`noticesOf(item)` (pure), in this order: private (« Privé · jamais envoyé à l'IA »), partial (`content_ok === false`: « Contenu partiel », `content_issue` when present, « Ouvre l'original pour la suite. »), truncated (`content_truncated`), queued reanalysis (has a fiche, status `extracted` or `submitted`, not private: « Réanalyse prévue cette nuit · Cette fiche reste affichée jusque-là. »), failed with a fiche (status `failed`: as below). Without a fiche: `extracted` → « Fiche prévue cette nuit · … »; `queued` → « Lecture de la page en cours… »; `submitted` → « Analyse en cours cette nuit »; private → « … Cet élément n'aura pas de fiche … »; `failed` → « Analyse en échec · » + `last_error` (`too_long` « Fiche trop longue », `invalid_response` « Réponse de l'IA refusée », `request_errored` « Erreur du service d'analyse », `storage_failed` « Enregistrement impossible », null: no reason) with « Relancer cette nuit » and « Analyser maintenant · plein tarif » (absent when private; disabled with « Disponible avec le réseau » offline). A private item precedes every other case (RG-12). *Implemented as two pure functions (task 2.4)*: `noticesOf(item)` gives the notices above a fiche (private, partial, truncated, queued reanalysis; none without a fiche), and `analysisStateOf(item, { offline })` gives the block of `AnalysisState`: a private item without fiche, a failed item (with or without its fiche, its two buttons absent when private, disabled with the note « Disponible avec le réseau » offline), or the pending status of an item without fiche; null otherwise.

### D12. Measuring and recording the position (`position.ts`, `useReadingPosition.ts`) — I3, RG-75, RG-76

- `positionOf({ offsetY, insetTop, viewport, templateBottom })` (pure) = `clamp((offsetY + insetTop) / (templateBottom − viewport), 0, 1)`, where `viewport` is the visible height (`layoutMeasurement.height − contentInset.top − contentInset.bottom`) and `templateBottom` the bottom of the template's wrapper in the content; `templateBottom ≤ viewport` means the end shows without scrolling (`short`). The scroll event carries `contentOffset`, `contentInset` and `layoutMeasurement` (`node_modules/react-native/ReactCommon/react/renderer/components/scrollview/ScrollEvent.h:23`, `React/Views/ScrollView/RCTScrollEvent.m:62`); that `contentInset` is the **adjusted** inset under `automatic` is **unverified**, checked on the simulator (task 9.1), else the first offset at rest gives the top.
- **Recording** (only when the item has a fiche, the screen is focused, and recording is on):
  - at opening, status `to_read` → `recordPosition(0)`, notify (RG-75);
  - every 5 s (`setInterval`, `useFocusEffect`), when `|p − lastRecorded| ≥ 0.01`, notify only when the status shown changes;
  - at once when `p ≥ 0.95` and the last recorded was below (« Lu ✓ » at once);
  - when leaving (focus lost or unmount): the current `p`, or `1` when `short` (RG-76), notify; also when the app goes to the background (the same write, no notify);
  - each with the `analyzed_at` of the fiche shown (I1).
- **Forced Non lu** while shown turns recording off until the next opening (RG-76); forced Lu keeps it on (a read item stays read).
- **Resume offer**: at opening, status `in_progress` and `round(progress × 100) ≥ 1` → `ResumeOffer` « Reprendre à N % »; pressing it scrolls to `N/100 × (templateBottom − viewport) − insetTop` (`scrollTo`, not animated in tests) and removes it; its ✕ or the first scroll by the user (`onScrollBeginDrag`) removes it.
- *As implemented (task 7.4)*: `useReadingPosition(itemId, reading, ready)` decides the opening once, on the copy's first settled answer for the item. A position counts only once the user dragged the fiche (`onScrollBeginDrag`) or pressed « Reprendre »: the scroll events iOS sends while it adjusts the insets at the opening would otherwise record 0 for an item in progress left without reading. Leaving records the position only when it moved by 1 % or more from the last one recorded (the copy's at the opening), or 1 when the template is `short` and the item not read. The viewport comes from the scroll event's `layoutMeasurement` and insets, else from the scroll view's `onLayout` without insets (until the first scroll event: a `short` judged a little generously, checked on the simulator). The bar shows the position measured, else the one recorded. The offer is drawn inside the sticky strip, under the bar, not floating outside it: iOS gives no touch to a view drawn outside its parent's bounds; the strip grows while it is offered. « Lu ✓ » is shown whenever the status shown is read. *Review of slice B*: opening a sheet of the fiche itself (« Annoter », « Modifier », « ＋ Ajouter une annotation », « Corriger… ») is not leaving it: the focus lost then records nothing (`openSheet`), so a short fiche « À lire » does not become read when « Corriger » opens; the fiche unmounted while its sheet is shown is left then. A sync that replaces the fiche shown (another `analyzed_at`) drops what was measured on the one before: the position the user scrolled to, the drag, the bar's measure; the last position recorded becomes the copy's (RG-62, RG-102). The background is listened to for as long as the fiche is mounted, not only while focused: going to the background with one of its sheets shown records the position too.

### D13. The menu (`menu.ts`, `FicheMenu.tsx`)

`ficheActions({ item, offline })` (pure) answers the ordered `FicheAction`s (`key`, `title`, `subtitle`, `icon`, `destructive`, `disabled`; `FicheMenu` gives each its handler by its key, as `classification/menus.ts` does; `hasFiche` dropped: no row of the table depends on it, task 2.4):

| Action | Shown when | Offline |
| --- | --- | --- |
| « Épingler » / « Ne plus épingler » | always | enabled |
| « Annoter » | always | enabled |
| « Marquer comme lu » / « Marquer comme non lu » | not read / read | enabled |
| « Corriger… » | always | enabled |
| « Réanalyser cette nuit » · « Tarif du batch » (`retry`) | status `analyzed`, not private | disabled, subtitle « Disponible avec le réseau » |
| « Réanalyser maintenant » · « Plein tarif » (`analyze`) | status `analyzed`, not private | disabled, idem |
| « Supprimer » (destructive) | always | disabled, idem |

Nothing analytical for `queued`, `submitted`, `extracted` (reanalysis queued, or waiting for tonight) or private (RG-12, RG-14, RG-33, RG-36); a `failed` item has its two buttons in `AnalysisState` (D11) rather than in the menu. « Offline » is the sync state `offline` (minor resolution): in any other state the action is tried and its failure said.
`FicheMenu` is the only user of `Stack.Toolbar` (`placement="right"`, a `Stack.Toolbar.Button` for the pin, a `Stack.Toolbar.Menu` « ⋯ » of `Stack.Toolbar.MenuAction`s with `subtitle`, `destructive`, `disabled`: `node_modules/expo-router/build/layouts/stack-utils/toolbar/StackToolbarClient.d.ts:73`, `StackToolbarMenu/types.d.ts:195`, `:297`, `:311`). It decides nothing. Jest does not draw native header items (testing.md, « Barres natives »): `renderApp` replaces `FicheMenu` by plain buttons, one per action, carrying its title, subtitle and `disabled`.

### D14. Actions that need the network (`useFicheActions.ts`)

- `retry`, `analyze` and `delete` go through `sendBounded` (exported by `useClassificationWrites`, gains an optional bound) under one mutation key `['fiche']`, `networkMode: 'always'`, `retry: 0`, one at a time with the management writes (the same `busy` rule), a sync requested after each attempt (conventions-app, « Écritures de gestion »). Never queued (RG-102).
- `analyze`: after `confirm` (F5 texts, verb « Réanalyser »), bound **330 s** (`ANALYZE_TIMEOUT_MS`: the server's 5 minutes plus a margin); « Analyse en cours… » while it waits (`WritePending`-like line in the fiche); outcomes: `200` → `dropPositions`, sync; `409 analysis-busy` « Une analyse est déjà en cours, réessaie plus tard. », `409 budget-exceeded` « Budget du mois atteint. », `503 analysis-unavailable` « Service d'analyse indisponible, rien n'a changé. », other `409` (`private-item`, `not-ready`, `already-submitted`: a copy behind the server) the existing « Hippo a refusé » with the server's `detail` (`alertOf`); no answer → a session text that says the analysis may have run, and a sync; **never sent again** (RG-33, contract).
- `retry`: no confirmation; refusals by `alertOf`; no answer → `alertOf` « Pas de réseau ».
- `delete`: after `confirm` (F6 texts, verb « Supprimer »); `204` → `forgetItem`, `router.back()` (`useCloseSheet`'s guard: only while mounted and focused); no answer → « Suppression impossible : serveur injoignable. Réessaie avec le réseau. »; `404` → as `204` (already gone).
- The private guarantee (RG-12) is the server's (`409 private-item`) and the menu's (D13); jest proves no `analyze` nor `retry` request is sent for a private item (item-fiche « A private item offers no reanalysis », « A private failed item offers neither »).
- *As implemented (task 8.6)*: `useFicheActions(itemId, onDeleted)` runs the outcome's consequence **inside** the mutation, before the sync it requests: `dropPositions` after an analysis `200`, `onDeleted` (the reading stops recording) then `forgetItem` after a deletion `204` or `404`; so the replay that follows the sync never sends a position the analysis made void, nor a write of the deleted item. What is said is `actionOutcomes.ts` (pure, its own table test). The `503 analysis-unavailable` is the server's own answer, not a gateway's: `problems.ts`'s `outcomeOf` now answers it as `refused` with its type (every other `502`–`504` stays `noAnswer`), with a row in `problems.test.ts`. `WritePending` takes its text (« Analyse en cours… » for the analysis, « Envoi au serveur… » for the others). The analysis of a failed item (« Analyser maintenant · plein tarif ») asks the same F5 confirmation. « Réanalyser » is not red (`Confirmation.destructive: false`, checked at the simulator): only « Supprimer » is destructive. The header shows « À trier » (tray icon, muted) when the item has no category and its card would say so (`standingOf(item).unsorted`, RG-13, G3); it is shown, never written. The annotations sheet (`AnnotationsSheet`, `annotationsHref`) takes the text once, at its first settled read; « Enregistrer » without change closes without writing; while the text is changed, the sheet's swipe down is off (`gestureEnabled: false`), so that only « Annuler » closes it, after the question.

### D15. Images (`ItemImage.tsx`, `ImageViewer.tsx`) — I7

React Native's `Image` with `source={{ uri: `${apiUrl}/api/assets/${asset.id}`, headers: { Authorization: `Bearer ${token}` }, cache: 'force-cache' }}` (`node_modules/react-native/Libraries/Image/ImageSource.js:42`, `:69`; `force-cache` maps to `NSURLRequestReturnCacheDataElseLoad`, `React/Base/RCTConvert.mm:133`). The loader goes through `NSURLCache.sharedURLCache` (`Libraries/Image/RCTImageLoader.mm:1125`), whose disk store lives in the app's `Library/Caches` (Apple's default, **unverified** at this version, checked on the simulator): this is ADR-0018's « images cached on demand », with no new dependency. `onError` → « Image disponible avec le réseau ». The first asset is shown, its ratio from `width`/`height` when known, else 4:3 `contain`. Pressed: `ImageViewer`, a React Native `Modal` (`presentationStyle="fullScreen"`), the same source, `contain`, a close button. The token is read from `readConfig()`, never logged.

### D16. The Corriger sheet (`features/classification/`) — interface for the review

```ts
// features/classification/index.ts — the only entry other features import
export { CorrectSheet } from './CorrectSheet';
/** The route of the Corriger sheet of an item: `/correct/<id>`, a formSheet above the tabs. */
export function correctionHref(itemId: string): Href;

// CorrectSheet.tsx
type CorrectSheetProps = { itemId: string };
export function CorrectSheet({ itemId }: CorrectSheetProps): ReactElement;

// The three choices, steps of the sheet (not routes): each edits the draft, never writes.
type CategorySheetProps = { selected: number | null; onChoose: (categoryId: number | null) => void };
type ContentTypeSheetProps = { selected: string | null; onChoose: (key: string) => void };
type TagsSheetProps = { selected: readonly string[]; onChange: (names: string[]) => void };
```

- **Route** `src/app/correct/[id].tsx` → `<CorrectSheet itemId={id} />`, declared in the root `_layout.tsx` with the `sheet` options, like explore's `category/[id]`; opened by `router.push(correctionHref(id))` from the fiche's menu; the review adds a « Corriger… » on its item rows the same way, nothing else.
- **Draft**: the sheet reads the item by `useFiche(itemId)` (overlaid values), keeps `{ categoryId, contentType, tags }` as a draft; the steps (`rows` → `category` | `type` | `tags`) swap in place inside the same sheet, the header « Annuler · Corriger · OK » on the rows and a back button « Corriger » on a step. A nested stack inside a formSheet is avoided (unverified support in expo-router 58 for a stack in a sheet; one screen is enough).
- **OK** compares the draft with the shown values and calls `useItemWrites().setCategory`, `.setContentType`, `.setTags` for each changed field only (tags compared as a set, RG-60), then `useCloseSheet`. Offline works (RG-102). **Annuler** closes without writing.
- **Steps**: `CategorySheet` lists « À trier » first, then the tree of `listCategories` with dots, counts and « Proposée »; « Une correction n'est jamais défaite par une réanalyse. » below. `ContentTypeSheet` lists `listContentTypes`, « Proposé » on proposals. `TagsSheet`: current tags with ✕, a field « Ajouter un tag » whose value is normalised by `normaliseTag`; adding is refused (button disabled) when the result is empty, fails `isTag`, is already there, or 5 are there; « 5 tags au plus. Écrits en minuscules, avec des tirets. »; « Tags existants » from `listTags` with counts, filtered by the normalised prefix.
- The management writes of Explorer and the review stay online only: the Corriger sheet is an item write (RG-102), not a management write.
- *As implemented (task 9.3)*: the interface above is kept (`CorrectSheet({ itemId })`, `correctionHref(itemId)` answering the string `/correct/<id>`, the three steps with the props above). Each step reads its own list of the copy (`useCopyQuery`, keys under `['correct', …]`); `CorrectSheet` reads the item by `useFicheEntry` (moved from `fiche/useFiche.ts` to `features/offline/useFicheEntry.ts`, with the text of an item gone in `ui/itemGone.ts`, so that `classification` imports nothing of `fiche`) and takes its values once, at its first settled read. Choosing a category or a type returns to the rows; the tags step stays until « Corriger » (back) or « OK », which is offered on every step. « Annuler » asks nothing (no question in the mockups; the draft is lost, nothing was written). The tags step adds by an « Ajouter » button (and the keyboard's return), disabled when `tagToAdd` (pure, `tagChoice.ts`, with `sameTags`) answers null; « Tags existants » leaves out the tags already chosen and is disabled at five. `ui/ChoiceRow` gained `badge` (« Proposée », « Proposé », in the accessibility label too) and `disabled`.

### D17. Tests

- Copy and queue on `node:sqlite` (`openNodeCacheDb`), two files of one temporary folder; the harness opens both and builds the engine with `openQueue` and `writeClient`. State posed by fake sync pages and by the app's own write methods, never by SQL — except the kill test, which writes a queue row through `WriteQueue` without the copy recompute, then reopens the engine.
- `FakeWrites` gains a **network off** switch: a request rejects at once and is **not recorded** (« without network » in the specs).
- Screens on the real routes (`renderApp`, `await render`): `FicheMenu` replaced by buttons, `expo-clipboard` mocked at its module (a native boundary, like `Alert`), scroll by `fireEvent.scroll(scrollView, { nativeEvent: { contentOffset, contentInset, layoutMeasurement } })` and the template's `onLayout` by `fireEvent(wrapper, 'layout', …)`, timers by jest's fake timers.
- One render test per template on its example (`docs/prompt/schemas/examples/`), checking every string of the fiche (`searchText` lines) is in the screen's text, plus the fallback on `recipe` and on a broken `tech_article`.
- Pure tables: `nextReading`, `normaliseTag`, `isTag` (recopied from Go), `positionOf`, `inlineText`, `noticesOf`, `ficheActions`, `templateFor`, `overlayItem`, the queuing rules of D3.

| Not provable in jest | Checked by |
| --- | --- |
| The native « ⋯ » menu and the pin button in the bar (`Stack.Toolbar`), subtitles, red « Supprimer », greyed actions | simulator iPhone 18 Pro, then QA |
| `contentInset` adjusted under `automatic`, sticky progress bar, inline title | simulator |
| Image loaded with the token, cached, shown offline once cached; full screen | simulator (local backend), then QA |
| `expo-clipboard` writing the system clipboard | simulator |
| Code scrolled sideways and selectable; largest text size; dark theme | simulator, QA |

## Texts

From the mockups, as is: every text of E1 to G6 (mockups.md). **Session texts** (not in a mockup, to validate at the grouped QA): « Hors ligne · 1 modification en attente » (singular); the refusals of a replay other than the category: « Le type choisi n'existe plus. L'élément garde celui du serveur. », « Ces tags n'ont pas été acceptés. L'élément garde ceux du serveur. », « Le serveur a refusé cette modification. L'élément garde la valeur du serveur. »; the analysis without answer: « Pas de réponse du serveur » / « L'analyse a peut-être eu lieu : la fiche se mettra à jour à la prochaine synchronisation. »; the annotations discard buttons « Annuler » / « Abandonner »; the empty rows of Corriger « À trier » (category), « Aucun » (type, tags); « Fermer » of the full-screen image; the accessibility labels (pin button « Épingler » / « Ne plus épingler », « Plus d'actions » for « ⋯ », « Copier le code », « Fermer la reprise », the progress bar hidden from VoiceOver, its percentage in the screen's label). Non-breaking spaces inside « … » and before « % » as in `explore`.

## Paths touched

- App: see D1. `api/openapi.yaml`, generated code, `backend/`: none; no operation or schema added or changed.
- Migration: **server none; copy none** (D5). The queue file is new, at its own version 1 (D2).
- Prompt and fiche schemas: none; the eval set is not run. The templates read schema version 1 of `generic`, `tech_article`, `tutorial`.
- Dependency: `expo-clipboard` (SDK version, `npx expo install expo-clipboard`), accepted by Ghislain on 2026-12-07; `make build-ios-sim` before the PR (native module).
- Docs: `docs/glossary.md` (« Écriture en attente » / « File d'écritures » `features/offline/queue`, `hippo-writes.db`; « Copie locale » no longer « remplie seulement par la synchronisation »: its `item` is, its derived columns show the pending writes; « Feuille Corriger » `CorrectSheet`), `docs/spec-v1.md` (« Fiche »: screen, templates, fallback, reading, menu; « Hors ligne »: the queue, overlay, replay, its limits), `docs/dev/conventions-app.md` (templates under `features/fiche/templates/`; « Écritures de gestion » vs « Écritures d'un élément »; « Copie locale »: one row writer, overlay recomputed in each slot; `Stack.Toolbar` only in `FicheMenu`; no syntax colouring yet), `app/CLAUDE.md` (the rule « l'appli n'écrit jamais la copie » made precise), `docs/dev/testing.md` (queue on a second `node:sqlite` file, FakeWrites network off, scroll and layout helpers, `FicheMenu` and `expo-clipboard` replaced), `docs/backlog.md` (E5-04 foundation done, E5-09 done but the capture, at the archive).

## Guarantees

- **RG-90**: the app sends no user id; every route filters by the token's user on the server. The queue is bound to the copy's fingerprint (server URL and token), emptied for another one, and never holds the token (offline-writes scenario).
- **RG-12**: no analysis is offered nor sent for a private item (D13, D14), proven by jest; the server refuses anyway (`409 private-item`). A private item's writes go to the NAS only (offline-writes « A private item's annotations are replayed to the server only »).
- **RG-81 / AI cost**: the app never calls the AI; `analyze` is sent only after the confirmation that says the price, once, never replayed nor queued; the server checks the budget (`409 budget-exceeded`, said).
- **RG-92**: copy, queue and image cache all in `Library/Caches`, out of the iPhone's backups.
- **Logs**: no `console` in `features/fiche/`, `features/offline/` nor `features/classification/` (`git grep -n console` empty), proven by « The fiche logs no content » and « The replay logs neither token nor content ».

## Risks / Trade-offs

- [RG-102 loss: iOS empties `Library/Caches`, or the app is rebuilt with another token] → accepted by Ghislain (RG-102); the replay runs at every opening and return, so the window is short.
- [A build older than its queue drops it (unknown version)] → only a downgrade, which SideStore installs never do; same loss as a rebuild; to confirm at the QA (Open Questions).
- [Server dates at replay: `read_at`, `read_progress_at`, `updated_at` take the time of the replay, not of the gesture] → I8, accepted; the overlay shows the gesture's time until the sync.
- [A tag merged or renamed on the server meanwhile is recreated by a replayed write (names, not ids)] → I6, accepted limit (RG-74: a typed old name is a new tag).
- [An image of a deleted item stays in the system URL cache until evicted] → I7, written as a limit; the cache is out of backups and private to the app.
- [The shared URL cache may not keep a large image (size limits of `NSURLCache`, unverified)] → then « Image disponible avec le réseau » offline; checked on the simulator with a 5 MB image; a dedicated cache would be a later change.
- [A permanent `500` on one write blocks the replay of the following ones] → each trigger retries; the sync line shows the server's failure; a later change can skip a write after N failures (needs a rule).
- [A local write while the network is down costs a failed request (up to 15 s, single-flight)] → no detection library (I2); the replay never runs twice at once.
- [Go and Hermes Unicode tables differ on rare letters for `normaliseTag`] → the server normalises again; the sync brings its tag.
- [The fallback shows the numbers of a recipe without labels] → until the recipe template (next change); nothing is hidden (RG-41).
- [`contentInset` not adjusted in the scroll event] → simulator check; fallback on the first offset at rest (D12).

## Simulator check (2026-12-07)

iPhone 18 Pro, iOS 27, `make build-ios-sim` (expo-clipboard linked), a local fictitious API with one item per case (each of the three templates, the fallback of a recipe, a tip on an image item, a note, a partial and truncated item with a queued reanalysis, a failed item, a waiting item, a private item, a short tip), task 10.1:

- E1, E2: the tech_article template, versions as badges, code block with « Copier », inline title in the bar once scrolled, the progress strip in the category colour; opening the fiche « À lire » sent one `PUT /progress`; scrolling to the end showed « Lu ✓ ».
- F1: the native « ⋯ » menu (Stack.Toolbar) with subtitles « Tarif du batch » and « Plein tarif » and « Supprimer » in red; F2, F3: « Corriger… » opened the « Corriger » sheet with its three rows, the category step with « À trier » first and « Proposée »; « OK » sent one `PATCH` with the category only.
- G1: with the server cut, the pin and the category showed at once in the fiche and on the card; after a failed sync, « Hors ligne · 1 modification en attente » and the reanalyses and « Supprimer » greyed with « Disponible avec le réseau »; with the server back, a pull sent the sync, then the queued `PATCH`, then the position, then one more sync.
- G3, F5: the failed item showed « Analyse en échec · Fiche trop longue », « Relancer cette nuit » and « Analyser maintenant · plein tarif »; the confirmation, then « Analyse en cours… », then the new fiche after the sync.
- G5: the image item loaded its image from `/api/assets/{id}` with the token; the fallback of a tip shows its texts in order. Dark theme checked.
- Fixed after the check: « Réanalyser » no longer styled destructive; « À trier » shown above the title of an unsorted failed item; the position written when the app goes to the background with a sheet of the fiche open.
- Not checked here, left to the grouped QA: the largest text size, VoiceOver, the image without network, the keyboard over the Annotations and Tags sheets.

## Migration Plan

No server change, no copy migration. At the first opening of the new build, the engine creates `hippo-writes.db` (version 1) beside the copy; nothing to fill. Rollback: a previous build ignores the queue file (it never opens it); pending writes not replayed yet are lost, as RG-102 allows. Simulator check before the PR (task 9.1).

## Adversarial pass (2026-12-07)

| Objection | Class | Resolution |
| --- | --- | --- |
| B1 — Optimistic writes into `items.item` would be overwritten by the next page, or would overwrite the server's state with a stale one | blocking | D5: `item` only by the sync; derived columns and index recomputed from `item` + writes in each page slot, at the switch (before the renames), after each local write; idempotent; no `ATTACH` |
| B2 — One `PATCH` with several fields fails all or nothing (`item-editing`), and reading writes reordered change the result of RG-75 | blocking | D3: one `PATCH` per field; reading rows ordered per item (Lu+position merged, Non lu then position two requests, Non lu replaces); D4: `nextReading` replica |
| I1 — A position measured on a fiche replaced meanwhile resets nothing on the server but lies about the reading | to clarify | D6: `analyzed_at` per position, dropped silently on mismatch, forced status kept; sync → replay → sync; an immediate analysis drops pending positions |
| I2 — No network detection without a new dependency | to clarify | D6: replay after each successful sync and each local write; response table |
| I3 — What is « the position »? | to clarify | D12: on the template only, formula, 5 s timer and leaving |
| I4–I5 — Scope of « Corriger » and its reuse by the review | to clarify | D16: one sheet, three steps, route by item id, interface above |
| I6 — A new tag has no id until the sync | to clarify | D5: searched at once, not filtered nor counted; recreation of a merged tag accepted |
| I7 — Images on demand without a new dependency | to clarify | D15: RN `Image` with headers and the system URL cache; leftover image in the cache accepted |
| I8 — Server dates at replay | to clarify | accepted limit (Risks) |
| Invalidation every 5 s re-reads every screen | minor | D7: timer positions notify only when the status changes or on the first write |
| After `DELETE`/`analyze` | minor | D7, D14: sync, queue rows dropped (all for a delete, positions for an analysis), deleted item hidden at once |
| Menu by status, privacy and network | minor | D13 matrix |
| Tests on two `node:sqlite` files, kill, scroll, timers | minor | D17 |

## Open Questions

None blocking: no business rule is missing (RG-75, RG-76, RG-102 cover every behaviour; texts outside the mockups are session texts). To show Ghislain at the grouped QA: the session texts of « Texts »; the menu toggle « Marquer comme lu » / « Marquer comme non lu » (an item in progress offers « Marquer comme lu » only); the loss of a queue by a downgrade; the fallback of recipes and places until their templates.
