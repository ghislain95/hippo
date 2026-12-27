import { useState } from 'react';
import {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { xAt, type Knot } from './line';
import type { ScrollDistance } from './scroll';

/** How many bubbles there are, used in turn, and every how many points of the way one is left. */
export const WAKE = { bubbles: 6, every: 22 };

/** How long one lives at most (ms), and how far it rises meanwhile, in points. */
const LIVES = { ms: 900, rises: 14 };

/** By more than that at once, in points, the page was sent there: nothing swam all that way. */
const SENT = 200;

/** What was last left: which one since the start, and where, in the page. */
type Left = { count: number; x: number; y: number };

/** What something that swims down a line leaves behind it, for `useBubble`. */
export type Wake = {
  left: Pick<SharedValue<Left>, 'get'>;
  /** All the way it made, up and down. */
  way: ScrollDistance;
  distance: ScrollDistance;
};

type Path = {
  line: readonly Knot[];
  /** Whether it is seen: it leaves nothing where nobody saw it pass. */
  seen: Pick<SharedValue<boolean>, 'get'>;
};

/**
 * The wake of what swims down a line of a page by the scroll alone, at one `height` of the screen
 * (`useAlongLine`, living-dive design D5), on the UI thread: a bubble where it was, every so many points,
 * down and up. Nothing is left when it does not move, while the page is thrown nor when it is sent
 * elsewhere, and nothing runs once the last one is gone.
 */
export function useWake(distance: ScrollDistance, height: number, { line, seen }: Path): Wake {
  const left = useSharedValue<Left>({ count: 0, x: 0, y: 0 });
  const way = useSharedValue(0);
  /** The way it had made when the last one was left. */
  const from = useSharedValue(0);
  useAnimatedReaction(
    () => distance.get(),
    (now, before) => {
      const step = Math.abs(now - (before ?? now));
      way.set(way.get() + step);
      if (step > SENT || !seen.get()) {
        from.set(way.get());
      } else if (way.get() - from.get() >= WAKE.every) {
        from.set(way.get());
        const y = now + height;
        left.set({ count: left.get().count + 1, x: xAt(line, y), y });
      }
    },
  );
  // Reanimated's own never change; its mock gives others at each drawing.
  const [wake] = useState<Wake>({ left, way, distance });
  return wake;
}

/**
 * The style of the bubble of that `rank`, for a view whose corner is at the top left of the page, under
 * the bar: put where the swimmer was, held by the page, it rises a little and fades. By the way made
 * since, too: before the swimmer needs it again, it is gone.
 */
export function useBubble({ left, way, distance }: Wake, rank: number) {
  const place = useSharedValue({ x: 0, y: 0, from: 0 });
  /** From 0, when it is left, to 1, when it is gone. */
  const age = useSharedValue(1);
  useAnimatedReaction(
    () => left.get(),
    ({ count, x, y }) => {
      if (count > 0 && count % WAKE.bubbles === rank) {
        place.set({ x, y, from: way.get() });
        const lives = { duration: LIVES.ms, easing: Easing.linear };
        age.set(withSequence(withTiming(0, { duration: 0 }), withTiming(1, lives)));
      }
    },
  );
  const strength = useDerivedValue(() => {
    const since = (way.get() - place.get().from) / (WAKE.bubbles * WAKE.every);
    return Math.max((1 - age.get()) * (1 - since), 0);
  });
  /** It rises fast, then slower. */
  const risen = useDerivedValue(() => (strength.get() === 0 ? 1 : 1 - (1 - age.get()) ** 2));
  /** Apart, and always the same once it is gone: nothing is then written for it as the page goes. */
  const top = useDerivedValue(() =>
    strength.get() === 0 ? 0 : place.get().y - distance.get() - LIVES.rises * risen.get(),
  );
  return useAnimatedStyle(() => ({
    opacity: strength.get(),
    transform: [
      { translateX: place.get().x },
      { translateY: top.get() },
      { scale: 0.6 + 0.4 * risen.get() },
    ],
  }));
}
