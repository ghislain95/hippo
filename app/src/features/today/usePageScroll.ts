import { useCallback, useEffect, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReveals } from '@/ui/motion/Reveal';
import { AT_TOP } from '@/ui/motion/useDive';

import { useSceneScroll } from './scene/useSceneScroll';

/**
 * What follows the scroll of Aujourd'hui (today-scene design D3, D5): its scene, and the blocks that
 * enter when the user first reaches them. `screen` goes to `Screen`; nothing is drawn by the scroll.
 */
export function usePageScroll() {
  const scene = useSceneScroll();
  const { bar, greets, position, distance } = scene;
  const reveals = useReveals(distance);
  const { measure, settle, stopped, touch } = reveals;
  const { bottom } = useSafeAreaInsets();
  const height = useRef<number | null>(null);

  /** What shows of the page, between the two bars. */
  const measureArea = useCallback(() => {
    if (height.current !== null) {
      measure({ top: 0, height: height.current - bar - bottom, under: bottom });
    }
  }, [measure, bar, bottom]);
  // The bars are told after the page is laid out.
  useEffect(measureArea, [measureArea]);

  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      height.current = event.nativeEvent.layout.height;
      measureArea();
    },
    [measureArea],
  );
  /** A finger on the page stops it on its way back to the top, and iOS may tell nothing of that. */
  const onTouchStart = useCallback(() => greets.set(false), [greets]);
  /** Where a finger lets the page go, then where it stops: once each a gesture, not at each frame. */
  const onStopped = useCallback(
    ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
      const distance = nativeEvent.contentOffset.y + bar;
      stopped(distance);
      if (distance >= AT_TOP) {
        greets.set(false);
      }
    },
    [stopped, bar, greets],
  );

  return {
    scene,
    reveals,
    screen: {
      position,
      onLayout,
      onTouchStart,
      onScrollBeginDrag: touch,
      onScrollEndDrag: onStopped,
      onMomentumScrollEnd: onStopped,
    },
    /** Before the app brings the page back to its top: nothing waits for a scroll any more. */
    settle,
  };
}
