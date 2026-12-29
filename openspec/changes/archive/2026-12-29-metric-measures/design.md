# Design

App only: `app/src/features/recipe/`, `features/fiche/templates/`, `features/shopping/`. No route, no migration, no prompt nor schema, no dependency. No path to the AI, so nothing changes for the private items (RG-12), the budget (RG-81) nor `user_id`.

## D1. The conversion is a reading of the quantity, not a text

`recipe/metric.ts` (pure, new) knows two things: how many grams or millilitres one unit is (`metricSize(rest, name)`), and the weight of a cup of an ingredient. `quantity.ts` stays the only file that reads or multiplies a quantity: it reads « 2 tasses » as today, then turns the read quantity into another one, in g or ml. Everything after it (range, portions, rounding, kg and l, sum) is the code that already serves a quantity in grams.

- One weight for a cup, on the ingredient's name. The name must **start** with the words of an entry, the longest entry first, after a leading adjective, and **every word after them must be one known to leave the weight as it is** (« doux », « bio », « haché » of an onion). A list of the words that change it (« cuit », « moulu », « vert », « ou ») would never be complete, and the word it misses gives a wrong weight; a missing word here gives millilitres, which is what a cup holds.
- A cup is 240 ml, a fluid ounce 30 ml (NIST, « Metric Kitchen: Cooking Measurement Equivalencies »); an ounce 28.35 g, a pound 453.6 g (exact values, rounded). « oz » is a weight unless it is written « fl oz » or « liquide »: for a drink, sold in fluid ounces, that is 5 % less than its millilitres, within « ≈ ». Reading the liquids by name is a rule for Ghislain to decide. Weights of a cup: King Arthur Baking, « Ingredient Weight Chart », read on 2026-12-29, granulated sugar rounded from 198 to 200 g and old-fashioned oats from 89 to 90 g. « Sucre en poudre » is powdered sugar in Québec and caster sugar in France: millilitres.
- « 1-1/2 tasse » stays unread, as before this change: a hyphen between two numbers is a range elsewhere. An inch is only written that way, so « 1-1/2 pouce » is read.
- « 1 tasse à café » is not that cup, « livre » is 500 or 454 g: no conversion (RG-41).

## D2. Fiche: a column

`IngredientWords` puts the equivalent at the right of the words, on their first line, muted, in tabular figures; under them when `useAccessibilityTextSize()`, as `CheckRow` does. The layer that lifts a passage draws the same component. A metric measure in the note is the one of the source: no equivalent.

## D3. Steps: an addition is an edit without width

`stepEdits` returned the recalculated amounts. It now also returns additions: a `TextEdit` whose `start` is its `end`, drawn muted and never said « recalculé ». `stepMeasures.ts` (new, pure) finds the temperatures, the sizes and the amounts.

- An amount in ounces or pounds is converted wherever it is read; a cup only before « de » or the name of an ingredient (« répartir dans 4 tasses » is a vessel).
- A cited amount that follows the portions gives its factor to its addition.
- The weight of a cup is the one of the ingredient of the recipe it is followed by, when the words of the step are known too (« riz basmati cuit » is not the raw rice of the list); when several could be meant with different weights, millilitres.
- Under 100 °F, a number is a temperature only where the words say so (« à 40 °F », « une température de 40 °F », a minus sign): it is a difference as often, and no list of verbs would hold them all.
- Nothing is added to a difference (« baisser le four de 25 °F », which is 14 °C and not -4), to a part of a sum (« 1 lb et 4 oz »), to a size that goes on (« 1 pouce et demi »), nor to what a vessel holds (« 4 ramequins de 6 oz »).
- °C are rounded to 5 from 250 °F, which is an oven, and to 1 below: 165 °F is the heart of a chicken, 238 °F a caramel.
- Between parentheses already, the addition is after a comma.

## D4. Shopping list: a share has a name

`Share` takes the `name` of its ingredient, optional: with it, an American measure is read in metric, by `quantityKind`, `totalText` and `needsMore` alike, so a row, its total and its tick agree. Without it, a share is as the recipe writes it: the detail of a row. A recipe with two measures in one row has one part, in metric.

A line of the list does not hold the note of its ingredient: « 2 tasses » of farine noted « 250 g » is « ≈ 240 g » there, where the fiche adds nothing. Accepted: the list needs a metric amount to add up, and that one is right to its « ≈ ».

## Risks

- **A weight that is wrong for the ingredient.** Bounded by the closed list and by « ≈ ». The measure of the source is always beside it.
- **A cup of a French recipe is not 240 ml.** The app cannot tell. Same bound.
- **A list already made changes on the screen at the update.** Its stored lines do not: `quantity` is the text of the recipe.
