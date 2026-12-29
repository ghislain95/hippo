import type { ShoppingGesture, ShoppingLine } from '@/features/offline/shopping';
import { needsMore } from '@/features/recipe/quantity';
import { originalPortions, type Servings } from '@/features/recipe/servings';

import { nameKey } from './names';

type Ingredients = readonly { name: string; quantity?: string | null }[];

/** A recipe of the list: what it was put there for, and its lines, ticked or not. */
export type ListedRecipe = { portions: number | null; factor: number; lines: ShoppingLine[] };

/** The recipe as the list holds it; null without it, or once all of it was bought (design D6). */
export function listedRecipe(
  lines: readonly ShoppingLine[],
  itemId: string,
  ingredients: Ingredients,
): ListedRecipe | null {
  const own = lines.filter((line) => line.item_id === itemId);
  const left = own.find(({ ticked }) => !ticked);
  if (left === undefined) {
    return null;
  }
  // A line that left the recipe has its own factor: it does not tell that of the recipe.
  const inRecipe = choicesOf(ingredients, own).find(({ line, at }) => line !== null && at !== null);
  const { factor } = inRecipe?.line ?? left;
  return { portions: left.portions, factor: factor ?? 1, lines: own };
}

/** A row of the sheet of a recipe. */
export type Choice = {
  name: string;
  quantity: string | null;
  /** The line of the list it is; null for an ingredient that has none. */
  line: ShoppingLine | null;
  /** Its place among the ingredients; null once a reanalysis removed it from the recipe. */
  at: number | null;
};

/**
 * What the sheet offers: the ingredients, each paired with a line of the list, then the lines without
 * ingredient, so that nothing leaves the list without being seen (design D6). A line is taken once, by
 * the ingredient of its name and quantity, else by the next one of its name: what was bought and
 * removed is not taken for the other « farine » of the recipe.
 */
export function choicesOf(ingredients: Ingredients, lines: readonly ShoppingLine[]): Choice[] {
  const free = [...lines];
  const offered = ingredients.flatMap(({ name, quantity }, at): Choice[] =>
    name.trim() === '' ? [] : [{ name, quantity: quantity?.trim() || null, line: null, at }],
  );
  const pair = (matches: (choice: Choice, line: ShoppingLine) => boolean) => {
    for (const choice of offered.filter(({ line }) => line === null)) {
      const at = free.findIndex(
        (line) => nameKey(line.name) === nameKey(choice.name) && matches(choice, line),
      );
      if (at !== -1) {
        [choice.line = null] = free.splice(at, 1);
      }
    }
  };
  pair(({ quantity }, line) => line.quantity === quantity);
  pair(() => true);
  return [
    ...offered,
    ...free.map((line) => ({ name: line.name, quantity: line.quantity, line, at: null })),
  ];
}

/**
 * What the quantity of a choice is multiplied by at the portions shown. A line that left the recipe
 * was written for another one: its own factor follows the change of portions since it was put in the
 * list, and stays when nothing tells that change (design D6).
 */
export function factorOf(
  { line, at }: Choice,
  { servings, chosen }: { servings: Servings | null; chosen: number },
  listed: ListedRecipe | null,
): number {
  if (at !== null || line === null || listed === null) {
    return chosen / originalPortions(servings);
  }
  const own = line.factor ?? 1;
  const isNumber = servings !== null;
  if (isNumber !== (listed.portions !== null)) {
    return own;
  }
  const factor = (own * chosen) / (listed.portions ?? listed.factor);
  // 7/3 × 3/7: the quantity as written, not one to recalculate.
  return Math.abs(factor - 1) < 1e-9 ? 1 : factor;
}

type Saved = { itemId: string; title: string; portions: number | null };

/**
 * Puts the recipe in the list with these choices, each with its factor: a paired line keeps its id,
 * so its tick, unless more of it has to be bought (design D6).
 */
export function saveGestures(
  recipe: Saved,
  choices: readonly (Choice & { factor: number })[],
): ShoppingGesture[] {
  const grown = choices.flatMap(({ line, name, quantity, factor }) =>
    line?.ticked === true &&
    line.quantity !== null &&
    quantity !== null &&
    needsMore(
      { text: line.quantity, factor: line.factor ?? 1, name: line.name },
      { text: quantity, factor, name },
    )
      ? [line.id]
      : [],
  );
  const lines = choices.map(({ line, name, quantity, factor }) => ({
    id: line?.id ?? null,
    name,
    quantity,
    factor,
  }));
  return [
    { kind: 'putRecipe', ...recipe, lines },
    ...(grown.length === 0 ? [] : [{ kind: 'tick', ids: grown, ticked: false } as const]),
  ];
}
