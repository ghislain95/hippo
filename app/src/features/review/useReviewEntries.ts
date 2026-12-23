import type { components } from '@/api/schema.gen';
import type { CategoryNode } from '@/features/offline/categoryTree';
import {
  categoryPaths,
  listCategories,
  reviewEntries,
  type ReviewEntry,
} from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

type ItemSummary = components['schemas']['ItemSummary'];

export type ReviewNames = {
  /** The items of the review, in its order, as the copy holds them (review design D8). */
  entries: ReviewEntry[];
  /** The path of each category of the copy, by id: the one a proposed category is under. */
  categoryPaths: Record<number, string>;
  /** The categories of the copy without any above, in the order of the library. */
  roots: CategoryNode[];
};

/**
 * What the cards of the review show, from the copy (`items` are those of the read made at
 * `readAt`): the list stays the one answered, each card follows the syncs (a proposal accepted
 * loses its badge, a type merged shows its target).
 */
export function useReviewEntries(items: ItemSummary[], readAt: number): CopyQuery<ReviewNames> {
  // Keyed by the read, not by its ids: a first review may list thousands of items.
  return useCopyQuery(['review', readAt, items.length], async (db) => ({
    entries: await reviewEntries(db, items),
    categoryPaths: await categoryPaths(db),
    roots: await listCategories(db),
  }));
}
