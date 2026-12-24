import { aCategory, type Category } from '@/features/offline/__fixtures__/builders';
import { categoryTree } from '@/features/offline/categoryTree';

import { shownRows } from './shownRows';
import { tileLines } from './tileLines';
import { categoryKey } from './useUnfolded';

const rowsOf = (categories: Category[], ...unfolded: number[]) =>
  shownRows(
    categoryTree(categories.map((category) => ({ ...category, row: JSON.stringify(category) }))),
    new Set(unfolded.map(categoryKey)),
  );

/** Each line: its tiles, then what each of them unfolds. */
const linesOf = (rows: ReturnType<typeof rowsOf>, columns: number) =>
  tileLines(rows, columns).map(({ tiles, panels }) => [
    tiles.map(({ category }) => category.name),
    ...panels.map(({ root, rows: under }) => [
      `Tout ${root.category.name}`,
      ...under.map(({ category, depth }) => `${depth} ${category.name}`),
    ]),
  ]);

const HOME = [
  aCategory(1, 'Maison'),
  aCategory(2, 'Ménage', { parent_id: 1 }),
  aCategory(3, 'Tech'),
  aCategory(4, 'Dev', { parent_id: 3 }),
  aCategory(5, 'Go', { parent_id: 4 }),
  aCategory(6, 'Voyages'),
];

describe('tileLines', () => {
  test('what the tiles of a line unfold comes under it, in their order', () => {
    expect(linesOf(rowsOf(HOME, 1, 3, 4), 2)).toEqual([
      [
        ['Maison', 'Tech'],
        ['Tout Maison', '1 Ménage'],
        ['Tout Tech', '1 Dev', '2 Go'],
      ],
      [['Voyages']],
    ]);
  });

  test('in one column, each tile is followed by what it unfolds', () => {
    expect(linesOf(rowsOf(HOME, 1, 3), 1)).toEqual([
      [['Maison'], ['Tout Maison', '1 Ménage']],
      [['Tech'], ['Tout Tech', '1 Dev']],
      [['Voyages']],
    ]);
  });

  test('forty roots make twenty lines in the order of the user, from left to right', () => {
    const names = Array.from({ length: 40 }, (_, index) => `Racine ${40 - index}`);
    const roots = names.map((name, index) => aCategory(index + 1, name, { position: index }));

    const lines = tileLines(rowsOf(roots), 2);

    expect(lines).toHaveLength(20);
    expect(lines.flatMap(({ tiles }) => tiles.map(({ category }) => category.name))).toEqual(names);
    expect(lines.every(({ panels }) => panels.length === 0)).toBe(true);
  });

  test('without any category there is no line', () => {
    expect(tileLines([], 2)).toEqual([]);
  });
});
