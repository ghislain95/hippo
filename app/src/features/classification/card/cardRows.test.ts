// The rows of « Où la mettre », and how far each one comes from once another place is touched
// (category-card design D3).
import { aCategory, type Category } from '@/features/offline/__fixtures__/builders';
import { categoryTree } from '@/features/offline/categoryTree';

import { cardRows, placesOf, slidesOf, type CardRow } from './cardRows';

const treeOf = (...categories: Category[]) =>
  categoryTree(categories.map((category) => ({ ...category, row: JSON.stringify(category) })));

const TREE = treeOf(
  aCategory(9, 'Tech'),
  aCategory(1, 'Dev', { parent_id: 9 }),
  aCategory(3, 'Java & Spring', { parent_id: 1 }),
  aCategory(4, 'Maison'),
  aCategory(5, 'Ménage', { parent_id: 4 }),
);

/** « Maison* » for the place chosen, « + » for the category, each with its depth. */
const told = (rows: CardRow[]) =>
  rows.map((row) => {
    if (row.kind === 'self') {
      return `+ ${row.depth}`;
    }
    const name = row.kind === 'first' ? 'Premier niveau' : row.place.category.name;
    return `${name}${row.chosen ? '*' : ''}`;
  });
const rowsOf = (parentId: number | null | undefined, search = '', selfId: number | null = null) =>
  told(cardRows(placesOf(selfId, TREE), parentId, search));

test('the category is right under its place, one step further in', () => {
  expect(rowsOf(null)).toEqual([
    'Premier niveau*',
    '+ 0',
    'Maison',
    'Ménage',
    'Tech',
    'Dev',
    'Java & Spring',
  ]);
  expect(rowsOf(3).slice(4)).toEqual(['Dev', 'Java & Spring*', '+ 3']);
});

test('the category and those below it are no places', () => {
  expect(rowsOf(9, '', 1)).toEqual(['Premier niveau', 'Maison', 'Ménage', 'Tech*', '+ 1']);
});

test('without a place, the category is nowhere', () => {
  expect(rowsOf(undefined)).not.toContainEqual(expect.stringContaining('+'));
});

test('a search finds a place whatever its accents, the one chosen first', () => {
  // The category stays under it: found out of the tree, its place is not set in.
  expect(rowsOf(null, 'menage')).toEqual(['Premier niveau*', '+ 0', 'Ménage']);
  expect(rowsOf(4, 'dev')).toEqual(['Maison*', '+ 1', 'Dev']);
  expect(rowsOf(5, 'maison')).toEqual(['Ménage*', '+ 1', 'Maison']);
  expect(rowsOf(4, 'premier')).toEqual(['Maison*', '+ 1', 'Premier niveau']);
  expect(rowsOf(undefined, 'dev')).toEqual(['Dev']);
});

test('a place found says where it is, one of the tree does not', () => {
  const found = cardRows(placesOf(null, TREE), null, 'java').at(-1);
  expect(found).toMatchObject({ kind: 'place', found: true });
  expect(cardRows(placesOf(null, TREE), null, '').at(-1)).toMatchObject({ found: false });
});

describe('the slide', () => {
  const HEIGHTS: Record<string, number> = { first: 50, self: 60, a: 40, b: 45, c: 50 };
  const heightOf = (key: string) => HEIGHTS[key];
  const slides = (before: string[], after: string[], most = 1_000) =>
    Object.fromEntries(slidesOf(before, after, heightOf, most));

  test('the category comes from where it was, the rows between make room for it', () => {
    expect(slides(['first', 'self', 'a', 'b', 'c'], ['first', 'a', 'b', 'self', 'c'])).toEqual({
      self: -85,
      a: 60,
      b: 60,
    });
    expect(slides(['first', 'a', 'b', 'self', 'c'], ['first', 'self', 'a', 'b', 'c'])).toEqual({
      self: 85,
      a: -60,
      b: -60,
    });
  });

  test('a way longer than the window is cut to it', () => {
    expect(slides(['self', 'a', 'b', 'c'], ['a', 'b', 'c', 'self'], 100)).toMatchObject({
      self: -100,
    });
  });

  test('a row that was never laid out counts as high as the others', () => {
    const before = ['self', 'a', 'x'];
    // 50 on average.
    expect(slides(before, ['a', 'x', 'self'])).toMatchObject({ self: -(40 + 50) });
  });

  test('a category that had no place does not come from anywhere', () => {
    expect(slides(['first', 'a'], ['first', 'a', 'self'])).toEqual({});
  });
});
