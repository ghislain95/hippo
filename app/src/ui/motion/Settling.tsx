import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { StyleSheet } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';

import { movements, ringOf, settleOf } from './movements';

/** The same at every drawing. */
const SETTLES = settleOf();

type Props = {
  /**
   * It settles when this changes, and is at rest at 0, whatever it was doing. From one number to another
   * while its outline leaves, nothing plays again: it goes by 0 first, as it does when it is touched.
   */
  count: number;
  /** The colour of the outline: the ink of the theme by default. */
  colour?: string;
  /** The corners of its outline, in points: those of a card by default. */
  radius?: number;
  /** The place it takes over from what it holds. */
  style?: ComponentProps<typeof Animated.View>['style'];
  children: ReactNode;
};

/**
 * What settles when it is told, as a card whose screen is back in it, while an outline of ink leaves its
 * edge (cards-that-open design D5, news-cards design D10): once, holding nothing; at rest otherwise, by
 * its own style. Drawn for the first time, it is at rest whatever its count. `Landing` tells a card.
 */
export function Settling({ count, colour, radius, style, children }: Props) {
  const theme = useTheme();
  /** The outline, while it settles. */
  const [ring, setRing] = useState<CSSAnimationProperties | null>(null);
  const size = useRef({ width: 0, height: 0 });
  const before = useRef(count);

  // Before anything is shown: a screen grows from it at rest.
  useLayoutEffect(() => {
    if (count !== before.current) {
      before.current = count;
      setRing(count === 0 ? null : ringOf(size.current));
    }
  }, [count]);

  useEffect(() => {
    if (ring === null) {
      return;
    }
    const timer = setTimeout(() => setRing(null), movements.ring.duration);
    return () => clearTimeout(timer);
  }, [ring]);

  return (
    <Animated.View
      testID="landing"
      style={style}
      onLayout={({ nativeEvent: { layout } }) => {
        size.current = layout;
      }}
    >
      <Animated.View testID="landing-card" style={[styles.card, ring === null ? null : SETTLES]}>
        {children}
      </Animated.View>
      {ring === null ? null : (
        <Animated.View
          {...DECORATION}
          testID="landing-ring"
          style={[
            styles.ring,
            { borderColor: colour ?? theme.colors.text, borderRadius: radius ?? theme.radius.card },
            ring,
          ]}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // As high as the place of the card, for the one that fills it.
  card: {
    flexGrow: 1,
  },
  ring: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    // Unseen until the engine plays its animation, a moment after it is drawn.
    opacity: 0,
  },
});
