import { useWindowDimensions } from 'react-native';

import type { CategoryNode } from '@/features/offline/categoryTree';
import type { ReviewEntry } from '@/features/offline/queries';
import { useFloatingBottom } from '@/ui/glass/measures';
import type { CardGoal, DeckBox } from '@/ui/motion/CardDeck';
import { useBottomInset } from '@/ui/tabBar';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { useTheme } from '@/ui/theme/useTheme';

import type { DeckCard } from './deck';
import { dockOf, goalIn, MOST_TILES, rootOfCard, type DockTile } from './dock';

/** The least height a card keeps above the row, in points: the row goes first. */
const LEAST_CARD = 320;

type Deck = {
  cards: readonly DeckCard[];
  front: number;
  entries: ReadonlyMap<string, ReviewEntry>;
  roots: readonly CategoryNode[];
  /** The key of the card that would go to its tile, let go now, or is on its way; null without any. */
  aiming: string | null;
};

type Layout = {
  /** The place of the cards in the page, whose top is under the native header. */
  box: DeckBox;
  headerHeight: number;
  /** What the native bars leave of the screen. */
  visibleHeight: number;
  /** The one of the floating buttons (`useBarHeight`). */
  barHeight: number;
  /** The night rises, or is there: the row has left. */
  night: boolean;
};

export type Dock = {
  /** It has its room under the cards, whatever it shows: nothing moves when a category comes. */
  present: boolean;
  /** None until a card is passed to a category, or about to be. */
  tiles: readonly DockTile[];
  /** The height of the row, and the side of a tile. */
  size: number;
  /** From the bottom of the screen, above the buttons. */
  bottom: number;
  /** How high the row and what is under it are, over what iOS keeps at the bottom of the screen. */
  height: number;
  /**
   * How much lower it is: in the place of the floating buttons as the last card lands in it, then under the
   * edge of the screen, once the night rises.
   */
  lowered: number;
  /** Where this card ends once passed, its category shown yet or not; null: it goes to none. */
  goalOf: (card: DeckCard) => CardGoal | null;
  /** The category the card that aims would go to; null without any. */
  aimed: number | null;
};

/**
 * The row of categories under the cards (review-deck design D10, filing-sheet design D8): its tiles,
 * its place, and where in it each card goes. Absent at the accessibility text sizes, when it would leave
 * too little to the card, and for proposals alone, which go to no category. What decides never depends on
 * what the row shows, nor on where the items are filed: it cannot come and go.
 */
export function useDock(
  { cards, front, entries, roots, aiming }: Deck,
  { box, headerHeight, visibleHeight, barHeight, night }: Layout,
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
  const present =
    !accessibilitySize &&
    box.width > 0 &&
    room >= LEAST_CARD &&
    cards.some(({ kind }) => kind === 'item');
  const most = Math.min(MOST_TILES, Math.floor((width - 2 * spacing.lg) / size));
  const rowWith = (coming?: DeckCard) =>
    present ? dockOf(cards, front, entries, roots, most, coming) : [];

  const aims = aiming === null ? undefined : cards.find(({ key }) => key === aiming);
  const tiles = rowWith(aims);
  const goalOf = (card: DeckCard) => {
    // The row with this card in it: one thrown before it aimed has no tile yet, and one that comes
    // back has just lost its own.
    const landed = rowWith(card);
    const root = rootOfCard(card, entries);
    const index = landed.findIndex(({ id }) => id === root);
    if (index === -1) {
      return null;
    }
    // The last card ends where the row is by then.
    const under = card === cards.at(-1) ? alone : above;
    const row = { count: landed.length, size, rowTop: height - under - size };
    return goalIn(index, row, box, headerHeight + box.y);
  };
  const ended = front === cards.length;
  const aimed = aims === undefined ? null : rootOfCard(aims, entries);
  return {
    present,
    tiles,
    size,
    bottom: above,
    height: (ended ? alone : above) - inset + size,
    // Clear of the edge: a tile that has just received a card is a little larger.
    lowered: night ? above + size + spacing.sm : ended ? above - alone : 0,
    goalOf,
    aimed: tiles.some(({ id }) => id === aimed) ? aimed : null,
  };
}
