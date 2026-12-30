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

/** A category shown, and the branches it unfolds: none while it is folded, null when it holds none. */
export type Branch = { row: ShownCategory; under: Branch[] | null };

/** The rows of `shownRows`, each category with those it holds under it. Pure. */
export function branchesOf(rows: readonly ShownCategory[]): Branch[] {
  const roots: Branch[] = [];
  const open: Branch[] = [];
  for (const row of rows) {
    // The closest one above that holds it: what stands before it at its depth, or deeper, is over.
    while (open.length > 0 && !row.parents.some(({ id }) => id === open.at(-1)!.row.category.id)) {
      open.pop();
    }
    const branch: Branch = { row, under: row.category.subcategories.length > 0 ? [] : null };
    (open.at(-1)?.under ?? roots).push(branch);
    if (branch.under !== null) {
      open.push(branch);
    }
  }
  return roots;
}
