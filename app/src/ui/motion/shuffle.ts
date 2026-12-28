// The pile that steps aside to let a card go under it (RG-148, review-later design D5): where each card is
// at each moment, by its seat. Pure; run on the UI thread. Both ends are the resting pile, so that nothing
// jumps when the seats are given and taken back.
import { lowerAt, scaleAt } from './pile';

/** The most cards seen in it: the one put off, the new front, and those behind. */
export const SHUFFLED = 4;
/** When the card goes from over the others to under them: they barely touch then. */
export const HALF = 0.475;
/** Another one within this time of the last (ms) goes faster, in this share of its time. */
const SOON = { within: 4_000, share: 0.64 };
/** The pile aside, and the card drawn out of it: from the top centre of the deck, in shares of its size. */
const ASIDE = { x: 0.23, y: 0.11, apart: 17, scale: 0.62, turns: [0, 2.4, -1.8, 1.6] };
const OUT = { x: -0.41, y: 0.12, scale: 0.64, turn: -7 };

export type ShuffleWay = 'under' | 'over';

/** The place of a card in it: 0 for the one put off, 1 for the one before it in front, then those behind. */
export type Seat = { at: number; of: number; way: ShuffleWay };

export type ShufflePose = {
  /** From its place in front, in points; `y` holds how much lower a card behind is. */
  x: number;
  y: number;
  scale: number;
  /** Around the middle of its top, in degrees. */
  turn: number;
  opacity: number;
};

const mix = (from: number, to: number, share: number) => {
  'worklet';
  return from + (to - from) * share;
};

/** How much of the part from `a` to `b` is done at `t`, from 0 to 1, slow at both ends. */
const part = (t: number, a: number, b: number) => {
  'worklet';
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2;
};

/** The time of the movement: from 0, the pile at rest, to 1, the card under it; or back. */
export function timeOf(way: ShuffleWay, progress: number): number {
  'worklet';
  return way === 'under' ? progress : 1 - progress;
}

/** How much the pile is aside. `floor`: how much it already was as this started, after another one. */
export function openAt(way: ShuffleWay, t: number, floor: number): number {
  'worklet';
  const [first, last] = [part(t, 0, 0.26), 1 - part(t, 0.76, 1)];
  return way === 'under' ? mix(first, 1, floor) * last : first * mix(last, 1, floor);
}

/** How much the card put off is out of the pile, and its mark seen. */
export function outAt(t: number): number {
  'worklet';
  return part(t, 0.08, 0.46);
}

/** How many cards are over this one at `t`; never a whole number while the others move up. */
function depthAt({ at, of }: Seat, t: number): number {
  'worklet';
  if (at === 0) {
    return t < 0.47 ? 0 : of - 1;
  }
  return at - part(t, 0.46, 0.74);
}

/** How many cards are over this one once the movement is done. */
export function lastDepthOf({ at, of, way }: Seat): number {
  'worklet';
  return way === 'over' ? at : at === 0 ? of - 1 : at - 1;
}

/**
 * Where a card is at `t`. `deck`: its size, no higher than what is seen of it; `height`: the one of the card;
 * `further`: how much deeper it is than its seat says, for one passed or called back meanwhile.
 */
export function shuffleAt(
  seat: Seat,
  t: number,
  floor: number,
  deck: { width: number; height: number },
  height: number,
  further: number,
): ShufflePose {
  'worklet';
  const depth = Math.max(0, depthAt(seat, t) + further);
  const open = openAt(seat.way, t, floor);
  const pileX = ASIDE.x * deck.width;
  const pileY = (deep: number) => {
    'worklet';
    return ASIDE.y * deck.height + ASIDE.apart * deep;
  };
  const aside = { x: pileX, y: pileY(depth), scale: ASIDE.scale, turn: ASIDE.turns[seat.at] ?? 0 };
  if (seat.at === 0) {
    const [out, back] = [outAt(t), part(t, 0.48, 0.78)];
    aside.x = mix(mix(pileX, OUT.x * deck.width, out), pileX, back);
    aside.y = mix(mix(pileY(0), OUT.y * deck.height, out), pileY(seat.of - 1), back);
    aside.scale = mix(mix(ASIDE.scale, OUT.scale, out), ASIDE.scale, back);
    aside.turn = OUT.turn * out * (1 - back);
  }
  return {
    x: open * aside.x,
    y: mix(lowerAt(depth, height), aside.y, open),
    scale: mix(scaleAt(depth), aside.scale, open),
    turn: open * aside.turn,
    // As the resting pile, which shows three cards.
    opacity: mix(Math.max(0, Math.min(1, 3 - depth)), 1, open),
  };
}

/** The share of its time a movement takes, `since` the last one started (ms). */
export const paceOf = (since: number): number => (since < SOON.within ? SOON.share : 1);
