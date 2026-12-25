import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useReducedMotion } from '@/ui/useReducedMotion';

import { movements, relayOf } from './movements';

type Props = {
  /** Its place among what follows one another: what comes slides from the side it is on. */
  rank: number;
  text: string;
  children: (text: string) => ReactNode;
};

/**
 * One line that gives its place to the next: the one that leaves and the one that comes slide the same
 * way, down the page when the rank grows (glass-bars design D4). Drawn with another text at the same
 * rank, it does not move. With reduced motion the next one is simply there.
 */
export function Relay({ rank, text, children }: Props) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState<Shown>({ rank, text, turn: 0, way: 0, left: null });
  if (shown.rank !== rank) {
    const way = rank > shown.rank ? 1 : -1;
    setShown({ rank, text, turn: shown.turn + 1, way, left: shown.text });
  } else if (shown.text !== text) {
    setShown({ ...shown, text });
  }
  const { turn, way, left } = shown;
  useEffect(() => {
    if (left === null) {
      return;
    }
    const timer = setTimeout(
      () => setShown((now) => ({ ...now, left: null })),
      movements.enter.duration,
    );
    return () => clearTimeout(timer);
  }, [turn, left]);
  const moves = way !== 0 && !reducedMotion;
  return (
    <View style={styles.line}>
      <Animated.View
        key={turn}
        testID="relay-comes"
        style={moves ? relayOf('comes', way) : undefined}
      >
        {children(text)}
      </Animated.View>
      {moves && left !== null ? (
        <Animated.View
          key={`left:${turn}`}
          testID="relay-leaves"
          pointerEvents="none"
          accessibilityElementsHidden
          style={[styles.leaves, relayOf('leaves', way)]}
        >
          {children(left)}
        </Animated.View>
      ) : null}
    </View>
  );
}

type Shown = {
  rank: number;
  text: string;
  /** How many times one gave its place. */
  turn: number;
  /** 1 towards the next, -1 towards the one before, 0 before any. */
  way: 1 | -1 | 0;
  /** The text on its way out. */
  left: string | null;
};

const styles = StyleSheet.create({
  line: {
    overflow: 'hidden',
  },
  leaves: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
