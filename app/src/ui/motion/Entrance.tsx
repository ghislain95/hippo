import { useState, type ReactNode } from 'react';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { useEntranceName, useEntranceWait } from './EntranceScope';
import { entranceOf } from './movements';

type Props = {
  children: ReactNode;
  /** Its place among what enters together, from 0: each waits a little longer, up to a limit. */
  order?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * An element that rises into place and fades in, once, when its `EntranceScope` is first drawn
 * (motion-foundation design D4); anywhere else, and any other time, it is simply there. With reduced
 * motion it only fades in, without waiting for its turn. It is visible by default (fiche-redesign
 * design D6): the movement is laid over it by Reanimated alone, so that however busy JavaScript is with
 * the rest of the screen, and even if nothing plays, the element is there.
 */
export function Entrance({ children, order = 0, style, ...props }: Props) {
  const name = useEntranceName();
  const wait = useEntranceWait();
  const reducedMotion = useReducedMotion();
  // Decided once: another animation given later would play again.
  const [entering] = useState(() =>
    name === null ? null : entranceOf(name, order, reducedMotion, wait),
  );
  return (
    <Animated.View {...props} style={[style, entering]}>
      {children}
    </Animated.View>
  );
}
