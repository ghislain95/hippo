import {
  flattenTree,
  type CategoryNode,
  type CategoryRowOfTree,
} from '@/features/offline/categoryTree';

import { categoryKey, type FoldKey } from './useUnfolded';

/** A category shown, and whether it is unfolded. */
export type ShownCategory = CategoryRowOfTree & { unfolded: boolean };

/** The rows of a tree that unfolds in place: the roots, and those under unfolded ones only. Pure. */
export function shownRows(
  tree: readonly CategoryNode[],
  unfolded: ReadonlySet<FoldKey>,
): ShownCategory[] {
  return flattenTree(tree)
    .filter(({ parents }) => parents.every((parent) => unfolded.has(categoryKey(parent.id))))
    .map((row) => ({
      ...row,
      unfolded: row.category.subcategories.length > 0 && unfolded.has(categoryKey(row.category.id)),
    }));
}
