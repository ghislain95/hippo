# Design

App only: `app/src/features/recipe/` (new, pure functions) and `app/src/features/fiche/templates/`. No route, no migration, no prompt nor fiche schema change, no dependency. Nothing is read nor written outside the memory of the screen, so `user_id`, private items and the budget are not on any path touched.

## Decisions

### D1. The free text is read in the app, by one pure module

`features/recipe/quantity.ts` reads a quantity and multiplies it; the fiche, « Pas à pas » and the shopping list to come all call it. The alternative, a number and a unit in the fiche schema, would need a new prompt, a paid run and a reanalysis of every stored recipe, and would still need a text for « une pincée ».

- `readQuantity(text)`: `{ prefix, low, high, separator, unit, rest } | null`. Null means « not sure », and the text is kept.
- `scaleQuantity(text, factor)`: `{ text, scaled }`. `scaled` is false when the text is kept; a factor of 1 gives the text as written, always.

`reading.ts` (a number, a range, a metric unit at one place of a text) and `words.ts` (words compared without accents, the plural) hold what the three modules share.

Numbers read: `200`, `1,2`, `1.5`, `1 200`, `1/2`, `1 1/2`, `½`, `1 ½`, `un` to `dix`, `douze`; ranges with « à », « ou », « - », « – »; « environ », « env. », « ~ » before. Refused, the text kept:

| Form | Why |
| --- | --- |
| `1.200` or `1,200` without kg or l | thousands in one language, decimals in another; `0,125` has one reading |
| « une pincée », « un filet », « 1 noix », « un peu », « un trait », « une goutte » | a vague measure; from two on it is counted (« 2 filets » of fish) |
| « 3 cm », « 5 mm » | a size |
| « une dizaine », « un demi », « 1 quart » | a number in disguise |
| « 2 fois le volume de riz », « 100 g par personne », « 10 g au litre » | does not follow the portions |
| « 2/3 gousses », « 3/4 pommes », a bare « 2/3 » | two thirds, or two to three; read before a singular unit or a spoon (« 2/3 tasse », « 3/4 c. à café »), and always when its numerator is 1 |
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

Volumes keep cl when written in cl, dl or l, below one litre; the steps then apply to the number of cl (« 38 cl »). An amount that would round to nothing keeps its text. Number and unit, and number and fraction, are held together by a no-break space. The unit agrees with the number (« 1 gousse », « 2 gousses »), with the adjectives around it that the app knows; another word after it may be a name and stays (« 2 bottes persil »); the name of the ingredient is another field and is never rewritten, so that a bare number that goes from one to several, or back, reads « 2 × citron », « 1 × œufs ».

### D3. The portions are one number or a multiplier

`features/recipe/servings.ts`, `readServings(text)`: `{ count, unit } | null`, only when the text starts with one number and holds no other. The step is 1 below 12, else a quarter of the recipe rounded, at least 1: nobody makes 13 cookies. Between 1 and ten times the recipe. Otherwise the factor is one of ½, 1, 2, 3, 4.

### D4. In a step, an amount is a number followed by an ingredient

`features/recipe/stepQuantities.ts`, `stepEdits(text, names, factor)`: the replacements, as ranges of the plain text. An amount is changed only when the three hold, each a positive test; a list of exceptions was tried first, and the review kept finding one more.

1. **It is asked for**, by a verb that takes the ingredients of the recipe, in any of its forms (« ajouter », « mets », « versez », « incorpore »), from a closed list; or by a list of ingredients: a sentence that starts with an amount, after a bullet or an emoji at most, with a heading (« Pâte : 200 g ») or with a place (« Dans un bol, »). A form that is a noun too (« beurre », « mélange ») is one after an article, « de » or « avec », and a participle (« râpé ») is never a verb. What a verb asks for lasts until another verb. A verb out of the list asks for nothing: « former », « façonner », « déposer », « peser » or « compter » speak of one piece as often as of the whole. Nor does an amount after « de » or a piece, « boulettes de 30 g de viande et 5 g d'oignon », until the next verb.
2. **An ingredient is named after it**: the number (or range), then maybe a unit of a closed list, with « de » only after a unit (« 1/4 de farine » is a share), then the first noun of a name, without accents nor a final s or x, with the adjective before it (« petits pois »; « 3 gros œufs » are « œufs »). A name that starts with a container or a piece needs what it holds too: « 2 feuilles de papier » are not « feuilles de brick », and « tranches » alone says nothing.
3. **Its sentence gives no rate.** Read whole, before and after the amount: « par », « chaque », « chacun », « personne(s) », « convive(s) », « recommencer », « répéter », « à la fois », « au litre », « au kilo », « pour » or « sur » before a number, or a slash outside a fraction. A point ends no sentence before a small letter, nor after « env ».

« un » and « une » stay as written, articles as often as numbers (« une gousse d'ail » to rub the dish), as does « 1 - 3 œufs… » at the start of a step, where 1 may be its number.

The price is amounts left as written that could have followed: « Mettre 2 œufs, un par personne », « Déposer 200 g de crème ». Still read wrongly: an amount for one piece that nothing in its sentence tells, « Mettre 1 c. à soupe de crème au centre et replier », « Boulettes : 30 g de viande ».

What is missed stays as written, and a line above the steps says that only what is highlighted was recalculated: a wrong amount is worse than an untouched one, and an untouched one must not pass for a right one.

The alternative, the list of the step's ingredients under each step, needs the same matching and more room.

`inlineText` gives the pieces of a step; the edits are computed on their joined text, then cut into the pieces, so that « **200 g** de farine » is read whole. `FicheText` takes them through one optional prop; without it, it draws as before.

### D5. State

`RecipeTemplate` holds the portions beside the ticks, reset as they are when the recipe changes (`Ticks`, fiche-templates D4): the key is the JSON of the ingredients and of `servings`. « Pas à pas » receives the same value and the same handlers. Ticks are kept when the portions change. One key for both: ticks also start empty when a reanalysis changes `servings` alone.

### D6. Accessibility

The value is one adjustable element (swipe up and down), the two buttons stay reachable, 44 points, labelled « Moins de portions » and « Plus de portions »; the new value is announced after a press on one of them, and « Revenir à 4 », which goes away, gives the focus to the value.

VoiceOver does not tell a colour, so the line above the steps is not enough for it. A step with a recalculated quantity has a label that says « 300 g (recalculé) » where the colour is; iOS reads a step as one text, so the mark cannot be on the quantity alone. An ingredient is told the other way round: what is *not* recalculated has a caption, its quantity or a note that holds a number (« Note écrite pour les quantités d'origine »).

## Risks

- **A quantity read wrongly.** The table of the tests holds every form above, and the doubt goes to the text as written.
- **Only three recipes were at hand**, all fictional: the real fiches are on the NAS. Daily use will show the forms missed; they keep their text until then.
