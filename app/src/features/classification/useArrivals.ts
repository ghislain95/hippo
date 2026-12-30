import { useEffect, useRef, type ComponentProps } from 'react';

import type { Arrival } from '@/ui/motion/Arrival';

const never = () => false;

/**
 * For each `Arrival` of a row: one that comes once the row is there grows into it, one drawn with it is
 * simply there. Called by what lasts as long as the row does.
 */
export function useArrivals(): Pick<ComponentProps<typeof Arrival>, 'plays' | 'lands'> {
  const isThere = useRef(false);
  useEffect(() => {
    isThere.current = true;
  }, []);
  return { plays: () => isThere.current, lands: never };
}
