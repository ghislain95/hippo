import { useWindowDimensions } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import { useFloatingBottom } from '@/ui/glass/measures';
import type { CardGoal, DeckBox } from '@/ui/motion/CardDeck';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import type { DeckCard } from './deck';
import { dockOf, goalIn, MOST_TILES, rootOf, type DockTile } from './dock';

/** The least height a card keeps above the row, in points: the row goes first. */
const LEAST_CARD = 320;

type Deck = {
  cards: readonly DeckCard[];
  front: number;
  entries: ReadonlyMap<string, ReviewEntry>;
  roots: readonly CategoryNode[];
};

type Layout = {
  /** The place of the cards in the page, whose top is under the native header. */
  box: DeckBox;
  headerHeight: number;
  /** What the native bars leave of the screen. */
  visibleHeight: number;
  /** The one of the floating buttons (`useBarHeight`). */
  barHeight: number;
};

export type Dock = {
  /** None: there is no row. */
  tiles: readonly DockTile[];
  /** The height of the row, and the side of a tile. */
  size: number;
  /** From the bottom of the screen, above the buttons. */
  bottom: number;
  /** How high the row and what is under it are, over what iOS keeps at the bottom of the screen. */
  height: number;
  /** How much lower it is on the last page, where the floating buttons are gone. */
  lowered: number;
  /** Where this card ends once passed; null: it has no tile. */
  goalOf: (card: DeckCard) => CardGoal | null;
  /** The tile of the card of this key; null without any. */
  tileOf: (key: string | null) => number | null;
};

/**
 * The row of categories under the cards (review-deck design D10): its tiles, its place, and where in
 * it each card goes. Absent at the accessibility text sizes and when it would leave too little to the
 * card. What decides never depends on the row itself: it cannot come and go.
 */
export function useDock(
  { cards, front, entries, roots }: Deck,
  { box, headerHeight, visibleHeight, barHeight }: Layout,
): Dock {
  const { sizes, spacing } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const inset = useBottomInset();
  /** Alone, it floats where the buttons did; with them, right above them. */
  const alone = useFloatingBottom();
  const above = inset + barHeight + spacing.sm;
  const accessibilitySize = useAccessibilityTextSize();
  const size = sizes.dockTile * fontScale;
  const room = visibleHeight - box.y - spacing.lg - (above - inset) - size;
  const absent = accessibilitySize || box.width === 0 || room < LEAST_CARD;
  const most = Math.min(MOST_TILES, Math.floor((width - 2 * spacing.lg) / size));
  const tiles = absent ? [] : dockOf(cards, front, entries, roots, most);

  const indexOf = (card: DeckCard | undefined) => {
    const entry = card?.kind === 'item' ? entries.get(card.id) : undefined;
    const root = entry === undefined ? null : rootOf(entry);
    return tiles.findIndex(({ id }) => id === root);
  };
  const goalOf = (card: DeckCard) => {
    const index = indexOf(card);
    if (index === -1) {
      return null;
    }
    // The last card ends where the row will be then.
    const under = card === cards.at(-1) ? alone : above;
    const row = { count: tiles.length, size, rowTop: height - under - size };
    return goalIn(index, row, box, headerHeight + box.y);
  };
  const ended = front === cards.length;
  return {
    tiles,
    size,
    bottom: above,
    height: (ended ? alone : above) - inset + size,
    lowered: ended ? above - alone : 0,
    goalOf,
    tileOf: (key) =>
      key === null ? null : (tiles[indexOf(cards.find((card) => card.key === key))]?.id ?? null),
  };
}
