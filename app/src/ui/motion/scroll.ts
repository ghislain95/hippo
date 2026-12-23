import {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

/**
 * How far a screen is scrolled, in points, on the UI thread: reading it redraws nothing in React. As
 * iOS counts it: under a native bar, the top is minus the height of the bar.
 */
export type ScrollPosition = SharedValue<number>;

/**
 * A position for a screen to share (motion-foundation design D5): given to `Screen`, which writes it.
 * iOS tells none before the first scroll: until then, the one of the top, `from`.
 */
export function useScrollPosition(from = 0): ScrollPosition {
  return useSharedValue(from);
}

/** The `onScroll` of a scroll view or a list of Reanimated's, which writes its position. */
export function useScrollWriter(position: ScrollPosition) {
  return useAnimatedScrollHandler((event) => {
    position.set(event.contentOffset.y);
  });
}

/**
 * The style of what follows the scroll by a `share` of it: at 0.25, in the content, it leaves a
 * quarter slower than the rest. At rest at `from`, the position of the top. Still with reduced motion.
 */
export function useParallax(position: ScrollPosition, share: number, from = 0) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ translateY: reducedMotion ? 0 : (position.get() - from) * share }],
  }));
}
