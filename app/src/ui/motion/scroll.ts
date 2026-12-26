import { useCallback, useLayoutEffect, useState, type RefObject } from 'react';
import {
  useWindowDimensions,
  type FlatList,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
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

/** A list that is followed, on the UI thread (`useFollowedList`). */
export type FollowedList = {
  /** How far it is from its top, 0 when it is pulled below it. */
  distance: ScrollDistance;
  /** The same, negative when it is pulled: for what is drawn apart from the list, and moves with it. */
  pulled: ScrollDistance;
  /**
   * How high the native bar stands over it at its top, its large title unfolded. Written by the
   * component that follows the bar: the list is not drawn again when the bar changes.
   */
  bar: ScrollPosition;
  /**
   * As iOS counts it, for what is laid out in its content: the top of the content at 0, under the bar
   * at less. Not a number until it tells the first one, where the others are 0.
   */
  position: ScrollDistance;
  /**
   * Where what opens it ends in its content, when the native bar has its colour: written by that part
   * once it is laid out, not a number until then.
   */
  opening: ScrollPosition;
};

/**
 * Follows a list of Reanimated's that keeps its own `onScroll` (library-tiles design D5), as
 * `useFollowedScroll` does a scroll view: `listRef` is the screen's own ref, to scroll it; `ref` is the
 * one to give to the `Animated.FlatList`.
 */
export function useFollowedList<Row>(listRef: RefObject<FlatList<Row> | null>) {
  /** Not a number until iOS tells the first one: the list is at its top. */
  const told = useSharedValue(Number.NaN);
  const bar = useSharedValue(0);
  const opening = useSharedValue(Number.NaN);
  const pulled = useDerivedValue(() => {
    const y = told.get() + bar.get();
    return Number.isNaN(y) ? 0 : y;
  });
  const distance = useDerivedValue(() => Math.max(pulled.get(), 0));
  // One object for good, as in `useFollowedScroll`.
  const [followed] = useState<FollowedList>({ distance, pulled, bar, position: told, opening });
  const ref = useAnimatedRef<FlatList<Row>>();
  useScrollOffset(ref, told);
  useLayoutEffect(() => {
    listRef.current = ref.current;
  });
  return { ref, followed };
}

/** What a decoration moves by when it glides, as a share of the scroll, and how far at most, in points. */
export type Glide = { share: number; most: number };

/** Where a view of a list is in the window, were the list at its top: `useLaidOut`. */
export type LaidOut = {
  /** Not a number until iOS has laid it out, nor what is around it. */
  top: ScrollDistance;
  height: ScrollDistance;
  /** To give to the view. */
  onLayout: (event: LayoutChangeEvent) => void;
};

/**
 * Where a view is, for `useGlide`: `y` in its parent, itself at `above`, the `top` of its own
 * `useLaidOut` or, for a view at the top of the list, the `bar` of `useFollowedList`. Each view between
 * the two has one: iOS lays a view out again only when it moves in its parent.
 */
export function useLaidOut(above: ScrollDistance): LaidOut {
  const y = useSharedValue(Number.NaN);
  const height = useSharedValue(Number.NaN);
  const top = useDerivedValue(() => above.get() + y.get());
  const onLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
      y.set(layout.y);
      height.set(layout.height);
    },
    [y, height],
  );
  return { top, height, onLayout };
}

/**
 * The style of a decoration inside a part of a list, which glides by a share of the scroll from the
 * moment the part comes in at the bottom of the window until it is out at the top (library-tiles design
 * D3). At its place when the list is at its top, and until the part is laid out. Still with reduced
 * motion. One style serves all that is on the same line.
 */
export function useGlide(
  distance: ScrollDistance,
  part: Pick<LaidOut, 'top' | 'height'>,
  { share, most }: Glide,
) {
  const reducedMotion = useReducedMotion();
  const { height: window } = useWindowDimensions();
  const { top, height } = part;
  // Apart from the style: out of sight, this number is the same at each frame, and nothing is drawn.
  const glide = useDerivedValue(() => {
    const out = top.get() + height.get();
    if (reducedMotion || Number.isNaN(out)) {
      return 0;
    }
    const from = Math.max(top.get() - window, 0);
    const crossed = Math.min(distance.get(), out) - from;
    return Math.min(Math.max(crossed, 0) * share, most);
  });
  return useAnimatedStyle(() => ({ transform: [{ translateY: glide.get() }] }));
}

/** Over how many points of scroll a sea rises to its place. */
const TIDE = 160;

/**
 * The style of a sea that rises to its place as the page brings it in (news-cards design D13), from `low`
 * points under it: `into` is what `useComingIn` gives. It stops with the finger and goes back the same way.
 * At its place where nothing is followed, and with reduced motion.
 */
export function useTide(into: ScrollDistance | null, low: number) {
  const reducedMotion = useReducedMotion();
  // Apart from the style: before and after, this number is the same at each frame, and nothing is drawn.
  const under = useDerivedValue(() => {
    if (reducedMotion || into === null) {
      return 0;
    }
    const risen = into.get() / TIDE;
    return low * (1 - (risen > 0 ? Math.min(risen, 1) : 0));
  });
  return useAnimatedStyle(() => ({ transform: [{ translateY: under.get() }] }));
}
