import type { components } from '@/api/schema.gen';

import { templateTexts } from '../texts';

export type Ingredient = components['schemas']['FicheRecipe']['ingredients'][number];

/** Consecutive ingredients shown under one heading, each with its index in the fiche. */
export type IngredientRun = {
  /** The group, « Autres ingrédients », or null in a recipe without any group. */
  heading: string | null;
  items: { index: number; ingredient: Ingredient }[];
};

/** The group of an ingredient; null without one (absent, null or blank). */
function groupOf(ingredient: Ingredient): string | null {
  const { group } = ingredient;
  return typeof group === 'string' && group.trim() !== '' ? group : null;
}

/**
 * The runs of a recipe's ingredients (design D4), as the Markdown export groups them: the order
 * kept, each run of consecutive ingredients of the same group under the group; once the recipe has
 * a group, a run without one under « Autres ingrédients »; without any group, one run without
 * heading. Pure.
 */
export function ingredientRuns(ingredients: readonly Ingredient[]): IngredientRun[] {
  const grouped = ingredients.some((ingredient) => groupOf(ingredient) !== null);
  const runs: IngredientRun[] = [];
  let current: { group: string | null; run: IngredientRun } | null = null;
  ingredients.forEach((ingredient, index) => {
    const group = groupOf(ingredient);
    if (current === null || current.group !== group) {
      const heading = group ?? (grouped ? templateTexts.otherIngredients : null);
      current = { group, run: { heading, items: [] } };
      runs.push(current.run);
    }
    current.run.items.push({ index, ingredient });
  });
  return runs;
}
