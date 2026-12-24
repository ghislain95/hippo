import type { Knot } from '@/ui/motion/line';
import tokens from '@/ui/theme/tokens.json';

import { darknessOf, type Depth } from './light';
import { holdsMore, type DiveStop } from './stops';

/** A card takes this share of the width between the margins; the line has the rest. */
const CARD_WIDTH = 0.66;
const BETWEEN_CARDS = 20;

/** How wide the mascot that dives is: it has 10 points at least around it beside a card. */
export const MASCOT = 104;

/** The middle of the room between a card and the edge of the screen, from that edge. */
const besideOf = (width: number, card: number) => (width - tokens.spacing.lg - card) / 2;

/**
 * The sizes of the parts of a stop, in points, at a standard text size (dive design D2): each height is
 * what does not change, then what follows the text. The screen draws them at these heights, so that
 * nothing is measured.
 */
export function partsOf(width: number, fontScale: number) {
  const { spacing, sizes } = tokens;
  const card = CARD_WIDTH * (width - 2 * spacing.lg);
  return {
    /** 24, the title on one line, 4, the number, 16. */
    heading: 44 + 48 * fontScale,
    /** What the mascot, on the right there, leaves it: a longer title is written smaller. */
    title: {
      width: width - besideOf(width, card) - MASCOT / 2 - spacing.xs - spacing.lg,
    },
    card: { width: card, height: 112 + 76 * fontScale },
    betweenCards: BETWEEN_CARDS,
    /** « Tout voir », under 12 points; two cards keep its room without it (`placesOf`). */
    more: spacing.md + Math.max(sizes.target, 24 + 20 * fontScale),
    end: spacing.xl,
  };
}

export type Parts = ReturnType<typeof partsOf>;

/** Where a stop is, or the bottom: `y` from the top of the first one. */
export type Place = { y: number; height: number };

/**
 * Where everything is in « Plonger ». Each `y` is counted from the top of the first stop, which starts
 * right under the native bar: once the screen is scrolled by it, it is right under the bar.
 */
export type Places = {
  /** In the order of the stops. */
  stops: Place[];
  /** As high as the window under the bar, the tab bar included: the screen ends right on it. */
  bottom: Place;
  /** From the first stop, each one starting on the right, to the mascot asleep in the middle. */
  line: Knot[];
  light: Depth[];
  /** How far under the bar the middle of the mascot is: that of the first card, at the top. */
  mascot: number;
};

/**
 * The places of « Plonger » at a standard text size, before anything is drawn (dive design D2, D7).
 * `bar` is the height of the native bar.
 */
export function placesOf(
  stops: readonly DiveStop[],
  window: { width: number; height: number },
  fontScale: number,
  bar: number,
): Places {
  const { heading, card, betweenCards, more, end } = partsOf(window.width, fontScale);
  const mascot = heading + card.height / 2;
  const left = besideOf(window.width, card.width);
  const right = window.width - left;

  const places: Place[] = [];
  const line: Knot[] = [];
  const light: Depth[] = [];
  let y = 0;
  for (const stop of stops) {
    const cards = stop.shown.length;
    const last = y + heading + (cards - 1) * (card.height + betweenCards);
    line.push({ y, x: right });
    // The first card is on the left, the next one on the right: the line is on the other side.
    for (let n = 0; n < cards; n += 1) {
      line.push({
        y: y + mascot + n * (card.height + betweenCards),
        x: n % 2 === 0 ? right : left,
      });
    }
    light.push({ y, darkness: darknessOf(stop.monthsAgo) });
    // After two cards the line comes back to the right before the next title: with the room of the
    // button, it is not carried across much faster than between two cards.
    const room = holdsMore(stop) || cards % 2 === 0 ? more : 0;
    const height = last + card.height - y + room + end;
    places.push({ y, height });
    y += height;
  }
  line.push({ y, x: right }, { y: y + mascot, x: window.width / 2 });
  light.push({ y, darkness: 1 });
  return { stops: places, bottom: { y, height: window.height - bar }, line, light, mascot };
}

/** How far short of its place iOS may stop a jump, which it rounds to a pixel, and more. */
const SHORT = 1;

/**
 * How far the screen is scrolled once each stop is reached: from there on, the bar names it. The first
 * one, once its title, one line of 30 points, has gone under the bar, which says « Plonger » until then;
 * the others as soon as their top is there, where a jump brings them: nothing of the one before is left.
 */
export function reachedAt({ stops }: Places, fontScale: number): number[] {
  return stops.map(({ y }, index) =>
    index === 0 ? y + tokens.spacing.xl + 30 * fontScale : y - SHORT,
  );
}
