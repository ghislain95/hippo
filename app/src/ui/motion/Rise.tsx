import { useState } from 'react';
import type { ViewProps } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { riseOf } from './movements';

type Props = ViewProps & {
  /** How far below its place it comes from, in points. */
  from: number;
};

/**
 * What comes over the page from under the edge of the screen, once, when it is first drawn: by its
 * place alone, since iOS draws no glass under an opacity (glass-bars design D2, D3). Its style stays
 * the one it has once there: it is measured at its place at once. At once there with reduced motion.
 */
export function Rise({ from, style, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  // Decided once: another animation given later would play again.
  const [rising, setRising] = useState<CSSAnimationProperties | null>(() => riseOf(from));
  if (reducedMotion && rising !== null) {
    // For good: the end of the setting brings nothing over the page.
    setRising(null);
  }
  return <Animated.View {...props} style={[style, rising]} />;
}
