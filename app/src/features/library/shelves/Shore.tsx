import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue } from 'react-native-reanimated';

import { useListAround } from '@/features/library/followedList';
import { lookOf, ON_WATER } from '@/features/today/scene/moments';
import { Wave, WAVE, waveUnit } from '@/features/today/scene/Wave';
import { DECORATION } from '@/ui/art/decoration';
import { Mascot } from '@/ui/art/Mascot';
import { mascotPoses } from '@/ui/art/mascotPoses';
import { useAmbient } from '@/ui/art/useAmbient';
import { Button } from '@/ui/Button';
import { useElastic } from '@/ui/motion/elastic';
import { AMBIENT_MS, ambientOf, driftOf } from '@/ui/motion/movements';
import { OdometerText } from '@/ui/motion/OdometerText';
import type { Write } from '@/ui/motion/Odometer';
import { useLaidOut, type LaidOut, type ScrollDistance } from '@/ui/motion/scroll';
import { useCrossed } from '@/ui/motion/useCrossed';
import { useTold } from '@/ui/motion/useTold';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { Title } from '@/ui/Title';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

/** The way to « Plonger » (RG-152), here as in its row. */
export const DIVE = 'Plonger dans ta mémoire';

/** Where each part of the sea is, from its top, and how much lower it is when the sea comes in (points). */
const PLACES = {
  far: { top: 40, below: 160 },
  middle: { top: 70, below: 110 },
  mascot: { top: 60, below: 120 },
  near: { top: 112, below: 60 },
};

/** How far its words are under the lines of the near wave, and how far the bar of the tabs is under them. */
const WORDS = { below: 36, read: 110 };

const { box } = mascotPoses.diving;
const SWIMMER = { width: (84 * box.width) / box.height, height: 84 };
/** Where the mascot starts, as a part of the window: in sight. */
const STARTS = 0.3;
/** Four in the minute it moves for: it rests where it was when it began to. */
const CROSSING_MS = AMBIENT_MS / 4;

/** Up and down as it swims, without end: as its crossing, it is stopped, and never taken away in sight. */
const BOBS = {
  ...ambientOf({ from: { translateY: 8 }, to: { translateY: -8 }, duration: 2_600, rest: 0.5 }),
  animationIterationCount: 'infinite' as const,
};

type Props = {
  /** The number of items of the library. */
  count: number;
  /** Its number waits to roll. */
  held: boolean;
  /** Its words have come over the bar of the tabs. */
  onRead: () => void;
  onDive: () => void;
};

/**
 * The sea the library ends in (living-library design D5): its waves rise as it comes in, the mascot swims
 * behind the nearest, and its words lead to « Plonger ». Its water goes on under all that is below it. In
 * the header of an `ItemList`, after the last shelf.
 */
export function Shore({ count, held, onRead, onDive }: Props) {
  const theme = useTheme();
  const window = useWindowDimensions();
  const large = useAccessibilityTextSize();
  const place = useLaidOut(useListAround().bar);
  const elastic = useElastic(place);
  // Under the lines of the wave, which grows with a wide window.
  const words = PLACES.near.top + WAVE.foot * waveUnit(window) + WORDS.below;
  const { rise, inSight, read } = useRise(place, words + WORDS.read);
  useEffect(() => {
    if (read) {
      onRead();
    }
  }, [onRead, read]);
  const { moves } = useAmbient({ covered: !inSight });
  const look = lookOf('morning', theme.scheme);
  const write: Write = (text, style) => (
    // Smaller at the accessibility sizes, where a word of the other would be cut.
    <Title size={large ? 'subheading' : 'heading'} style={[styles.words, style]}>
      {text}
    </Title>
  );

  return (
    <Animated.View
      testID="shore"
      onLayout={place.onLayout}
      // From an edge of the screen to the other: the shelves have their margin.
      style={[{ marginHorizontal: -theme.spacing.lg }, elastic]}
    >
      <View {...DECORATION} testID="shore-sea" style={[styles.sea, { bottom: -window.height }]}>
        <Part of="far" rise={rise}>
          <Wave sea="far" look={look} moves={moves} />
        </Part>
        <Part of="middle" rise={rise}>
          <Wave sea="middle" look={look} moves={moves} />
        </Part>
        {large ? null : (
          <Part of="mascot" rise={rise}>
            <Swimmer window={window.width} inSight={inSight} moves={moves} />
          </Part>
        )}
        <Part of="near" rise={rise}>
          <Wave sea="near" look={look} moves={moves} />
        </Part>
      </View>
      <View
        style={{
          gap: theme.spacing.sm,
          paddingTop: words,
          paddingBottom: theme.spacing.xl,
          paddingHorizontal: theme.spacing.xxl,
        }}
      >
        <OdometerText
          text={
            count < 2 ? `${count} chose dort là-dessous.` : `${count} choses dorment là-dessous.`
          }
          number={count}
          held={held}
          write={write}
          style={styles.centred}
        />
        <Button label={DIVE} ground="dark" onPress={onDive} />
      </View>
    </Animated.View>
  );
}

/** How far the sea has come in, and whether `words` points of it have: from the scroll, on the UI thread. */
function useRise({ top, height }: LaidOut, words: number) {
  const { height: window } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { distance } = useListAround();
  /** How much of it is over the bottom of the window, in points; not a number until it is laid out. */
  const over = useDerivedValue(() => window + distance.get() - top.get());
  const rise = useDerivedValue(() => {
    const part = over.get() / height.get();
    return reducedMotion || Number.isNaN(part) ? 1 : Math.min(Math.max(part, 0), 1);
  });
  const inSight = useTold(useCrossed(over), false);
  const read = useTold(useCrossed(useDerivedValue(() => over.get() - words)), false);
  return { rise, inSight, read };
}

type PartProps = { of: keyof typeof PLACES; rise: ScrollDistance; children: ReactNode };

function Part({ of, rise, children }: PartProps) {
  const { top, below } = PLACES[of];
  const risen = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - rise.get()) * below }],
  }));
  return (
    <Animated.View testID={`shore-${of}`} style={[styles.part, { top }, risen]}>
      {children}
    </Animated.View>
  );
}

type SwimmerProps = { window: number; inSight: boolean; moves: boolean };

/**
 * The mascot, which crosses the window to the right, then comes again from the left. Under another screen
 * it stops where it is; once out of sight, it goes back to where it starts.
 */
function Swimmer({ window, inSight, moves }: SwimmerProps) {
  const way = window + SWIMMER.width;
  const back = (1 - STARTS) * window;
  return (
    <Animated.View
      testID="shore-swimmer"
      style={[
        styles.swimmer,
        { left: window, transform: [{ translateX: -back }] },
        inSight &&
          driftOf({
            period: way,
            duration: CROSSING_MS,
            phase: 1 - back / way,
            plays: moves,
            backwards: true,
          }),
      ]}
    >
      <Animated.View
        testID="shore-bob"
        style={inSight && { ...BOBS, animationPlayState: moves ? 'running' : 'paused' }}
      >
        <Mascot pose="diving" height={SWIMMER.height} moves={moves} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sea: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  part: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  swimmer: {
    ...SWIMMER,
    position: 'absolute',
  },
  words: {
    color: ON_WATER,
    // A word alone may take two lines, at the largest text size.
    textAlign: 'center',
  },
  centred: {
    justifyContent: 'center',
  },
});
