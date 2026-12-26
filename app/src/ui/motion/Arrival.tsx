import { useState, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { arrivalOf, LANDS_MS } from './movements';

type Props = {
  children: ReactNode;
  /** Whether what it comes in was there before it: nothing moves otherwise. Asked once. */
  plays: () => boolean;
  /** Whether something flies to it (`leave`), which makes it come: it does as that lands. Asked once. */
  lands: () => boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * What comes in a row that is already there: it grows into its place, once (filing-sheet design D8),
 * where `Entrance` is for what comes with its screen. With reduced motion it is there at once.
 */
export function Arrival({ plays, lands, children, style, testID }: Props) {
  const reducedMotion = useReducedMotion();
  // Decided once: another animation given later would play again.
  const [arriving] = useState(() =>
    reducedMotion || !plays() ? null : arrivalOf(lands() ? LANDS_MS : 0),
  );
  return (
    <Animated.View testID={testID} style={[style, arriving]}>
      {children}
    </Animated.View>
  );
}
