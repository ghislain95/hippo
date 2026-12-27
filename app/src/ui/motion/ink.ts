/** How much of its ink a paragraph has until it is reached: seen, but not yet read. */
export const PALE = 0.16;

/** How far its top goes up the window before it is whole, whatever the speed, in parts of it. */
export const WHOLE_FROM = 0.2;

/**
 * How far down the page was ever shown, for the paragraphs of one section: only between the moment the
 * first may be reached, `from`, and the moment the last is whole, `to`. Before, it is less than anything,
 * and after, it stays the same: none of them is worked out (living-fiche design D2). `from` is not a
 * number until the section is laid out.
 */
export function reachedOf(farthest: number, from: number, to: number): number {
  'worklet';
  return farthest > from ? Math.min(farthest, to) : Number.NEGATIVE_INFINITY;
}

/**
 * The opacity of a paragraph: what it took by itself, `entered` from 0 to 1, or what the scroll gave it,
 * whole once its top was shown `room` points over the edge it came in by. `into` is how far it was.
 */
export function inkOf(entered: number, into: number, room: number): number {
  'worklet';
  // Not a number until it is laid out: it is then whole by `entered`.
  const led = into > 0 ? Math.min(into / room, 1) : 0;
  return PALE + (1 - PALE) * Math.max(entered, led);
}
