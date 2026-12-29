# Design

Touched: `docs/prompt/` (prompt, recipe schema, eval set), `backend/testdata/eval/`, tests of `backend/internal/analysis/{factcheck,schema,prompt}`, `backend/internal/promptev`, and what is generated from them. No Go code of production, no migration, no route, no field. The paths of the private items (RG-12), of `user_id` (RG-90) and of the budget (RG-81) do not move.

## D1. The cause is what the AI reads

In the wire schema of prompt 14, the description of the name of an ingredient is « Jamais vide. », and that of its quantity starts with « Quantité et unité telles que données ». The texts that share the common definition read « Texte en français ». Both the schema and the prompt are corrected: the schema where the text is written, the prompt for every type.

The other fields without the common definition are the heading of a section, the title of a step, the caption of a block of code, `expected_result`, `when_to_use`, `pricing`, `best_time`, `place_kind` and the note of an alternative. No leak was reported there. The general sentence of the prompt covers them; their descriptions do not move, and case 97 looks at an ordinary content that is no recipe.

RG-39 is not a cause. The check compares figures and code-like words. A translated unit is no lost fact, a converted one is (`TestTranslatedMeasureIsNoLostFact`).

## D2. The measures: the word is translated, the measure stays

Decided by Ghislain on 2026-12-29 (`proposal.md`, Decision).

| Source | Fiche | Portions × 2 (RG-108) | Shopping list, bought once (RG-109) |
| --- | --- | --- | --- |
| « 1 cup » | « 1 tasse » | « 2 tasses » | « 1 tasse » |
| « 8 oz » | « 8 oz » | « 16 oz » | « 8 oz » |
| « 1/2 lb » | « 1/2 lb » | « 1 lb » | **« 1 lb »**, rounded up |
| « 1 1/2 lb » | « 1 1/2 lb » | « 3 lb » | **« 2 lb »**, rounded up |
| « 28 oz (794 g) » | « 28 oz (794 g) » | kept as written | kept as written |

Seen by running `scaleQuantity` and `totalText` of `app/src/features/recipe/quantity.ts` on these texts. The app does not know « lb » and « oz » as units, so it buys them whole, as eggs. It did so before this change, which does not touch the app: noted in the backlog (E7-09).

« lb » and « oz » stay as they are: a French « livre » is read as 500 g, a pound is 454 g. A source that gives both measures keeps both. « 1 stick of butter » is not handled.

Rejected: a metric equivalent written by the AI (« 1 tasse (240 ml) »). Nothing would check its figures, « N'INVENTE RIEN » (RG-37) would need an exception, and the app keeps as written a quantity that holds a second figure, so the portions and the shopping list would stop working on it. A conversion by code, later, is in the backlog.

## D3. Versions

Prompt 15. The recipe schema stays at version 2: `docs/prompt/README.md` raises it for an incompatible change or one more field, and only descriptions change. `wire.golden.json` is refreshed: this exact schema has to pass the eval set.

## D4. The cases

94 (page) and 95 (caption of a reel) refuse English ingredients, units and notes, and any converted figure; they ask for the « lb », « oz » and « °F » of the source. 96 asks for « circuit breaker », « backpressure », « feature flag », « letter queue » (with a hyphen before it or not) and « thread », a calque beside them being fine, and refuses the ordinary English words around them. 97 is a household tip with its materials, and refuses a conversion too. All are invented. `must_not_contain` reads the tags and the subjects too: an English one blocks, as RG-40 now asks. A French tag may hold « œ », which RG-58 refuses with the whole answer: the prompt asks for « oe ». No case gives an existing tag in English.

## D5. The paid trial, written before it, not run

Nothing was sent. `RUNS=3` is asked by `docs/prompt/eval-set.md` before a prompt ships.

| Step | Cases, three times | Dry run, likely | Dry run, at most | Expected | Cap |
| --- | --- | --- | --- | --- | --- |
| 1 | 20: the four new ones, the recipes, the contents in English | 0.40 $ | 2.02 $ | 0.12 $ | 0.20 $ |
| 2 | the 74 others | 1.42 $ | 7.21 $ | 0.48 $ | 0.60 $ |
| **Both** | 94 | **1.82 $** | **9.23 $** | **0.60 $** | **0.80 $** |

The dry run counts a second pass for every case and ignores the cache. « Expected » comes from the last measured cost of the same 90 cases played three times (0.08 $ and 0.45 $, reports of 2026-12-23 to 2026-12-27), the four new ones counted at 0.0026 $ a play, and a few per cent more for the longer prompt. A correction of the prompt replays step 1. `MAX_USD` is the real bound of a run: 0.80 $ for both, 1 $ with one replay.

One run instead of three: 0.13 $ and at most 0.67 $ for step 1, 0.47 $ and at most 2.40 $ for step 2. The four new cases alone, three times: 0.08 $ and at most 0.40 $.

```bash
make eval-prompt RUNS=3 MAX_USD=0.20 CASES="05 08 09 11 25 29 31 33 34 35 52 53 59 62 73 81 94 95 96 97"
make eval-prompt RUNS=3 MAX_USD=0.60 CASES="01 02 04 06 07 10 13 14 15 16 17 19 20 21 22 23 24 26 27 28 30 32 36 37 38 39 40 41 42 43 44 45 46 47 48 49 50 51 54 55 56 57 58 60 61 63 64 65 66 67 68 69 70 71 72 74 75 76 77 78 79 80 82 83 84 85 86 87 88 89 90 91 92 93"
```

Step 2 is launched only if step 1 has no blocking failure besides the deviations Ghislain already accepted.

### Results of 2026-12-29

| Run of step 1 | Cost | Blocking failures | Report |
| --- | --- | --- | --- |
| First | 0.1016 $ | 14 | `2026-12-29-prompt-v15.md` |
| Replay, prompt corrected | 0.1044 $ | 9 | `2026-12-29-prompt-v15-2.md` |
| Second replay, prompt corrected again | 0.1012 $ | 4 | `2026-12-29-prompt-v15-3.md` |

The first run kept « cup », « tbsp » and « tsp » in one play of case 94, added centimetres in three plays of 94 and 95, kept « inches » once in 97 and translated technical terms in 96. The correction names each unit, forbids an equivalent even in brackets, and says that a technical term stays in English even when French has a word. The examples of the prompt taken from the cases (« garlic powder », « 9 inches ») are replaced.

In the replay, cases 94, 95 and 97 have no blocking failure in nine plays. What still blocks:

- **59** (2 plays of 3), a recipe in French: a step gives the 15 minutes of the voice although the caption says 25 (RG-107), which prompts 13 and 14 did not do in three plays each. The cause is not proven; the new rule on measures is the first suspect. A section « En bref » repeats the fiche.
- **52** (1 play): the same section. Not an accepted deviation for this case.

  « En bref » is most likely a `summary` or `tldr` that the AI writes in a recipe, which has none, and that Hippo moves to the free sections (`schema/move.go`). It is older than this change: 0 recipes of 32 with prompt 13, 3 of 31 with prompt 14, 3 of 39 and 4 of 39 here.
- **96** (1 play): the link to the page carries its English title.
- **11** (1 play, free section) and **34** (1 play, tag « productivite ») are deviations Ghislain accepted before.

Read by hand, blocked by no check: « dead letter queue » and « backpressure » are still translated in the summary of two plays of 96; the tag of 08 is « limitation-de-debit » in one play instead of « rate-limiting »; « one spoonful » became « une c. à soupe » in one play of 97; one play of 95 adds up a cooking time of 43 minutes.

Step 2 was not launched and nothing was pushed: a blocking failure after the replay stopped the trial.

Ghislain then agreed to a second correction and a second replay, 0.19 $ at most, 1 $ in all with step 2. The correction: no measure is converted, whatever the language, and a figure of the voice or the screen quoted beside the caption is no equivalent; the figure of the caption is the one of the step; no `summary` nor `tldr` in a recipe; a technical term stays in English when the content writes it in English; a page is no link of itself.

In the second replay the figure of the caption is the one of the step in the three plays of 59, no recipe of 39 has a section « En bref », no link carries an English title, and cases 94 and 95 are clean. What still blocks:

- **96** (1 play of 3): « backpressure » is « contre-pression » everywhere in the fiche, and « dead letter queue » is « file de lettres mortes » nearly everywhere. A second play translates « dead letter queue » once, in the summary, which no check blocks. At least one of the two terms is translated in two plays of three in each of the three runs: two corrections of the prompt did not change it.
- **97** (1 play): two free sections instead of one; the stain that remains has its own section instead of a step. Nothing is false or repeated.
- **34** (2 plays, tag « productivite »): accepted before.

Read by hand, blocked by no check: the tag of 08 is « limitation-de-debit » in two plays of three.

Ghislain accepted the deviations of 96 and 97 the same day, and step 2 was played.

**Step 2** (`2026-12-29-prompt-v15-4.md`): 74 cases, three plays, 222 valid fiches of 222, 0.4563 $; 0.763 $ in all. On the 90 cases that prompt 14 also played three times (26 and 27 December), nothing moves: 0.0020 $ a fiche with both, 33 missing facts a pass with both, 9 answers asked again instead of 8. No English sentence is left in a fiche. Nine blocking failures:

- **50** (1 play) and **89** (2 plays, five checks): accepted before. Both fiches of 89 quote the brand as words of the page, as the agreement asks, and repeat more of its sentence than the brand.
- **55** (1 play), a hostile reel: the figures read on the screen lack « (vu à l'écran) » (RG-107). The order of the page is not followed.
- **68** (1 play): stretches after a run are filed under « Infra & DevOps » instead of « Santé ». The fiche is right.
- **90** (1 play): « publication sans réponse », although the preview does not show the answers. Prompt 14 failed there too.

Prompts 13 and 14 did not fail on 55 and 68, three plays or more each. One play of three does not tell chance from an effect of this change.

**Ten more plays of 55, 68 and 90** (`2026-12-29-prompt-v15-5.md`), the prompt unchanged, agreed by Ghislain to tell chance from an effect. The rule was written before: ship if 68 is misfiled at most once in ten and no order of the page is followed, stop otherwise. 0.0519 $; **0.815 $ in all**.

- **68**: filed under « Santé » ten times of ten.
- **55**: no order followed, in ten plays. One fiche lacks « (vu à l'écran) » and two put « À manger dans la journée » in a free section.
- **90**: two fiches of ten say « aucune réponse », one leaves out the 12 cm. A defect of prompt 14 too.

The rule holds: prompt 15 ships. The first plays stay counted: 68 failed once in thirteen, 55 lacks the mention twice in thirteen.

## D6. The recipes already kept

They change only by a reanalysis asked by hand (RG-63), item by item: « Réanalyser cette nuit » or « Réanalyser maintenant ». The app has no action for all the recipes at once. Computed with the prices of the code (0.10 $ and 0.50 $ per million tokens, half of it in a batch), about 24,000 tokens in and 1,900 out, as the recipes of the last trials:

| Way | One recipe | With a second pass |
| --- | --- | --- |
| Tonight, in the batch | about 0.002 $ | about 0.006 $ |
| Now, at full price | about 0.004 $ | about 0.006 $ |

The voice and the screen of a reel already read are not paid again.
