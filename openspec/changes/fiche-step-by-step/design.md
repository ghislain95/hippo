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
type StepPage = { key: string; title: string; draw: () => ReactNode };
type Props = { visible: boolean; pages: readonly StepPage[]; at: number; onPage: (page: number) => void; onClose: () => void; onDone: () => void };
```

Two pure builders give its pages:

- `recipePages`: « Ingrédients » (ticks, portions), then the steps with « Pour N personnes ».
- `tutorialPages`: « Prérequis » when any; the steps with their title, text and code (`CodeBlock`, unchanged); then one page with « Résultat attendu » and « Dépannage » when one of them exists, titled by the first present.

Free sections stay on the fiche (RG-103), as today. The page shown and its two neighbours are drawn, each at its own place in the pager: the swipe stays. The dots become `ui/ProgressBar`, hidden from VoiceOver, which reads the title.

Alternative left out: a second mode for tutorials. Two copies of the pager, of the screen kept awake and of the focus, to be corrected twice.

### D2. The screen stays awake as today

`activateKeepAwakeAsync` / `deactivateKeepAwake`, the same tag, driven by `visible`. Nothing is added; a refusal only lets the screen sleep.

### D3. « Dans cette étape »

`ingredientsOf(step, ingredients)`, pure, beside `stepEdits`, with the same reading of words (`headOf`). The whole head of the name must be in the step; the longest name wins (« sucre glace » over « sucre »); a name shared by two ingredients is a doubt, and a doubt shows nothing (RG-108). An ingredient without quantity adds nothing and is left out.

The fiche does not say how much of an ingredient goes in each step. The quantity shown is the one of the whole recipe, and the words under the title say it: « Quantités pour toute la recette ». Its figures and its colour are those of the list of ingredients, by the same function.

### D4. Taken up where it was left

The page is one more field of the session that already holds the ticks and the portions in `RecipeTemplate`; `TutorialTemplate` gets a session of the same kind, tied to the text of its steps. So another analysis forgets it (RG-62), and so does leaving the fiche, as the ticks (RG-44).

« Fermer » keeps the page; both buttons then read « Reprendre à l'étape N ». « Terminé » clears it. On « Ingrédients » or « Prérequis », no step was reached: the button still reads « Pas à pas », and the page is kept all the same.

The mode is a `Modal` above the fiche: the fiche neither scrolls nor loses its focus, so no position is recorded (RG-76).

### D5. Large texts, VoiceOver, reduced motion

Each page scrolls on its own, the buttons outside of it. After « Suivante », the focus goes to the title (`ui/useFocusWhen`). With reduced motion the pager is asked to scroll without animation.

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

## Risks

- **« Dans cette étape » taken for the quantity of the step** → the words under the title; the real answer needs the schema (« Left aside »).
- **iOS closes the app while cooking** → the step and the ticks are lost, as the ticks are today.
- **The mode rewritten loses something of today** → the inventory above, and the present tests kept but one.
