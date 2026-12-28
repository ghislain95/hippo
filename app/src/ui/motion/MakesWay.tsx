import { useEffect, useLayoutEffect, useState, type ComponentProps } from 'react';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { comingFrom, movements } from './movements';

/** Where a row was, in points under its new place; another object is another movement. */
export type WayMade = { from: number };

type Props = Omit<ComponentProps<typeof Animated.View>, 'pointerEvents'> & {
  /** Null for a row that keeps its place: what it was doing goes on. */
  way: WayMade | null;
  /** The one that goes past the others takes the time of a `sheet`; the others make room for it. */
  pace: 'sheet' | 'makeWay';
};

/**
 * A row of a list that has just taken another order (category-card design D3): laid out at its new place
 * at once, it goes there from the old one, by its place alone (ADR-0051). Drawn for the first time, or
 * with reduced motion, it is simply there.
 */
export function MakesWay({ way, pace, style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  const [seen, setSeen] = useState(way);
  const [coming, setComing] = useState<CSSAnimationProperties | null>(null);
  if (way !== seen) {
    setSeen(way);
    if (way !== null) {
      setComing(reducedMotion ? null : comingFrom(pace, way.from));
    }
  }

  // Reanimated lays the first place of a movement over the next drawing of React: drawn once, the row
  // would be seen at its new place for an image (`Title`, which says more). What changes between the
  // two drawings, which iOS shows as one, is nothing for a touch.
  const [drawn, setDrawn] = useState<CSSAnimationProperties | null>(null);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the second drawing is the point
  useLayoutEffect(() => setDrawn(coming), [coming]);

  // Taken away once over: the same way asked again would not play.
  useEffect(() => {
    if (coming === null) {
      return;
    }
    const timer = setTimeout(() => setComing(null), movements[pace].duration);
    return () => clearTimeout(timer);
  }, [coming, pace]);

  return (
    <Animated.View
      {...props}
      pointerEvents={drawn === null ? 'auto' : 'box-none'}
      style={[style, reducedMotion ? null : coming]}
    />
  );
}
