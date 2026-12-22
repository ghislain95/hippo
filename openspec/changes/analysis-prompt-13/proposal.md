# Proposal

Backlog story: **E9-10** (new, epic E9, « Mieux classer, fiches complètes »), after `content-type-create` (E9-08) and `secondary-categories` (E9-09). It closes the analysis half of points B3, B4 and D framed with Ghislain on 2026-12-22, and stores two fields for the web supplement and the related items (points C5 and C6: `web-supplement`, E9-12, and `related-items`, E9-11).

Rules amended, exact texts in `design.md`: **RG-12, RG-34, RG-35, RG-50, RG-52, RG-53, RG-57, RG-60, RG-103**, tables of §6 and §7. Rules that hold as they are: RG-14, RG-33, RG-36, RG-37, RG-39, RG-41, RG-42, RG-51, RG-54, RG-55, RG-56, RG-61, RG-62, RG-63, RG-64, RG-72, RG-74, RG-79, RG-81, RG-90, RG-91, RG-92, RG-105, RG-130, RG-132.

ADRs applied, none contradicted, none new: ADR-0005, ADR-0006, ADR-0007, ADR-0009, ADR-0010 as amended by ADR-0052 (secondary categories), ADR-0021, ADR-0022, ADR-0023, ADR-0027, ADR-0032, ADR-0035, ADR-0043.

Numbers taken from `main` just before the merge: migration 00035, prompt version 13, envelope version 2. The contract keeps its version unless a description generated from the fiche schemas counts as a change (D10).

## Why

- **The AI files with too little to go on.** It receives the bare key and name of a type, 15 of the 25 starting categories have no description, and nothing tells it what Ghislain already put in a category.
- **One category is not enough.** Since `secondary-categories` an item can be in several, but only by hand.
- **« Quatre au plus » loses information or welds subjects together.** A complete fiche with five free sections was refused by the rule and accepted by Ghislain (case 09, 2026-12-21): all the important information first, the number of sections does not matter.
- **A type corrected by hand gives the wrong fiche.** The request does not say it, so the AI writes for the type it would have chosen, and Hippo stores a `tip` fiche under the type « Recette ».
- **A type created by the user is unknown to the fixed text**, which ties the generic fiche to proposed types only.
- **Two later changes need the analysis to say more**: what the item is about, and what is worth searching on the internet. Asking for both now avoids paying for a third trial of the whole prompt.

## What Changes

- **A référentiel that shows how Ghislain files**: the sentence « Quand l'utiliser » of each type, a description for every starting sub-category, the number of items of each category and up to three titles of its items, those he filed himself first. Public items only.
- **Fewer proposals, better ones**: a new category only if it will serve again, never a synonym of one that exists, even proposed, anywhere in the tree.
- **Three categories at most by the AI**, the main one first. A secondary one only when a part of the content is really about another subject, always an existing category. An unknown one, or one that does not suit, is ignored and the answer stays valid; an unknown main one rejects it, as today.
- **As many sections as the content asks for**, one per subject, in the order useful for reading. The bound of four disappears from the rule, the prompt, the schema and the code. Nothing invented, nothing repeated, no filler: these rules do not move.
- **The type and the category corrected by hand are sent to the AI**, and a fiche that is not in the format of the corrected type is refused, then asked again (RG-35).
- **The generic fiche for every type without a format of its own**: proposed, accepted or created.
- **Two new fields, kept and not shown yet**: one to three subjects, proper nouns first; one question to search on the internet, for a link only: the essential of a tool, the exact name of a product or a place, what changed since an old version, an answer only another page gives. Empty most of the time, never drawn from the capture note.

## Impact

- **AI cost**: about +0.10 $ a month at 300 analyses (estimate, not measured): some 1,200 tokens more in the fixed part, 2,000 to 3,000 in the référentiel, longer fiches. No new call. The budget check before every send does not change (RG-81).
- **Paid trial**: about 0.40 $ expected, 0.70 $ as the sum of the hard caps of its two steps, 0.90 $ at most with a replay, out of the 1.50 $ Ghislain set for this change and two later trials. Each step waits for his yes.
- **Private items**: the référentiel now holds titles of items, a new path to the AI. Titles and numbers come from public items only, and are read again just before every send. Four tests put a private item in every category and look for it in the batch, the immediate analysis, the answer asked again and the second pass.
- **Persisted data**: migration 00035: `items.web_question`, table `item_subjects`, and a description for the starting types and sub-categories **that have none**. Nothing the user wrote changes. Fiches already written stay as they are.
- **API contract**: no route and no field. The generated description of the free sections changes, since fiches are part of the contract.
- **Prompt and fiche schemas**: prompt 13, envelope 2; two descriptions of the fiche schemas, whose versions do not move. Ten new eval cases, six extended.
- **Deployment**: a batch sent with the envelope 1 and read by the new version goes back to the queue, and is paid twice. Update while no batch is under way.

**User QA: yes**, by daily use: no screen changes, but items come filed in several categories and fiches may be longer.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-analysis`: the corrected type and category in the message, the format of a corrected type, the three new members, sections without a bound.
- `classification`: descriptions, numbers and titles in the référentiel, three categories at most, the generic fiche of a type without a format.
- `item-deletion`: the subjects and the question go with the item.
- `content-type-management`, `offline-sync`, `category-management`: scenarios reworded, since the starting types and sub-categories have a description and a corrected type its own format. Their behaviour does not change.

## Non-goals

- Searching the internet, showing a supplement, or showing related items: each has its own change. The two fields are read by nothing yet.
- Showing who chose a secondary category, or any other change to the app.
- Reviewing the whole library in one pass to merge or rename categories (option 2 of the study): goes to the backlog.
- Rewriting the fiches already stored. A reanalysis asked by hand writes them with the new prompt.
- A template of its own for a created type.

## Open questions

None blocks the change. Three choices touch Ghislain's data or rules and are listed first under « Decisions taken alone » in `design.md`: filling the empty starting descriptions, keeping a fiche of another format when the item became private during the call, and the check that drops a question holding words of the capture note.
