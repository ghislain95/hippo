// The rows of « Organiser » (category-order design D7, D12). Pure.
import { canMove, findInTree, movedAnnouncement } from '@/features/classification/categoryChanges';
import { oneLine } from '@/features/classification/names';
import {
  flattenTree,
  type CategoryNode,
  type CategoryRowOfTree,
} from '@/features/offline/categoryTree';

import { siblingsIn } from './draft';

export type ArrangedRow = CategoryRowOfTree & {
  unfolded: boolean;
  /** The category it is shown under; null among the roots. */
  parentId: number | null;
  /** Its place among its siblings, from 1, and how many they are. */
  rank: number;
  siblings: number;
  /** Another place than its own exists. */
  movable: boolean;
};

/** The rows shown: every category whose ancestors are all unfolded. */
export function arrangedRows(tree: CategoryNode[], unfolded: ReadonlySet<number>): ArrangedRow[] {
  const rows = flattenTree(tree).map((row) => ({
    ...row,
    parentId: row.parents.at(-1)?.id ?? null,
  }));
  const siblings = new Map<number | null, number[]>();
  for (const { category, parentId } of rows) {
    siblings.set(parentId, [...(siblings.get(parentId) ?? []), category.id]);
  }
  return rows
    .filter(({ parents }) => parents.every((parent) => unfolded.has(parent.id)))
    .map((row) => {
      const { category, parentId } = row;
      const beside = siblings.get(parentId) ?? [];
      return {
        ...row,
        unfolded: category.subcategories.length > 0 && unfolded.has(category.id),
        rank: beside.indexOf(category.id) + 1,
        siblings: beside.length,
        movable: canMove(category, tree),
      };
    });
}

/** A category and every one below it, folded or not: what a drag takes. */
export function branchOf(tree: CategoryNode[], id: number): ReadonlySet<number> {
  const category = findInTree(tree, id)?.category;
  const below = category === undefined ? [] : flattenTree(category.subcategories);
  return new Set([id, ...below.map((row) => row.category.id)]);
}

/** « 2 sur 5 ». */
export const rankLabel = (rank: number, siblings: number): string => `${rank} sur ${siblings}`;

/** What VoiceOver says once a category changed place; null when it is where it was. */
export function changeAnnouncement(
  before: CategoryNode[],
  after: CategoryNode[],
  id: number,
): string | null {
  const found = findInTree(after, id);
  if (found === null) {
    return null;
  }
  const { category, parents } = found;
  const parent = parents.at(-1) ?? null;
  const parentId = parent?.id ?? null;
  if ((findInTree(before, id)?.parents.at(-1)?.id ?? null) !== parentId) {
    return movedAnnouncement(oneLine(category.name), parent && oneLine(parent.name));
  }
  const siblings = siblingsIn(after, parentId);
  const rank = siblings.indexOf(id);
  return siblingsIn(before, parentId).indexOf(id) === rank
    ? null
    : `Ordre changé, ${rankLabel(rank + 1, siblings.length)}`;
}
