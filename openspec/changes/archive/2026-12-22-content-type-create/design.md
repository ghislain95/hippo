# Design

## Context

`proposal.md` says why; `docs/metier.md` wins. Today, on `main` at `43c92b1` (migration 00031, contract 0.22.0):

- `content_types` (migrations 00006, 00013) is shared by every user, without `user_id` (ADR-0022): `key` unique, `name`, `status`, `has_template`, `proposal_reason`, `merged_into_id`, `deleted_at`, `change_seq`.
- `store/content_types.go` and `store/type_merge.go` read, edit and merge; `classification/types_tags.go` checks the forms; `httpapi/content_types.go` maps. `syncContentTypes` is the one read that answers a type (sync, list, review, edit, merge).
- `store/results.go` `checkType` reads the key an answer names. A tombstone without redirection is a rejection; until now « no merge writes one ».
- `analysis/referentiel.go` writes `key | name`, plus ` | proposed`.
- App: `TypeList` (shelves), `useClassificationActions`, `menus.ts`, `MergeTargetSheet`; a type is renamed in a native prompt. The review has its own prompt (`proposalRename.ts`), which stays.

## Goals / Non-Goals

**Goals:** a type is created, described, merged and deleted with the mechanisms the categories already have; no item loses its type or its fiche.

**Non-Goals:** those of the proposal.

## What it touches

- **Contract** 0.22.0 → 0.23.0: `createContentType` (`POST /api/content-types`), `deleteContentType` (`DELETE /api/content-types/{type_key}`), schema `ContentTypeCreate`; `ContentType` gains `description` (required, `[string, "null"]`), `ContentTypePatch` gains `description` (same type); texts of `updateContentType`, `mergeContentType`, `ContentTypeKey` and of the table of problem types.
- **Migration**: a new file `00032_type_description.sql`. No migration edited.
- **Backend**: `internal/naming` (key), `internal/store` (`content_types.go`, `type_merge.go`, `results.go`, `sync.go`), `internal/classification` (`forms.go`, `types_tags.go`), `internal/httpapi` (`content_types.go`, `server.go`, `problem.go`, `body.go`), `internal/analysis` (`referentiel.go`).
- **App**: `features/classification` (`TypeForm.tsx` and `typeChanges.ts` new, `menus.ts`, `confirmations.ts`, `mergeTargets.ts`, `MergeTargetSheet.tsx`, `renamePrompt.ts`, `useClassificationActions.ts`, `useClassificationWrites.ts`), `features/library/shelves` (`TypeList.tsx`, `ShelvesContent.tsx`), routes `app/type/new.tsx` and `app/type/edit/[key].tsx`.
- **Prompt and fiche schemas**: none (D6).

## Decisions

### D1. One column, and the reads that carry it

```sql
ALTER TABLE content_types ADD COLUMN description TEXT;   -- given to the AI (RG-52)
```

Existing rows are null and no sequence advances: nothing is sent again to the app, which reads an absent `description` as null. `ContentType` (store) gains `Description *string`; `ContentTypes` and `syncContentTypes` select it. A tombstone clears it with the name and the reason.

### D2. Creation: the store finds the key

`naming.TypeKey(name string) string` is pure: `unaccented`, each run outside `[a-z0-9]` → `_`, edges trimmed, `type_` in front when the result is shorter than two characters or starts with a digit (trimmed again: « 本 » gives `type`), cut to 31. As built, the cut trims a trailing `_` and is exported, `naming.CutTypeKey(key, length)`, so that the store cuts the base of a suffixed key the same way.

`Store.CreateContentType(ctx, userID, ContentTypeCreate{Name, Description, Key}) (SyncContentType, error)`, one write transaction:

1. `checkTypeNameFree(…, id 0, name)` → `ErrNameTaken`.
2. For each candidate `key`, `key_2`, `key_3`… (the base cut so that the whole fits in 31): `generic` is skipped; no row → insert; a tombstone **without** redirection → revive (D3); a live row or a merged tombstone → next. The transaction holds SQLite's write lock, so two creations cannot take one key; the unique index is the net.
3. `status` `active`, `has_template` 0, one `change_seq`.

A creation sent twice after a lost answer gets `409 name-taken`, as a category does.

### D3. A key deleted by hand comes back on its own row

`reviveType(ctx, tx, id, name, description, reason, status, date)` updates the tombstone: `deleted_at` null, the new content, a new `change_seq`; as built, `has_template` goes back to 0 too, and the content comes as one struct (`typeContent`). The row keeps its `id`, so the type takes its former place in the lists by creation order. Two callers: `CreateContentType`, and `insertProposedType` when `checkType` finds, for a **proposed** key, a tombstone that leads to no live type. It clears `merged_into_id` too.

- `checkType` returns 0 (« a proposed type to create ») for a proposed key held by a tombstone whose merges end nowhere: a type deleted by hand, or one merged into a type deleted by hand since; `insertProposedType` then revives instead of inserting. A key **chosen** without being proposed stays a rejection (`RejectUnknownType`), like a category deleted by hand (RG-74).
- The key is unique and the sync names a type by its key, so a second row or a renamed tombstone would not do. The row has one `change_seq`: a sync that starts before the deletion or after it sees one live row.
- `audio` merged into `podcast`, `podcast` deleted then revived: `audio` leads to `podcast` again, which is right.
- As built, decided at the review of the slice: while `podcast` is deleted, an answer that **proposes** `audio` takes the row of `audio` back, its redirection cleared, instead of being rejected at every try until the item is `failed`. What was merged into `audio` leads to it again. An answer that only **chooses** `audio` is a rejection (`unknown_type`), and creating « Audio » by hand gives `audio_2`: a creation never cuts a redirection.
- A merged key whose merges end at a live type never revives: its redirection protects the late answers (RG-57). Creating « Podcast » then gives `podcast_2`; the user never sees a key.

### D4. Deletion

`Store.DeleteContentType(ctx, key) (deleted bool, id int64, err error)`: unknown → `ErrNotFound`; already a tombstone → false, nothing written; `has_template` → `ErrTypeHasTemplate`; a live item of any user → `ErrTypeNotEmpty`; else the tombstone, `merged_into_id` null.

« Of any user » follows `moveTypeItems`: the users are listed, then `EXISTS (… WHERE user_id = ? AND type_id = ? AND deleted_at IS NULL)` for each. Same documented maintenance exception, same reason: a type is shared (ADR-0022), and every statement on `items` still filters by `user_id` (RG-90). The refusal says nothing of who holds the item.

The purge needs no change: a tombstone goes after 30 days unless a row still points at it.

### D5. Merge open to types without a template

`MergeContentType` refuses `has_template` (`ErrTypeHasTemplate`) where it refused `status <> 'proposed'`. `ErrTypeNotProposed` and its problem type go. The order of refusals does not change. The invariant « a merged key's answer carries a generic fiche » holds, since only types without a template merge.

`type-has-template` serves both refusals: « Un type qui a son propre format ne se fusionne pas et ne se supprime pas. » `type-not-empty`: « Seul un type sans élément peut être supprimé. Fusionne-le dans un autre pour le vider. »

### D6. What the AI sees, and why no paid run

A type with a description is written like a category: `key | name | status | description`, line breaks as spaces. A type without one keeps today's line.

- **Fixed text and `prompt_version`: unchanged.** The référentiel is the user's data, as the descriptions of categories already are. With no description, the request is byte for byte today's; the eval set runs on the starting types, so its measures hold. A golden test proves it.
- `docs/prompt/system-prompt.md`, « Partie variable », shows the new form of the line. `prompt-engineer` reads that text (free). No `/eval-prompt`.
- **Private (RG-12)**: the line comes from `content_types` alone. The reason of a proposal is not sent, nor copied into the description: it speaks of an item that may have become private since.
- **Handed to `analysis-prompt-13`**: the fixed text says « generic » for a *proposed* type only; it must say « un type sans fiche à lui ». Cases to add there: a created type chosen, with its generic fiche.

### D7. App

- `TypeForm({ typeKey })`, on the model of `CategoryForm`: a snapshot of the copy at the first fresh read, `changedMembers` / `creationBody` in `typeChanges.ts` (pure), errors under the field, `useClassificationWrites` (`createContentType`, `deleteContentType` added). Routes in the root stack with the options of `category/new`. As built, the edition is `app/type/edit/[key].tsx`, not `app/type/[key].tsx`: a type named « New » has the key `new`, and `/type/new` opened the creation instead of its edition (a test proves it). A creation reads nothing of the copy.
- As built after the review of the screens, for `TypeForm` and `CategoryForm` alike:
  - `ui/SheetScroll` (from `features/news`, its `NoticeBar` left there, with `useRevealFocused` from `features/capture`) holds the fields: the one typed in stays above the keyboard, and a refused name brings the sheet back to its top.
  - `ui/useLeaving` (from `features/news`): closing with a change asks « Abandonner tes changements ? ». Once sent, and unlike « Ta veille », these sheets close at once: what was typed is on its way, and a refusal that comes after is said by an alert.
  - `useSheetWrite` holds what the answer does. A creation answered `404` is a refusal like another (`creationOutcome`). An edition without answer is remembered by its members, which the next one sends again (`changedIn`): putting a name back is then a change, since the server may hold the other one.
- `typeActions`: `accept` (proposed), `edit`, `merge` (`!has_template` and another type exists), `delete` (`!has_template` and `item_count` 0 in the copy; the server decides). `rename` stays for tags; the `type` branch of `renamePrompt.ts` goes, `TYPE_NAME_MAX` stays for the review; as built, in `typeChanges.ts`, `renamePrompt.ts` being for tags only.
- `MergeTargetSheet` takes as source any type without a template; another one says « Ce type a son propre format : il ne se fusionne pas. ». The confirmation says that the fiches keep their format, not that they stay generic: an item given this type by hand keeps the fiche of its former type (RG-60).
- `TypeList` ends with « Nouveau type », drawn as « Nouvelle catégorie »: the row of `CategoryTree` becomes one shared brick; as built, `ui/CreationRow`, outside the shelves so that `secondary-categories` can use it. The banner of a proposal is shared with `CategoryForm` too (`ProposalBanner`).
- Behaviour only: colours and drawings follow the redesign.
- **Known leftover**: the review still writes « 4 éléments · fiche générique » under a proposed type (`review/texts.ts`), false for an item corrected by hand to it. The redesign of the review settles it.
- **For the grouped check on the simulator**: the keyboard over both sheets at their two heights (0.5 and 1), at the standard and the largest text sizes. Jest draws neither.

## Rules: exact text for `docs/metier.md`

**RG-57**, added at the end:

> L'utilisateur peut aussi **créer** un type, avec un nom et une phrase facultative qui dit quand l'utiliser : il est actif tout de suite, et ses fiches prennent le format générique. Il peut modifier le nom et la phrase de tout type. L'IA reçoit d'un type sa clé, son nom, son statut et cette phrase ; jamais un de ses éléments privés, ni la raison d'une proposition (RG-12). La clé d'un type supprimé à la main est libre tout de suite, pour une création comme pour une proposition de l'IA. *(Complétée le 22 décembre 2026 avec Ghislain : créer, décrire et supprimer un type.)* Une clé fusionnée dont la cible a été supprimée est libre elle aussi pour une proposition. *(Précision technique du 22 décembre 2026.)*

**RG-72**, « y déplace ses éléments, avec leur fiche générique ; leur remise au format […] (RG-63). » becomes:

> y déplace ses éléments, avec leur fiche, qui garde son format jusqu'à une réanalyse (RG-60) ; leur remise au format […] (RG-63). *(Précision du 22 décembre 2026.)*

**RG-72**, « Seul un type proposé se fusionne ; la cible, active ou proposée, garde son statut. » becomes:

> Tout type sans format de fiche à lui peut être fusionné, actif ou proposé ; la cible, active ou proposée, garde son statut. Un tel type se **supprime** aussi, seulement s'il ne contient aucun élément, privés compris, d'aucun utilisateur : un élément ne perd jamais son type par une suppression, la fusion est le geste qui vide un type. Les types de départ ne se fusionnent pas et ne se suppriment pas. La phrase d'un type a 200 caractères au plus ; vide, elle est effacée ; la changer n'accepte pas un type proposé. *(Précisée le 22 décembre 2026 avec Ghislain : les types actifs, la suppression, la phrase.)*

« accepter, renommer ou fusionner un type vaut pour tous les utilisateurs » becomes « créer, accepter, renommer, décrire, fusionner ou supprimer un type vaut pour tous les utilisateurs ».

## Vocabulary

For `docs/glossary.md`:

- **Description d'un type** (`description`; in the app « Quand l'utiliser »): the sentence, written by the user, that tells the AI when to choose this type. Not the **reason** of a proposal (`proposal_reason`), written by the AI about one item and never sent back.
- **Type fusionné**: « type proposé supprimé par une fusion » becomes « type sans format à lui supprimé par une fusion ». **Type supprimé à la main**: leads nowhere, its key is free at once.

## Decisions taken alone

Accepted as a whole by the coordinator on 22 December 2026.

1. A type is deleted only when empty for every user and without its own template; the alternative, sending its items to no type, loses information.
2. The merge opens to every type without its own template.
3. The key is made by the server; `generic` is reserved; a taken key gets a suffix.
4. A key deleted by hand is taken again at once, by reviving its row (D3); a proposal also takes back a key merged into a type deleted since.
5. The AI's reason is not copied into the description, against the scoping study (RG-12). The sheet shows it, the user writes his own sentence.
6. The référentiel carries the description of described types only, so that nothing changes without one (D6).
7. No limit on the number of types: not a rule Ghislain gave. Each one costs a line in the cached part of the request.

## Risks / Trade-offs

- **An active type without a template and the prompt.** The fixed text ties « generic » to proposed types only. An answer that chooses `podcast` with another fiche is rejected, asked again once, and counts attempts (RG-35). This exists today for an accepted type and was never measured. → Case and wording in `analysis-prompt-13`; until then, « Relancer » and the correction by hand remain.
- **A private detail typed in the description** would reach the AI. → The sheet says that the AI reads both fields, as for a category.
- **Two types of one name under two keys** remain possible: « Podcast » is created by hand under `podcast`, then the AI proposes `audio_podcast` « Podcast »; a proposal is matched by its key, never by its name. → The merge repairs it.
- **The app before the server**: creation answers `405` or `404`. → The NAS updates itself at night (RG-99); the app is rebuilt after.
- **Parallel changes**: `item-covers` takes 00034 and 0.25.0, `secondary-categories` 00033 and 0.24.0. → Numbers checked against `main` just before the merge.

## Migration Plan

Migration 00032 runs at start, adds a null column and rewrites no row. Going back means restoring the backup taken before the update (RG-98), as for every migration.
