import { aCategory } from '@/features/offline/__fixtures__/builders';
import { categoryTree } from '@/features/offline/categoryTree';

import { shownRows } from './shownRows';
import { categoryKey } from './useUnfolded';

// Tech > Dev > Java & Spring, and Maison.
const tree = categoryTree(
  [
    aCategory(1, 'Tech'),
    aCategory(2, 'Dev', { parent_id: 1 }),
    aCategory(3, 'Java & Spring', { parent_id: 2 }),
    aCategory(4, 'Maison'),
  ].map((category) => ({ ...category, row: JSON.stringify(category) })),
);
const shown = (...unfolded: number[]) =>
  shownRows(tree, new Set(unfolded.map(categoryKey))).map(
    ({ category, depth, unfolded: open }) =>
      `${'  '.repeat(depth)}${category.name}${open ? ' v' : ''}`,
  );

describe('shownRows', () => {
  test('folded, only the roots are shown', () => {
    expect(shown()).toEqual(['Maison', 'Tech']);
  });

  test('an unfolded category shows those directly under it', () => {
    expect(shown(1)).toEqual(['Maison', 'Tech v', '  Dev']);
    expect(shown(1, 2)).toEqual(['Maison', 'Tech v', '  Dev v', '    Java & Spring']);
  });

  test('a folded category hides what is unfolded in it', () => {
    expect(shown(2)).toEqual(['Maison', 'Tech']);
  });

  test('one without subcategory is never unfolded', () => {
    expect(shown(4)).toEqual(['Maison', 'Tech']);
  });
});
