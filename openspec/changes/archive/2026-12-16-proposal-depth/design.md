# Design

## Context

`correctedParent` (`internal/store/categories.go`) gives a proposal the root its parent is under. The tree it reads, `categoryTree`, already answers for any depth: `above(id)` returns the chain up to the root, the nearest first, and whether it ends on a live root.

## Decisions

### D1. The limit is on the proposal, counted from the root

A proposed category has at most two categories above it. With `n` categories above the parent asked for:

| `n` | Level of the parent | Parent given |
| --- | --- | --- |
| 0 or 1 | first or second | itself |
| 2 or more | third or deeper | the one of the second level in its chain |

The parent stays in the branch the AI chose, as deep as allowed: « the nearest valid parent » of RG-55. The limit is one constant of the store, `maxProposalParentLevel = 2`.

Nothing else moves: merged parents are followed first (RG-74), a chain that ends on no live root, or loops, still makes a root, and the match by name (RG-54) is made under the corrected parent.

`rootOf(id)` becomes `upToLevel(id, level)`: `id` itself when it is at that level or above, the category of that level in its chain otherwise. The root is its level 1, the parent of a proposal its level 2.

### D2. The prompt speaks of the path

The référentiel gives each category as `id | path | status | description`. The AI can count the names of a path, not a level it never sees: the rule is « one or two names in its path ». « Never its root » becomes « never a category above it », true at every level.

### D3. The envelope keeps its version

Only the description of `parent_id` changes. A new version would send the items of a batch in flight back to the queue (`envelope_version`), and pay their analysis twice, for answers that stay valid. The golden file of the wire schema is refreshed after the paid run, as its test asks.

### D4. A case of the eval set names its tree

`input.json` gets an optional `tree`: absent, the former starting tree; `deep`, a tree of four levels held by `internal/promptev`. An unknown name is refused, like an unknown member.

The deep tree is not the current starting tree: that one may change, and the cost and the expected paths of the cases would change with it. It is written in `promptev`, invented, and a test keeps its `<categories>` block byte for byte, as for the former one.

`expected.json` gets an optional `proposed_under`: the paths of the parents a proposal may have. Without it, a proposal allowed by `may_propose_category` is accepted anywhere, which would say nothing of the depth. A wrong parent is a « catégorie inattendue », not blocking, as for a category.

Three cases:

| Case | What it shows |
| --- | --- |
| `23-spring-boot-deep-tree` | Files in an existing category of the fourth level, not in one above |
| `16-restaurant-bruges` | Proposes a city on the third level, beside « Lille » |
| `24-go-slices` | Files in « Tech › Dev », or in the one of its sub-categories that fits, or proposes directly under « Dev », not higher |

Case 16 expects a proposal and nothing else, as its line of `eval-set.md` always said; a filing in « Voyages & sorties » is reported, and does not block. The path judged is the one Hippo stored, its parent already corrected: the run does not show whether the AI asked for a parent too deep.

### D5. One paid run and one merge for two changes

The run is played from the branch of `free-sections`, which holds this one: the prompt and the wire schema measured are those of both changes, never those of this branch alone. The golden file of the wire schema keeps what was measured, so it is refreshed there, with the report. Both changes therefore reach `main` in one pull request, the one of `free-sections`: production never runs version 6 alone, and no golden file claims a measure that was not made.

What the run must show, written before it is played:

- no blocking failure on any case: one stops both changes;
- case 23 filed in the category of the fourth level in two runs of three at least;
- case 24 never filed nor proposed above « Dev »;
- case 16 under « Voyages & sorties » in the three runs, proposed or filed. If no run proposes a category there, the third level was not seen: the report says so, and Ghislain is asked when the AI should propose (RG-53);
- on the twelve former cases, no more than the 4 unexpected categories in 36 plays of version 5; above, each one is explained before the merge.

**Result** (2026-12-16, report `2026-12-16-prompt-v7-7.md` of `free-sections`, 17 cases played three times, 0.08 $): no blocking failure in 51 plays; step 2 of the prompt and the envelope are those of this change, unchanged.

- Case 23: filed on the fourth level, three runs of three.
- Case 24: filed in « Tech › Dev », three runs of three.
- The twelve former cases: no unexpected category in 36 plays, against 4 with version 5.
- Case 16: filed in « Voyages & sorties », three runs of three, never proposed; the same in the six plays of the two earlier runs of version 7. The third level of a proposal is thus proven by the tests of the store, and was never seen from the AI. When it should propose rather than file in a broader category is a question for Ghislain (RG-53), kept in the backlog.

## Alternatives

- **Moving the twelve cases to the new tree**: every past report would lose its meaning, just after the change of model.
- **No limit for the AI**: Ghislain chose the third level. A limit also keeps a chain of nights from digging one level further each time.
- **Rejecting a parent that is too deep**: an attempt lost, and a paid call, for what a correction settles.

## Risks

- The AI may propose a narrow category where « Dev » would do. The review stays the place where the user decides (RG-72), and case 24 accepts both. The prompt does not say more than RG-53 about when a broader category « fits »: that wording is older than this change, which leaves it alone.
- The same name may exist at two places, « Kubernetes » under « Infra & DevOps » and under « Conteneurs & orchestration ». The AI receives the proposed categories and is asked to reuse them; a merge settles the rest.
