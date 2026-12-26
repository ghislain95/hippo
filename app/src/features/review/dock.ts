// The row under the cards: the root categories that received one, and how many went to each
// (review-deck design D10, filing-sheet design D8). Pure.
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

/** The one the item of a card is filed in; null for a proposal too, and without an item in the copy. */
export function rootOfCard(
  card: DeckCard,
  entries: ReadonlyMap<string, ReviewEntry>,
): number | null {
  const entry = card.kind === 'item' ? entries.get(card.id) : undefined;
  return entry === undefined ? null : rootOf(entry);
}

/**
 * The row, from what the cards say now: a correction and « Précédente » are right by themselves.
 * `roots`: every root of the library, in its order. With more than `most` of them, those that received
 * a card last. `coming`: a card on its way there, or about to go; its category is in the row, even
 * without a card yet, as the last one that received.
 */
export function dockOf(
  cards: readonly DeckCard[],
  front: number,
  entries: ReadonlyMap<string, ReviewEntry>,
  roots: readonly DockRoot[],
  most: number,
  coming?: DeckCard,
): DockTile[] {
  const passed = new Map<number, number>();
  /** Those shown, the last one that received a card at the end. */
  const received = new Set<number>();
  const receives = (root: number) => {
    received.delete(root);
    received.add(root);
  };
  for (const card of cards.slice(0, front)) {
    const root = rootOfCard(card, entries);
    if (root !== null) {
      passed.set(root, (passed.get(root) ?? 0) + 1);
      receives(root);
    }
  }
  const aimed = coming === undefined ? null : rootOfCard(coming, entries);
  if (aimed !== null) {
    receives(aimed);
  }
  const kept = new Set([...received].slice(Math.max(0, received.size - most)));
  return roots
    .filter(({ id }) => kept.has(id))
    .map((root) => ({ ...root, passed: passed.get(root.id) ?? 0 }));
}

/** How far the middle of a tile is from the middle of the row, in points. */
export function acrossOf(index: number, { count, size }: { count: number; size: number }): number {
  return (index - (count - 1) / 2) * size;
}

/**
 * Where a card ends in a tile: centred on it, half as wide. `size`: the side of a tile, which are in
 * the middle of the width; `rowTop`: where the row starts, from the top of the screen; `deckTop`: where
 * the cards do.
 */
export function goalIn(
  index: number,
  row: { count: number; size: number; rowTop: number },
  { width, height }: Pick<DeckBox, 'width' | 'height'>,
  deckTop: number,
): CardGoal {
  const { size, rowTop } = row;
  const scale = size / 2 / width;
  return {
    x: acrossOf(index, row),
    y: rowTop + (size - height * scale) / 2 - deckTop,
    scale,
  };
}
