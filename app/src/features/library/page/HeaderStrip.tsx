import { StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { DECORATION } from '@/ui/art/decoration';
import type { Crossed } from '@/ui/motion/useCrossed';
import { useTurn } from '@/ui/motion/useTurn';
import { useTheme } from '@/ui/theme/useTheme';

/**
 * How tall its lower edge is, where it fades: over the header, the last points of the bar, under its
 * icons, so that no hard line cuts the curves; over the page, the first ones below it.
 */
const FADE = 8;

type Props = {
  /** How high the native bar is, its large title folded. */
  height: number;
  /** The colour of the header. */
  fill: string;
  /** The header has gone under it: it is the page from then on. */
  past: Crossed;
};

/**
 * What is under the native bar of a category's page at every scroll, over its list (library-tiles
 * design D4): the clock, the title and the icons are on it alone, in one colour, never on what slides
 * under them. First the colour of the header, which nobody sees at rest: the header is of that colour
 * there. Once the header has gone under it, it turns to the page, by itself.
 */
export function HeaderStrip({ height, fill, past }: Props) {
  const { background } = useTheme().colors;
  const turn = useTurn(past);

  return (
    <View {...DECORATION} testID="header-strip" style={styles.strip}>
      <View
        testID="header-strip-fill"
        style={{ height: Math.max(height - FADE, 0), backgroundColor: fill }}
      />
      <View testID="header-strip-fade" style={fading(fill)} />
      <Animated.View testID="header-strip-page" style={[styles.strip, turn]}>
        <View testID="header-strip-ground" style={{ height, backgroundColor: background }} />
        <View style={fading(background)} />
      </Animated.View>
    </View>
  );
}

function fading(colour: string) {
  return {
    height: FADE,
    backgroundImage: `linear-gradient(to bottom, ${colour}, ${colour}00)`,
  };
}

const styles = StyleSheet.create({
  strip: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
