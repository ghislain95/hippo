import { useEffect, useRef, useState, type ReactElement } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { useEntranceName } from './EntranceScope';
import { ODOMETER_STEP, timingOf } from './movements';

/**
 * Writes a piece of text as what is around the number is written: a `ThemedText` or a `Title`, whose own
 * style `style` completes.
 */
export type Write = (text: string, style?: TextStyle) => ReactElement;

export type Rolls = {
  /** How long it stays at 0 when it first rolls (ms): numbers that come together follow one another. */
  wait?: number;
  /** It stays at 0 until then: it is not seen yet. */
  held?: boolean;
};

type Props = Rolls & {
  /** A whole number, 0 at least. */
  value: number;
  write: Write;
};

/** The ten digits, a line each: a strip moves up by a tenth of its height for each. */
const STRIP = Array.from({ length: 10 }, (_, digit) => digit).join('\n');

/**
 * A number whose digits turn as on a counter (living-library design D1): from 0 when it is drawn for the
 * first time with its `EntranceScope`, or was `held`, then from the number it was each time it changes.
 * Only `transform` moves; at rest it has the very widths of its text. A drawing, which VoiceOver does not
 * meet: the number is read where it is written, by `OdometerText` or by the label of its control. With
 * reduced motion it is at its number at once.
 */
export function Odometer({ value, wait = 0, held = false, write }: Props) {
  const arrives = useEntranceName() !== null;
  const [first] = useState(value);
  // For good: a number that comes back to the first one has changed too.
  const [changed, setChanged] = useState(false);
  if (!changed && value !== first) {
    setChanged(true);
  }
  const digits = [...String(value)];
  return (
    <View {...DECORATION} testID="odometer" style={styles.number}>
      {digits.map((digit, index) => (
        <Column
          // By its place from the units: the tens stay the tens when hundreds come before them.
          key={digits.length - index}
          digit={Number(digit)}
          // A column that comes later comes from 0.
          from={arrives || held || changed ? 0 : Number(digit)}
          wait={changed ? 0 : wait}
          step={index * ODOMETER_STEP}
          held={held}
          write={write}
        />
      ))}
    </View>
  );
}

type ColumnProps = Required<Rolls> & {
  digit: number;
  /** Where it is when it is first drawn; read once. */
  from: number;
  /** How long after the first column it starts, each time (ms). */
  step: number;
  write: Write;
};

function Column({ digit, from, wait, step, held, write }: ColumnProps) {
  const reducedMotion = useReducedMotion();
  const turned = useSharedValue(reducedMotion ? digit : from);
  /** What it goes to, or is at. */
  const goal = useRef(from);

  useEffect(() => {
    if (reducedMotion) {
      goal.current = digit;
      turned.set(digit);
    } else if (!held && goal.current !== digit) {
      goal.current = digit;
      turned.set(withDelay(wait + step, withTiming(digit, timingOf('odometer'))));
    }
  }, [digit, held, reducedMotion, step, turned, wait]);

  const turning = useAnimatedStyle(() => ({
    transform: [{ translateY: `${(-10 * turned.get()).toFixed(2)}%` }],
  }));
  return (
    <View>
      {/* Unseen: it gives the column the width and the height of its digit. */}
      {write(String(digit), styles.room)}
      <View style={styles.window}>
        <Animated.View testID="odometer-strip" style={[styles.strip, turning]}>
          {write(STRIP, styles.digits)}
        </Animated.View>
      </View>
    </View>
  );
}

/**
 * How far a digit may be seen on each side of its column, which has the width of the one it stops at: in
 * Instrument Serif a « 0 » is almost twice as wide as a « 1 ».
 */
const SIDE = 40;

/** Without the room of the accents of a `Title`: a strip is ten lines high, and nothing else. */
const LINES_ONLY: TextStyle = { marginTop: 0, paddingTop: 0 };

const styles = StyleSheet.create({
  number: {
    flexDirection: 'row',
  },
  room: {
    ...LINES_ONLY,
    opacity: 0,
  },
  // Only its height cuts the strip.
  window: {
    bottom: 0,
    left: -SIDE,
    overflow: 'hidden',
    position: 'absolute',
    right: -SIDE,
    top: 0,
  },
  // Out of the flow and with no bottom: in it, Yoga would measure the strip within the height of its
  // window, one line, and its moves are parts of ten.
  strip: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  digits: {
    ...LINES_ONLY,
    textAlign: 'center',
  },
});
