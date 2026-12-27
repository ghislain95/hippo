import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import { useWindowDimensions, type FlatList } from 'react-native';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { useLeap } from '@/ui/motion/useLeap';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Places } from './places';
import type { DiveStop } from './stops';
import type { Light } from './useLight';

/** How far the dust streams down on the way back to the surface, in points. */
const STREAMS = 900;

/** How long a stop is held at its place after the last thing that moved it. */
const HOLDS_MS = 1_000;

type Options = {
  stops: readonly DiveStop[];
  /** The height of the native bar, under which a stop is brought. */
  bar: number;
  /** Null when the heights are not known in advance: a stop never drawn is reached by steps. */
  places: Places | null;
  distance: ScrollDistance;
  light: Pick<Light, 'hold' | 'release'>;
  /** Carries the dust by itself (`useCarried`). */
  stream: (by: number) => void;
};

/**
 * Brings a stop of « Plonger » right under the bar (dive design D5, D8), or the top of the screen. Less
 * than a screen away, the list is scrolled there; farther, one leap, never through the covers between
 * the two; at once with reduced motion. To the surface it is a climb (living-dive design D6): the dust
 * streams down as the page leaves, and the water goes on clearing behind the one that is there. Where
 * the heights are measured, the stop is held at its place while iOS lays out what is around it, until a
 * finger takes the screen.
 *
 * A stop goes by its key: a sync, on the way, may take one away, or move it.
 */
export function useJump<Row>(
  list: RefObject<FlatList<Row> | null>,
  { stops, bar, places, distance, light, stream }: Options,
) {
  const { height: window } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { style, leap, leaping } = useLeap();
  const held = useRef<{ key: string; until: number } | null>(null);
  const { hold, release: releaseLight } = light;
  /** The stops as the list has them now. */
  const listed = useRef(stops);
  useLayoutEffect(() => {
    listed.current = stops;
  }, [stops]);

  /** Goes `to` a distance, or to one that nobody knows yet (null); its light comes `by` that movement. */
  const go = useCallback(
    (to: number | null, by: 'sheet' | 'climb', land: (animated: boolean) => void) => {
      const way = to === null ? null : to - distance.get();
      const near = way !== null && Math.abs(way) <= window && !leaping();
      if (reducedMotion || near) {
        land(!reducedMotion);
        return;
      }
      hold();
      if (by === 'climb') {
        stream(-STREAMS);
      }
      leap(way === null ? null : way > 0 ? 'down' : 'up', () => {
        land(false);
        releaseLight(by);
      });
    },
    [distance, hold, leap, leaping, reducedMotion, releaseLight, stream, window],
  );

  const placeOf = useCallback(
    (key: string) => listed.current.findIndex((stop) => stop.key === key),
    [],
  );
  /** Nothing for a stop that is gone. */
  const bring = useCallback(
    (key: string, animated: boolean) => {
      const index = placeOf(key);
      if (index !== -1) {
        list.current?.scrollToIndex({ index, viewOffset: bar, animated });
      }
    },
    [list, bar, placeOf],
  );

  const toStop = useCallback(
    (key: string) =>
      go(places?.stops[placeOf(key)]?.y ?? null, 'sheet', (animated) => {
        held.current = places === null ? { key, until: Date.now() + HOLDS_MS } : null;
        bring(key, animated);
      }),
    [bring, go, placeOf, places],
  );

  const release = useCallback(() => {
    held.current = null;
  }, []);

  const toSurface = useCallback(() => {
    release();
    go(0, 'climb', (animated) => list.current?.scrollToOffset({ offset: 0, animated }));
  }, [go, list, release]);

  const onScrollToIndexFailed = useCallback(
    ({ index, averageItemLength }: { index: number; averageItemLength: number }) =>
      list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false }),
    [list],
  );

  const onContentSizeChange = useCallback(() => {
    const target = held.current;
    if (target === null || Date.now() > target.until) {
      held.current = null;
      return;
    }
    target.until = Date.now() + HOLDS_MS;
    bring(target.key, false);
  }, [bring]);

  return {
    toStop,
    toSurface,
    /** For the view around all that is scrolled. */
    style,
    /** For the list. */
    follows: { onScrollToIndexFailed, onContentSizeChange, onScrollBeginDrag: release },
  };
}
