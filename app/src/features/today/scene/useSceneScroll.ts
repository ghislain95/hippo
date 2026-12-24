import { useHeaderHeight } from 'expo-router/react-navigation';
import { useCallback, useMemo, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { useScrollPosition, type ScrollDistance, type ScrollPosition } from '@/ui/motion/scroll';

import { passageOf, stripSizes, type WaterPlace } from './sceneSizes';

/** How far back up the bar keeps the water, so that a finger that trembles there does not turn it. */
const KEEPS = 8;

/** What the scroll of Aujourd'hui tells its scene and its strip, on the UI thread (design D3, D5). */
export type SceneScroll = {
  /** The height of the native bar, which the scene goes under. */
  bar: number;
  /** For `Screen`, which writes it. */
  position: ScrollPosition;
  /** How far the page is from its top: never less than 0, however it is pulled. */
  distance: ScrollDistance;
  /**
   * The same, no further than the end of the scene: past it, it does not change any more, and nothing
   * that reads it is computed. 0 until the scene is laid out.
   */
  depth: ScrollDistance;
  /** Where the water is in the scene; null until it is laid out. */
  water: Pick<SharedValue<WaterPlace | null>, 'get'>;
  onWaterLayout: (event: LayoutChangeEvent) => void;
  /** The bar is on the water of the scene, not on its sky any more: what is written on it follows. */
  onWater: Pick<SharedValue<boolean>, 'get'>;
  /** The mascot hops once the page is back at its top, unless a finger takes it before. */
  greets: SharedValue<boolean>;
};

export function useSceneScroll(): SceneScroll {
  const bar = useHeaderHeight();
  // Not a number until iOS tells the first one: before, the height of the bar is a guess, and the
  // scene would be drawn a little scrolled.
  const position = useScrollPosition(Number.NaN);
  const water = useSharedValue<WaterPlace | null>(null);
  const greets = useSharedValue(false);
  const distance = useDerivedValue(() => {
    const told = position.get() + bar;
    return Number.isNaN(told) ? 0 : Math.max(told, 0);
  });
  const depth = useDerivedValue(() => Math.min(distance.get(), water.get()?.end ?? 0));
  const onWaterLayout = useCallback(
    ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
      water.set({ top: layout.y, end: layout.y + layout.height }),
    [water],
  );
  const sizes = stripSizes(useWindowDimensions(), bar);
  /** Its last answer, which it alone reads: derived, so that what reads the answer comes after it. */
  const wasOnWater = useSharedValue(false);
  const onWater = useDerivedValue(() => {
    const place = water.get();
    if (place === null) {
      return false;
    }
    const turns = passageOf(place, bar, sizes).water;
    const now = depth.get() >= (wasOnWater.get() ? turns - KEEPS : turns);
    wasOnWater.set(now);
    return now;
  });
  // Reanimated's own never change; its mock gives others at each drawing.
  const [values] = useState({ position, distance, depth, water, onWater, greets });
  return useMemo(() => ({ ...values, bar, onWaterLayout }), [values, bar, onWaterLayout]);
}

/**
 * Whether the bar is on the water: of the scene, only its text is still below it. All that React is
 * told of the scroll: once when the bar turns, once when it turns back.
 */
export function useSceneCovered({ onWater }: SceneScroll): boolean {
  const [covered, setCovered] = useState(false);
  useAnimatedReaction(
    () => onWater.get(),
    (now, before) => {
      if (now !== (before ?? false)) {
        scheduleOnRN(setCovered, now);
      }
    },
  );
  return covered;
}
