import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react';
import { StyleSheet, type ViewInstance } from 'react-native';
import Animated, { type CSSAnimationProperties } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';

import { LandingWatch } from './LandingWatch';
import { movements, ringOf, settleOf } from './movements';

/** What the link of a card tells the `Landing` around it. */
type Source = {
  /** A screen grows from the card. */
  opens: () => void;
  /** What it grew from is no longer there: it will not come back into it. */
  sourceGone: () => void;
};

const LandingContext = createContext<Source | null>(null);

/** For `useZoom` alone; null for a card that does not settle. */
export const useLanding = () => useContext(LandingContext);

/** The very same at each drawing: Reanimated plays another one from its start. */
const SETTLES = settleOf();

type Props = {
  /** What VoiceOver reads of the card. */
  card: RefObject<ViewInstance | null>;
  /** The colour of the outline: the ink of the theme by default. */
  colour?: string;
  /** The place it takes over from its card. */
  style?: ComponentProps<typeof Animated.View>['style'];
  children: ReactNode;
};

/**
 * Around the link of a card that opens a screen by growing (`ZoomLink`, `ContextMenu` with `opens`): once
 * that screen is back in it, the card settles, and an outline of ink leaves its edge (cards-that-open
 * design D5). Once for each return, holding nothing; at rest otherwise, by its own style. Not for a card
 * that leaves its place as it is opened, nor for one of the review, which flies away.
 */
export function Landing({ card, colour, style, children }: Props) {
  const theme = useTheme();
  /** Which touch opened the screen that has yet to come back; 0: none. */
  const [touch, setTouch] = useState(0);
  /** The outline, while the card settles. */
  const [ring, setRing] = useState<CSSAnimationProperties | null>(null);
  const size = useRef({ width: 0, height: 0 });
  const onLanded = useCallback(() => setRing(ringOf(size.current)), []);
  const onOver = useCallback(() => setTouch(0), []);
  const source = useMemo(
    (): Source => ({
      opens: () => {
        setRing(null);
        setTouch((before) => before + 1);
      },
      sourceGone: () => {
        setRing(null);
        setTouch(0);
      },
    }),
    [],
  );

  useEffect(() => {
    if (ring === null) {
      return;
    }
    const timer = setTimeout(() => setRing(null), movements.ring.duration);
    return () => clearTimeout(timer);
  }, [ring]);

  return (
    <LandingContext value={source}>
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
              { borderColor: colour ?? theme.colors.text, borderRadius: theme.radius.card },
              ring,
            ]}
          />
        )}
      </Animated.View>
      {touch === 0 ? null : (
        <LandingWatch key={touch} card={card} onLanded={onLanded} onOver={onOver} />
      )}
    </LandingContext>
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
