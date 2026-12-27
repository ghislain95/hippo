// What a finger does to a card it takes sideways (review-deck design D8): every threshold of the
// gesture, and what decides. Pure; run on the UI thread, where the finger is followed.

export const CARD_PAN = {
  /** Sideways before the card is taken, up or down before it is left to the scroll, in points. */
  slop: 12,
  /** From the left edge of the card, where it is not taken: the back gesture of iOS is there. */
  edge: 8,
  /** The share of the width of the screen past which a card let go goes: the one of a row (RG-134). */
  share: 1 / 3,
  /** The speed of a throw, in points a second. */
  speed: 600,
  /** The speed that calls back a card past the third: gentler than a throw. */
  recall: 200,
  /** How much of the finger's way a card still goes on a side where it stays, past the third. */
  resistance: 0.35,
  /** The least distance of a throw, in points. */
  least: 40,
  /** How much a card turns at most, in degrees. */
  tilt: 4,
  /** How long a finger rests on it before it leans, in ms: a press shows after as long. */
  rest: 130,
} as const;

/** What a card let go does: it goes to a side, or it comes back. */
export type CardOutcome = 'right' | 'left' | 'back';

/**
 * What a card does on a side (today-pile design D1): it goes off, it acts and comes back to its place, or
 * nothing, and it does not move there.
 */
export type CardWay = 'leaves' | 'stays' | null;
export type CardWays = { right: CardWay; left: CardWay };

/**
 * What a card let go at `dx` points of its place does, the finger having moved it by `moved`, at
 * `speed` points a second, on a screen of this `width`. It goes past the third, or thrown the way it
 * was moving. The last movement wins: called back, it comes back from anywhere, and so does a card
 * caught far from its place and moved towards it. On a side where it has nothing to do, it comes back.
 */
export function outcomeOf(
  dx: number,
  moved: number,
  speed: number,
  width: number,
  ways: CardWays,
): CardOutcome {
  'worklet';
  const distance = Math.abs(dx);
  if (distance === 0 || dx * moved < 0 || (dx > 0 ? ways.right : ways.left) === null) {
    return 'back';
  }
  const outwards = dx > 0 ? speed : -speed;
  const goes =
    distance >= width * CARD_PAN.share
      ? outwards > -CARD_PAN.recall
      : distance >= CARD_PAN.least && outwards >= CARD_PAN.speed;
  if (!goes) {
    return 'back';
  }
  return dx > 0 ? 'right' : 'left';
}

/**
 * Where a card is for a finger that took it `finger` points away. On a side where it stays, past the
 * third, it resists: it does something there and never leaves.
 */
export function heldAt(finger: number, width: number, ways: CardWays): number {
  'worklet';
  const way = finger > 0 ? ways.right : ways.left;
  if (way === null) {
    return 0;
  }
  const beyond = Math.abs(finger) - width * CARD_PAN.share;
  return way === 'leaves' || beyond <= 0
    ? finger
    : finger - Math.sign(finger) * beyond * (1 - CARD_PAN.resistance);
}

/** The other way round, for a card taken again where it is: it must not jump. */
export function takenAt(place: number, width: number, ways: CardWays): number {
  'worklet';
  const beyond = Math.abs(place) - width * CARD_PAN.share;
  return (place > 0 ? ways.right : ways.left) !== 'stays' || beyond <= 0
    ? place
    : place + Math.sign(place) * beyond * (1 / CARD_PAN.resistance - 1);
}

/** How much a card turns at `dx` points of its place, in degrees. */
export function tiltOf(dx: number, width: number): number {
  'worklet';
  return Math.max(-1, Math.min(1, dx / width)) * CARD_PAN.tilt;
}

type Point = { x: number; y: number };

/**
 * A card that is held (living-review design D1): how far the eye is from it, in points; how much larger
 * it is then; how much it leans, in degrees: from one edge to the other, for a point of the finger's way
 * and at most, across then up or down; and how near its edge may come, in points.
 */
export const HOLD = {
  eye: 900,
  scale: 1.025,
  touch: 13,
  drag: { x: 0.05, y: 0.04 },
  most: { x: 16, y: 14 },
  nearest: 56,
} as const;

/** The angle, `most` at most, less on a side so long that its edge would come too near. */
function within(angle: number, most: number, side: number): number {
  'worklet';
  const near = (Math.asin(HOLD.nearest / Math.max(side / 2, HOLD.nearest)) * 180) / Math.PI;
  const bound = Math.min(most, near);
  return Math.max(-bound, Math.min(bound, angle));
}

/**
 * How a card of this size leans, in degrees, for a finger laid at `from` (from its middle, 0.5 at an
 * edge) which has gone `drag` points since: what is under the finger goes down.
 */
export function leanTowards(
  from: Point,
  drag: Point,
  size: { width: number; height: number },
): { rotateX: number; rotateY: number } {
  'worklet';
  return {
    rotateY: within(HOLD.touch * from.x + HOLD.drag.x * drag.x, HOLD.most.x, size.width),
    rotateX: within(-HOLD.touch * from.y - HOLD.drag.y * drag.y, HOLD.most.y, size.height),
  };
}
