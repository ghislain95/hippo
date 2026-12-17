import {
  keptPortions,
  nextPortions,
  originalPortions,
  readServings,
  servingsText,
} from './servings';

const plain = (text: string) => text.replace(/ /g, ' ');

describe('readServings, the portions a recipe is written for (design D3)', () => {
  test.each([
    ['4 personnes', { count: 4, unit: 'personnes' }],
    ['Pour 4', { count: 4, unit: '' }],
    ['pour 4 personnes', { count: 4, unit: 'personnes' }],
    ['environ 12 cookies', { count: 12, unit: 'cookies' }],
    ['12 cookies', { count: 12, unit: 'cookies' }],
    ['quatre personnes', { count: 4, unit: 'personnes' }],
    ['un gâteau', { count: 1, unit: 'gâteau' }],
    ['4 personnes', { count: 4, unit: 'personnes' }],
    ['500 g de confiture', { count: 500, unit: 'g de confiture' }],
    ['8 parts (environ)', { count: 8, unit: 'parts (environ)' }],
  ])('« %s » is one number', (text, servings) => {
    expect(readServings(text)).toEqual(servings);
  });

  test.each([
    ['absent', null],
    ['empty', ''],
    ['blank', '  '],
    ['a range', '4 à 6 personnes'],
    ['a range', '4-6'],
    ['a choice', '4 ou 5 personnes'],
    ['a size', 'un gâteau de 24 cm'],
    ['a size', '24 cm'],
    ['another number', '8 parts (4 personnes)'],
    ['another number', '4 personnes, six enfants'],
    ['another number', '2 pots de 250 g'],
    ['another number', '4/6 personnes'],
    ['a number in disguise', 'une dizaine de crêpes'],
    ['a number in disguise', '1 douzaine'],
    ['not whole', '1,5 l de soupe'],
    ['not whole', '2 ½ personnes'],
    ['thousands or decimals', '1.200 g'],
    ['none', '0 personne'],
    ['no number first', 'une famille de 4'],
    ['no number', 'toute la famille'],
    ['more', '4+'],
  ])('%s: « %s » is not', (_why, text) => {
    expect(readServings(text)).toBeNull();
  });
});

describe('The step and the bounds of the portions (design D3)', () => {
  /** Every value a button goes through from the recipe's own, until it stays. */
  function walk(count: number | null, direction: 'less' | 'more'): number[] {
    const servings = count === null ? null : { count, unit: '' };
    const values = [originalPortions(servings)];
    for (;;) {
      const last = values[values.length - 1]!;
      const next = nextPortions(servings, last, direction);
      if (next === last) {
        return values;
      }
      values.push(next);
    }
  }

  test('one by one below 12, from one to ten times the recipe', () => {
    expect(walk(4, 'less')).toEqual([4, 3, 2, 1]);
    expect(walk(2, 'more')).toEqual(Array.from({ length: 19 }, (_, i) => i + 2));
  });

  test('by a quarter of the recipe from 12 on', () => {
    expect(walk(12, 'less')).toEqual([12, 9, 6, 3, 1]);
    expect(walk(12, 'more').slice(0, 4)).toEqual([12, 15, 18, 21]);
    expect(walk(12, 'more').at(-1)).toBe(120);
    expect(walk(30, 'less')).toEqual([30, 22, 14, 6, 1]);
  });

  test('a button comes back to the recipe by the same steps', () => {
    const cookies = { count: 12, unit: 'cookies' };
    expect(nextPortions(cookies, 1, 'more')).toBe(3);
    expect(nextPortions(cookies, 9, 'more')).toBe(12);
    const many = { count: 30, unit: 'cookies' };
    expect(nextPortions(many, 300, 'less')).toBe(294);
  });

  test('without one number, the quantities are multiplied', () => {
    expect(walk(null, 'less')).toEqual([1, 0.5]);
    expect(walk(null, 'more')).toEqual([1, 2, 3, 4]);
  });
});

describe('keptPortions, where a recipe of the shopping list opens (shopping-list design D6)', () => {
  const four = { count: 4, unit: 'personnes' };

  test.each([
    [four, { portions: 6, factor: 1.5 }, 6],
    [null, { portions: null, factor: 2 }, 2],
    [null, { portions: null, factor: 0.5 }, 0.5],
    // The fiche changed since: the control cannot say them.
    [null, { portions: 6, factor: 1.5 }, null],
    [four, { portions: null, factor: 2 }, null],
  ])('%j kept at %j is shown at %s', (servings, kept, shown) => {
    expect(keptPortions(servings, kept)).toBe(shown);
  });
});

describe('servingsText, the portions with their unit', () => {
  test.each([
    [4, 'personnes', 6, '6 personnes'],
    [2, 'personnes', 1, '1 personne'],
    [1, 'gâteau', 2, '2 gâteaux'],
    [4, '', 6, '6'],
    [4, 'pers.', 1, '1 pers.'],
    [4, 'pers', 1, '1 pers'],
    [4, 'repas', 1, '1 repas'],
    [2, 'litres de soupe', 1, '1 litre de soupe'],
    [500, 'g de confiture', 625, '625 g de confiture'],
  ])('%d « %s » made for %d is « %s »', (count, unit, portions, text) => {
    expect(plain(servingsText({ count, unit }, portions))).toBe(text);
  });
});
