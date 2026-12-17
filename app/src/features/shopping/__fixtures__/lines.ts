// Lines of the shopping list as recipes put them there. Fictitious data; imported by tests only.
import {
  aShoppingLine,
  nextItemId,
  type ShoppingLine,
} from '@/features/offline/__fixtures__/builders';

/** The lines of a recipe, for `portions` when it is written for `written`. */
export function recipeLines(
  title: string,
  {
    written,
    portions = written,
    itemId = nextItemId(),
  }: {
    written: number;
    portions?: number;
    itemId?: string;
  },
  ingredients: readonly (readonly [quantity: string | null, name: string])[],
): ShoppingLine[] {
  return ingredients.map(([quantity, name]) =>
    aShoppingLine(name, {
      quantity,
      item_id: itemId,
      recipe_title: title,
      portions,
      factor: portions / written,
    }),
  );
}

/** The curry for six and the tart of the specs, both with onion. */
export const onionsOfTwo = (): ShoppingLine[] => [
  ...recipeLines('Curry', { written: 4, portions: 6 }, [['1', 'oignon']]),
  ...recipeLines('Tarte', { written: 4 }, [['2', 'oignons']]),
];

/** A text with its no-break spaces as plain ones. */
export const plain = (text: string) => text.replace(/ /g, ' ');
