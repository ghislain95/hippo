import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import type { CategoryFill } from './colour';
import { tick } from './haptics';
import { useEntranceName } from './motion/EntranceScope';
import { shareOf } from './motion/gauge';
import { timingOf } from './motion/movements';
import { Turned } from './motion/Turned';
import { useGaugePan } from './motion/useGaugePan';
import { ThemedText } from './ThemedText';
import { useTheme } from './theme/useTheme';
import { useReducedMotion } from './useReducedMotion';

/** The height of the gauge, in points: its touch is as high as a control. */
const TRACK = 18;
const EDGE = 1.5;
/**
 * How far before its share a notch ends, in points. At the corners of the notch, the rounded end of an ink
 * that stops there has gone back by 0.63: the notch would stick out. The rest is for the pixels of iOS.
 */
const INSIDE = 1;

const nothing = () => undefined;

const ACTIONS = [{ name: 'increment' }, { name: 'decrement' }];

/** What a place is called, and what it does. */
export type GaugePlace = { name: string; detail: string };

type Props = {
  /** Its places, from the least filled. */
  places: readonly GaugePlace[];
  /** The place it is at, from 1. */
  at: number;
  /** Sets another place, or the same one. The gauge then goes where `at` is, moved or not. */
  onSet: (place: number) => Promise<void>;
  enabled: boolean;
  /** What VoiceOver calls it. */
  label: string;
  /** The filled surface it is on. */
  colours: Pick<CategoryFill, 'fill' | 'on'>;
  /** The tests find its pan by this name. */
  panID: string;
};

/**
 * A gauge a finger fills with ink to one of its places, or that a touch sets (news-screens design D4). It
 * tells the place once, as the finger lets go; its ink follows the finger, then stands where `at` says. For
 * VoiceOver, one adjustable element.
 */
export function InkGauge({
  places,
  at,
  onSet,
  enabled,
  label,
  colours: { fill, on },
  panID,
}: Props) {
  const theme = useTheme();
  const reducedMotion = useReducedMotion();
  const count = places.length;
  /** The place a finger holds the ink at. */
  const [under, setUnder] = useState<number | null>(null);
  /** How many times it was set: the ink then goes where it stands, were it where it was. */
  const [ended, setEnded] = useState(0);

  // As its page opens, the ink comes to its place.
  const arrives = useEntranceName() !== null;
  const filled = useSharedValue(arrives && !reducedMotion ? 0 : shareOf(at, count));
  const place = useSharedValue(at);
  const held = useSharedValue(false);
  const width = useSharedValue(0);
  useEffect(() => {
    place.set(at);
    if (held.get()) {
      return;
    }
    const share = shareOf(at, count);
    const pace = timingOf(filled.get() === 0 ? 'inked' : 'enter');
    filled.set(reducedMotion ? share : withTiming(share, pace));
  }, [at, count, ended, filled, held, place, reducedMotion]);

  // Read when it is set: an `onSet` that changes would hand the pan to iOS again, under the finger.
  const latest = useRef(onSet);
  useEffect(() => {
    latest.current = onSet;
  }, [onSet]);
  const set = useCallback(async (next: number) => {
    await latest.current(next);
    setEnded((times) => times + 1);
  }, []);
  const onCross = useCallback((crossed: number) => {
    tick();
    setUnder(crossed);
  }, []);
  const onRelease = useCallback(
    (released: number) => {
      setUnder(null);
      void set(released);
    },
    [set],
  );
  const onBack = useCallback(() => setUnder(null), []);
  const pan = useGaugePan({
    testID: panID,
    enabled,
    places: count,
    place,
    filled,
    held,
    width,
    reducedMotion,
    onCross,
    onRelease,
    onBack,
  });

  const ink = useAnimatedStyle(() => ({
    transform: [{ translateX: `${((filled.get() - 1) * 100).toFixed(2)}%` }],
  }));

  const onAction = ({ nativeEvent }: AccessibilityActionEvent) => {
    const next = at + (nativeEvent.actionName === 'increment' ? 1 : -1);
    if (enabled && next >= 1 && next <= count) {
      void set(next);
    }
  };

  const { name = '', detail = '' } = places[(under ?? at) - 1] ?? {};
  return (
    <GestureDetector gesture={pan}>
      <View
        testID="ink-gauge"
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${name}, ${detail}` }}
        accessibilityState={{ disabled: !enabled }}
        accessibilityActions={enabled ? ACTIONS : []}
        onAccessibilityAction={onAction}
        // Without it, iOS would touch the middle of the gauge for a double tap, and set that place.
        onAccessibilityTap={nothing}
        style={[styles.gauge, { minHeight: theme.sizes.target, gap: theme.spacing.xs }]}
      >
        <View
          testID="gauge-track"
          pointerEvents="none"
          onLayout={({ nativeEvent }) => width.set(nativeEvent.layout.width)}
          style={[styles.track, { borderColor: on, backgroundColor: fill }]}
        >
          <Animated.View testID="gauge-ink" style={[styles.ink, { backgroundColor: on }, ink]} />
          {/* What parts its places, seen where there is no ink. */}
          {places.slice(1).map((next, index) => (
            <View
              key={next.name}
              testID="gauge-notch"
              style={[
                styles.notch,
                { left: `${(100 * (index + 1)) / count}%`, backgroundColor: on },
              ]}
            />
          ))}
        </View>
        <Turned face={name}>
          <View pointerEvents="none" style={[styles.words, { columnGap: theme.spacing.sm }]}>
            <ThemedText size="caption" weight="semibold" style={{ color: on }}>
              {name}
            </ThemedText>
            <ThemedText size="caption" style={{ color: on }}>
              {detail}
            </ThemedText>
          </View>
        </Turned>
        <View style={styles.places}>
          {places.map((one, index) => (
            // Not a control of its own for VoiceOver: the gauge is.
            <Pressable
              key={one.name}
              testID={`gauge-place-${index + 1}`}
              accessible={false}
              disabled={!enabled}
              onPress={() => void set(index + 1)}
              style={styles.place}
            />
          ))}
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  gauge: {
    justifyContent: 'center',
  },
  track: {
    height: TRACK,
    borderRadius: TRACK / 2,
    borderWidth: EDGE,
    overflow: 'hidden',
  },
  ink: {
    ...StyleSheet.absoluteFill,
    borderRadius: TRACK / 2,
  },
  notch: {
    position: 'absolute',
    top: '30%',
    bottom: '30%',
    width: EDGE,
    marginLeft: -(EDGE + INSIDE),
  },
  words: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  // Over the whole of the gauge, its words included.
  places: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
  },
  place: {
    flex: 1,
  },
});
