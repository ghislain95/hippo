import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useTheme } from '@/ui/theme/useTheme';

import { NIGHT, seaOf } from './light';

type Style = ComponentProps<typeof Animated.View>['style'];

type Props = {
  /** How much of the night there is over it (`useNight`); the water of the surface without it. */
  night?: Style;
  /** What a leap does to all that is on the water (`useLeap`). */
  leaping?: Style;
  children: ReactNode;
};

/**
 * The water of « Plonger », what is on it, then the strip of the same water under the native bar: what
 * slides under the clock and the buttons is hidden (dive design D6).
 */
export function DiveWater({ night, leaping, children }: Props) {
  const { scheme } = useTheme();
  const bar = useHeaderHeight();
  const water = (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: seaOf(scheme) }]} />
      {night === undefined ? null : (
        <Animated.View testID="dive-night" style={[StyleSheet.absoluteFill, styles.night, night]} />
      )}
    </>
  );
  return (
    <>
      <View {...DECORATION} testID="dive-water" style={StyleSheet.absoluteFill}>
        {water}
      </View>
      <Animated.View testID="dive-page" style={[styles.page, leaping]}>
        {children}
      </Animated.View>
      <View {...DECORATION} testID="dive-strip" style={[styles.strip, { height: bar }]}>
        {water}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  night: {
    backgroundColor: NIGHT,
  },
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
