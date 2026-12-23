import { aCategory } from '@/features/offline/__fixtures__/builders';

import { categoryTree, flattenTree, pathOf, type CategoryRow, type Filed } from './categoryTree';

/** A row of the copy, as a sync writes it. */
function row(
  id: number,
  name: string,
  parentId: number | null = null,
  position: number | null = null,
): CategoryRow {
  const category = aCategory(id, name, { parent_id: parentId, position });
  return {
    id,
    parent_id: parentId,
    name,
    color: null,
    display_color: category.display_color,
    row: JSON.stringify(category),
  };
}

const paths = (rows: CategoryRow[]) =>
  flattenTree(categoryTree(rows)).map(({ category, parents }) => pathOf(category, parents));

describe('categoryTree', () => {
  test.each<[string, CategoryRow[], string[]]>([
    ['nothing', [], []],
    [
      'five levels, each by name under its parent',
      [
        row(5, 'E', 4),
        row(4, 'D', 3),
        row(3, 'C', 2),
        row(2, 'B', 1),
        row(1, 'A'),
        row(6, 'Bis', 1),
        row(7, 'Autre'),
      ],
      ['A', 'A › B', 'A › B › C', 'A › B › C › D', 'A › B › C › D › E', 'A › Bis', 'Autre'],
    ],
    [
      'a category whose parent is absent, among the roots, with those below it',
      [row(2, 'Vieux-Lille', 1), row(1, 'Lille', 40), row(3, 'Cuisine')],
      ['Cuisine', 'Lille', 'Lille › Vieux-Lille'],
    ],
    [
      'two categories under each other: the smallest id first',
      [row(9, 'Dev', 4), row(4, 'Tech', 9)],
      ['Tech', 'Tech › Dev'],
    ],
    ['a category under itself', [row(1, 'Dev', 1), row(2, 'IA')], ['Dev', 'IA']],
    [
      'a category below a loop stays under its parent, even with the smallest id',
      [row(1, 'Java', 9), row(9, 'Dev', 4), row(4, 'Tech', 9)],
      ['Tech', 'Tech › Dev', 'Tech › Dev › Java'],
    ],
    [
      'one position given twice, then one name: the name, then the id settles',
      [row(8, 'Dev', null, 2), row(7, 'Zoo', null, 1), row(6, 'Dev', null, 2), row(5, 'Arts')],
      ['Zoo', 'Dev', 'Dev', 'Arts'],
    ],
  ])('%s', (_name, rows, expected) => {
    expect(paths(rows)).toEqual(expected);
  });
});

test('two categories of the same place come by id', () => {
  const tree = categoryTree([row(8, 'Dev'), row(6, 'Dev'), row(7, 'Dev', null, 4)]);

  expect(tree.map(({ id }) => id)).toEqual([7, 6, 8]);
});

test('flattenTree gives the depth of each row, 0 for a root', () => {
  const tree = categoryTree([row(1, 'A'), row(2, 'B', 1), row(3, 'C', 2)]);

  expect(flattenTree(tree).map(({ depth }) => depth)).toEqual([0, 1, 2]);
});

/** The same numbers at each run, from 0 to 1 excluded (mulberry32). */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** What `categoryTree` counts from: the items as lists of categories, split as the copy does. */
function filedOf(items: readonly number[][]): Filed {
  const single = new Map<number, number>();
  for (const [id] of items.filter((ids) => ids.length === 1)) {
    single.set(id!, (single.get(id!) ?? 0) + 1);
  }
  return { single, several: items.filter((ids) => ids.length > 1) };
}

describe('the number of items of each category', () => {
  const countsOf = (rows: CategoryRow[], items: readonly number[][]) =>
    Object.fromEntries(
      flattenTree(categoryTree(rows, filedOf(items))).map(({ category }) => [
        category.id,
        category.item_count,
      ]),
    );

  test('an item in a category and in one under it counts once in it', () => {
    const rows = [row(1, 'Tech'), row(2, 'Dev', 1), row(3, 'IA', 1), row(4, 'Cuisine')];

    expect(countsOf(rows, [[2, 3], [2, 1], [3], [4, 2]])).toEqual({ 1: 4, 2: 3, 3: 2, 4: 1 });
  });

  test('an item of categories the copy no longer holds counts in the others only', () => {
    expect(countsOf([row(1, 'Tech'), row(2, 'Dev', 1)], [[40, 2], [40, 41], [40]])).toEqual({
      1: 1,
      2: 1,
    });
  });

  test('a loop counts each item once', () => {
    expect(countsOf([row(9, 'Dev', 4), row(4, 'Tech', 9)], [[9, 4], [9]])).toEqual({ 4: 2, 9: 2 });
  });

  test('on random trees, they are those of a naive count', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const next = numbersFrom(seed);
      const below = (max: number) => Math.floor(next() * max);
      const size = 1 + below(12);
      // Each one under an earlier one, under one the copy lacks, or a root: never a loop.
      const rows = Array.from({ length: size }, (_, index) => {
        const draw = below(10);
        const parent = draw < 2 ? null : draw === 2 ? 99 : below(index + 1);
        return row(index + 1, `C${index + 1}`, parent === 0 ? null : parent);
      });
      const items = Array.from({ length: below(25) }, () => [
        ...new Set(Array.from({ length: 1 + below(4) }, () => 1 + below(size + 1))),
      ]);
      const parentOf = new Map(rows.map(({ id, parent_id }) => [id, parent_id]));
      const isUnder = (id: number | null | undefined, top: number): boolean =>
        id !== null && id !== undefined && (id === top || isUnder(parentOf.get(id), top));
      const naive = Object.fromEntries(
        rows.map(({ id: top }) => [
          top,
          items.filter((ids) => ids.some((id) => isUnder(id, top))).length,
        ]),
      );

      expect({ seed, counts: countsOf(rows, items) }).toEqual({ seed, counts: naive });
    }
  });
});
