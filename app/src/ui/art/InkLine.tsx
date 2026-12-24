import { Image, StyleSheet, View, type ImageRequireSource } from 'react-native';

import type { ColorName } from '@/ui/theme/theme';
import { useTheme } from '@/ui/theme/useTheme';

import { DECORATION } from './decoration';

const under: ImageRequireSource = require('../../../assets/art/ink-line-below.png');
const above: ImageRequireSource = require('../../../assets/art/ink-line-above.png');
const stroke: ImageRequireSource = require('../../../assets/art/ink-line-stroke.png');

/**
 * The size of its drawing (`app/art/ink-line.svg`): as wide as the surface, and as tall as follows.
 * `lowest` is as far down as the line goes in it: under that, there is nothing of the surface left.
 */
export const INK_LINE = { width: 440, height: 52, lowest: 37 };

type Props =
  | {
      /** What the surface ends on: the page, unless said. */
      below?: ColorName;
    }
  | {
      /** The colour of the surface, when what it ends on slides under it: nothing is drawn below. */
      surface: string;
    };

/**
 * The line drawn by hand that ends a surface of colour or an image: it goes last in it, and covers its
 * last points, some 45 on an iPhone. If the surface cuts what goes past it, put the line outside.
 */
export function InkLine(props: Props) {
  const { colors } = useTheme();
  const side =
    'surface' in props
      ? { testID: 'ink-line-above', source: above, colour: props.surface }
      : { testID: 'ink-line-below', source: under, colour: colors[props.below ?? 'background'] };
  return (
    <View {...DECORATION} testID="ink-line" style={styles.line}>
      <Image
        testID={side.testID}
        source={side.source}
        resizeMode="stretch"
        style={[styles.mask, { tintColor: side.colour }]}
      />
      <Image
        testID="ink-line-stroke"
        source={stroke}
        resizeMode="stretch"
        style={[styles.mask, { tintColor: colors.text }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    position: 'absolute',
    left: 0,
    right: 0,
    // One point past the edge: a height that is not whole would let the surface show under it.
    bottom: -1,
    aspectRatio: INK_LINE.width / INK_LINE.height,
  },
  mask: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
});
