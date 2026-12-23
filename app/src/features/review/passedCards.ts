// Where a review left before « Terminer » starts again (RG-148, review-deck design D4), from the
// cards passed the copy keeps (`offline/passedCards`). Pure.
import type { PassedCard } from '@/features/offline/passedCards';
import type { ReviewEntry } from '@/features/offline/queries';

import type { DeckCard } from './deck';

type Copied = ReviewEntry['copied'];

/**
 * What is kept of a card passed now: an item with the date of the analysis its card showed. Null for
 * an item the copy does not hold: it is passed, and comes back at the next opening.
 */
export function cardToKeep(card: DeckCard, copied: Copied): PassedCard | null {
  if (card.kind === 'proposal') {
    return { key: card.key, analyzedMs: null };
  }
  return copied === null || copied.analyzedMs === null
    ? null
    : { key: card.key, analyzedMs: copied.analyzedMs };
}

/**
 * What a card must have been kept as to be passed already, when the review opens. Null when the copy
 * is behind the answer (`updatedAt`): it may lack a new analysis, which must never be taken for seen.
 */
export function cardToMatch(
  card: DeckCard,
  copied: Copied,
  updatedAt: string | null,
): PassedCard | null {
  if (card.kind === 'proposal') {
    return cardToKeep(card, copied);
  }
  const answered = Date.parse(updatedAt ?? '');
  return copied !== null && copied.updatedMs >= answered ? cardToKeep(card, copied) : null;
}

export type Start = {
  /** Every card of the review: those already passed first. */
  cards: readonly DeckCard[];
  /** What is kept of each card passed, in order; the card shown is the one after. */
  passed: readonly (PassedCard | null)[];
};

/**
 * Where a review starts: the cards passed since the same last review first, in the order they were
 * passed, then the others in theirs.
 */
export function startOf(
  cards: readonly DeckCard[],
  kept: readonly PassedCard[],
  matchOf: (card: DeckCard) => PassedCard | null,
): Start {
  const left = new Map(cards.map((card) => [card.key, card]));
  const first: DeckCard[] = [];
  const passed: PassedCard[] = [];
  for (const before of kept) {
    const card = left.get(before.key);
    if (card !== undefined && matchOf(card)?.analyzedMs === before.analyzedMs) {
      left.delete(card.key);
      first.push(card);
      passed.push(before);
    }
  }
  return { cards: [...first, ...left.values()], passed };
}
