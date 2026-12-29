import { createContext, useContext, useState, type ComponentProps, type ReactNode } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { dotOf } from '@/ui/motion/movements';
import { usePart, type PartPlace } from '@/ui/motion/Reveal';
import type { ScrollDistance } from '@/ui/motion/scroll';
import {
  dotShareOf,
  STROKE,
  STROKE_BOX,
  strokeDrawnOf,
  strokeTipOf,
  waveShareOf,
} from '@/ui/motion/stroke';
import { Unrolled } from '@/ui/motion/Unrolled';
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
 * head of its `Reveal`, whose place is its own: a wave, then a dot (fiche-end design D6). The scroll draws
 * it from its left end, the dot last, and takes it back. It is not there until iOS has laid out the page
 * and its part, which it does for every view it shows; whether the part enters does not matter. Anywhere
 * else, and with reduced motion, it is whole and still.
 */
export function InkStroke() {
  const strokes = useContext(StrokeContext);
  const part = usePart();
  const reducedMotion = useReducedMotion();
  return (
    <View {...DECORATION} testID="ink-stroke" style={styles.stroke}>
      {strokes === null || part === null || reducedMotion ? (
        <>
          <Wave />
          <Dot />
        </>
      ) : (
        <Drawn strokes={strokes} part={part} />
      )}
    </View>
  );
}

/** The same stroke, that draws itself when `there` turns true, its dot last; at once with reduced motion. */
export function SelfDrawnStroke({ there }: { there: boolean }) {
  const reducedMotion = useReducedMotion();
  return (
    <View {...DECORATION} testID="ink-stroke" style={styles.stroke}>
      <Unrolled there={there}>
        <Wave />
      </Unrolled>
      <Dot style={[{ transform: [{ scale: there ? 1 : 0 }] }, reducedMotion ? null : setDown]} />
    </View>
  );
}

const setDown = dotOf();

function Wave() {
  const { colors } = useTheme();
  return (
    <Image
      testID="stroke-image"
      source={image}
      resizeMode="stretch"
      style={[styles.wave, { tintColor: colors.accent }]}
    />
  );
}

/** Not in the image: what cuts the wave from the right would show it cut in two. */
function Dot({ style }: Pick<ComponentProps<typeof Animated.View>, 'style'>) {
  const { colors } = useTheme();
  return (
    <Animated.View
      testID="stroke-dot"
      style={[styles.dot, { backgroundColor: colors.accent }, style]}
    />
  );
}

/** The stroke up to its tip: a frame that goes to the left cuts it, and it goes as much to the right in it. */
function Drawn({ strokes: { tip, visible }, part }: { strokes: Strokes; part: PartPlace }) {
  // Apart from the styles: whole or not started, these numbers stay the same, and nothing is written.
  const drawn = useDerivedValue(() => strokeDrawnOf(tip.get(), part.showsAt.get(), visible.get()));
  const wave = useDerivedValue(() => waveShareOf(drawn.get()));
  const dot = useDerivedValue(() => dotShareOf(drawn.get()));
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateX: (wave.get() - 1) * STROKE.width }],
  }));
  const content = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - wave.get()) * STROKE.width }],
  }));
  const growing = useAnimatedStyle(() => ({ transform: [{ scale: dot.get() }] }));
  return (
    <>
      <Animated.View testID="stroke-frame" style={[styles.cut, frame]}>
        <Animated.View testID="stroke-content" style={content}>
          <Wave />
        </Animated.View>
      </Animated.View>
      <Dot style={growing} />
    </>
  );
}

const styles = StyleSheet.create({
  stroke: {
    ...STROKE_BOX,
    marginTop: STROKE.under,
  },
  cut: {
    width: STROKE.width,
    overflow: 'hidden',
  },
  wave: {
    width: STROKE.width,
    height: STROKE.height,
  },
  dot: {
    position: 'absolute',
    left: STROKE.dot.x - STROKE.dot.radius,
    top: STROKE.dot.y - STROKE.dot.radius,
    width: 2 * STROKE.dot.radius,
    height: 2 * STROKE.dot.radius,
    borderRadius: STROKE.dot.radius,
  },
});
