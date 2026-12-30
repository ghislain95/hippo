// What the sea of the shopping list says (shopping-list-screen, bare-screens design D2).
import { aShoppingLine } from '@/features/offline/__fixtures__/builders';

import { onionsOfTwo, plain, recipeLines } from './__fixtures__/lines';
import { shoppingRows, type ShoppingRow } from './rows';
import { seaText } from './seaText';

/** With its no-break spaces as plain ones. */
const said = (rows: ShoppingRow[], received = true) => {
  const text = seaText(rows, received);
  return { ...text, detail: text.detail === null ? null : plain(text.detail) };
};
const ticked = <Line extends object>(line: Line) => ({ ...line, ticked: true });

test('it counts the rows left, and the recipes they come from', () => {
  // Two onions, one row; the coffee has no recipe.
  const rows = shoppingRows([...onionsOfTwo(), aShoppingLine('café')]);

  expect(said(rows)).toEqual({
    kind: 'left',
    left: 2,
    title: 'à prendre',
    detail: 'pour 2 recettes',
  });
});

test('one recipe is written in the singular, and none is not written', () => {
  const [onion] = recipeLines('Curry', { written: 4 }, [['1', 'oignon']]);

  expect(said(shoppingRows([onion!])).detail).toBe('pour 1 recette');
  expect(said(shoppingRows([aShoppingLine('café')])).detail).toBeNull();
});

test('its line under the title stays from the first tick to the last', () => {
  const [onion] = recipeLines('Curry', { written: 4 }, [['1', 'oignon']]);
  const coffee = aShoppingLine('café');

  expect(said(shoppingRows([ticked(onion!), coffee]))).toMatchObject({
    left: 1,
    detail: 'pour 1 recette',
  });
  expect(said(shoppingRows([ticked(onion!), ticked(coffee)]))).toEqual({
    kind: 'taken',
    left: null,
    title: 'Tout est pris',
    detail: 'pour 1 recette',
  });
});

test('an empty list and one never received do not say the same', () => {
  expect(said([])).toMatchObject({ kind: 'nothing', title: 'Rien à acheter' });
  const typed = shoppingRows([ticked(aShoppingLine('café'))]);
  for (const rows of [[], typed]) {
    expect(said(rows, false)).toMatchObject({
      kind: 'notReceived',
      title: 'Liste pas encore reçue',
    });
  }
});
