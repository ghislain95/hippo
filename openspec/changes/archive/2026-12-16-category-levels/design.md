# Design

## Context

The table `categories` already holds a tree of any depth: `parent_id`, a composite foreign key that keeps the parent within the user, a unique index on the name under a parent. The two levels live in the code: the checks of the store, queries that look one level down, a référentiel and an app tree written as two nested loops. Relaxing the checks alone would lose the third level in silence (the AI would not see it, the app would not show it, the counts would miss it). See `proposal.md` for the decisions taken with Ghislain.

## Goals / Non-Goals

**Goals:** every read and write of the tree works at any depth and always ends; nothing changes for a tree of two levels, except the texts listed in D9.

**Non-Goals:** those of the proposal. In particular, neither the prompt nor what the AI may propose changes.

## Vocabulary

- **subcategory** (« sous-catégorie »): a category that has a parent, at any level. **Below** X: every subcategory under X, at any level; **directly under** X: one level only. **Parent** (« catégorie parente »): the category directly above. **Path** (« chemin »): the names from the root down. **Root** is unchanged. The glossary is updated in the same change; no other term is new.
- `loop`, as in `category-loop`: a category that would be below itself.

## What is touched

- **Contract** `api/openapi.yaml`: descriptions of `listItems` (`category`), `listCategories`, `createCategory`, `updateCategory`, `mergeCategory`, `sync`, and of `Category`, `CategoryCreate`, `CategoryPatch`; the table of problem types (D2). No field, operation or schema is added or removed.
- **Backend**: `internal/store` (new `category_tree.go`; `categories.go`, `category_edit.go`, `category_merge.go`, `sync.go`, `reading.go`), `internal/analysis` (`referentiel.go`), `internal/httpapi` (`categories.go`, `problem.go`), comments of `internal/classification`. `internal/export` already nests at any depth: one test is added.
- **App**: `features/offline` (`queries.ts`), `features/explore`, `features/classification`, `features/library`, `features/review`, `ui` (indentation).
- **Migration: none.** No row is rewritten at deployment. **Prompt, envelope and fiche schemas: none** (D8).

## Decisions

### D1 — One reading of the tree in Go, SQL recursion for items only

A new unexported type of the store reads the live categories of one user (a few dozen rows) inside the caller's transaction, and answers every question about the shape:

```go
func readCategoryTree(ctx context.Context, tx *sql.Tx, userID string) (categoryTree, error)

func (t categoryTree) children(id int64) []categoryRow    // directly under, by id
func (t categoryTree) below(id int64) []int64             // every level, each parent before its children, by id within a parent
func (t categoryTree) isBelow(id, ancestor int64) bool
func (t categoryTree) rootOf(id int64) (int64, bool)      // false when the chain ends on a row that is not live, or loops
func (t categoryTree) inheritedColor(id int64) *string    // nearest category above with a colour
func (t categoryTree) displayColor(id int64) string       // its own colour, else the inherited one, else the default
```

It serves the loop check (D3), the colours (D4), the merge (D5), the parent of a proposal (D6). Every walk keeps the ids already seen, so it ends on a loop. `SyncCategory.RootColor` becomes `InheritedColor`.

Two places start from the items and stay in SQL, with a recursive common table expression: `item_count` (`syncCategoriesSelect`) and the filter `category` (`listQuery`).

```sql
WITH RECURSIVE under(id) AS (
  SELECT c.id
  UNION
  SELECT s.id FROM under JOIN categories s ON s.parent_id = under.id
  WHERE s.user_id = c.user_id AND s.deleted_at IS NULL)
SELECT id FROM under
```

`UNION`, never `UNION ALL`, and **no depth column**: rows are dropped only when the whole row was already seen, so a depth column would make a loop endless (<https://www.sqlite.org/lang_with.html>, « Recursive Common Table Expressions »). That is also why the nearest colour is computed in Go: in SQL it needs an order by depth.

Run on 2026-12-16 with `modernc.org/sqlite v1.64.0` (SQLite 3.54.1, the version of `backend/go.mod`): the expression may refer to the outer row, it ends on a loop of two, and the plan keeps `SEARCH i USING INDEX items_user_category (user_id=? AND category_id=?)`, which `TestCategoryCountQueryPlan` pins.

*Rejected*: a stored depth or path column (a migration, and a second truth to keep right at each move); an index on `parent_id` (a migration for a table of a few dozen rows).

### D2 — `category-loop` replaces `category-too-deep`

`400 urn:hippo:problem:category-loop`, « Une catégorie ne peut être placée ni sous elle-même ni sous une de ses sous-catégories. », for `updateCategory` only. A creation cannot close a loop. A merge into the category itself or below it stays `invalid-merge-target`, whose text becomes « … ni dans elle-même ni dans une de ses sous-catégories. ».

Order of the refusals, unchanged otherwise: form, `404`, `unknown-category`, `category-loop`, `name-taken`.

### D3 — A move writes one row, and the loop check is now explicit

Today « it has subcategories » is the only thing that prevents a loop. The new check is `isBelow(newParent, id)` or equality, on the tree read in the write transaction. `BEGIN IMMEDIATE` leaves no room between the check and the write ([conventions](../../../../docs/dev/conventions-backend.md), « Stockage SQLite »).

The categories below keep their `parent_id`, the items their `category_id`: neither is written, so pins, reading and corrections cannot change. An answer of the AI names a category by its id, so a move while a batch is out changes nothing for it; a scenario proves it.

### D4 — A changed displayed colour is written on every category that shows it

The contract says that a category whose `display_color` changes comes with the next sync. So after an edit or a merge, the store compares the displayed colours before and after, and gives a new `change_seq` and `updated_at` to each live category whose colour changed and that the operation did not write already. Each parent comes before its children. It replaces `touchInheriting` and its condition « is and stays a root ». A category with its own colour stops the walk by itself: nothing below it changes.

The copy of the phone derives the colour alone (D7), but the installed app reads its parent's `display_color`, and the server's answer must not change silently.

### D5 — A merge is a recursive reunion, planned before any write

`planMerge` walks the two branches together. For a pair (from, into), each category directly under `from` either joins the one of the same normalised name directly under `into`, which makes a new pair, or moves under `into` with all it holds.

**The merged category never counts as a twin.** Merged into a category above it, it is itself among the children reunited. « Infra › Cloud › cloud », merged into Infra: the twin of the lower « cloud » would be the « Cloud » being deleted. It moves under Infra instead. One level further, « Tech › Dev › Outils › Dev › Outils » merged into Tech meets the same case inside the reunited branch. Only the merged category can be in this position: the target is not below it, so no other target of a pair is either.

**Its name is released first.** The unique index would refuse the lower « cloud » under Infra while « Cloud » lives there, and the tombstone must stay last for the sync. So the first write of a merge sets the `name_key` of the merged category to `NULL`, which the partial index ignores (checked on the pinned driver). It takes no `change_seq`, since `name_key` is not synced. The tombstone then writes the empty key as today, in the same transaction: no reader and no restart (`fillCategoryKeys`) can see the `NULL`.

Order of the writes, each with its `change_seq` except the first:

1. the name released;
2. the targets made active, each pair on its own;
3. the categories moved, then those whose displayed colour changed (D4);
4. the items, by id;
5. the tombstones, the deepest first, the merged category last.

A copy cut between two pages thus never holds a row whose category it has just lost. The purge is unchanged: it repeats until nothing goes, at any depth.

The log line keeps its members: `moved_subcategories` and `merged_subcategories` count every level.

### D6 — A proposal still goes to a root

`correctedParent` follows a merged parent to its final target, then takes `rootOf` it; without one, the proposal becomes a root. Nothing else changes in what the AI may create (RG-55).

**Consequence until `proposal-depth`**: once « Dev » is under « Tech », « Dev » is no longer a root. A category proposed for it is created directly under « Tech », and the search for an existing name (RG-54) looks there too. Nothing is lost, and the user can move the proposal in one gesture.

### D7 — The app: a recursive tree, flattened once

`CategoryNode` becomes recursive (`subcategories: CategoryNode[]`). One pure helper gives every list its rows, in order:

```ts
export type CategoryRowOfTree = { category: CategoryNode; parents: Category[]; depth: number };
export function flattenTree(tree: CategoryNode[]): CategoryRowOfTree[];
```

Explorer, « Emplacement », « Fusionner dans… », « Corriger » and the category filter all read it, as `findInTree` does. Five hand-written double loops disappear.

- **A loop is a normal state of the copy.** The sync orders rows by their last write. Say Dev is under Tech, then Dev becomes a root, Tech goes under Dev, and Dev is recoloured: Tech comes before Dev. A sync cut between the two leaves each under the other until the next one. A tree built from its roots would show neither. So among the rows no root reaches, the category of smallest id of each loop becomes a root of the tree, and the others follow under it. A category below a loop keeps its parent, even when its own id is smaller. Every category is given exactly once. Paths, counts and colours are read on this tree, so they agree with what Explorer shows.
- A category whose parent is not in the copy is listed among the roots, with those below it, as today.
- **Colour**: the nearest own colour going up, else the `display_color` of the highest category reached.
- **Filter**: the recursive expression of D1, on the copy.
- `LibraryEntry.category.root` becomes `parents`, root first, and `categoryPath` joins the names. The card, the fiche, the review, « Échecs » and « Reprendre » follow. The path is never cut: it wraps, as today.
- `categoryNames` becomes `categoryPaths`, for « Sous Tech › Infra & DevOps » on a proposal. « Emplacement » shows the same path. The message of a taken name keeps the parent's name alone.

### D8 — The référentiel goes down the tree; the prompt does not change

`Referentiel` writes each category, then those under it by id, with the path as prefix. For two levels this is the order and the text of today: a test compares the bytes with a block recorded **before** the code changes. The prompt, the envelope and the tool schema are not touched, so the eval set is not played (ADR-0006, `docs/prompt/README.md`). The part of the prompt that says « deux niveaux maximum » speaks of what the AI may propose, which stays true; `proposal-depth` changes both and plays the eval set on a deep référentiel.

A live category that no root reaches (a loop, a missing parent) is not listed, as today.

### D9 — What changes on the screen

- **Indentation**: one function in `ui/`, used by `ExploreRow`, `ChoiceRow` and `OptionRow`: `spacing.lg + min(depth, 4) * step`, the step being `spacing.xl`, or `spacing.sm` at the accessibility text sizes (`ui/textScale`), where the larger one breaks words in the middle (seen on the simulator). It is a hook (`useIndentation`), so that a row drawn follows a change of the text size. It grows until the fifth level, as in the mock-up shown to Ghislain. On a 390-point screen about 175 points are left for a name in Explorer at the fifth level: it wraps and is never cut. Beyond, VoiceOver reads the whole path in Explorer.
- **Where a category is, for VoiceOver**: with free levels, two branches often hold the same name. « Emplacement », the merge sheet, « Corriger » and the category filter read « Outils, dans Tech › Dev » as Explorer does, by the same helper (`placeLabel`); a root keeps its name alone. The visible text does not change: the setting in shows it.
- « Couleur de la catégorie racine » becomes « Couleur de la catégorie parente »: at the third level the root may not be the one that gives the colour.
- « Une catégorie qui a des sous-catégories reste une racine (deux niveaux au plus). » becomes « Ses sous-catégories la suivent. ».
- « Nouvelle sous-catégorie » is offered on every category.

## Guarantees

- **`user_id` (RG-90)**: `readCategoryTree` filters by user; each step of the recursive expression filters by user too; the composite foreign key refuses a parent of another user. The isolation sweep gets a tree of four levels for both users.
- **Private items (RG-12)**: no new path to the AI. The référentiel carries names and descriptions of categories only, as RG-52 says, and no item. The existing test « Managing categories sends nothing to the AI » plays on a deep tree, with moves and merges.
- **Budget (RG-81)**: no path that sends is touched.
- **Logs**: ids and counts only, as today.

## Risks / Trade-offs

- **A partial relaxation loses a level in silence** → the reads are made deep before any check is relaxed (Migration Plan), and each has a scenario at three levels or more.
- **The server is rolled back to an older image once the tree is deep** → no data is lost, but that version hides the third level from the AI and from the counts, and refuses to move what is there. Going forward again repairs it.
- **An app not updated meets a deep tree** (a second iPhone, for example) → it hides the third level from its lists and counts; an item there still opens, with a shorter path. Update the app on every iPhone before moving categories.
- **The AI files worse in a deep tree** → not measured here; `proposal-depth` plays the eval set. The paths are explicit, and a two-level tree is unchanged.
- **Very long export paths** (ten levels of fifty characters) could exceed what iOS extracts → accepted: no limit is set, and the archive itself is valid.

## Migration Plan

1. Contract texts and generated code.
2. Backend: deep reads (counts, filter, colour, référentiel, parent of a proposal), then writes (create and move, then merge). `category-too-deep` leaves with the last one, so each group leaves `make check` green.
3. App: the recursive type and `flattenTree` first, then the callers, then `root` and the old texts removed.

The server updates itself at night; the app is installed by Ghislain. Either order works: a newer app on an older server shows its refusal as is.

No open question blocks the implementation.
