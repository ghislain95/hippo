import { useHeaderHeight } from 'expo-router/react-navigation';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { useAmbient } from '@/ui/art/useAmbient';
import type { ScrollDistance } from '@/ui/motion/scroll';
import { useTheme } from '@/ui/theme/useTheme';

import { Dust } from './Dust';
import { NIGHT, waterOf } from './light';
import { Rays, useRaysMove } from './Rays';
import type { Light } from './useLight';

type Props = {
  /** What it is lit by, all the way down. */
  light: Light;
  /** How far the scroll carried what floats in it (`useCarried`). */
  carried: ScrollDistance;
  /** At the accessibility sizes: the water of the surface, alone. */
  plain: boolean;
  /** What a leap does to all that is on the water (`useLeap`). */
  leaping?: ComponentProps<typeof Animated.View>['style'];
  /** What floats over all of it, and stays there during a leap. */
  over?: ReactNode;
  children: ReactNode;
};

/**
 * The water of « Plonger », its light and its dust, what is on it, then the strip of the same water, lit
 * the same, under the native bar: what slides under the clock and the buttons is hidden (dive design D6).
 */
export function DiveWater({ light, carried, plain, leaping, over, children }: Props) {
  const { scheme } = useTheme();
  const bar = useHeaderHeight();
  const { moves } = useAmbient();
  const raysMove = useRaysMove(light);
  const surface = [StyleSheet.absoluteFill, { backgroundColor: waterOf(scheme) }];
  const water = (
    <>
      <View style={surface} />
      {plain ? null : (
        <>
          <Rays up={light.raysUp} moves={raysMove} />
          <Animated.View testID="dive-veil" style={[surface, light.veil]} />
          <Animated.View
            testID="dive-night"
            style={[StyleSheet.absoluteFill, styles.night, light.night]}
          />
        </>
      )}
    </>
  );
  return (
    <>
      <View {...DECORATION} testID="dive-water" style={[StyleSheet.absoluteFill, styles.cut]}>
        {water}
        {/* Not under the bar: a grain behind the clock would be a dead pixel. */}
        {plain ? null : <Dust carried={carried} moves={moves} />}
      </View>
      <Animated.View testID="dive-page" style={[styles.page, leaping]}>
        {children}
      </Animated.View>
      <View {...DECORATION} testID="dive-strip" style={[styles.strip, styles.cut, { height: bar }]}>
        {water}
      </View>
      {over}
    </>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
  },
  /** The rays go past its sides: beside it, as the screen comes in, there is another one. */
  cut: {
    overflow: 'hidden',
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
