import { useEffect } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useEntranceName } from '@/ui/motion/EntranceScope';
import { INKED_STEP, MOST_WAITS, timingOf } from '@/ui/motion/movements';
import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';

const image: ImageRequireSource = require('../../../assets/art/story-thread.png');

/**
 * Its drawing (`app/art/story-thread.svg`): so many steps, and so high, in points. It is stretched to the
 * width it is given, and crosses its own middle at each step: a dot there is on the ink.
 */
export const STORY_THREAD = { steps: 14, height: 16 };

/** The dots, in points; one that stands out has a ring around it. */
const DOT = 10;
const RING = 18;
/** The room of a ring past each end of the thread. */
const ASIDE = RING / 2;

type Props = {
  /** How many steps are inked, from 0 to `STORY_THREAD.steps`; what follows is pale. */
  tip: number;
  /** The steps that have a dot. */
  dots: readonly number[];
  /** The last dot stands out. */
  marked: boolean;
  /** The colour of the ink. */
  ink: Extract<ColorName, 'accent' | 'textMuted'>;
  /** Its place among the threads drawn together, from 0: each starts a little later. */
  order?: number;
};

/**
 * A thread of ink with a dot on some of its steps (news-screens design D1). Its ink is drawn from the left
 * when it is first shown with its `EntranceScope`; anywhere else, and with reduced motion, it is there.
 */
export function StoryThread({ tip, dots, marked, ink, order = 0 }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const arrives = useEntranceName() !== null;
  const drawn = useSharedValue(arrives && !reducedMotion ? 0 : 1);
  useEffect(() => {
    if (reducedMotion) {
      drawn.set(1);
    } else if (drawn.get() === 0) {
      drawn.set(
        withDelay(Math.min(order, MOST_WAITS) * INKED_STEP, withTiming(1, timingOf('inked'))),
      );
    }
  }, [drawn, order, reducedMotion]);

  // A frame that comes from the left cuts what it holds, which stays where it is.
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateX: `${((drawn.get() - 1) * 100).toFixed(2)}%` }],
  }));
  const content = useAnimatedStyle(() => ({
    transform: [{ translateX: `${((1 - drawn.get()) * 100).toFixed(2)}%` }],
  }));

  const colour = colors[ink];
  const last = dots.length - 1;
  return (
    <View {...DECORATION} testID="story-thread" style={styles.thread}>
      <Image
        source={image}
        resizeMode="stretch"
        style={[styles.pale, { tintColor: colors.border }]}
      />
      <Animated.View testID="story-thread-frame" style={[styles.frame, frame]}>
        <Animated.View testID="story-thread-content" style={[styles.content, content]}>
          <View style={styles.room}>
            {tip === 0 ? null : (
              <View testID="story-thread-ink" style={[styles.inked, { width: shareOf(tip) }]}>
                <Image
                  source={image}
                  resizeMode="stretch"
                  style={[
                    styles.whole,
                    { width: `${(100 * STORY_THREAD.steps) / tip}%`, tintColor: colour },
                  ]}
                />
              </View>
            )}
            {dots.map((step, index) => (
              <View
                key={step}
                testID="story-thread-dot"
                style={[styles.place, { left: shareOf(step) }]}
              >
                {marked && index === last ? (
                  <View
                    testID="story-thread-ring"
                    style={[styles.ring, { borderColor: colour, backgroundColor: colors.surface }]}
                  />
                ) : null}
                <View style={[styles.dot, { backgroundColor: colour }]} />
              </View>
            ))}
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const shareOf = (step: number) => `${(100 * step) / STORY_THREAD.steps}%` as const;

const styles = StyleSheet.create({
  thread: {
    height: RING,
    marginHorizontal: ASIDE,
    justifyContent: 'center',
  },
  pale: {
    width: '100%',
    height: STORY_THREAD.height,
  },
  frame: {
    ...StyleSheet.absoluteFill,
    left: -ASIDE,
    right: -ASIDE,
    overflow: 'hidden',
  },
  // As wide as the frame: they slide by the same length, one against the other.
  content: {
    flex: 1,
    paddingHorizontal: ASIDE,
  },
  /** From the first step to the last. */
  room: {
    flex: 1,
    justifyContent: 'center',
  },
  inked: {
    height: STORY_THREAD.height,
    overflow: 'hidden',
  },
  whole: {
    height: STORY_THREAD.height,
  },
  place: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: RING,
    height: RING,
    borderRadius: RING / 2,
    borderWidth: 2,
  },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
  },
});
