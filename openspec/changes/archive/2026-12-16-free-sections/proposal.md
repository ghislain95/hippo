# Proposal

Backlog story: E7-02 (« Sections libres dans chaque fiche »), epic E7.

Rules: RG-12, RG-34, RG-35, RG-37, **RG-39 (amended)**, RG-40 to RG-42, **RG-43 (amended)**, RG-44, RG-64, RG-81, RG-90, RG-91, **RG-103 (new)** · ADRs: ADR-0006, ADR-0007, ADR-0011, ADR-0017, ADR-0035, ADR-0043 (none is challenged).

## Why

The template of a fiche decides in advance what a content may hold. What has no field is lost: in the eval set, the fiche of a Java library (case 08, type `resource`) loses 16 to 18 facts in every run of the last gate: the Java and Spring Boot versions, its own version, its three options (`backend/testdata/eval/reports/2026-12-16-prompt-v5-2.md`). RG-41 calls that a bug, and the second pass (RG-39) had to be closed to this type, for lack of a place to write them.

Agreed with Ghislain on 2026-12-16: the templates are good and stay. The AI follows the template of the type, and may add **free sections** when something important of the source has no place in it: only when useful and present in the source, no filling, nothing invented.

## What Changes

- **Free sections (RG-103)**: the fiches `tutorial`, `tip`, `recipe`, `place`, `resource` and `note` may end with sections made of a heading, a text and, when needed, code. `tech_article` and `generic` already have sections of their own, which play this role.
- **Shown after the template**, with the look of the existing sections, found by the search and written in the Markdown export.
- **The second pass covers `resource` fiches (RG-39)**. The counters of a code repository (branches, tags, stars…) are no longer taken for lost facts.
- **Prompt**: when to add a free section, when not to, four at most. Next free version at merge time.
- **Eval set**: case 08 must keep its versions and options, the short cases must stay short, and two new fictional cases.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-analysis`: the free sections in the request, the validation and the stored fiche; the second pass of a `resource`; the repository counters.
- `item-fiche`: the free sections after each template.
- `markdown-export`: the free sections in the file of an item.

## Non-goals

- Changing the fields of a template, adding a type, or a new screen.
- Editing a free section, or hiding it: the fiche is not editable (RG-44).
- Reanalysing the existing fiches: they stay valid as they are. « Relancer » redoes one by hand (RG-63).
- Showing the free sections in « Pas à pas », which shows the ingredients and the steps only, as today.
- Finding a lost idea that holds no figure, option nor command: still not checked (RG-39).

## Impact

- **AI cost**: about 0.10 to 0.30 $ more a month at 20 items a day, mostly the second passes of `resource` fiches (about 0.0025 $ each); the budget guard is unchanged (RG-81). One paid run of the eval set, about 0.15 $, 0.60 $ at most, **which needs Ghislain's agreement**.
- **Private items**: no new path to the AI (RG-12). The second pass, with its guards, now also runs for a `resource`; a test proves that an item made private in between is not sent.
- **Persisted data**: no migration. The fiches already stored stay valid and are not rewritten.
- **API contract**: one optional member, `extra_sections`, in six fiche schemas, and the component `FicheExtraSections`. No route changes.
- **Fiche schemas**: version 2 for the six types, 1 for `tech_article` and `generic`. The envelope stays at version 1, so a batch in flight is applied as usual.
- **Prompt**: changes, gated by the eval set.
- **An app build older than this change** shows a fiche that has free sections through its fallback: every text is there, without labels, ticks nor « Pas à pas ». Fiches without free sections are not affected. The app should be rebuilt on the day of the merge (design D5).
- **User QA: no** checklist (daily use, agreed on 2026-12-08), although the change is visible in the app: it adds no screen nor component style. The simulator check on iPhone 18 Pro is done by the agent.

## Open questions for Ghislain

1. The wording of RG-103, with its bound of four free sections (design, « Wording proposed »). Recommended: accept it as written.
2. The paid run above. Recommended: 0.60 $ at most.
