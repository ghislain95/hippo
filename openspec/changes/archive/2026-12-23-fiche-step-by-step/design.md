# Design

## Base and numbers

Starts **once `fiche-redesign` is archived**: the requirement « The main gesture of a fiche is at its top », modified here, is added by it. Until then `openspec validate` reads a base that does not hold it yet; the text here is the one of that change plus the tutorial. Before group 1: compare it again with `openspec/specs/item-fiche/spec.md`, and `openspec validate fiche-step-by-step --strict` on that base.

What is taken from its result: the main gesture under the facts, `Lead` and the one-column templates, `RecipeTemplate` opening one `CookingMode` from two buttons. Story **E10-10**. Number: **RG-150**, free on every branch on 22 December 2026, checked again just before the merge. No ADR.

## Context

- `CookingMode` (`features/fiche/templates`) is a full-screen `Modal`: « Ingrédients », then one page per step in a horizontal pager, dots, « Étape N sur M », four buttons. The ticks and the portions are those of the fiche, held in memory by `RecipeTemplate` with the text of the recipe: another recipe forgets them.
- It keeps the screen awake with `expo-keep-awake` (`~58.0.4`, in `app/package.json`), one tag held and released by `visible`, because iOS may never say that a modal was dismissed.
- Each opening starts a new content on the ingredients, and every page is drawn.
- `features/recipe/stepQuantities.ts` already finds the amounts a step cites, and leaves a doubt as written (RG-108).

## Goals / Non-Goals

Goals: a step at a time for whatever has steps, its quantities in sight, nothing lost by closing. Non-goals: in proposal.md.

## Folders touched

`app/` only: `features/fiche/templates` (the mode, the recipe, the tutorial), `features/recipe` (one pure function), `features/fiche/texts.ts`. **No OpenAPI operation nor schema changed, no migration, no version of the copy, no prompt nor fiche schema, no dependency, no route.** RG-90, RG-12 and RG-81 are on no path touched: no request is added. `graphify affected`: `CookingMode` reaches `RecipeTemplate` and its own test only.

## Decisions

### D1. A mode that knows nothing of a recipe

`CookingMode` becomes `StepMode`:

```ts
type StepPage = { key: string; title: string; reached: number; draw: () => ReactNode };
type Props = { visible: boolean; pages: readonly StepPage[]; at: number; onPage: (page: number) => void; onClose: (page: number) => void; onDone: () => void };
```

Two pure builders give its pages:

- `recipePages`: « Ingrédients » (ticks, portions), then the steps with « Pour N personnes ».
- `tutorialPages`: « Prérequis » when any; the steps with their title, text and code (`CodeBlock`, unchanged); then one page with « Résultat attendu » and « Dépannage » when one of them exists, titled by the first present.

Free sections stay on the fiche (RG-103), as today. Three pages are drawn at most, each at its own place in the pager: the page shown and its two neighbours, or, while the pager moves, the ones on screen and the next on its way. The swipe stays. The dots become `ui/ProgressBar`, hidden from VoiceOver, which reads the title.

Alternative left out: a second mode for tutorials. Two copies of the pager, of the screen kept awake and of the focus, to be corrected twice.

### D2. The screen stays awake as today

`activateKeepAwakeAsync` / `deactivateKeepAwake`, the same tag, driven by `visible`. Nothing is added; a refusal only lets the screen sleep.

### D3. « Dans cette étape »

`ingredientsOf(step, ingredients)`, pure, beside `stepEdits`. A name counts by its first word alone when that word names one ingredient and can be nothing else in a step (« parmesan », « huile »: one closed list); any other name must be in the step whole, and is never recalled when it is one word (« crème », « curry »). The longest name wins (« sucre glace » over « sucre »); a name shared by two ingredients is a doubt, and a doubt shows nothing (RG-108). An ingredient without quantity adds nothing and is left out.

The fiche does not say how much of an ingredient goes in each step. The quantity shown is the one of the whole recipe, and the words under the title say it: « Quantités pour toute la recette ». Its figures and its colour are those of the list of ingredients, by the same function.

### D4. Taken up where it was left

The page is one more field of the session that already holds the ticks and the portions in `RecipeTemplate`; `TutorialTemplate` gets a session of the same kind, tied to the text of its steps. So another analysis forgets it (RG-62), and so does leaving the fiche, as the ticks (RG-44).

« Fermer » keeps the page; both buttons then read « Reprendre à l'étape N ». « Terminé » clears it. On « Ingrédients » or « Prérequis », no step was reached: the button still reads « Pas à pas », and the page is kept all the same.

The mode is a `Modal` above the fiche: the fiche neither scrolls nor loses its focus, so no position is recorded (RG-76).

### D5. Large texts, VoiceOver, reduced motion

Each page scrolls on its own, the buttons outside of it. After « Suivante », the focus goes to the title (`ui/useFocusWhen`). With reduced motion the pager is asked to scroll without animation.

## Settled while implementing (23 December 2026)

One sentence was added to the deltas: an ingredient whose name may be another thing in the step (a verb, a dish, what is being made) is left out. None of the rest contradicts them.

- **D1.** `StepPage` has one more field, `reached`: how many steps the page has reached. The line fills with it (« Étape 2 sur 4 » is half, whatever page comes before or after the steps), and the buttons read it. `at` is the page the mode opens on; once open it turns its own pages and tells them by `onPage`, so that « Terminé », which clears the page, does not show the first one while iOS takes the mode away.
- **D1.** The page drawn first is given to iOS as the `contentOffset` of the pager, never by a scroll. The page is read at the end of the momentum, as before, and also when a finger takes the pager again before that end, which iOS never tells.
- **D1.** The pages drawn follow what is on screen, not the page asked: « Suivante » pressed three times asks for a page the pager has not reached, and the one still in sight was emptied. The position is read by `onScroll`, and changes the state only when other pages come on screen (`placeOf`); `centreOf`, pure, gives the page the three are drawn around. At rest and for a single press, they are the page shown and its neighbours.
- **D1.** An analysis with fewer steps while the mode is open: the page shown becomes the last one for good, and the pager is brought there without animation. Steps that come back later do not move it.
- **D1.** `ui/ProgressBar` takes `moves`: its fill then moves by `transform`. Its other uses are drawn as before.
- **D3.** `ingredientsOf` is in its own file, `features/recipe/stepIngredients.ts`. « For certain » is: enough of the name, and, on both sides of it, words from closed lists (articles, measures, links, what a step does to an ingredient). An ingredient without quantity still takes its words: it is only left out of the list. What is accepted is in closed lists, where a word missing is an ingredient forgotten, never a quantity recalled wrongly. Three short lists refuse instead, and a word missing there may recall one wrongly: the verbs that are ingredients too (`VERBS_TOO`), what makes another kind (`ANOTHER_KIND`: « sucre vanillé », « sucre glace », « huile de friture »), and « sans », « pas », « obtenir ».
- **D3.** Enough of a name: its first word when it is in `INGREDIENTS`, some 190 words by family, and no other ingredient of the recipe holds it. A word enters that list only if it can be neither a preparation (crème, sauce, pâte, jus), a dish (curry, chili), a family (fromage, viande, légume, champignon), a form (noix, feuille, graine, blanc), nor a word of another sense (« moule », « maïs », which reads as « mais »). Followed by « de », « à » or a hyphen, the word is another thing and the name must be whole (« beurre de cacahuète », « lait de coco »), except for the twelve whose « de » says only which one (`SAME_WITH_OF`: « huile d'olive », « farine de blé »).
- **D3.** Any other name must be whole: « crème liquide » does not recall « crème liquide entière ». A name of one word outside the list is never recalled. A first rule, the first noun except for closed lists of exceptions, was dropped: every word missing from the lists went through (« fromage râpé » recalled « fromage blanc »).
- **D3.** Given whole, a name is its own: « le sucre » recalls « sucre » even beside « sucre glace ».
- **D3.** After a name, « au », « à la », « à l' » and « en » are followed by a tool, a place or a shape of a closed list (« au four », « à la poêle », « en morceaux »): « riz au lait » is another thing. Before it, « du », « des » and « de » follow a verb, a known part, a measure or a sign: « le jus de cuisson du poulet » is not the chicken, « le jus du citron » is the lemon.
- **D3.** « Beurre », « farine », « sucre », « huile », « poivre », « vinaigre » without article are verbs at the start of a sentence, after a comma and after « et » (« Beurre et farine le moule »), unless the sentence asks by an infinitive or « -ez » before them: « Mélanger œufs, sucre et farine ». « Laisse reposer, sucre » stays a doubt: that infinitive is not what the sentence asks.
- **D3.** Water is never recalled from « d'eau » nor « de l'eau », and « l'eau » only in a sentence that adds it (ajouter, verser, incorporer, mélanger, mouiller, délayer…), never after « dans » or « sous »: any other is the water things cook in, or are rinsed with. Nothing is recalled after « sans », « pas » or « obtenir » in the same clause.
- **D3.** Known omissions, accepted, with their own table in the tests: « la crème », « le bouillon », « les pommes », « les noix », « le fromage » for « fromage de chèvre », « le poulet » for « blancs de poulet », « le sucre » when the list has « sucre en poudre » and « sucre glace », « 10 cl d'eau ».
- **D3.** A quantity kept as written once the portions are changed says so, as in the list of ingredients.
- **D4.** The page is held by a hook, `useStepMode`, shared by the two templates, instead of a field of the session of the recipe: it is tied to the text of the steps, the ticks to the one of the ingredients. New steps with the same ingredients keep the ticks, as today. « Fermer » gives the page shown: an analysis that came while the mode was open has forgotten the one told before it, and the buttons would read « Pas à pas » or a wrong step. For a tutorial the text holds the prerequisites too, as they add a page.
- **D4.** Closed on « Résultat attendu » or « Dépannage », the buttons read the last step, « Reprendre à l'étape M », and the mode opens on the page left. A tutorial without prerequisite reads « Pas à pas » until it was opened once: its first page is a step.
- **D5.** At the accessibility text sizes, « Fermer » is above the title, and « Précédente » above « Suivante »: side by side, the width left to each cuts its word. Worked out from the sizes, not seen.

## Left aside: would need the prompt or a schema

- The ingredients and quantities **of each step**, given by the AI: the real answer to « Dans cette étape » (schema of `recipe`).
- A duration per step, with a timer.

## What happens to each function of today

Inventory, section 14, and « Facile à perdre » 12 and 13. Nothing is removed.

| Function | Where | Fate |
| --- | --- | --- |
| First page « Ingrédients »: same ticks, same portions as the fiche | D1 | kept |
| One page per step, large, « Étape N sur M » | D1 | kept, with « Dans cette étape » under it |
| « Pour 3 personnes » and the sentence on the coloured quantities | D1 | kept |
| « Précédente », « Suivante », « Terminé » on the last page, « Fermer » always | D1 | kept |
| Swipe from page to page | D1 | kept |
| Dots | D1 | **replaced** by a line that fills |
| « L'écran reste allumé » | D2 | kept |
| Opening again starts on the ingredients | D4 | **changed**: opens where it was left; « Terminé » puts it back |
| Portions changed here change the fiche (RG-108) | D1 | kept |
| Free sections absent from the mode (RG-103) | D1 | kept |
| Easy to lose 12: ticks shared, forgotten when the fiche is left | D4 | kept |
| Easy to lose 13: screen awake in the mode only, released at once | D2 | kept |

## Tests

- Each scenario is a jest test of the same name; `keepAwakeCalls()` for the screen. By table: `recipePages`, `tutorialPages`, `ingredientsOf` (the steps of `stepQuantities.test.ts`, and the doubts of D3).
- `CookingMode.test.tsx` becomes the test of `StepMode`. One of its tests changes meaning: « each opening starts on the ingredients ». The others keep their expectations.
- The scenario « Both buttons open the whole Pas à pas » of `fiche-redesign` stays, its second opening now at the step left.

## À vérifier sur l'appareil

Nothing below is seen by jest; none of it was checked while writing this.

1. Swiping on a wide code block: a horizontal scroll inside the pager. The buttons work whatever the answer.
2. The screen still on after five minutes, and asleep again after « Fermer ».
3. Coming back from another app at the same step, ticks and portions as they were.
4. VoiceOver: the focus after « Suivante » and after a swipe.
5. The largest text size on a long step with « Dans cette étape »; reduced motion.
6. The mode opened again far in the steps: at its page at once, without a scroll seen. Read in the code of React Native 0.88 only.
7. « Suivante » pressed several times quickly, « Précédente » before the pager stops, and quick swipes one after the other: no empty page, the right title at the end.
8. An analysis with fewer steps while the mode is open: the last step on screen at once, not an empty page; then an analysis with more steps, which moves nothing.

## Rules, exact text for docs/metier.md

> - **RG-150** — **Pas à pas.** Une recette ou un tutoriel se suit une étape à la fois, en grand et en plein écran, l'iPhone gardé allumé tant que ce mode est ouvert, jamais sur la fiche seule. Avant les étapes : les ingrédients, avec les coches et les portions de la fiche, ou les prérequis ; après celles d'un tutoriel : le résultat attendu et le dépannage. Une étape de recette rappelle les ingrédients qu'elle nomme avec certitude, avec leur quantité pour toute la recette ; au moindre doute, rien (RG-108). Fermer ne perd rien : tant que la fiche est ouverte, le mode reprend à l'étape quittée, et « Terminé » le remet au début. Comme les coches (RG-44), l'étape est oubliée quand on quitte la fiche. Suivre les étapes ne change pas la lecture (RG-76). *(Ajoutée le 22 décembre 2026.)*

## Vocabulary

- Changed, **Pas à pas** (`StepMode`, was `CookingMode`): the full-screen mode of a recipe or of a tutorial.

## Decisions taken alone

To be told to Ghislain; each can be undone without touching the rest.

1. « Pas à pas » for tutorials, not for tips.
2. The step is forgotten when the fiche is left, as the ticks and the portions (RG-44).
3. « Terminé » starts over; « Fermer » keeps the step.
4. Quantities recalled only when the name is certain, and said to be those of the whole recipe.
5. A line that fills instead of the dots.
6. Closed after the last step of a tutorial, the buttons read the last step.

## Risks

- **« Dans cette étape » taken for the quantity of the step** → the words under the title; the real answer needs the schema (« Left aside »).
- **A recall that is not complete, taken for all the step needs** → accepted: an ingredient forgotten is better than a wrong quantity, and the whole list is on the first page, « Ingrédients ».
- **iOS closes the app while cooking** → the step and the ticks are lost, as the ticks are today.
- **The mode rewritten loses something of today** → the inventory above, and the present tests kept but one.
