import { useLayoutEffect, useState, type ReactNode } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { surfacingOf } from './movements';

type Props = {
  children: ReactNode;
  /** Whether water hides it as it comes: nothing moves otherwise. Asked once. */
  under: () => boolean;
  /** Calls back once that water starts to go down; gives what calls it off. */
  onFall: (surface: () => void) => () => void;
  /** Its place, which its movement does not change. */
  onLayout?: (event: LayoutChangeEvent) => void;
};

/**
 * What comes up out of the water as it goes down, once (rising-sea design D10). It is at its place, with
 * the movement laid over it while the water still hides it: whatever the engine or the water do, nothing
 * is missing, and it takes a touch at once. With reduced motion it is there.
 */
export function Surfacing({ under, onFall, onLayout, children }: Props) {
  const reducedMotion = useReducedMotion();
  const [waits] = useState(() => !reducedMotion && under());
  const [surfacing, setSurfacing] = useState<CSSAnimationProperties | null>(null);
  // As it is drawn: the water may go down right after.
  useLayoutEffect(
    () => (waits ? onFall(() => setSurfacing((now) => now ?? surfacingOf())) : undefined),
    [waits, onFall],
  );
  return (
    <Animated.View
      testID="surfacing"
      pointerEvents="box-none"
      onLayout={onLayout}
      style={[styles.place, surfacing]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  place: {
    flexGrow: 1,
  },
});
