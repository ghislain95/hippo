import { useCallback, useLayoutEffect, useState, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';
import {
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useDerivedValue,
  useScrollOffset,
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

/** How far a screen is from its top, on the UI thread: negative when it is pulled below it. */
export type ScrollDistance = Pick<ScrollPosition, 'get'>;

/**
 * Follows a scroll view of Reanimated's that keeps its own `onScroll` (fiche-redesign design D6): the
 * event of iOS is read on the UI thread, and goes on to JavaScript. `viewRef` is the screen's own ref,
 * to scroll it; `ref` is the one to give to the `Animated.ScrollView`; `from`, the position of its top.
 * `position` is counted from there. `take` tells that a finger takes it.
 */
export function useFollowedScroll(viewRef: RefObject<ScrollViewInstance | null>, from = 0) {
  /** Not a number until iOS tells the first one. */
  const told = useSharedValue(Number.NaN);
  const taken = useSharedValue(false);
  const distance = useDerivedValue(() => {
    const y = told.get() - from;
    if (Number.isNaN(y)) {
      return 0;
    }
    // Only a finger pulls a screen below its top. Before, the height of the native bar is a guess,
    // some 15 points short, and the content already lies under the real one.
    return taken.get() ? y : Math.max(y, 0);
  });
  // Reanimated's own never changes; its mock gives another one at each drawing, as for the ref below.
  const [position] = useState<ScrollDistance>(distance);
  const ref = useAnimatedRef<ScrollViewInstance>();
  useScrollOffset(ref, told);
  useLayoutEffect(() => {
    viewRef.current = ref.current;
  });
  const take = useCallback(() => taken.set(true), [taken]);
  return { ref, position, take };
}

/**
 * The style of what follows the scroll by a `share` of it: at 0.25, in the content, it leaves a
 * quarter slower than the rest. At rest at `from`, the position of the top, and when the screen is
 * pulled below it. Still with reduced motion.
 */
export function useParallax(position: ScrollDistance, share: number, from = 0) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ translateY: reducedMotion ? 0 : Math.max(position.get() - from, 0) * share }],
  }));
}

/**
 * The style of a picture `height` points high at the top of a screen, which fills what is opened above
 * it when the screen is pulled: it grows from its lower edge, by a transform, so nothing below it
 * moves. `position` is a distance from the top (`useFollowedScroll`). Still with reduced motion.
 */
export function useStretch(position: ScrollDistance, height: number) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ scale: reducedMotion ? 1 : 1 + Math.max(-position.get(), 0) / height }],
    transformOrigin: 'bottom',
  }));
}
