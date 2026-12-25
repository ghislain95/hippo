import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

const transition = transitionOf('press', 'transform');
const atRest = { ...transition, transform: [{ scale: 1 }] };
const givingWay = { ...transition, transform: [{ scale: 0.97 }] };

/**
 * The style of an animated view that gives way while a finger holds it (motion-foundation design D3): a
 * control (`Pressable`), or what casts the shadow around one (`SwipeRow`). None with reduced motion, nor
 * when `pressed` is null: it is not the one that does.
 */
export function useGivingWay(pressed: boolean | null) {
  const reducedMotion = useReducedMotion();
  return reducedMotion || pressed === null ? null : pressed ? givingWay : atRest;
}
