import { createContext, memo, useContext } from 'react';
import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useSlack } from '@/ui/motion/elastic';
import { usePlaceInPage } from '@/ui/motion/Reveal';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { drawnOf, THREAD } from '@/ui/motion/thread';
import { useAccessibilityTextSize } from '@/ui/textScale';
import type { Theme } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { DECORATION } from './decoration';
import { ThreadMascot } from './ThreadMascot';

const crossing: ImageRequireSource = require('../../../assets/art/ink-thread.png');

/** Over how many points a room fades into the page, at its top and at its bottom. */
const FADE = 14;

/** What leads the ink thread of a page, on the UI thread. */
export type Thread = {
  /** How far down the page the ink is (`tipOf`). */
  tip: ScrollDistance;
  /**
   * From how far down the page the mascot is at the tip: when the tip is above, the large one of the
   * page is still seen. Not a number: nowhere.
   */
  mascotFrom: ScrollDistance;
  /** The page is not thrown faster than the eye follows: the mascot is there (`useFollowed`). */
  followed: Pick<SharedValue<boolean>, 'get'>;
};

const ThreadContext = createContext<Thread | null>(null);

/**
 * Around the blocks of a page that the ink thread links, in its `RevealScope`; without it, none does. Its
 * rooms (`ThreadGap`) have to be in an `ElasticPage` too.
 */
export const ThreadScope = ThreadContext.Provider;

type GapProps = {
  /** The gap of the column it is in, between two blocks: the room comes instead of it. */
  gap: keyof Theme['spacing'];
};

/**
 * The room between two blocks of a page where the ink thread crosses it (living-today design D6), the
 * more the page is scrolled, with the mascot at its tip. Right between the two, in their column: a fast
 * scroll moves it as it does them (today-pile design D7). Outside
 * a `ThreadScope` and at the accessibility text sizes it is not there: the blocks keep their distance.
 */
export const ThreadGap = memo(function ThreadGap({ gap }: GapProps) {
  const thread = useContext(ThreadContext);
  const large = useAccessibilityTextSize();
  return thread === null || large ? null : <Room thread={thread} gap={gap} />;
});

function Room({ thread, gap }: GapProps & { thread: Thread }) {
  const { colors, spacing } = useTheme();
  const reducedMotion = useReducedMotion();
  const { top, rank, onLayout } = usePlaceInPage();
  // Drawn to the right. The first one goes to the left, from where the mascot of the scene went under;
  // then each starts on the side where the one above it ended.
  const height = useSharedValue(THREAD.height);
  const slack = useSlack({ top, height });
  // What is above the first one stays: up, it is what the room holds that goes with the block under it, cut
  // at the top of the room.
  const room = useAnimatedStyle(() => ({
    transform: [
      { translateY: rank.get() === 0 ? Math.max(slack.get(), 0) : slack.get() },
      { scaleX: rank.get() % 2 === 0 ? -1 : 1 },
    ],
  }));
  const held = useAnimatedStyle(() => ({
    transform: [{ translateY: rank.get() === 0 ? Math.min(slack.get(), 0) : 0 }],
  }));
  const page = colors.background;
  return (
    <Animated.View
      {...DECORATION}
      testID="thread-gap"
      // At each image that something moves in, React Native goes through every view of a page that
      // scrolls. Off the screen, what the room holds is taken out of it (living-today design D9).
      removeClippedSubviews
      onLayout={onLayout}
      style={[
        styles.room,
        // From one block to the other, and from one edge of the screen to the other.
        { marginVertical: -spacing[gap], marginHorizontal: -spacing.lg },
        room,
      ]}
    >
      <Animated.View testID="thread-room" collapsable={false} style={[styles.whole, held]}>
        {reducedMotion ? (
          <Crossing />
        ) : (
          <>
            <Drawn tip={thread.tip} top={top} />
            <ThreadMascot thread={thread} top={top} />
          </>
        )}
        {/* The blocks are written on the page: what goes behind them fades into it, it is not cut there. */}
        <View
          testID="thread-ends"
          style={[
            styles.whole,
            {
              backgroundImage: `linear-gradient(to bottom, ${page}, ${page}00 ${FADE}px, ${page}00 ${THREAD.height - FADE}px, ${page})`,
            },
          ]}
        />
      </Animated.View>
    </Animated.View>
  );
}

function Crossing() {
  const { colors } = useTheme();
  return (
    <Image
      testID="thread-crossing"
      source={crossing}
      resizeMode="stretch"
      style={[styles.whole, styles.crossing, { tintColor: colors.accent }]}
    />
  );
}

/** The crossing down to the tip: a frame that goes up cuts it, and it goes down as much in it. */
function Drawn({ tip, top }: Pick<Thread, 'tip'> & { top: ScrollDistance }) {
  const drawn = useDerivedValue(() => drawnOf(tip.get(), top.get(), THREAD.height));
  const frame = useAnimatedStyle(() => ({
    transform: [{ translateY: (drawn.get() - 1) * THREAD.height }],
  }));
  const content = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - drawn.get()) * THREAD.height }],
  }));
  return (
    <Animated.View testID="thread-frame" style={[styles.whole, styles.cut, frame]}>
      <Animated.View testID="thread-content" style={[styles.whole, content]}>
        <Crossing />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  room: {
    height: THREAD.height,
    // The mascot goes behind the blocks: it is cut where they are.
    overflow: 'hidden',
    // Behind its neighbours, in their own parent: drawn after the block above, the room would cover its
    // shadow (touch-and-depth design D8).
    zIndex: -1,
  },
  whole: {
    ...StyleSheet.absoluteFill,
  },
  cut: {
    overflow: 'hidden',
  },
  crossing: {
    width: '100%',
    height: '100%',
  },
});
