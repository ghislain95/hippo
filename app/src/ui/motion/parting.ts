import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  ReduceMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { useStackNavigation } from '@/ui/stackNavigation';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { timingOf } from './movements';

/** Where a tile is: its line from the top, and its place on it from the left. */
type Place = { line: number; column: number };
/** The category of each tile, line by line. */
export type TileIds = readonly (readonly number[])[];
/** What goes as one: a tile on its line, the line itself, or what the line unfolds `under` it. */
export type Part = { line: number; column?: number; under?: boolean };

/**
 * How far the tile beside goes, and the closest line above or below, in points, and what each line further
 * keeps of the way of the one before.
 */
const ASIDE = { beside: 28, line: 34, further: 0.75 };
/** How much is seen of a neighbour once it is aside. */
const SEEN = 0.25;

/** Where the tile of a category is now; null without a category, or once it has no tile. Pure. */
export function placeOf(lines: TileIds, id: number | null): Place | null {
  'worklet';
  if (id !== null) {
    for (let line = 0; line < lines.length; line += 1) {
      const column = lines[line]!.indexOf(id);
      if (column !== -1) {
        return { line, column };
      }
    }
  }
  return null;
}

/**
 * Which way a part of the shelves goes when a tile opens, in points (cards-that-open design D6); null for
 * what stays, the tile touched first: iOS reads its place when its page goes back into it. Pure.
 */
export function partingOf(
  { line, column, under = false }: Part,
  touched: Place,
): { x: number; y: number } | null {
  'worklet';
  const lines = line - touched.line;
  if (column !== undefined) {
    // On another line, a tile goes with its line.
    return lines !== 0 || column === touched.column
      ? null
      : { x: Math.sign(column - touched.column) * ASIDE.beside, y: 0 };
  }
  if (lines === 0) {
    return under ? { x: 0, y: ASIDE.line } : null;
  }
  const share = ASIDE.further ** (Math.abs(lines) - 1);
  return { x: 0, y: Math.sign(lines) * share * ASIDE.line };
}

/** The very same at each frame: Reanimated writes a style again when it is another object. */
const AT_HOME = { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }] };

/**
 * The style of a part of the shelves, `apart` from 0, whole and at its place, to 1. Without the tile
 * `touched`, everything is at its place. `slack` is how far below it a fast scroll has it (`useSlack`): one
 * style writes both, the last of two would win.
 */
export function partedStyle(part: Part, touched: Place | null, apart: number, slack = 0) {
  'worklet';
  const way = touched === null ? null : partingOf(part, touched);
  if (way === null) {
    return slack === 0
      ? AT_HOME
      : { opacity: 1, transform: [{ translateX: 0 }, { translateY: slack }] };
  }
  return {
    opacity: 1 - (1 - SEEN) * apart,
    transform: [{ translateX: way.x * apart }, { translateY: way.y * apart + slack }],
  };
}

export type Parting = {
  /** From 0, everything at its place, to 1. */
  apart: SharedValue<number>;
  /** The category whose tile opened last. */
  opened: SharedValue<number | null>;
  /** Where the tiles are now: a sync can move that one, or take it away, while its page is open. */
  lines: TileIds;
  /** Its page grows from the tile of this category: its neighbours make room. */
  part: (id: number) => void;
};

/** The setting of now decides (`useReducedMotion`), not the one Reanimated read at the launch. */
const ASIDE_TIMING = { ...timingOf('aside'), reduceMotion: ReduceMotion.Never };

/** The page of a tile is there at once: if the shelves still are after this time (ms), it did not open. */
const LOST_MS = 1_000;

/**
 * The neighbours of the tile a page grows from, on the screen of the shelves (cards-that-open design D6).
 * They come back as soon as iOS starts to show the shelves again, and at the latest once these have the
 * focus, or if they never lost it: nothing may stay aside. Not at the end that iOS tells of a return:
 * it adds nothing to the focus, and may come once the next tile is touched. `lines` stays the same as long
 * as the tiles do.
 */
export function useParting(lines: TileIds): Parting {
  const navigation = useStackNavigation();
  const reducedMotion = useReducedMotion();
  const apart = useSharedValue(0);
  const opened = useSharedValue<number | null>(null);
  const away = useRef(false);
  const lost = useRef<ReturnType<typeof setTimeout>>(undefined);

  const comeBack = useCallback(() => {
    if (away.current) {
      away.current = false;
      apart.set(withTiming(0, ASIDE_TIMING));
    }
  }, [apart]);

  const part = useCallback(
    (id: number) => {
      away.current = true;
      opened.set(id);
      apart.set(withTiming(1, ASIDE_TIMING));
      clearTimeout(lost.current);
      lost.current = setTimeout(() => {
        if (navigation.isFocused()) {
          comeBack();
        }
      }, LOST_MS);
    },
    [apart, comeBack, navigation, opened],
  );

  // Turned on while a page is open: they are at their place at once. Nothing parts them after that
  // (`useZoom`).
  useEffect(() => {
    if (reducedMotion) {
      away.current = false;
      apart.set(0);
    }
  }, [apart, reducedMotion]);

  useEffect(() => {
    const stops = [
      navigation.addListener('transitionStart', ({ data }) => {
        if (!data.closing) {
          comeBack();
        }
      }),
      navigation.addListener('focus', comeBack),
    ];
    return () => {
      stops.forEach((stop) => stop());
      clearTimeout(lost.current);
    };
  }, [comeBack, navigation]);

  return useMemo(() => ({ apart, opened, lines, part }), [apart, lines, opened, part]);
}
