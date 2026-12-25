import {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';
import type { ScrollDistance } from './scroll';

/** Down by this share of the scroll, on top of the page; and leaning, in degrees a point. */
const DIVE = { share: 0.62, lean: 0.17, most: 46 };
/** Nearer than this, a page is at its top: iOS stops on a pixel, not on the height of the bar. */
export const AT_TOP = 1;
/** How high it hops, in points: the scene has the room for it over the mascot (`sceneSizes`). */
const HOP = 6;

/** How far the screen is scrolled once what dives has gone down by so many points on the page. */
export const scrolledFor = (down: number) => down / DIVE.share;

/**
 * The style of what dives as the screen is scrolled (today-scene design D3): it goes down in the page
 * and leans forward, by the scroll alone, and comes back the same way. Once `greets` is set, it hops,
 * once, as soon as the screen is at its top. `position` is a distance from the top. Still with reduced
 * motion.
 */
export function useDive(position: ScrollDistance, greets: SharedValue<boolean>) {
  const reducedMotion = useReducedMotion();
  const height = useSharedValue(0);

  const move = timingOf('move');
  useAnimatedReaction(
    () => greets.get() && position.get() < AT_TOP,
    (now) => {
      if (now) {
        greets.set(false);
        height.set(reducedMotion ? 0 : withSequence(withTiming(HOP, move), withTiming(0, move)));
      }
    },
  );

  return useAnimatedStyle(() => {
    const down = reducedMotion ? 0 : Math.max(position.get(), 0);
    return {
      transform: [
        { translateY: down * DIVE.share - height.get() },
        { rotate: `${Math.min(down * DIVE.lean, DIVE.most)}deg` },
      ],
    };
  });
}
