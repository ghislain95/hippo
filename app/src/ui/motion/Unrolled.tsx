import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { transitionOf } from './movements';

type Props = {
  /** Whether it is drawn. Drawn for the first time with it, it is simply there. */
  there: boolean;
  /** A small drawing, not a text: it is cut at the edges of its own box. */
  children: ReactNode;
};

const transition = transitionOf('trace', 'transform');

/**
 * A small drawing that a pen draws from its left end when `there` turns true, and takes back when it
 * turns false (living-fiche design D7): a frame that goes to the left cuts it, and it goes as much to the
 * right in it. At once with reduced motion.
 */
export function Unrolled({ there, children }: Props) {
  const reducedMotion = useReducedMotion();
  const pace = reducedMotion ? null : transition;
  return (
    <Animated.View
      testID="unrolled"
      style={[styles.cut, { transform: [{ translateX: there ? '0%' : '-100%' }] }, pace]}
    >
      <Animated.View
        testID="unrolled-content"
        style={[{ transform: [{ translateX: there ? '0%' : '100%' }] }, pace]}
      >
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  cut: {
    alignSelf: 'flex-start',
    overflow: 'hidden',
  },
});
