import { useEffect, useState, type ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { movements, ROLL_STEP_MS, timingOf } from './movements';

type Props = Omit<ComponentProps<typeof ThemedText>, 'children' | 'ref' | 'numberOfLines'> & {
  value: number;
  /** What is written after it, in the same text: it does not roll. */
  after?: string;
  /** How long after the change its digits start, in ms: until then, those before are seen. */
  wait?: number;
};

/**
 * A number that rolls to its new value (living-review design D5): the digits that change slide by one
 * line, up when it grows, the units first. The text itself is whole from the change on: it gives the
 * place, and it is what VoiceOver reads. Over the digits that change, unseen in it for that time, others
 * roll: copies of the text of which one digit alone is seen, so that each is where the text has it. A
 * number that changes again starts from the last one. With reduced motion, the text alone.
 */
export function RollingNumber({ value, after = '', wait = 0, testID, ...props }: Props) {
  const reducedMotion = useReducedMotion();
  const [{ shown, left, turn }, setNumber] = useState<Shown>({ shown: value, left: null, turn: 0 });
  if (shown !== value) {
    setNumber({ shown: value, left: shown, turn: turn + 1 });
  }
  const digits = String(value);
  // With fewer digits the text closes up at once, and those that have no place any more go with it.
  const before = left === null ? null : String(left).slice(-digits.length);
  const columns = before === null || reducedMotion ? [] : columnsOf(before, digits);
  const lasts = wait + (columns.length - 1) * ROLL_STEP_MS + movements.roll.duration;
  useEffect(() => {
    if (left === null) {
      return;
    }
    const timer = setTimeout(() => setNumber((now) => ({ ...now, left: null })), lasts);
    return () => clearTimeout(timer);
  }, [turn, left, lasts]);

  const rolling = new Set(columns.map(({ comes }) => comes));
  return (
    <View testID={testID}>
      <ThemedText {...props} style={[styles.figures, props.style]}>
        {columns.length === 0
          ? value
          : [...digits].map((digit, at) => (
              <Text key={at} style={rolling.has(at) ? styles.unseen : undefined}>
                {digit}
              </Text>
            ))}
        {after}
      </ThemedText>
      {columns.length === 0 || left === null ? null : (
        <View key={turn} {...DECORATION} testID="rolling-digits" style={styles.over}>
          {columns.map(({ leaves, comes, waits }) => (
            <Column
              key={waits}
              way={value > left ? 1 : -1}
              wait={wait + waits}
              leaves={leaves === null ? null : { text: `${before}${after}`, at: leaves }}
              comes={{ text: `${value}${after}`, at: comes }}
              {...props}
            />
          ))}
        </View>
      )}
    </View>
  );
}

type Shown = {
  shown: number;
  /** The number it rolls from, until it is there. */
  left: number | null;
  /** How many times it changed. */
  turn: number;
};

/** The place of a digit in a text. */
type Digit = { text: string; at: number };

/**
 * The digits that change from a number to the other, by their place in each, the units first. A number
 * that has more digits changes them all: none is where it was.
 */
function columnsOf(before: string, now: string) {
  return Array.from({ length: now.length }, (_, rank) => {
    const [leaves, comes] = [before.length - 1 - rank, now.length - 1 - rank];
    return {
      leaves: leaves < 0 ? null : leaves,
      comes,
      changes: before.length < now.length || before[leaves] !== now[comes],
    };
  })
    .filter(({ changes }) => changes)
    .map((column, order) => ({ ...column, waits: order * ROLL_STEP_MS }));
}

type ColumnProps = Omit<Props, 'value' | 'after' | 'testID'> & {
  /** 1 upwards, -1 downwards. */
  way: 1 | -1;
  wait: number;
  leaves: Digit | null;
  comes: Digit;
};

/** One digit that leaves its line, and the one that takes its place. */
function Column({ way, wait, leaves, comes, ...text }: ColumnProps) {
  const rolled = useSharedValue(0);
  useEffect(() => {
    rolled.set(withDelay(wait, withTiming(1, timingOf('roll'))));
  }, [rolled, wait]);
  const leaving = useAnimatedStyle(() => ({
    transform: [{ translateY: `${-100 * way * rolled.get()}%` }],
  }));
  const coming = useAnimatedStyle(() => ({
    transform: [{ translateY: `${100 * way * (1 - rolled.get())}%` }],
  }));
  return (
    <>
      {leaves === null ? null : (
        <Animated.View
          testID={`digit-leaves:${leaves.text[leaves.at]}`}
          style={[styles.over, leaving]}
        >
          <OneDigit {...leaves} {...text} />
        </Animated.View>
      )}
      <Animated.View testID={`digit-comes:${comes.text[comes.at]}`} style={[styles.over, coming]}>
        <OneDigit {...comes} {...text} />
      </Animated.View>
    </>
  );
}

/** The text with one digit seen. */
function OneDigit({ text, at, style, ...props }: Digit & Omit<Props, 'value' | 'after' | 'wait'>) {
  const theme = useTheme();
  const colour = StyleSheet.flatten(style)?.color ?? theme.colors[props.color ?? 'text'];
  return (
    // On its line even where the text it leaves has less room.
    <ThemedText
      {...props}
      numberOfLines={1}
      ellipsizeMode="clip"
      style={[styles.figures, style, styles.unseen]}
    >
      {text.slice(0, at)}
      <Text style={{ color: colour }}>{text[at]}</Text>
      {text.slice(at + 1)}
    </ThemedText>
  );
}

const styles = StyleSheet.create({
  figures: {
    fontVariant: ['tabular-nums'],
  },
  over: {
    ...StyleSheet.absoluteFill,
    overflow: 'hidden',
  },
  unseen: {
    color: 'transparent',
  },
});
