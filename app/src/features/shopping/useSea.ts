import { useLayoutEffect, useMemo, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  useDerivedValue,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useSceneScroll, type SceneScroll } from '@/features/today/scene/useSceneScroll';
import { timingOf } from '@/ui/motion/movements';
import { useCrossed } from '@/ui/motion/useCrossed';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { seaSizes, type SeaSizes } from './seaSizes';

type Asked = {
  /** The part of the list that is taken, from 0 to 1. */
  taken: number;
  /** The mascot is out of the water. */
  out: boolean;
  /** False until the list is read: what it says first is there at once. */
  known: boolean;
};

/** The sea of the shopping list, on the UI thread. */
export type Sea = {
  sizes: SeaSizes;
  /** Where the sea is on its way, from 0 to 1; and the mascot, from 0 under the water to 1 out of it. */
  level: Pick<SharedValue<number>, 'get'>;
  out: Pick<SharedValue<number>, 'get'>;
  /** What the scroll of the page tells it and its strip, as those of Aujourd'hui. */
  scroll: SceneScroll;
};

/**
 * Where the sea of the list is (bare-screens design D2). One movement brings it to its level, and the
 * mascot with it; the next tick takes both back from where they are. The bar turns to water when the sea
 * passes under it, which comes the sooner the higher it is.
 */
export function useSea({ taken, out, known }: Asked): Sea {
  const reducedMotion = useReducedMotion();
  const window = useWindowDimensions();
  const sizes = useMemo(() => seaSizes(window), [window]);
  const level = useSharedValue(taken);
  const mascot = useSharedValue(out ? 1 : 0);
  const wasKnown = useRef(false);

  useLayoutEffect(() => {
    const atOnce = reducedMotion || !wasKnown.current;
    wasKnown.current = known;
    const goes = (to: number) => (atOnce ? to : withTiming(to, timingOf('swell')));
    level.set(goes(taken));
    mascot.set(goes(out ? 1 : 0));
  }, [taken, out, known, reducedMotion, level, mascot]);

  const scroll = useSceneScroll();
  const { depth, passage } = scroll;
  const { rise } = sizes;
  const onWater = useCrossed(
    useDerivedValue(() => depth.get() - (passage.get() - rise * level.get())),
  );
  return useMemo(
    () => ({ sizes, level, out: mascot, scroll: { ...scroll, onWater } }),
    [sizes, level, mascot, scroll, onWater],
  );
}
