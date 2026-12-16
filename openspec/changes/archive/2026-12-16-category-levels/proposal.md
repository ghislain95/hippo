# Proposal

Backlog story: **E9-01 — Free levels in the category tree** (new epic **E9 — Organise the library**, framed with Ghislain on 2026-12-15 and 2026-12-16). First of four changes: `category-levels`, `category-icons`, `library-shelves` (a single Bibliothèque tab, with « Organiser »), `proposal-depth` (the AI may propose down to the third level).

Rules: RG-11, RG-12, RG-50, **RG-51 (rewritten)**, RG-52, RG-54, **RG-55 (made precise)**, RG-56, **RG-59 (made precise)**, RG-72, RG-74, RG-77, RG-90, RG-91, RG-96, RG-97 · ADRs: **ADR-0010 (its two-level limit replaced by a new ADR)**, ADR-0009, ADR-0017, ADR-0018, ADR-0022, ADR-0033, ADR-0035.

## Why

Ghislain wants Dev, IA, Infra & DevOps and Actu tech under one category, « Tech ». Their subcategories become a third level, which RG-51 forbids, and the app refuses to move a category that has subcategories. He does not want the limit raised by one: he wants to file and refile his categories freely.

## What Changes

- **Decisions taken with Ghislain (2026-12-16)**:
  1. The tree has **no maximum depth** for the user.
  2. He moves his real categories **himself, in the app**: no data migration reorganises anything.
  3. The AI **files** at any depth, and will **propose** down to the third level. That last part comes with `proposal-depth`, with its prompt change and its eval run.
- **RG-51 rewritten**: a category may be under any other one, at any depth, except under itself or one of its own descendants.
- **RG-59 made precise**: a category without a colour of its own takes the colour of its nearest ancestor that has one.
- **RG-55 made precise** for this change: a proposal whose parent is at the second level or deeper goes on being attached to the nearest category allowed to receive it, the root of that branch. Nothing changes in what the AI may create. Until `proposal-depth`, a category proposed for « Dev » is thus created directly under « Tech » once « Dev » is under it.
- **Moving a category moves its whole subtree**: its subcategories follow, its items are not written (pins, reading and manual corrections untouched).
- **Creating** a subcategory is allowed under any category.
- **Merging** works at any depth: the subcategories of the same normalised name are reunited level after level; merging a category into one of its own descendants is refused. Merged into a category above it, a category gives its place to the one of the same name it holds.
- **Counts and filters** of a category cover all its descendants, on the server and in the local copy.
- **The référentiel** sent to the AI lists every category with its full path, whatever its depth. A two-level tree gives exactly the same bytes as today.
- **The app** shows, files, picks, merges and moves categories at any depth: Explorer's tree, « Emplacement », the merge sheet, « Corriger », the category filter, the path on a card and a fiche. « Couleur de la catégorie racine » becomes « Couleur de la catégorie parente ».
- The answer `category-too-deep` disappears from the contract; a move that would close a loop gets its own problem type, `category-loop`. **BREAKING** for a client that matched the old type; the only client is the app, which keeps a message for an unknown problem.

## Non-goals

- Collapsible lists, icons, the order chosen by the user, « Organiser », « Déplacer vers… » and the merge of the two tabs: `category-icons` and `library-shelves`.
- Any change to the prompt, to the envelope or to what the AI may propose: `proposal-depth`.
- Reorganising the starting tree of a new user: with `category-icons`, which touches that list anyway.
- Moving Ghislain's categories for him.
- A configurable limit. The depth is bounded by what the user builds; every walk of the tree must end even on a corrupted loop.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `category-management`: moves, parents, counts, displayed colours and merges at any depth; the two-level refusals disappear, the loop refusal appears.
- `classification`: the référentiel lists every depth; the correction of a proposal's parent is stated at any level.
- `classification-actions`: the offered places, « Nouvelle sous-catégorie », the merge targets and the explanations.
- `explore`: the tree at any depth, with its counts.
- `offline-cache`, `offline-sync`: the tree, counts and category filter read from the copy; the displayed colour of a descendant.
- `item-reading`: the category filter covers every descendant.
- `library`, `item-fiche`: the whole path of a category.
- `review-screen`: the path above a proposed category, which the user may have moved deeper.
- `markdown-export`: folders nested as deep as the tree (already so in the code; the spec says two levels).

Checked against the specs and left out: `item-analysis` (an answer names a category by its id, at any depth), `item-deletion` (the purge repeats until nothing goes), `review`, `today`, `settings-screen` and `user-isolation` (their requirements hold as written).

## Impact

- **AI cost**: none. The référentiel grows by the longer paths only, a few tokens.
- **Private items**: no new path to the AI. The référentiel still carries names and descriptions of categories only (RG-52).
- **Persisted data**: no migration. `parent_id` already allows any depth (ADR-0010). Nothing is rewritten at deployment.
- **API contract**: descriptions and problem types; no field added or removed.
- **Prompt, fiche schemas**: none.
- **Dependencies**: none.
- **Rollout**: the server updates itself at night (RG-99), the app only when Ghislain installs it. The installed app cannot create a third level, and the AI cannot either before `proposal-depth`, so an older app meets a deeper tree only if another iPhone was updated first: it then hides the third level, without losing anything. Every iPhone is updated before the categories are moved. A server rolled back to an older image hides that level too. A newer app on an older server gets a refusal, which it says.
- **Parallel work**: `haiku-5-5` (Reels session) edits the prompt files and `spec-v1.md`; the watch session edits `metier.md` and takes migrations. This change takes neither migration nor prompt. ADR number taken when merging.
- **Docs**: `metier.md`, `glossary.md`, `spec-v1.md`, `backlog.md`, the new ADR, ADR-0010's status, `docs/prompt/README.md` (correction of the parent).

User QA: no checklist. Ghislain uses Hippo daily and sends his feedback (agreed on 2026-12-08); the simulator check on iPhone 18 Pro is done by the agent.
