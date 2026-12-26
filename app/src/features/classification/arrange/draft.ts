// What the user changed in « Organiser », laid over the copy (category-order design D8). Pure: the
// screen holds no tree of its own, it draws `categoryTree(drafted(rows, draft))`, so that a copy
// that changes meanwhile shows what it brings with what the user did still applied.
import type { components } from '@/api/schema.gen';
import { findInTree } from '@/features/classification/categoryChanges';
import {
  categoryTree,
  type CategoryNode,
  type CategoryRow,
  type StoredCategory,
} from '@/features/offline/categoryTree';

import { categoryNameKey } from './categoryKey';

type CategoryArrangement = components['schemas']['CategoryArrangement'];

/** The same two notions as the contract. */
export type Draft = {
  /** The categories given another parent than that of the copy, the last moved last; null: a root. */
  parents: ReadonlyMap<number, number | null>;
  /** The siblings arranged, by the category above them; null for the roots. */
  orders: ReadonlyMap<number | null, readonly number[]>;
};

/** Where a category can go. */
export type Place =
  /** Before the sibling given, or last: it arranges the siblings. */
  | { kind: 'between'; parentId: number | null; before: number | null }
  /** Inside a category, or among the roots: it arrives, and arranges nothing (design D2). */
  | { kind: 'onto'; parentId: number | null };

export const EMPTY_DRAFT: Draft = { parents: new Map(), orders: new Map() };

/**
 * The moves that still hold on this copy: without those of a category, or towards a parent, that is
 * gone, nor those that a change of the copy turned into a loop. Of several moves in one loop, the
 * last made goes, then the one before if the loop is still there: the rest of the work stays.
 */
function movesOn(rows: readonly CategoryRow[], draft: Draft): Map<number, number | null> {
  const copied = new Map(rows.map((row) => [row.id, row.parent_id]));
  const moves = new Map(
    [...draft.parents].filter(
      ([id, parentId]) => copied.has(id) && (parentId === null || copied.has(parentId)),
    ),
  );
  const above = (id: number) => (moves.has(id) ? moves.get(id) : copied.get(id)) ?? null;
  const belowItself = (id: number) => {
    const met = new Set<number>();
    let at = above(id);
    // A loop of the copy that `id` is only below ends the way up too.
    while (at !== null && at !== id && !met.has(at)) {
      met.add(at);
      at = above(at);
    }
    return at === id;
  };
  const lastInLoop = () => [...moves.keys()].reverse().find(belowItself);
  for (let id = lastInLoop(); id !== undefined; id = lastInLoop()) {
    moves.delete(id);
  }
  return moves;
}

/** The categories whose move does not hold on this copy any more (`movesOn`). */
export function droppedMoves(rows: readonly CategoryRow[], draft: Draft): number[] {
  const moves = movesOn(rows, draft);
  return [...draft.parents.keys()].filter((id) => !moves.has(id));
}

/**
 * The rows of the copy with the draft applied, as `categoryTree` draws them. A category moved has
 * no position; where siblings are arranged, those the order does not hold have none either, and
 * come last. A move that does not hold any more is left out.
 */
export function drafted(rows: readonly CategoryRow[], draft: Draft): CategoryRow[] {
  const ids = new Set(rows.map((row) => row.id));
  const holds = (id: number | null) => id === null || ids.has(id);
  const moves = movesOn(rows, draft);
  return rows.map((row) => {
    const parentId = moves.get(row.id) ?? (moves.has(row.id) ? null : row.parent_id);
    const moved = parentId !== row.parent_id;
    // A category whose parent is absent is shown among the roots.
    const order = draft.orders.get(holds(parentId) ? parentId : null);
    if (!moved && order === undefined) {
      return row;
    }
    const stored = JSON.parse(row.row) as StoredCategory;
    const rank = order?.indexOf(row.id) ?? -1;
    const position = rank === -1 ? null : rank + 1;
    return {
      ...row,
      parent_id: parentId,
      row: JSON.stringify({ ...stored, parent_id: parentId, position }),
    };
  });
}

/**
 * The draft once `id` is at `place`; the same draft for the category it is already under, and null
 * when there is no such place: itself, below itself, or anything that is gone. What is put back
 * leaves nothing, nor does a move that did not hold any more: it must not come back by itself.
 */
export function placed(
  rows: readonly CategoryRow[],
  draft: Draft,
  id: number,
  place: Place,
): Draft | null {
  const { parentId } = place;
  const tree = categoryTree(drafted(rows, draft));
  const category = findInTree(tree, id)?.category;
  const into = parentId === null ? null : findInTree(tree, parentId);
  const below = into?.category.id === id || into?.parents.some((parent) => parent.id === id);
  if (category === undefined || below || (parentId !== null && into === null)) {
    return null;
  }
  if (place.kind === 'onto' && category.parent_id === parentId) {
    return draft;
  }

  const parents = movesOn(rows, draft);
  // Out first: the last moved comes last.
  parents.delete(id);
  if (rows.find((row) => row.id === id)?.parent_id !== parentId) {
    parents.set(id, parentId);
  }
  const orders = new Map(
    [...draft.orders].map(([above, order]) => [above, order.filter((other) => other !== id)]),
  );
  if (place.kind === 'between') {
    const siblings = siblingsIn(tree, parentId).filter((other) => other !== id);
    const found = place.before === null ? -1 : siblings.indexOf(place.before);
    siblings.splice(found === -1 ? siblings.length : found, 0, id);
    orders.set(parentId, siblings);
  }
  const next = { parents, orders };
  return { parents, orders: new Map([...orders].filter(([above]) => arranges(rows, next, above))) };
}

/**
 * What is sent: the categories whose parent is not that of the copy, and the orders that change
 * what is shown; null when there is nothing to send. So neither what was put back nor what a sync
 * has brought since is sent again.
 */
export function arrangementOf(
  rows: readonly CategoryRow[],
  draft: Draft,
): CategoryArrangement | null {
  const now = new Map(drafted(rows, draft).map((row) => [row.id, row.parent_id]));
  const moves = rows.flatMap((row) => {
    const parentId = now.get(row.id) ?? null;
    return parentId === row.parent_id ? [] : [{ category_id: row.id, parent_id: parentId }];
  });
  const orders = [...draft.orders]
    .filter(([above]) => arranges(rows, draft, above))
    .map(([above, order]) => ({
      parent_id: above,
      category_ids: order.filter((id) => now.has(id) && now.get(id) === above),
    }));
  if (moves.length + orders.length === 0) {
    return null;
  }
  return {
    ...(moves.length === 0 ? {} : { moves }),
    ...(orders.length === 0 ? {} : { orders }),
  };
}

/**
 * Whether `id` would join a category of the same name under `parentId` (RG-54, RG-74): the server
 * would refuse the whole arrangement.
 */
export function nameTaken(
  rows: readonly CategoryRow[],
  draft: Draft,
  id: number,
  parentId: number | null,
): boolean {
  const now = drafted(rows, draft);
  const moved = now.find((row) => row.id === id);
  return (
    moved !== undefined &&
    moved.parent_id !== parentId &&
    now.some(
      (row) =>
        row.id !== id &&
        row.parent_id === parentId &&
        categoryNameKey(row.name) === categoryNameKey(moved.name),
    )
  );
}

/** The ids of the siblings under a category, or of the roots, in the order shown. */
export function siblingsIn(tree: CategoryNode[], parentId: number | null): number[] {
  const siblings =
    parentId === null ? tree : (findInTree(tree, parentId)?.category.subcategories ?? []);
  return siblings.map(({ id }) => id);
}

/** Whether the order the draft gives to the siblings under `parentId` changes what is shown. */
function arranges(rows: readonly CategoryRow[], draft: Draft, parentId: number | null): boolean {
  const orders = new Map(draft.orders);
  orders.delete(parentId);
  const given = siblingsIn(categoryTree(drafted(rows, draft)), parentId);
  const without = siblingsIn(categoryTree(drafted(rows, { ...draft, orders })), parentId);
  return given.some((id, index) => id !== without[index]);
}
