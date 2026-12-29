import type { ViewInstance } from 'react-native';

/** Where a passage is, from the top left corner of the screen of its fiche, in points. */
export type Frame = { x: number; y: number; width: number; height: number };

type Placed = Pick<ViewInstance, 'getBoundingClientRect'>;

/** Where a passage is in the page now, scrolled or not; null when it is not drawn. */
export function frameIn(page: Placed | null, passage: Placed | null): Frame | null {
  if (page === null || passage === null) {
    return null;
  }
  const { x, y } = page.getBoundingClientRect();
  const frame = passage.getBoundingClientRect();
  return { x: frame.x - x, y: frame.y - y, width: frame.width, height: frame.height };
}

/** The place of a card that opens under a passage, `aside` points in from each of its sides. */
export const underOf = (
  { x, y, width, height }: Frame,
  { gap, aside, line }: { gap: number; aside: number; line: number },
): Frame => ({ x: x + aside, y: y + height + gap, width: width - 2 * aside, height: line });

/** How far out of sight a card that leaves from there starts: clear of its shadow, in points. */
const AWAY = 60;

/** One scrolled far away leaves from right above the screen, or from right under it, and goes back there. */
export function nearScreen(frame: Frame, screen: number): Frame {
  return { ...frame, y: Math.min(Math.max(frame.y, -frame.height - AWAY), screen + AWAY) };
}

/**
 * The top of a card that wants to be at `y`: it stays there if it can, else it is between `top` and
 * `bottom`, and one too high for them starts at `top`.
 */
export function cardTopOf(y: number, height: number, top: number, bottom: number): number {
  'worklet';
  return Math.max(top, Math.min(y, bottom - height));
}

/** How far up a bar that is `bottom` points from the edge of the screen goes, `gap` over the keyboard. */
export function aboveKeyboard(risen: number, bottom: number, gap: number): number {
  'worklet';
  return Math.max(risen + gap - bottom, 0);
}

/**
 * On which side of a card what goes with it is, `gap` points from it: under it when all of it is there
 * (`whole`), else where there is more room. `from` is the edge it starts from, its top when it is `under`, else
 * its bottom; `most`, how high it may be. A card that leaves less than `least` has it over its own bottom.
 */
export function besideOf(
  card: { top: number; bottom: number },
  room: { top: number; bottom: number },
  gap: number,
  height: { least: number; whole: number },
): { side: 'under' | 'above'; from: number; most: number } {
  const under = room.bottom - card.bottom - gap;
  const above = card.top - gap - room.top;
  if (Math.max(under, above) < height.least) {
    return { side: 'above', from: room.bottom, most: room.bottom - room.top };
  }
  return under >= height.whole || under >= above
    ? { side: 'under', from: card.bottom + gap, most: under }
    : { side: 'above', from: card.top - gap, most: above };
}

/**
 * Which passage is the first on the screen, by its rank: the highest of those that start in `room`, else of
 * those that cross it, else the nearest; null without any.
 */
export function firstOnScreen(
  frames: readonly (Frame | null)[],
  room: { top: number; bottom: number },
): number | null {
  const placed = frames
    .flatMap((frame, index) => (frame === null ? [] : [{ frame, index }]))
    .sort((one, other) => one.frame.y - other.frame.y);
  const away = ({ frame }: { frame: Frame }) =>
    Math.max(room.top - frame.y - frame.height, frame.y - room.bottom);
  const chosen =
    placed.find(({ frame }) => frame.y >= room.top && frame.y < room.bottom) ??
    placed.find((each) => away(each) < 0) ??
    [...placed].sort((one, other) => away(one) - away(other))[0];
  return chosen?.index ?? null;
}
