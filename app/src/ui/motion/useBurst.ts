import { useCallback, useState } from 'react';
import {
  Easing,
  ReduceMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

/** How long the ring opens, and how long the last bubble rises (ms). */
const LASTS = { ring: 1_050, bubbles: 1_800 };

/** From 0, when it is set off, to 1, when nothing of it is seen any more. */
type Progress = Pick<SharedValue<number>, 'get'>;

/** Bubbles that rise together. */
export type Rise = {
  progress: Progress;
  /** How many groups of them. */
  groups: Pick<SharedValue<number>, 'get'>;
};

/** What opens and rises on the water at once (`ui/art/Bubbles`), on the UI thread. */
export type Burst = {
  ring: Progress;
  /** Set off in turn: the bubbles of a touch rise to the end under those of the next one. */
  rises: readonly [Rise, Rise];
};

/** How far along its own way what starts at `late` is, for a share `t` of the whole. */
function partOf(t: number, late: number, lasts: number): number {
  'worklet';
  return Math.min(Math.max((t - late) / lasts, 0), 1);
}

/** The second ring opens a little after the first. */
const SECOND = 0.15;
/** Seen from the side: a ring on the water is as flat as that. */
const FLAT = 0.32;

/** How a ring is, 0 or 1, for a share `t` of the time: it opens fast, then slower, and fades. */
export function ringAt(rank: number, t: number) {
  'worklet';
  const part = partOf(t, rank * SECOND, 1 - SECOND);
  const open = 1 - (1 - part) ** 3;
  const wide = 0.1 + 1.4 * open;
  return {
    opacity: part === 0 ? 0 : 0.9 * (1 - open),
    transform: [{ scaleX: wide }, { scaleY: wide * FLAT }],
  };
}

/** By group: when it starts, how far aside and how high it goes, in points: to the surface, no further. */
const WAYS = [
  { late: 0, aside: -22, high: 74 },
  { late: 0.08, aside: 16, high: 84 },
  { late: 0.17, aside: -6, high: 60 },
  { late: 0.25, aside: 28, high: 78 },
];

/** How a group of bubbles is for a share `t` of the time: it comes out, rises, spreads and fades. */
export function bubbleAt(group: number, t: number) {
  'worklet';
  const { late, aside, high } = WAYS[group] ?? { late: 1, aside: 0, high: 0 };
  const part = partOf(t, late, 0.75);
  const gone = 1 - (1 - part) ** 2;
  return {
    opacity: 0.9 * Math.min(4 * part, 1) * (part === 1 ? 0 : 1 - gone ** 3),
    transform: [
      { translateX: aside * gone },
      { translateY: -high * gone },
      { scale: Math.min(0.3 + 2.8 * part, 1) },
    ],
  };
}

/**
 * Sets off a ring on the water, and so many groups of bubbles (living-today design D5): `burst` may be
 * called on either thread, and draws nothing in React. Without any bubble, those that rise go on.
 * Nothing with reduced motion.
 */
export function useBurst(): { burst: (groups: number) => void; seen: Burst } {
  const reducedMotion = useReducedMotion();
  const ring = useSharedValue(1);
  const [first, second] = [useRise(), useRise()];
  /** Whose turn it is. */
  const turn = useSharedValue(0);

  const burst = useCallback(
    (count: number) => {
      'worklet';
      if (reducedMotion) {
        return;
      }
      const from0 = (duration: number) =>
        withSequence(
          withTiming(0, { duration: 0 }),
          withTiming(1, {
            duration,
            easing: Easing.linear,
            reduceMotion: ReduceMotion.System,
          }),
        );
      ring.set(from0(LASTS.ring));
      if (count > 0) {
        const next = turn.get() === 0 ? first : second;
        turn.set(1 - turn.get());
        next.groups.set(count);
        next.progress.set(from0(LASTS.bubbles));
      }
    },
    [reducedMotion, ring, turn, first, second],
  );
  // Reanimated's own never change; its mock gives others at each drawing.
  const [seen] = useState<Burst>({ ring, rises: [first, second] });
  return { burst, seen };
}

function useRise() {
  const progress = useSharedValue(1);
  const groups = useSharedValue(0);
  const [rise] = useState({ progress, groups });
  return rise;
}
