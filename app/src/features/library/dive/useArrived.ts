import { useDerivedValue } from 'react-native-reanimated';

import type { ScrollDistance } from '@/ui/motion/scroll';
import { useCrossed, type Crossed } from '@/ui/motion/useCrossed';

import type { Places } from './places';

/** How far before its end the screen is at its bottom, in points: a finger may stop short of it. */
const BEFORE = 40;

/** From how far down the screen is at its bottom. */
export const bottomFrom = ({ bottom }: Pick<Places, 'bottom'>): number => bottom.y - BEFORE;

/** Whether the screen is at its bottom, where the mascot sleeps; never when its places are not known. */
export function useArrived(distance: ScrollDistance, places: Places | null): Crossed {
  const from = places === null ? Number.POSITIVE_INFINITY : bottomFrom(places);
  return useCrossed(useDerivedValue(() => distance.get() - from));
}
