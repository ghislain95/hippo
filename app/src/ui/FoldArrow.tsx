import { useEffect, useRef, useState } from 'react';
import { Animated } from 'react-native';

import { Icon } from './Icon';

/** How long the arrow takes to turn. */
const TURN_MS = 180;

type Props = {
  expanded: boolean;
  /** It then points down at once. */
  reducedMotion: boolean;
  /** The colour written on a filled surface that bears it; muted without it. */
  tintColor?: string;
};

/**
 * The arrow of a row that unfolds: to the right, then down (library-shelves design D8). Shared by
 * the shelves, « Organiser » and the edition. Decorative: the state is told by the row.
 */
export function FoldArrow({ expanded, reducedMotion, tintColor }: Props) {
  const [turn] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const pointed = useRef(expanded);

  useEffect(() => {
    if (pointed.current === expanded) {
      return;
    }
    pointed.current = expanded;
    const toValue = expanded ? 1 : 0;
    if (reducedMotion) {
      turn.stopAnimation();
      turn.setValue(toValue);
    } else {
      Animated.timing(turn, { toValue, duration: TURN_MS, useNativeDriver: true }).start();
    }
  }, [expanded, reducedMotion, turn]);

  return (
    <Animated.View
      testID="arrow"
      style={{
        transform: [
          { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) },
        ],
      }}
    >
      <Icon name="chevron.right" tintColor={tintColor} />
    </Animated.View>
  );
}
