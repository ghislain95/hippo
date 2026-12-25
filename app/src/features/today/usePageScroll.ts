import { useCallback, useEffect, useRef, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Thread } from '@/ui/art/InkThread';
import { useReveals } from '@/ui/motion/Reveal';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { THREAD, tipOf } from '@/ui/motion/thread';
import { AT_TOP } from '@/ui/motion/useDive';
import { useFollowed } from '@/ui/motion/useFollowed';
import { usePageEnd, type ScrolledPage } from '@/ui/motion/usePageEnd';

import { useSceneScroll } from './scene/useSceneScroll';

/**
 * Points a millisecond, when a room goes by in a tenth of a second: beyond, the mascot, which goes from
 * one side to the other of each, would jump.
 */
const FASTEST = THREAD.height / 100;

/**
 * What follows the scroll of Aujourd'hui (today-scene design D3, D5): its scene, the blocks that enter
 * when the user first reaches them, the ink thread between them (living-today design D7), and the strokes
 * under their titles (touch-and-depth design D5). `screen` goes to `Screen`; nothing is drawn by the
 * scroll.
 */
export function usePageScroll() {
  const scene = useSceneScroll();
  const { bar, greets, position, distance, passage } = scene;
  const reveals = useReveals(distance);
  const { measure, settle, stopped, touch } = reveals;
  const { bottom } = useSafeAreaInsets();
  const height = useRef<number | null>(null);
  const visible = useSharedValue(Number.NaN);
  const { thread, strokes, onContentSizeChange } = useThread(distance, passage, visible);

  /** What shows of the page, between the two bars. */
  const measureArea = useCallback(() => {
    if (height.current !== null) {
      const between = height.current - bar - bottom;
      visible.set(between);
      measure({ top: 0, height: between, under: bottom });
    }
  }, [measure, visible, bar, bottom]);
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
    thread,
    strokes,
    screen: {
      position,
      onLayout,
      onContentSizeChange,
      onTouchStart,
      onScrollBeginDrag: touch,
      onScrollEndDrag: onStopped,
      onMomentumScrollEnd: onStopped,
    },
    /** Before the app brings the page back to its top: nothing waits for a scroll any more. */
    settle,
  };
}

/**
 * What leads the ink thread, and the strokes, whose page ends where its own does: `passage` is where the
 * mascot of the scene is no longer seen.
 */
function useThread(distance: ScrollDistance, passage: ScrollDistance, visible: ScrollDistance) {
  const { end, still, tell } = usePageEnd(distance, visible);
  const tip = useDerivedValue(() => tipOf(distance.get(), visible.get(), end.get()));
  const mascotFrom = useDerivedValue(() => tipOf(passage.get(), visible.get(), end.get()));
  const slow = useFollowed(distance, FASTEST);
  /** As the page grows, the tip goes back faster than a mascot can be followed too. */
  const followed = useDerivedValue(() => slow.get() && still.get());
  // Reanimated's own never change; its mock gives others at each drawing.
  const [thread] = useState<Thread>({ tip, mascotFrom, followed });
  const [strokes] = useState<ScrolledPage>({ distance, end, visible });
  const onContentSizeChange = useCallback((_width: number, height: number) => tell(height), [tell]);
  return { thread, strokes, onContentSizeChange };
}
