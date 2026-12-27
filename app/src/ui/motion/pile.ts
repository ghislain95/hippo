// Where the cards behind the one in front are (review-deck design D9, living-review design D4), by their
// `depth`: 1 for the next one, 2 for the one after. Under it, seen by their lower edge, or fanned out above
// it (today-pile design D5). Pure; run on the UI thread.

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

/**
 * A pile that fans out: how much more of a card shows above the one before it, in points; how much the
 * next one is turned, and the one after, in degrees; where its top is in the window, from the bottom, when
 * it starts to, and how much further up it is done, in heights of the window.
 */
export const FAN = { rise: 16, turns: [-2.6, 3.8], from: 0.08, over: 0.45 } as const;

/** The room a pile keeps above it to fan out: that of its last card, but the tip of its corner. */
export const FAN_ROOM = 2 * FAN.rise + 8;

/** How much a pile is fanned out, from 0 to 1, once its top is `into` points up a window this high. */
export function fanOpenOf(into: number, height: number): number {
  'worklet';
  // Not a number until iOS has laid it out.
  const up = Number.isNaN(into) ? 0 : (into / height - FAN.from) / FAN.over;
  return Math.max(0, Math.min(1, up));
}

/** Where a card of a pile fanned out this much is: how far above its place, and turned by how much. */
export function fanAt(depth: number, open: number): { up: number; turn: number } {
  'worklet';
  // Deeper than the last one seen, it is behind it.
  const deep = Math.min(depth, 2);
  const [next, after] = FAN.turns;
  const turn = deep <= 1 ? next * deep : next + (after - next) * (deep - 1);
  return { up: FAN.rise * deep * open, turn: turn * open };
}

/**
 * Where a card behind is drawn, from the place of the one in front: how much lower, and turned by how
 * much, in degrees. `open`: how much the pile is fanned out; null for one that shows its lower edges.
 */
export function behindAt(
  depth: number,
  height: number,
  open: number | null,
): { lower: number; turn: number } {
  'worklet';
  if (open === null) {
    return { lower: lowerAt(depth, height), turn: 0 };
  }
  const { up, turn } = fanAt(depth, open);
  return { lower: -up, turn };
}
