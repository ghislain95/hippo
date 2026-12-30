import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { ShoppingLine } from '@/features/offline/shopping';
import { movements } from '@/ui/motion/movements';
import { useReducedMotion } from '@/ui/useReducedMotion';

import type { Places, ShoppingRow } from './rows';
import { movedText } from './texts';
import { useShoppingGestures } from './useShoppingGestures';

/** How long a row stays where it was ticked (ms): its check is drawn there, and seen. */
const STAYS_MS = movements.trace.duration;

const NOWHERE: Places = new Map();

/**
 * Ticks the rows of the list: each stays where it was touched, struck through, until its check is drawn,
 * then goes to its place. They go together after the last one, so that nothing moves under a finger that
 * ticks several. `places`: where those that stay are drawn, for `shoppingRows`. With reduced motion they go
 * at once.
 */
export function useTicks(lines: readonly ShoppingLine[]) {
  const make = useShoppingGestures();
  const reducedMotion = useReducedMotion();
  const [places, setPlaces] = useState(NOWHERE);
  const going = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(going.current), []);
  /** What each line was asked to be, until the list says it is: a second touch would ask it again. */
  const asked = useRef(new Map<string, boolean>());
  useEffect(() => {
    for (const { id, ticked } of lines) {
      if (asked.current.get(id) === ticked) {
        asked.current.delete(id);
      }
    }
  }, [lines]);

  const toggle = useCallback(
    async ({ ids, name, ticked, inBasket }: ShoppingRow) => {
      if (ids.every((id) => asked.current.get(id) === !ticked)) {
        return;
      }
      ids.forEach((id) => asked.current.set(id, !ticked));
      clearTimeout(going.current);
      if (!reducedMotion) {
        setPlaces((before) => new Map([...before, ...ids.map((id) => [id, inBasket] as const)]));
      }
      const done = await make({ kind: 'tick', ids, ticked: !ticked });
      clearTimeout(going.current);
      going.current = setTimeout(() => {
        setPlaces(NOWHERE);
        // The list may never have said it: the other iPhone may have changed the line in between.
        asked.current.clear();
      }, STAYS_MS);
      if (done) {
        AccessibilityInfo.announceForAccessibility(movedText(name, !ticked));
      } else {
        ids.forEach((id) => asked.current.delete(id));
      }
    },
    [make, reducedMotion],
  );
  return { places, toggle };
}
