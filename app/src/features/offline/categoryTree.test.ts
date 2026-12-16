import { aCategory } from '@/features/offline/__fixtures__/builders';

import { categoryTree, flattenTree, pathOf, type CategoryRow } from './categoryTree';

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
