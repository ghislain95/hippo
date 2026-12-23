# Design

## Context

`proposal.md` says why, ADR-0052 the structuring choice; `docs/metier.md` wins. This change comes after `content-type-create` (migration 00032, contract 0.23.0). Where the category of an item lives today:

- **Server**: `items.category_id`. Read by `store/edit.go`, `results.go`, `reading.go` (`listQuery`), `sync.go` (`syncCategoriesSelect`, already a count over the subtree), `export.go`, `review.go`; written by `edit.go`, `results.go`, `category_merge.go`, `delete.go`; guarded by `category_edit.go` (deletion) and the purge.
- **App**: column `items.category_id` of the copy, `selectionOf` (filter), `listCategoryRows` and `categoryTree`, which **sums** the numbers of the subcategories: wrong as soon as an item is in two of them. `overlay.ts` applies the pending writes. `CategoryTree`, `ShelfRow` and `useUnfolded` draw and unfold the shelves; `CorrectSheet` has its own flat list, `CategorySheet`.

## Goals / Non-Goals

**Goals:** one source for « the categories of an item » on each side, so that numbers, filters and lists cannot disagree; one unfolding tree in the app; every existing row right without being rewritten.

**Non-Goals:** those of the proposal.

## What it touches

- **Contract** 0.24.0 → 0.25.0: `secondary_category_ids` on `Item` and `ItemSummary` (required, ascending, `[]` without any) and on `ItemPatch` (`maxItems: 50`); texts of `category_id`, of the `category` filter, of `CorrectedField` and of the table of problem types (`no-main-category`).
- **Migration**: a new file `00034_item_categories.sql`. No migration edited.
- **Backend**: `internal/store` (new `item_categories.go`; `edit.go`, `reading.go`, `sync.go`, `export.go`, `category_merge.go`, `category_edit.go`, `delete.go`), `internal/editing`, `internal/httpapi` (`items.go`, `reading.go`, `edit.go`, `problem.go`), `internal/export`, `storetest`.
- **App**: `features/offline` (`schema.ts`, `apply.ts`, `overlay.ts`, `queries.ts`, `categoryTree.ts`, `itemWrites.ts`, `queue/WriteQueue.ts`), `features/classification` (tree brick, `filing.ts`, `FilingSheet.tsx`, `CorrectSheet.tsx`; `CategorySheet.tsx` goes), `features/library/shelves`, `features/fiche/FicheHeader.tsx`, `features/review`, routes `app/filing/[id].tsx` and `app/item-type/[id].tsx`.
- **Prompt and fiche schemas**: none.

## Decisions

### D1. One table for the others, `category_id` for the main one

```sql
-- The other categories of an item (RG-50, ADR-0052). The main one is items.category_id.
CREATE TABLE item_categories (
    item_id     TEXT    NOT NULL,
    category_id INTEGER NOT NULL,
    user_id     TEXT    NOT NULL,
    PRIMARY KEY (item_id, category_id),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (category_id, user_id) REFERENCES categories (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_categories_category ON item_categories (user_id, category_id);
```

The model of `item_tags` (00007): the pair of foreign keys refuses a category of another user in the database itself (RG-90). Nothing is copied into it. Invariants, kept by the writers: the main category is never in it; an item without a main category has no row.

`store/item_categories.go` holds its reads and writes: `secondaryCategoriesOf` (one item), `bulkSecondaryCategories` (a page, on the model of `bulkTags`), `replaceSecondaryCategories`. Each statement filters by `user_id`.

### D2. What a PATCH leaves

`ItemEdit` gains `SecondaryCategoryIDs *[]int64`. A pure function gives the result, `(main, others)`:

1. main = the one sent, else the current one;
2. others = the ones sent, as a set, else the current ones; main is left out;
3. without a main: others sent and not empty → `ErrNoMainCategory`; else none.

Every id sent is checked first (`checkCategoryOf`, `ErrUnknownCategory`). A result different from the current one, on either side, adds `category` to `user_edited` once and advances the sequence once. A null member, an id below 1 (a null in the list is read as 0) and more than 50 ids break the contract (`400 about:blank`); 50 is a bound against an absurd body, not a rule.

An analysis changes nothing here. `writeAnalysis` (`results.go`) writes `category_id` alone, without `newFiling`, only when `category` is not in `user_edited`. The invariants of D1 hold because an item with others was given them by hand, so is locked, until `analysis-prompt-13`.

**What `analysis-prompt-13` will have to do**, once an analysis gives several categories (RG-50):

1. Take three at most, the main one included: a check of the response, not of the store, which has no limit.
2. Resolve every one first: the final target of a merged category (`checkCategory`), the existing category of the same name for a proposed one (`resolveProposedCategory`). Two answers can end at the same category, and one of the others at the main one: `newFiling` comes after this, on the final ids, never on those of the answer.
3. Call `replaceSecondaryCategories` even with an empty list: a reanalysis that gives the main one alone must erase the others the former analysis gave. Otherwise they stay, and one of them can be the new main one.
4. Keep one lock: `category` in `user_edited` covers the main one and the others (RG-60, RG-61). Locked, neither is written.
5. Write the main one and the others in the transaction of the result, with the one `change_seq` the item gets there.

### D3. Reads: main or other, in the subtree, once

Both filters and the server's count share one form, the subtree being computed once:

```sql
WITH RECURSIVE under(id) AS (…)
… (i.user_id = :user AND i.category_id IN (SELECT id FROM under))
  OR (i.user_id = :user AND i.id IN (SELECT ic.item_id FROM item_categories ic WHERE ic.user_id = :user AND ic.category_id IN (SELECT id FROM under)))
```

A condition on `items` (`filedUnder`, `reading.go`), never a join: an item comes and counts once, and the cursor pages, the pinned first and the search do not change. À trier stays `category_id IS NULL`.

The user stands on both sides of the `OR` and nowhere else in the query, and `:user` is a placeholder or a column of the outer query, not `i.user_id`. Written in front of the `OR`, alone as first drawn here or in addition, it makes SQLite read every item of the user; in the form above it searches each side by its index. Measured on the Mac, 5,000 items of 15 KB:

| Query | User in front of the `OR` | On both sides only |
| --- | --- | --- |
| Count of 24 categories (11 ms before this change) | 3.3 s | 16 to 23 ms |
| First page of a small category | 7.8 ms | 2.7 ms |
| First page of a category holding most of the items | 19 ms | 20 ms |

So `listQuery` names the user once and for all: in `filedUnder` with a category, in front without one (RG-90). `TestCategoryCountQueryPlan` and `TestCategoryListQueryPlan` hold the searches, `TestCategoryListIsOfOneUser` the isolation. A search starts from its words, with a category or not.

### D4. Merge, deletion, purge

- **Merge**: `itemMoves` reads the live items whose main category or one of the others is merged. For each, `into` is applied to the whole, then the rule of D2 (a set, main left out). The item is written once, with one `change_seq`, in the order of the ids, before the tombstones as today. `user_edited` does not change. No property test of the category merges existed (`storetest/merges.go` only dates merges of types and tags in the past): `store/item_categories_test.go` brings one, a naive model of the tree, the items and the merge, written from the rules, against which it checks the categories of each item, every number, every list and what can be deleted, on random trees.
- **Deletion of a category**: `hasItems` also looks at `item_categories` of live items.
- **Deletion of an item**: its rows go in the same transaction. The purge gets `purgeItemCategories`, and `purgeCategories` one more `NOT EXISTS`.

### D5. Export

One file, in the folder of the main category. `other_categories` comes after `category`, only when there is one: a list of paths in the form the app shows, « IA › Modèles », readable by Obsidian, which does not show lists of lists (unverified). A category gone is left out.

### D6. Copy version 11

`item_categories (item_id, category_id)`, live and `next`, filled from `item` (`$.secondary_category_ids`, absent = none), without the id `items.category_id` holds. It follows `item_tags` everywhere: `createNextCopy`, `tablesOf`, `dropNextCopy`, `replaceCopy`, `writeItemRow`, `deleteItem`, `openCopy`. `summaryOf` carries the member; the names come from it, not from the table: an item of the review may not be in the copy, and its names must still be found. Entry 11 therefore completes the summaries of the items that have some, from `item`, in the same transaction. The number is written once, in `SCHEMA_VERSION`, which a test compares to the length of `MIGRATIONS`; the entry assumes nothing but the tables of the version before, so that it can follow another one.

- **Filter**: `selectionOf` as D3. **Names**: `Names` gains `otherCategories: { id, name }[]`, in the order of the tree.
- **Numbers**: `categoryTree(rows, filed)`, `filed` being `{ single: Map<id, n>, several: number[][] }`: the items in one category, by category, then the categories of each other item. The first are summed as today; each of the second adds one to the union of its categories and of those above them. « Organiser », which recomputes the tree on its draft, keeps the same function.

### D7. One write for the whole

`setCategory` becomes `setFiling(itemId, { main, others })`, queued under the kind `category` with both members, always. Leaving `secondary_category_ids` out when it is empty would be wrong: a former write may have reached the server without its answer, and the one that replaces it must erase what it left. `overlay.ts` applies the rule of D2; a write queued by an older app, without the member, keeps the others.

### D8. App: one tree, two sheets

- **The brick**: `CategoryTree`, `ShelfRow` and the unfolding of `useUnfolded` move to `features/classification/tree/`. `CategoryTree` takes `rows`, `onToggle`, `onChoose` (a row without subcategory), an optional first row under an unfolded category (« Tout Tech », given by the shelves only), and per row its menu, a control at its left and one at its end; « Nouvelle catégorie » stays with the shelves. *As built*: `CategoryTree` takes `rows` and a function that draws each one from what it shows (`CategoryRowProps`), rather than one row with every slot: the shelves give `ShelfRow` (a control with a menu, a link), « Ranger » `FilingRow` (one or two controls beside a third), and both share their inside, `RowContent`. `shownRows(tree, unfolded)` is pure. The shelves change neither look nor behaviour; their tests pass unchanged.
- **`filing.ts`** (pure): a filing is `{ main, others }`, `others` in order. `openFiling` puts them in the order of the tree, the only one known at the opening (the contract gives a set), and leaves out a category the copy no longer holds. `toggle(id)` checks (without a main one it becomes it, else last of the others) or unchecks (the main one gives its place to the first of the others; none left, À trier). `makeMain(id)` exchanges, the former main one first of the others: unchecking the new one brings it back. `isFull` stops at the 50 others the contract takes: one more is refused by an alert, « 51 catégories au plus », before anything is written, since the server would refuse the whole write and the queue drop it.
- **`FilingTree`**: the tree with these gestures, controlled (`filing`, `onChange`): the box at the left of the icon, « Principale » or « En principale » at the end. The box of a category that has subcategories is a control of its own, the rest of its row unfolds; another row is one control. « En principale » goes under the name when both do not fit on a line (checked with Yoga itself, not on a device: a first layout crushed the name of a deep category). Its own unfolded set, starting from the categories above each checked one; checking later neither unfolds nor folds. VoiceOver: role checkbox and its state, « catégorie principale » in the label, « En principale » as an action of the row too.
- There is no row « À trier »: unchecking everything leads there, and the sheet says it.
- **« Ranger »** (`FilingSheet`): `FilingTree` whose `onChange` writes at once. The item is read anew at each opening (`useOpenedItem`): the queue first, once every write asked before is in it, then the copy, the names coming from the item with its writes. The entry of the fiche is not enough: it is read again only once the copy was written, which a full sync may delay, and a sheet that started from it sent the former state back. The sheet then follows the item. A choice is shown until a read made after the queue had it (`useChoice`, one per field), which says what the item is: a write refused, or a category merged elsewhere, shows at once; the order of the checks is kept while it is the same filing. A write the queue could not keep is said, and that field alone goes back.
- **« Corriger »**: `FilingTree` on its draft, written by « OK », on the same read; followed until the first change. « OK » asks for every changed field at once, so that all are in the queue even while the copy is slow to be written; one the iPhone could not keep is said, the sheet stays open with its draft, and « OK » again writes that one alone. A category that leaves the copy leaves the draft alone (`carriedOver`): the copy does not say into which one it was merged, but the item does when it was in it; one only checked in the draft is dropped, and the first of the others takes the place of the main one; a draft left without any goes back to the filing of the item, since only the user puts it in À trier. `CategorySheet` goes.
- **The type**: one list, `ContentTypeList`, at the bottom of « Ranger » (the sheet stays open) and alone in its own route, opened by the line « site · type · N min » of the header, whole, for a target of 44 points (one touch writes and closes). « Nouveau type » opens `type/new` over the sheet; the created type joins the list at the next read of the copy and is not given by itself.
- **« Annuler »**: `useToast`, shown when the sheet goes away, whatever closed it: a sheet covers the message (`app/_layout.tsx`). It writes back what the item was just before the first change made in the sheet. `category` or `content_type` then stays a manual correction if the server had received the change: two real changes were made (RG-60). A type cannot be cleared (`ItemPatch`), so a first type has no « Annuler »; given with categories, « Annuler » brings these back and says « Le type reste : Note. ». When a category to bring back is no longer in the copy, none is written and it is said. An item that is no longer where the last change put it (moved or merged from elsewhere, or that change refused) gets no message for that field, hence no « Annuler » that would undo what the user did not do; the changes before a refused one are then not said either.

## Rules: exact text for `docs/metier.md`

« ADR-0052 » becomes a link to `adr/0052-categories-secondaires.md` once in `docs/metier.md`.

**RG-50** becomes:

> Chaque élément a une **catégorie principale**, celle de son sujet principal, qui donne sa couleur, son icône, son chemin et son dossier d'export. Il peut aussi être dans d'autres catégories, dites **secondaires**, à n'importe quel endroit de l'arbre ; on le retrouve aussi dans celles-ci. La première donnée est la principale ; retirer la principale donne sa place à la première des autres. Un élément sans catégorie est dans « À trier ». L'IA propose trois catégories au plus en tout, la principale comprise ; l'utilisateur en ajoute autant qu'il veut. Ce qui est transversal passe par les tags. *(Réécrite avec Ghislain, 22 décembre 2026 : auparavant, une seule catégorie, ADR-0052. Jusqu'au change `analysis-prompt-13`, l'IA ne donne que la principale.)*

**RG-51**, after « comprennent toutes ses sous-catégories, à tous les niveaux. »:

> Un élément y compte une seule fois, même s'il est dans plusieurs d'entre elles. *(Complétée le 22 décembre 2026.)*

**RG-60**, after « Renvoyer un élément dans À trier est une correction de sa catégorie. »:

> La catégorie principale et les secondaires forment un seul champ : changer l'une ou l'autre les verrouille ensemble. Renvoyer un élément dans À trier le retire de toutes. *(Complétée le 22 décembre 2026 avec Ghislain.)*

**RG-74**, at the end:

> La fusion vaut aussi pour les catégories secondaires : la cible y remplace la source, et un élément qui était dans les deux n'est plus qu'une fois dans la cible, comme principale si l'une des deux l'était. Une catégorie qui n'est que secondaire pour un élément n'est pas vide et ne se supprime pas. *(Complétée le 22 décembre 2026 avec Ghislain.)*

**RG-91**, after « Les images sont incluses. »:

> Un élément qui a des catégories secondaires a un seul fichier, dans le dossier de sa catégorie principale ; son en-tête porte aussi le chemin des autres. *(Complétée le 22 décembre 2026 avec Ghislain.)*

## Vocabulary

For `docs/glossary.md`:

- **Catégorie**: « Une seule catégorie par élément » becomes « Un élément a une catégorie principale et, s'il le faut, des secondaires ».
- **Catégorie principale** (`category_id`) and **catégorie secondaire** (`secondary_category_ids`, table `item_categories`). In the app a secondary one is said « Aussi dans … », never « secondaire ».
- **Ranger** (`filing`): give an item its categories, from its fiche. **Corriger** stays the sheet of the three fields.

## Decisions taken alone

Accepted as a whole by the coordinator on 22 December 2026. The gestures of « Ranger » are not among them: they are those of the mockup Ghislain approved, with « À trier » reachable by unchecking everything.

1. An item without a main category has no other: À trier keeps its meaning. The server refuses others without a main one rather than choosing one.
2. A category above or below the main one is allowed by hand, against the scoping study: numbers count distinct items, so nothing is counted twice.
3. One manual correction for the whole.
4. 50 per body is a technical bound, which the app states and never lets a write cross: « as many as he wants » (RG-50) stops there. An item in 51 categories is not expected.
5. An item only « also » in a category keeps it from being deleted; nothing is removed in silence.
6. `other_categories` in the export; « Aussi dans … » in the review and in the header.
7. A row of a list always shows the main category, even on the page of another one.
8. « Ranger » stays open after a change, since several can follow; the choice of the type closes, since it is one.
9. « Annuler » comes once, when the sheet closes, and brings back the state before its first change; none when the filing ends as it began, nor when the item is no longer where the last change put it.
10. The types are at the bottom of « Ranger », as in the mockup. The type of the header also opens them alone: under a long tree they would be far from the finger.
11. After « En principale », the former main category is the first of the others, as in the mockup.
12. By the developer of the app, to confirm at the review: what « Annuler » does with a first type and with a category that is gone, and a category checked in « Corriger » then deleted elsewhere, taken out of the draft without a message (D8).

## Risks / Trade-offs

- **The app before the server**: `secondary_category_ids` is unknown to an older server, which refuses the write (`400`): the correction is dropped and said (RG-102). → The NAS updates itself at night (RG-99); the app is rebuilt after.
- **Passing by À trier**: unchecking the only category, then checking another, writes twice; online, the server sees both. → The last write wins (RG-102) and « Annuler » covers the whole; the item is locked either way (RG-60).
- **Numbers of the shelves**: the one place where a wrong total can hide. → `categoryTree` is tested against a naive count on random trees.
- **A category filled by mistake**: it can no longer be deleted while it is « also » the one of an item, and its page shows items of other categories. → The row shows their main one; the merge empties it.
- **Sum of the numbers above the total**: accepted (ADR-0052).
- **Two touches in the same turn**, before the screen showed the first: the second starts from the filing without it, and the first is lost. → Accepted: the box shows it.
- **A copy that fails after the queue took the write**: « Enregistrement impossible » is said of a change that will be sent. → Accepted: the next sync shows it.
- **Conflicts**: `motion-foundation` and the redesign touch `FoldArrow`, the rows and the header; `item-covers`, merged first, took 00033, 0.24.0 and the copy 10. → Group 5 moves the brick alone, in one commit; numbers checked against `main` before the merge.

## Migration Plan

Server first: migration 00034 adds an empty table; an older app ignores the new member and keeps the others when it changes the main category. Then the app: copy 9 → 10 in one transaction, without a full sync. Going back means restoring the backup taken before the update (RG-98).
