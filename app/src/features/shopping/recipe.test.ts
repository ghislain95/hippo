// A recipe and the list (design D6): whether it is in it, and what its sheet offers and saves.
import { aShoppingLine, type ShoppingLine } from '@/features/offline/__fixtures__/builders';

import { recipeLines } from './__fixtures__/lines';
import { choicesOf, factorOf, listedRecipe, saveGestures, type Choice } from './recipe';

const RECIPE = '01JB8Z6Q4M1X2Y3Z4A00000R01';
const ingredient = (name: string, quantity: string | null = null) => ({ name, quantity });
/** The lines of the tart for four, put in the list for six. */
const tart = (...ingredients: [string | null, string][]) =>
  recipeLines('Tarte', { written: 4, portions: 6, itemId: RECIPE }, ingredients);
const tickedOnes = (lines: ShoppingLine[], ...at: number[]) =>
  lines.map((line, index) => ({ ...line, ticked: at.includes(index) }));
const paired = (choices: Choice[]) =>
  choices.map(({ line, name, quantity }) => [line?.id, name, quantity]);

describe('A recipe is in the list while something of it is left to buy', () => {
  test('a line not ticked is enough, and tells its portions', () => {
    const lines = tickedOnes(tart(['3', 'œufs'], ['20 cl', 'crème']), 0);

    expect(listedRecipe([aShoppingLine('café'), ...lines], RECIPE, [])).toEqual({
      portions: 6,
      factor: 1.5,
      lines,
    });
  });

  test('none of its lines, or every one ticked: it is not', () => {
    expect(listedRecipe([aShoppingLine('café')], RECIPE, [])).toBeNull();
    expect(listedRecipe(tickedOnes(tart(['3', 'œufs']), 0), RECIPE, [])).toBeNull();
  });

  test('its factor is that of an ingredient it still has', () => {
    const [cream, eggs] = tart(['20 cl', 'crème'], ['3', 'œufs']) as [ShoppingLine, ShoppingLine];
    const lines = [{ ...cream, factor: 3 }, eggs];

    expect(listedRecipe(lines, RECIPE, [ingredient('œufs', '3')])?.factor).toBe(1.5);
  });
});

describe('The sheet offers the ingredients, then what left the recipe', () => {
  test('an ingredient takes a line of its name, in their order, each once', () => {
    const lines = tart(['100 g', 'beurre'], ['50 g', 'Beurre'], ['3', 'œufs']);

    const choices = choicesOf(
      [ingredient('oeuf', '4'), ingredient('beurre', '120 g'), ingredient('beurre', '60 g')],
      lines,
    );

    expect(paired(choices)).toEqual([
      [lines[2]?.id, 'oeuf', '4'],
      [lines[0]?.id, 'beurre', '120 g'],
      [lines[1]?.id, 'beurre', '60 g'],
    ]);
  });

  test.each([
    ['farine', '200 g', '1 c. à soupe'],
    ['beurre', '100 g', '30 g'],
  ])('What was bought and removed is not taken for the other: %s', (name, gone, left) => {
    const [line] = tart([left, name]) as [ShoppingLine];

    expect(paired(choicesOf([ingredient(name, gone), ingredient(name, left)], [line]))).toEqual([
      [undefined, name, gone],
      [line.id, name, left],
    ]);
  });

  test('the same quantity first, then what is left in order', () => {
    const lines = tart(['50 g', 'beurre'], ['100 g', 'beurre']);

    expect(
      paired(choicesOf([ingredient('beurre', '100 g'), ingredient('beurre', '80 g')], lines)),
    ).toEqual([
      [lines[1]?.id, 'beurre', '100 g'],
      [lines[0]?.id, 'beurre', '80 g'],
    ]);
  });

  test('a line whose ingredient left comes last, a new ingredient has no line', () => {
    const [cream] = tart(['20 cl', 'crème liquide']) as [ShoppingLine];

    expect(choicesOf([ingredient('crème', '25 cl')], [cream])).toEqual([
      { name: 'crème', quantity: '25 cl', line: null, at: 0 },
      { name: 'crème liquide', quantity: '20 cl', line: cream, at: null },
    ]);
  });

  test('an ingredient without name is not offered, a blank quantity is none', () => {
    expect(choicesOf([ingredient(' ', '3'), ingredient('sel', ' ')], [])).toEqual([
      { name: 'sel', quantity: null, line: null, at: 1 },
    ]);
  });
});

describe('What left the recipe keeps its own factor', () => {
  const people = (count: number) => ({ count, unit: 'personnes' });
  /** A line at 1.5, of a recipe in the list for six, or at « × 2 ». */
  const [line] = tart(['20 cl', 'crème']) as [ShoppingLine];
  const gone: Choice = { name: 'crème', quantity: '20 cl', line, at: null };
  const inList = (portions: number | null, factor = 1.5) => ({ portions, factor, lines: [line] });

  test.each([
    ['as it is', people(2), 6, inList(6), 1.5],
    ['for twice as many', people(2), 12, inList(6), 3],
    ['at the same multiplier', null, 2, inList(null, 2), 1.5],
    ['at twice the multiplier', null, 4, inList(null, 2), 3],
    // Nothing tells what became of the portions.
    ['once the recipe lost its number', null, 2, inList(6), 1.5],
    ['once the recipe has a number', people(4), 8, inList(null, 2), 1.5],
  ])('%s', (_name, servings, chosen, listed, factor) => {
    expect(factorOf(gone, { servings, chosen }, listed)).toBe(factor);
  });

  test('an ingredient of the recipe takes that of the portions shown', () => {
    const choice: Choice = { ...gone, at: 0 };

    expect(factorOf(choice, { servings: people(2), chosen: 6 }, inList(6))).toBe(3);
  });

  test('coming back to the quantities as written is exactly one', () => {
    const third = { ...gone, line: { ...line, factor: 7 / 3 } };

    expect(factorOf(third, { servings: people(3), chosen: 3 }, inList(7))).toBe(1);
  });
});

describe('Saving unticks what grows, and nothing else', () => {
  test('a ticked line is unticked by its own gesture when more than its own factor is asked', () => {
    const lines = tickedOnes(tart(['3', 'œufs'], ['20 cl', 'crème'], [null, 'sel']), 0, 2);
    const choices = choicesOf(
      [ingredient('œufs', '3'), ingredient('crème', '20 cl'), ingredient('sel')],
      lines,
    );
    const save = (factor: number) =>
      saveGestures(
        { itemId: RECIPE, title: 'Tarte', portions: 4 * factor },
        choices.map((choice) => ({ ...choice, factor })),
      );

    expect(save(2)).toEqual([
      {
        kind: 'putRecipe',
        itemId: RECIPE,
        title: 'Tarte',
        portions: 8,
        lines: lines.map(({ id, name, quantity }) => ({ id, name, quantity, factor: 2 })),
      },
      { kind: 'tick', ids: [lines[0]?.id], ticked: false },
    ]);
    // In the list at 1.5: less is asked, though more than the recipe as written.
    expect(save(1.25)).toHaveLength(1);
  });
});

describe('The list is in metric first', () => {
  test('A row that grows across two measures loses its tick', () => {
    const lines = tickedOnes(
      recipeLines('Tarte', { written: 4, itemId: RECIPE }, [['200 g', 'farine']]),
      0,
    );
    const untickedBy = (quantity: string) =>
      saveGestures(
        { itemId: RECIPE, title: 'Tarte', portions: 4 },
        choicesOf([ingredient('farine', quantity)], lines).map((choice) => ({
          ...choice,
          factor: 1,
        })),
      ).slice(1);

    expect(untickedBy('2 tasses')).toEqual([{ kind: 'tick', ids: [lines[0]?.id], ticked: false }]);
    // 120 g: less than what is in the basket.
    expect(untickedBy('1 tasse')).toEqual([]);
  });
});
