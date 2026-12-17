# Proposal

Backlog story: E9-06.

Rules: RG-52, **RG-53 (amended)**, RG-54, RG-55, RG-56 · ADRs: ADR-0009, ADR-0042, ADR-0043.

## Why

Since `proposal-depth` the AI may propose a category down to the third level, but the eval set never saw it do so beside an existing one: a restaurant in Bruges went to « Voyages & sorties » nine times out of nine, next to the sub-category « Lille ». The rule said to propose « when no category fits », and the broader one always fits.

## What Changes

- **RG-53**: the AI also proposes when only a broader category fits and that one already holds a sub-category of the same kind as the main subject. « Lille » is a city, so a place in Bruges asks for « Bruges ». Decided with Ghislain on 2026-12-16.
- **It still files in the broader category** when the content is not about one subject of that kind, or when the proposal would go below the third level (RG-55).
- **Prompt version 8**: step 2 says so; the description of `category` in the envelope no longer says « only when none fits ».
- **Prompt version 9**: version 8 was measured and did not propose « Bruges » often enough. Step 2 becomes a sequence of decisions, and two rules of writing are added: a fact is written once, a measure has its own line. Ghislain agreed on 2026-12-17, with the figures of `design.md` D5 and D6.
- **Eval set**: case 24 now expects a proposal, and three new cases check that the AI does not propose too much.
- **Gate**: one paid run without a blocking failure (golden rule 5), about 0.10 $. Ghislain chose the rule knowing that it needs that run; he starts it himself, with his key.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- none: the code that creates, corrects and matches a proposal is unchanged. What the AI chooses is measured by the eval set, not by a test.

## Non-goals

- Proposing from the number of items of a broader category.
- Moving the items already filed.
- Changing a fiche schema.

## Impact

- **AI cost**: a few hundred tokens more in the cached part of the prompt; 0.0017 $ per fiche of the eval set at the standard price, against 0.0015 $.
- **More proposals to review** (RG-72): the point Ghislain accepted.
- **Private items**: no new path to the AI (RG-12). **Data, API, app**: unchanged.
- **User QA: no**. Nothing to do on the NAS.
