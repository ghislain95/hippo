import type { components } from '@/api/schema.gen';
import { categoryNames, reviewEntries, type ReviewEntry } from '@/features/offline/queries';
import { useCopyQuery, type CopyQuery } from '@/features/offline/useCopyQuery';

type ItemSummary = components['schemas']['ItemSummary'];

export type ReviewNames = {
  /** The items of the review, in its order, as the copy holds them (review design D8). */
  entries: ReviewEntry[];
  /** The name of each category of the copy, by id: the root of a proposed subcategory. */
  categoryNames: Record<number, string>;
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
    categoryNames: await categoryNames(db),
  }));
}
