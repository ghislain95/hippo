import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Wave, waveUnit, type Sea } from '@/ui/art/Wave';
import { timingOf } from '@/ui/motion/movements';
import { useAccessibilityTextSize } from '@/ui/textScale';
import { ThemedText } from '@/ui/ThemedText';
import { useTheme } from '@/ui/theme/useTheme';
import { useReducedMotion } from '@/ui/useReducedMotion';

import { goalOf, roomOf, TEXT_TOP, underOf, waterAt, waterLook, type Water } from './tankWater';

type Props = {
  /** What it counts, in the title font. */
  figure: ReactNode;
  caption: string;
  /** What VoiceOver reads of the whole of it. */
  label: string;
  /** What its level is worth, in percent, when it has a most: read as a progress. */
  percent?: number;
  /** How full it is, from 0 to 1. */
  level: number;
  water: Water;
  /** Its place in the swell: two tanks do not drift together. */
  sea: Sea;
  /** What the `useAmbient` of the tanks answers. */
  moves: boolean;
  testID: string;
};

/**
 * A tank of water (bare-screens design D5): a number, what it counts, and a level. The water rises to its
 * level as the tank is first drawn, and goes to each new one from where it is.
 */
export function Tank({ figure, caption, label, percent, level, water, sea, moves, testID }: Props) {
  const theme = useTheme();
  const stacked = useAccessibilityTextSize();
  const reducedMotion = useReducedMotion();
  const unit = waveUnit(useWindowDimensions());
  const goal = goalOf(level);
  const filled = useSharedValue(reducedMotion ? goal : 0);
  useEffect(() => {
    filled.set(reducedMotion ? goal : withTiming(goal, timingOf('swell')));
  }, [filled, goal, reducedMotion]);
  const place = useAnimatedStyle(() => {
    const { percent: share, points } = waterAt(filled.get(), unit);
    return { transform: [{ translateY: `${share}%` }, { translateY: points }] };
  });
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={label}
      accessibilityRole={percent === undefined ? undefined : 'progressbar'}
      accessibilityValue={percent === undefined ? undefined : { min: 0, max: 100, now: percent }}
      style={[
        styles.tank,
        stacked ? null : styles.half,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radius.card,
          paddingHorizontal: theme.spacing.lg,
          paddingTop: TEXT_TOP,
          paddingBottom: roomOf(unit),
        },
      ]}
    >
      <Animated.View
        testID={`${testID}-water`}
        pointerEvents="none"
        style={[styles.water, { bottom: -underOf(unit) }, place]}
      >
        <Wave
          sea={sea}
          look={waterLook(water, theme.scheme)}
          moves={moves}
          testID={`${testID}-wave`}
        />
      </Animated.View>
      {figure}
      {/* Never muted: a full tank has its water behind it. */}
      <ThemedText size="caption">{caption}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  tank: {
    overflow: 'hidden',
  },
  half: {
    flexBasis: 0,
    flexGrow: 1,
  },
  water: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
