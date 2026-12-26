// Where the cards behind the one in front are (review-deck design D9, living-review design D4), by their
// `depth`: 1 for the next one, 2 for the one after. Pure; run on the UI thread.

/** From a card to the one behind it: its size, and how much of its edge shows, in points. */
export const BEHIND = { scale: 0.95, peek: 8 };

/** How large a card is there. */
export function scaleAt(depth: number): number {
  'worklet';
  return 1 - (1 - BEHIND.scale) * depth;
}

/** How much lower a card of this height is drawn there, from its top, for its edge to show. */
export function lowerAt(depth: number, height: number): number {
  'worklet';
  return depth * (BEHIND.peek + (1 - BEHIND.scale) * height);
}
