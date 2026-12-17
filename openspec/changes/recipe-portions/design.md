# Design

App only: `app/src/features/recipe/` (new, pure functions) and `app/src/features/fiche/templates/`. No route, no migration, no prompt nor fiche schema change, no dependency. Nothing is read nor written outside the memory of the screen, so `user_id`, private items and the budget are not on any path touched.

## Decisions

### D1. The free text is read in the app, by one pure module

`features/recipe/quantity.ts` reads a quantity and multiplies it; the fiche, « Pas à pas » and the shopping list to come all call it. The alternative, a number and a unit in the fiche schema, would need a new prompt, a paid run and a reanalysis of every stored recipe, and would still need a text for « une pincée ».

- `readQuantity(text)`: `{ prefix, low, high, separator, unit, rest } | null`. Null means « not sure », and the text is kept.
- `scaleQuantity(text, factor)`: `{ text, scaled }`. `scaled` is false when the text is kept; a factor of 1 gives the text as written, always.

Numbers read: `200`, `1,2`, `1.5`, `1 200`, `1/2`, `1 1/2`, `½`, `1 ½`, `un` to `dix`, `douze`; ranges with « à », « ou », « - », « – »; « environ », « env. », « ~ » before. Refused, the text kept:

| Form | Why |
| --- | --- |
| `1.200` or `1,200` without kg or l | thousands in one language, decimals in another |
| « une pincée », « un filet », « 1 noix », « un peu », « un trait », « une goutte » | a vague measure; from two on it is counted (« 2 filets » of fish) |
| « 3 cm », « 5 mm » | a size |
| « une dizaine », « un demi », « 1 quart » | a number in disguise |
| another number in the text (« 1 boîte (400 g) », « 200 g + 50 g », « 1 kg 200 ») | which one follows is not known; except « N things de 400 g », where each thing has that weight |

### D2. Rounding

| Amount | Step |
| --- | --- |
| g or ml, from 100 | 5 |
| from 10 | 1 |
| from 5 | 0,5 |
| below | 0,1 |
| kg or l, from 1 000 | 0,05 |
| spoons and counted things, below 10 | the nearest of 0, ¼, ⅓, ½, ⅔, ¾, and ⅛ when nothing else is that small |
| from 10 | 1 |

Volumes keep cl when written in cl, dl or l, below one litre. Number and unit, and number and fraction, are held together by a no-break space. The unit agrees with the number (« 1 gousse », « 2 gousses »); the name of the ingredient is another field and is never rewritten, so that a bare number that goes from one to several reads « 2 × citron ».

### D3. The portions are one number or a multiplier

`features/recipe/servings.ts`, `readServings(text)`: `{ count, unit } | null`, only when the text starts with one number and holds no other. The step is 1 below 12, else a quarter of the recipe rounded, at least 1: nobody makes 13 cookies. Between 1 and ten times the recipe. Otherwise the factor is one of ½, 1, 2, 3, 4.

### D4. In a step, an amount is a number followed by an ingredient

`features/recipe/stepQuantities.ts`, `stepEdits(text, names, factor)`: the replacements, as ranges of the plain text. A number (or range), then maybe a unit, then maybe « de » or « d' », then the first word of an ingredient's name, without accents nor a final s or x. Left as written:

- « un » and « une », articles as often as numbers (« une gousse d'ail » to rub the dish);
- after « de », « d' » or « en »: the size of a piece, or a division;
- when « par », « chaque », « chacun » or « à la fois » follows in the same clause.

What is missed stays as written, and a line above the steps says that only what is highlighted was recalculated: a wrong amount is worse than an untouched one, and an untouched one must not pass for a right one.

The alternative, the list of the step's ingredients under each step, needs the same matching and more room.

`inlineText` gives the pieces of a step; the edits are computed on their joined text, then cut into the pieces, so that « **200 g** de farine » is read whole. `FicheText` takes them through one optional prop; without it, it draws as before.

### D5. State

`RecipeTemplate` holds the portions beside the ticks, reset as they are when the recipe changes (`Ticks`, fiche-templates D4): the key is the JSON of the ingredients and of `servings`. « Pas à pas » receives the same value and the same handlers. Ticks are kept when the portions change.

### D6. Accessibility

The value is one adjustable element (swipe up and down), the two buttons stay reachable, 44 points, labelled « Moins de portions » and « Plus de portions ». Colour is never alone: the line above the steps and the captions say the same.

## Risks

- **A quantity read wrongly.** The table of the tests holds every form above, and the doubt goes to the text as written.
- **Only three recipes were at hand**, all fictional: the real fiches are on the NAS. Daily use will show the forms missed; they keep their text until then.
