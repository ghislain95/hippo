// The cards of the events of an edition (news-cards design D1, D2, D4, D5): which, in what order, what
// is around one, what is passed on the way to another, and where they are laid. Pure.
import { storiesOf } from '@/features/offline/editions';
import { stateOf, type StoryStates } from '@/features/offline/storyStates';
import type { Theme } from '@/ui/theme/theme';

import type { Edition, EditionStory } from './stories';

/**
 * The events that have a card (RG-122, RG-133), in the order of the edition: « Tu suis »,
 * « Actualités », then « Ta veille », those folded under « Voir les autres » included; the dismissed
 * ones left out, but `opened`, the one asked for.
 */
export function cardsOf(
  edition: Edition,
  states: StoryStates,
  opened: EditionStory,
): EditionStory[] {
  return storiesOf(edition).filter((one) => one === opened || !stateOf(states, one).dismissed);
}

/** Where a card is among the others, and what a swipe brings on each side. */
export type Walk = {
  /** From 1. */
  place: number;
  count: number;
  previous: EditionStory | null;
  next: EditionStory | null;
};

export function walkAt(cards: readonly EditionStory[], index: number): Walk {
  return {
    place: index + 1,
    count: cards.length,
    previous: cards[index - 1] ?? null,
    next: cards[index + 1] ?? null,
  };
}

/**
 * The cards that a new stop reads (RG-123): those between the last stop, which is not counted again,
 * and this one, which is. In the order they were passed; none back on the same one.
 */
export function passedBetween(from: number, to: number): number[] {
  const step = Math.sign(to - from);
  return Array.from({ length: Math.abs(to - from) }, (_, i) => from + (i + 1) * step);
}

/** Where the cards are laid, in points. */
export type Lay = {
  /** Where their scroll view starts, from the left edge: as much is free after the last card. */
  start: number;
  /** From a card to the next, where iOS stops: a card and its gap, half of it on each side. */
  interval: number;
  gap: number;
};

/**
 * A card is as wide as the window but its margins, where the edge of its neighbours shows; not at the
 * accessibility text sizes (`large`), which take that room (design D2).
 */
export function layOf(
  window: number,
  { spacing, large }: Pick<Theme, 'spacing'> & { large: boolean },
): Lay {
  const margin = large ? spacing.sm : spacing.xl;
  const gap = spacing.sm;
  return { start: margin - gap / 2, interval: window - 2 * margin + gap, gap };
}
