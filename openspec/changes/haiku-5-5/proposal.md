# Proposal

Backlog story: none of its own; decided with Ghislain on 2026-12-15 while framing the Instagram reels (V1.5). It uses E3-09 (`prompt-eval`).

Rules: RG-12, RG-14, RG-30, RG-33, RG-35 (amended), RG-36, RG-37, **RG-39 (new)**, RG-61, RG-62, RG-64, RG-80, RG-81 · ADRs: ADR-0005, ADR-0006 and ADR-0021 (amended by a new **ADR-0043**), ADR-0040.

## Why

The reels and the morning news do not fit the 5 $ budget with Claude Haiku 4.5: 300 full reels a month would cost about 9.7 $ alone. Claude Haiku 5.5, released on 2026-10-07, costs ten times less per token. Haiku 4.5 may also be retired at any time since 2026-10-15.

**First paid run (2026-12-15, 0.12 $)**: Haiku 5.5 is eight times cheaper on the 12 cases, but fails two of them. It dropped the three throughput figures of a PostgreSQL article, and an unknown empty member made an otherwise rich fiche invalid. Haiku 4.5 failed one case of its own. Ghislain then asked for a mechanism that makes the new model reliable (2026-12-16), and accepted the one below.

## What Changes

- **The fiche is checked against its source, without AI (RG-39)**: after each analysis of a link or a note, Hippo looks for the figures, versions, options and commands of the source that are missing from the fiche. Tried on the 12 fiches of the first run, it finds the three lost figures of the PostgreSQL article; about half of the texts also get a false alarm (design D6).
- **One second pass at most (RG-39)**: when something is missing, the AI gets the fiche and the missing passages once, by a direct call, and completes the fiche or leaves out what is of no interest. The second fiche replaces the first only when it is valid and loses nothing the first one had.
- **An unknown empty member no longer rejects an answer (RG-35)**: it is removed before the validation. Any other mismatch still rejects the whole answer.
- **Prompt versions 4 and 5**: copy every measure, choose the tutorial type for a procedure, and how to answer a second pass.
- **Second paid run (2026-12-16, 0.04 $, 36 plays)**: no useful figure lost any more, but two answers rejected for their form and one invented link. Ghislain agreed the same day to the two next points and to a last run.
- **A rejected answer is asked again at once, once (RG-35)**, instead of waiting for the next night.
- **A link that is nowhere in the source is removed, without AI (RG-37)**.
- **The eval set plays each case several times** (`RUNS`), since one run hides the variance of a model.

- **Decision taken with Ghislain (2026-12-15)**: Haiku 5.5 for every analysis, nightly and immediate.
- The default model becomes `claude-haiku-5-5`, its default prices 0.10 and 0.50 $ per million input and output tokens.
- Another model without its two prices stops the start-up, so that the budget never counts with the prices of another model (RG-81).
- The output caps of an answer go from 4000 and 8000 to 6000 and 12000 tokens, plus 6000 for the thinking: Haiku 5.5 counts about 30% more tokens for the same text, so the same fiche would otherwise be cut sooner (RG-36).
- **The model ships with the image**: the compose files no longer pass the model nor its prices, so the NAS switches by itself with the nightly update, and never runs a model the eval set was not played on.
- **Gate**: the change merges only after a paid run of the eval set on both models without a blocking failure on Haiku 5.5 (golden rule 5). Ghislain agreed to that run when choosing this option, for less than 1 $. After the first run it is played again, three times per case, on Haiku 5.5 with the whole mechanism.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-analysis`: default model and prices, refusal of another model without prices, output caps, wire schema of the tool, offered, thinking before each answer, removal of unknown empty members, check of the fiche and second pass.

## Non-goals

- Changing a fiche schema. The check shows that the `resource` fiche has no place for versions and commands: the reels changes add it.
- Finding a lost idea that holds no figure, option nor command: no local check can.
- A second pass on an image: there is no source text to compare with.
- The strict mode of the API: it refuses our schema, even reduced (design D13).
- Counting the higher price of prompts over 100,000 tokens (design D3).
- Reanalysing existing items.

## Impact

- **AI cost** at 20 items a day, from the tokens of the gate run: 0.50 to 0.90 $ a month in batch, plus about 0.35 $ of direct calls (answers asked again, second passes), so 0.85 to 1.25 $ instead of 2 to 4 $. Worst case, technical articles only, each asked again and completed: about 4.70 $, close to the budget of 5 $, which stops the rest. The gate run: at most `MAX_USD`.
- **Private items**: never sent (RG-12). The second pass is a new path to the AI: the privacy is checked again just before it, with its own test.
- **Persisted data, fiche schemas**: none. **API contract**: the description of `analyzeItem` only. **Prompt**: version 5, gated by the eval set.
- **User QA: no**. Nothing to do on the NAS.
