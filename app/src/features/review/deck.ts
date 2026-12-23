// The cards of a review, in the order they are shown (RG-148, review-deck design D2). Pure.
import type { components } from '@/api/schema.gen';
import { standingOf } from '@/features/library/itemText';

import { proposalKey } from './treated';
import type { Review } from './useReview';

type ItemSummary = components['schemas']['ItemSummary'];

/** One card: a proposal or an item, told by a key of its own among the cards of the review. */
export type DeckCard =
  { kind: 'proposal'; key: string } | { kind: 'item'; key: string; id: string };

/** The key of the card of an item. */
export const itemCardKey = (id: string) => `item:${id}`;

/**
 * The cards of a review: the proposals, categories then types, then every item, those that ask for a
 * look first; the answered order inside each group. Made from the answer alone, once per read: a
 * correction never moves a card.
 */
export function deckOf(review: Review): DeckCard[] {
  const proposals = [
    ...review.proposed_categories.map(({ id, name }) =>
      proposalKey({ kind: 'category', id, name }),
    ),
    ...review.proposed_content_types.map(({ key, name }) =>
      proposalKey({ kind: 'type', key, name }),
    ),
  ];
  const categories = new Set(review.proposed_categories.map(({ id }) => id));
  const types = new Set(review.proposed_content_types.map(({ key }) => key));
  const asks = (summary: ItemSummary) => {
    const { unsorted, failed, pending } = standingOf(summary);
    return (
      unsorted ||
      failed ||
      pending ||
      summary.content_ok === false ||
      (summary.category_id !== null && categories.has(summary.category_id)) ||
      (summary.content_type !== null && types.has(summary.content_type))
    );
  };
  return [
    ...proposals.map((key) => ({ kind: 'proposal' as const, key })),
    ...[
      ...review.items.filter((summary) => asks(summary)),
      ...review.items.filter((summary) => !asks(summary)),
    ].map(({ id }) => ({ kind: 'item' as const, key: itemCardKey(id), id })),
  ];
}
