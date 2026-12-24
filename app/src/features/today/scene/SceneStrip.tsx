import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import { InkLine } from '@/ui/art/InkLine';
import { useTurn } from '@/ui/motion/useTurn';
import { useTheme } from '@/ui/theme/useTheme';
import { useNow } from '@/ui/useNow';

import { lookOf, momentAt } from './moments';
import { passageOf, stripSizes } from './sceneSizes';
import type { SceneScroll } from './useSceneScroll';

/**
 * How tall the lower edge of the sky is, where it fades: the last points of the bar, under its icons.
 * Under the bar, it would be on the date.
 */
const FADE = 12;

/**
 * What is under the native bar of Aujourd'hui at every scroll (today-scene design D5), over the page:
 * the clock and the icons are on it alone, in one colour, never on what slides under them. First the
 * top of the sky, which nobody sees at rest: the scene is of that colour there. Once the last of the
 * waves has passed under it, it turns to their water, by itself; then the ink line that ends it comes
 * where the one of the scene is at that very point.
 */
export function SceneStrip({ scroll: { bar, depth, onWater, water } }: { scroll: SceneScroll }) {
  const { scheme } = useTheme();
  const window = useWindowDimensions();
  const { sky, sea } = lookOf(momentAt(useNow('minute')), scheme);
  const sizes = stripSizes(window, bar);

  const turn = useTurn(onWater);
  const ended = useAnimatedStyle(() => {
    const place = water.get();
    return {
      opacity: place !== null && depth.get() >= passageOf(place, bar, sizes).edge ? 1 : 0,
    };
  });

  return (
    <View {...DECORATION} testID="scene-strip" style={styles.strip}>
      <View
        testID="scene-strip-sky"
        style={{ height: Math.max(bar - FADE, 0), backgroundColor: sky.top }}
      />
      <View
        testID="scene-strip-fade"
        style={{
          height: FADE,
          backgroundImage: `linear-gradient(to bottom, ${sky.top}, ${sky.top}00)`,
        }}
      />
      <Animated.View testID="scene-strip-turn" style={[styles.strip, turn]}>
        <View testID="scene-strip-water" style={{ height: bar, backgroundColor: sea.near }} />
        <Animated.View
          testID="scene-strip-edge"
          style={[styles.edge, { top: sizes.top, height: sizes.line }, ended]}
        >
          <InkLine surface={sea.near} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  edge: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
});
