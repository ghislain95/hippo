import { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import type { ScrollDistance } from './scroll';

/** How dark what leaves a screen by its top is once it has left. */
const SHADE = 0.28;

/** How much of the scroll its curves leave slower by, besides what the picture they are in does. */
const GLIDE = 0.17;

/**
 * What a picture `height` points high at the top of a page does as it leaves it (living-fiche design
 * D6): `shade`, for the dark sheet over it, and `glide`, for its curves. Nothing changes once it has
 * left, nor when the page is pulled, and neither with reduced motion.
 */
export function useCoverLeaving(position: ScrollDistance, height: number) {
  const reducedMotion = useReducedMotion();
  // Apart from the styles: once it has left, this number stays the same, and nothing is written.
  const left = useDerivedValue(() =>
    reducedMotion ? 0 : Math.min(Math.max(position.get(), 0), height),
  );
  const shade = useAnimatedStyle(() => ({ opacity: (left.get() / height) * SHADE }));
  const glide = useAnimatedStyle(() => ({ transform: [{ translateY: left.get() * GLIDE }] }));
  return { shade, glide };
}
