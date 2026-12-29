# Design

App only: `app/src/features/recipe/`. The design of `metric-measures` holds.

- **A closed list, closed words.** `LIQUIDS` in `metric.ts` works as `CUP_WEIGHTS` does: a name must start with one of its entries, and every word after it must be one known to leave it a liquid. « Lait concentré », « bouillon en poudre », « café moulu » are not, and stay in grams. A word missing from the list costs 5 %, not a wrong nature. Besides milk, stock, wine and spirits, named by Ghislain, it holds juice, water, oil, vinegar, soy sauce, black coffee and syrups.
- **In a step, the name comes from its words**: after the ounces (« 8 oz de lait »), after the parentheses (« 1 tasse (8 oz) de lait »), or before them (« verser le lait (8 oz) »). When the list of ingredients says it more fully, it is the one read: « 14 oz de lait » of a recipe with only « lait concentré » is a weight.
- « Oz » of a vessel, « lb » and cups are as before.
