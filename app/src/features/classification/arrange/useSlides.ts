import { useLayoutEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';

import type { WayMade } from '@/ui/motion/MakesWay';

import type { ArrangedRow } from './rows';
import { slidesAfter } from './slides';

/** The category just let go; `heldAt`: where its copy was, null for one moved without a finger. */
export type LetGo = { id: number; heldAt: number | null };

type Options = {
  rows: readonly ArrangedRow[];
  heightOf: (id: number) => number;
  letGo: LetGo | null;
  onSlid: (none: null) => void;
};

const NO_WAY: ReadonlyMap<number, WayMade> = new Map();

/**
 * The way of each row to its place once a category was let go, or moved by VoiceOver: laid out there at
 * once, so that what a drag measures is right, it comes from where it was seen (`MakesWay`). `letGo` is set
 * in the event that changes the rows, and forgotten by `onSlid`.
 */
export function useSlides({ rows, heightOf, letGo, onSlid }: Options) {
  const { height: most } = useWindowDimensions();
  const [{ id: moved, ways }, setWays] = useState<{
    id: number | null;
    ways: ReadonlyMap<number, WayMade>;
  }>({ id: null, ways: NO_WAY });
  const shown = useRef(rows);
  // Before iOS draws the new order: the rows are never seen at their places before they go there.
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = rows;
    if (letGo === null) {
      return;
    }
    const idsOf = (some: readonly ArrangedRow[]) => some.map(({ category }) => category.id);
    const slides = slidesAfter({
      ...letGo,
      before: idsOf(before),
      after: idsOf(rows),
      heightOf,
      most,
    });
    setWays({ id: letGo.id, ways: new Map([...slides].map(([id, from]) => [id, { from }])) });
    onSlid(null);
  }, [heightOf, letGo, most, onSlid, rows]);
  return {
    /** The category that goes past the others. */
    moved,
    ways,
  };
}
