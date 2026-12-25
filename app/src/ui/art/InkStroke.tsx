import { createContext, useContext, useState, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { usePart, type PartPlace } from '@/ui/motion/Reveal';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { STROKE, strokeDrawnOf, strokeTipOf } from '@/ui/motion/stroke';
import type { ScrolledPage } from '@/ui/motion/usePageEnd';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';

const image: ImageRequireSource = require('../../../assets/art/ink-stroke.png');

/** What draws the strokes of a page: how far down it their ink is (`strokeTipOf`), and what shows of it. */
type Strokes = Pick<ScrolledPage, 'visible'> & { tip: ScrollDistance };

const StrokeContext = createContext<Strokes | null>(null);

/**
 * Around the parts of a page whose strokes are drawn as it is scrolled; null: they are simply there, and
 * nothing is worked out for them.
 */
export function StrokeScope({
  page,
  children,
}: {
  page: ScrolledPage | null;
  children: ReactNode;
}) {
  return page === null ? children : <Drawing page={page}>{children}</Drawing>;
}

function Drawing({
  page: { distance, end, visible },
  children,
}: {
  page: ScrolledPage;
  children: ReactNode;
}) {
  const tip = useDerivedValue(() => strokeTipOf(distance.get(), visible.get(), end.get()));
  const [strokes] = useState<Strokes>({ tip, visible });
  return <StrokeContext.Provider value={strokes}>{children}</StrokeContext.Provider>;
}

/**
 * The short stroke of ink under the title of a block (touch-and-depth design D5), right after it, at the
 * head of its `Reveal`, whose place is its own: the scroll draws it from its left end, and takes it back.
 * It is not there until iOS has laid out the page and its part, which it does for every view it shows.
 * Anywhere else, and with reduced motion, it is whole and still.
 */
export function InkStroke() {
  const strokes = useContext(StrokeContext);
  const part = usePart();
  const reducedMotion = useReducedMotion();
  return (
    <View {...DECORATION} testID="ink-stroke" style={styles.stroke}>
      {strokes === null || part === null || reducedMotion ? (
        <Stroke />
      ) : (
        <Drawn strokes={strokes} part={part} />
      )}
    </View>
  );
}

function Stroke() {
  const { colors } = useTheme();
  return (
    <Image
      testID="stroke-image"
      source={image}
      resizeMode="stretch"
      style={[styles.image, { tintColor: colors.accent }]}
    />
  );
}

/** The stroke up to its tip: a frame that goes to the left cuts it, and it goes as much to the right in it. */
function Drawn({ strokes: { tip, visible }, part }: { strokes: Strokes; part: PartPlace }) {
  // Apart from the styles: whole or not started, this number stays the same, and nothing is written.
  const drawn = useDerivedValue(() => strokeDrawnOf(tip.get(), part.showsAt.get(), visible.get()));
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateX: (drawn.get() - 1) * STROKE.width }],
  }));
  const content = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - drawn.get()) * STROKE.width }],
  }));
  return (
    <Animated.View testID="stroke-frame" style={[styles.cut, frame]}>
      <Animated.View testID="stroke-content" style={content}>
        <Stroke />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stroke: {
    width: STROKE.width,
    height: STROKE.height,
    marginTop: STROKE.under,
  },
  cut: {
    overflow: 'hidden',
  },
  image: {
    width: STROKE.width,
    height: STROKE.height,
  },
});
