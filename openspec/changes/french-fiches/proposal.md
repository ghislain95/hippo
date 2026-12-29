# Proposal

Backlog story: **E7-09** (new, epic E7), « Une fiche entièrement en français ».

Rule applied: **RG-40**, the fiche is in French and technical terms stay in English; made precise on 2026-12-29 with Ghislain for ingredients and measures. Rules that hold as they are: RG-12, RG-37, RG-39, RG-41, RG-63, RG-64, RG-81, RG-108, RG-109, RG-155. ADRs applied, none contradicted, none new: ADR-0006, ADR-0021, ADR-0026, ADR-0027, ADR-0031, ADR-0035, ADR-0043.

## Why

Ghislain saw recipes on 2026-12-29 whose ingredients all stayed in English. The recipe is hard to cook from, and the shopping list is in English too. RG-40 already forbids it.

The cause is in the contract, not in the code:

- The text fields of a fiche share a definition that says « Texte en français ». The fields of an ingredient do not use it: `name` and `note` have no description at all, `quantity` and `servings` say « telles que données », « tel que donné ». The nearest instruction the AI reads asks for the text of the source.
- The prompt asks for « TOUS les ingrédients avec leurs quantités exactes », and for French in one general sentence only.
- No eval case has a recipe in English, so no trial could show it.

The check of a fiche against its source (RG-39) is not a cause: it compares figures and code-like words, never ordinary words. A translated measure is no lost fact.

## What Changes

- The prompt says that everything written in another language is translated, down to a text of one or two words, and that an ingredient or an everyday object is no technical term.
- The recipe schema asks for French in the name, the quantity, the group and the note of an ingredient, and in the servings.
- A measure keeps the number and the unit of the source, only the word is translated: « 1 cup flour, 350 °F » gives « 1 tasse de farine, 350 °F ». The AI converts nothing. See Decision.
- The title of a book, a film or a song, an error message, the name of a button or of a menu stay as they are written.
- The second pass (RG-39) copies the figures, the code, the proper names and the technical terms of a passage, and writes the rest in French.
- Four fictional eval cases: a recipe page in English, a reel caption in English, a content whose technical terms stay in English, a household tip in English.

## Impact

- **AI cost**: 1,134 characters more in the prompt and the schema: about 0.01 $ a month for 300 analyses, computed, not measured. No new call. The budget check does not change (RG-81).
- **Paid trial**: required before shipping, not run. Its cost is in `design.md` (D5); each step waits for Ghislain's yes.
- **Private items**: none. No new path to the AI (RG-12).
- **Persisted data**: none. Fiches already stored keep their text until a reanalysis asked by hand (RG-63).
- **API contract**: no route and no field. The descriptions generated from the recipe schema change, in the server and in the types of the app.
- **Prompt and fiche schemas**: prompt 15. The recipe schema stays at version 2 and the envelope at 3: only descriptions change.

**User QA: yes**, by daily use: the next recipe kept from an English page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-analysis`: the request asks for a recipe in French, a translated measure asks for no second pass, and the prompt eval set refuses English left in a fiche or a converted measure.

## Non-goals

- Choosing the language of the fiches in Réglages: noted in the backlog, not designed.
- Reanalysing the recipes already stored: Ghislain decides, item by item, in the app.
- Any change to the app, its reading of quantities included.
- Converting a measure: noted in the backlog, by a real computation without AI.
- The language of tags and subjects, which RG-40 does not cover.

## Decision

**2026-12-29, Ghislain: translate the words, keep the measure of the source.** Their answer: « Q1 : A · Traduire les mots, garder la mesure ». The other option, a metric equivalent written by the AI, is dropped: it asked the AI to compute, and the app no longer recomputed the portions nor added up the shopping list (`design.md`, D2). RG-40 says it in `docs/metier.md`.

This answer is no agreement for the paid trial.

## Open questions

1. **The paid trial**: its two steps and their caps (`design.md`, D5).
2. **Tags and subjects of an English content**: should they be in French too? RG-40 speaks of the fiche only, and nothing changes here without an answer. Until then, is an English tag alone an accepted deviation of the trial (`design.md`, D4)?
