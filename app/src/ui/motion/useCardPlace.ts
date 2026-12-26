import { useLayoutEffect, useState, type RefObject } from 'react';
import type { ScrollViewInstance } from 'react-native';
import {
  useAnimatedRef,
  useAnimatedStyle,
  useDerivedValue,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { beside } from './movements';
import type { ScrollDistance } from './scroll';

/**
 * Follows cards side by side in a scroll view of Reanimated's that keeps its own `onScroll` (news-cards
 * design D13): `place` is where they are on the UI thread, in cards, 1.5 between the second and the
 * third, never beyond the first nor the last. It opens on `first`, which iOS does not tell. `viewRef` is
 * the screen's own ref, to scroll it; `ref` is the one to give to the `Animated.ScrollView`.
 */
export function useFollowedCards(
  viewRef: RefObject<ScrollViewInstance | null>,
  { first, last, interval }: { first: number; last: number; interval: number },
) {
  const offset = useSharedValue(first * interval);
  const places = useDerivedValue(() => Math.min(Math.max(offset.get() / interval, 0), last));
  // One object for good, as in `useFollowedScroll`.
  const [place] = useState<ScrollDistance>(places);
  const ref = useAnimatedRef<ScrollViewInstance>();
  useScrollOffset(ref, offset);
  useLayoutEffect(() => {
    viewRef.current = ref.current;
  });
  return { ref, place };
}

/**
 * How far a card is from being in front, for the styles below: 0 there, 1 at the place of the next one,
 * -1 at that of the one before, and no more beyond: nothing is drawn for a card out of sight.
 */
export function useCardPlace(place: ScrollDistance, card: number): ScrollDistance {
  const away = useDerivedValue(() => Math.min(Math.max(card - place.get(), -1), 1));
  const [given] = useState<ScrollDistance>(away);
  return given;
}

/** The style of a card, that reaches its size as it comes in front. At its size with reduced motion. */
export function useCardSize(away: ScrollDistance) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ scale: reducedMotion ? 1 : 1 - (1 - beside.scale) * Math.abs(away.get()) }],
  }));
}

/** The style of the curves of a card, that come a little after it. Still with reduced motion. */
export function useCardGlide(away: ScrollDistance) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ translateX: reducedMotion ? 0 : -beside.glide * away.get() }],
  }));
}

/**
 * The style of what a card holds, `low` points under its place while the card is beside, and that rises
 * with it. At its place with reduced motion.
 */
export function useCardRise(away: ScrollDistance, low: number) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => ({
    transform: [{ translateY: reducedMotion ? 0 : low * Math.abs(away.get()) }],
  }));
}

/**
 * The style of what is out of the water on the card in front alone, `depth` points tall: that of the card
 * that leaves is under before that of the one that comes shows, for each has half of the way. With reduced
 * motion it is there or it is not.
 */
export function useCardDive(away: ScrollDistance, depth: number) {
  const reducedMotion = useReducedMotion();
  return useAnimatedStyle(() => {
    const gone = Math.min(2 * Math.abs(away.get()), 1);
    return { transform: [{ translateY: depth * (reducedMotion ? Math.floor(gone) : gone) }] };
  });
}
