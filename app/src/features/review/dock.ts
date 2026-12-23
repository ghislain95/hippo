// The row under the cards: the root categories this review files items in, and how many of its cards
// went to each (review-deck design D10). Pure.
import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import type { CardGoal, DeckBox } from '@/ui/motion/CardDeck';

import type { DeckCard } from './deck';

/** The most tiles in the row, whatever its width. */
export const MOST_TILES = 6;

/** A root category of the library, as a tile draws it. */
export type DockRoot = Pick<CategoryNode, 'id' | 'display_icon' | 'display_color'>;

export type DockTile = DockRoot & { /** How many of its cards were passed. */ passed: number };

/** The root category an item is filed in; null in À trier. */
export function rootOf({ category }: Pick<ReviewEntry, 'category'>): number | null {
  return category === null ? null : (category.parents[0]?.id ?? category.id);
}

/**
 * The row, from what the cards say now: a correction and « Précédente » are right by themselves.
 * `roots`: every root of the library, in its order. With more than `most` of them, those that
 * receive the most cards.
 */
export function dockOf(
  cards: readonly DeckCard[],
  front: number,
  entries: ReadonlyMap<string, ReviewEntry>,
  roots: readonly DockRoot[],
  most: number,
): DockTile[] {
  const [all, passed] = [new Map<number, number>(), new Map<number, number>()];
  cards.forEach((card, index) => {
    const entry = card.kind === 'item' ? entries.get(card.id) : undefined;
    const root = entry === undefined ? null : rootOf(entry);
    if (root === null) {
      return;
    }
    all.set(root, (all.get(root) ?? 0) + 1);
    if (index < front) {
      passed.set(root, (passed.get(root) ?? 0) + 1);
    }
  });
  const kept = new Set(
    roots
      .filter(({ id }) => all.has(id))
      .sort((a, b) => (all.get(b.id) ?? 0) - (all.get(a.id) ?? 0))
      .slice(0, most)
      .map(({ id }) => id),
  );
  return roots
    .filter(({ id }) => kept.has(id))
    .map((root) => ({ ...root, passed: passed.get(root.id) ?? 0 }));
}

/**
 * Where a card ends in a tile: centred on it, half as wide. `size`: the side of a tile, which are in
 * the middle of the width; `rowTop`: where the row starts, from the top of the screen; `deckTop`: where
 * the cards do.
 */
export function goalIn(
  index: number,
  { count, size, rowTop }: { count: number; size: number; rowTop: number },
  { width, height }: Pick<DeckBox, 'width' | 'height'>,
  deckTop: number,
): CardGoal {
  const scale = size / 2 / width;
  return {
    x: (index - (count - 1) / 2) * size,
    y: rowTop + (size - height * scale) / 2 - deckTop,
    scale,
  };
}
